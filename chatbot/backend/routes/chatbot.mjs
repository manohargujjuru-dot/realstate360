// Express routes for AVARA Real Estate public website AI chatbot with persistent memory.
import { destination, pageGuide } from "../../catalog.mjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { HttpError, need, parse, wrap } from "../lib.mjs";
import {
  gallery,
  retrievePublicContext,
  isCrmQuery,
} from "../chatbot/retrieval.mjs";
import { generateAnswer } from "../chatbot/answer.mjs";
import {
  appendExchange,
  clearVisitorHistory,
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
} from "../chatbot/memory.mjs";
import { getSyncStatus, syncChatbotKnowledge } from "../chatbot/sync.mjs";
import {
  deleteFeature,
  getEnabledFeatures,
  registerFeature,
} from "../chatbot/features.mjs";

const uuidSchema = z.string().uuid("Invalid visitor or conversation ID");

const chatSchema = z.object({
  routePath: z.string().max(250).optional(),
  message: z.string().trim().min(1, "Message is required").max(1000),
  visitorId: z.string().uuid().optional(),
  conversationId: z.string().uuid().optional().nullable(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      }),
    )
    .max(20)
    .optional()
    .default([]),
});

const chatLimit = rateLimit({
  windowMs: 60_000,
  limit: () => Number(process.env.CHATBOT_RATE_LIMIT || 30),
  standardHeaders: true,
  legacyHeaders: false,
});

function requireVisitorId(req) {
  const raw =
    req.headers["x-visitor-id"] || req.query?.visitorId || req.body?.visitorId;
  const parsed = uuidSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, "Valid visitor ID is required");
  return parsed.data;
}

export function publicChatbotRoutes(api) {
  api.get(
    "/public/chatbot/status",
    wrap(async (_req, res) => {
      const sync = await getSyncStatus().catch(() => null);
      res.json({
        ok: true,
        available: true,
        knowledgeVersion: sync?.knowledge_version ?? 1,
      });
    }),
  );

  // Deployment / CMS webhook to trigger knowledge sync
  api.post(
    "/public/chatbot/sync-webhook",
    wrap(async (req, res) => {
      const secret = process.env.CHATBOT_SYNC_SECRET;
      if (secret && req.headers["x-sync-secret"] !== secret) {
        throw new HttpError(401, "Invalid sync secret");
      }
      const result = await syncChatbotKnowledge({ reason: "webhook" });
      res.json({
        ok: true,
        knowledgeVersion: result.knowledge_version,
        indexedContentCount: result.indexed_content_count,
        indexedFeatureCount: result.indexed_feature_count,
      });
    }),
  );

  // List visitor's recent conversations
  api.get(
    "/public/chatbot/conversations",
    wrap(async (req, res) => {
      const visitorId = requireVisitorId(req);
      const conversations = await listConversations(visitorId);
      res.json({ conversations });
    }),
  );

  // Start a new conversation
  api.post(
    "/public/chatbot/conversations",
    wrap(async (req, res) => {
      const visitorId = requireVisitorId(req);
      const title =
        typeof req.body?.title === "string"
          ? req.body.title
          : "New conversation";
      const conversation = await createConversation(visitorId, title);
      res.status(201).json({ conversation });
    }),
  );

  // Load a single conversation + its messages
  api.get(
    "/public/chatbot/conversations/:id",
    wrap(async (req, res) => {
      const visitorId = requireVisitorId(req);
      const convId = parse(uuidSchema, req.params.id);
      const data = await getConversation(visitorId, convId);
      // Before migration 006 the gallery was omitted from history. Recover only
      // the known gallery responses without changing stored records.
      data.messages.forEach((msg, i) => {
        if (
          msg.role === "assistant" &&
          !msg.galleryImages &&
          msg.actions?.some(
            (a) => a.to === "/gallery" && a.label === "View Full Gallery",
          )
        ) {
          msg.galleryImages = gallery(
            data.messages[i - 1]?.content?.toLowerCase() || "",
          ).galleryImages;
        }
        if (msg.role !== "assistant") return;
        if (msg.galleryImages?.length) {
          msg.actions = null;
          msg.options = null;
        }
        const hidden = (value) =>
          /sky\s*line|₹|\b(?:prices?|pricing|inr|lakhs?|crores?)\b/i.test(
            value || "",
          );
        if (msg.options?.items)
          msg.options.items = msg.options.items.filter(
            (item) => !hidden(item.label + " " + item.query),
          );
        if (msg.actions)
          msg.actions = msg.actions.filter((a) => !hidden(a.label));
        const clean = (card) => {
          if (!card || hidden(card.title) || hidden(card.subtitle)) return null;
          card.fields = (card.fields || []).filter(
            (f) => !hidden(f.label + " " + f.value),
          );
          if (hidden(card.description)) delete card.description;
          const layout = card.fields.find((f) =>
            /configuration|layout/i.test(f.label),
          )?.value;
          if (/^[23]\s*bhk$/i.test(layout || "")) {
            card.project = "horizon";
            card.image = "/" + layout[0] + "bhk_floor_plan.png";
          }
          return card;
        };
        msg.card = clean(msg.card);
        if (msg.cards) msg.cards = msg.cards.map(clean).filter(Boolean);
        if (hidden(msg.content))
          msg.content =
            msg.card?.title ||
            "Please choose a current project to see its details.";
      });
      res.json(data);
    }),
  );

  // Delete a single conversation
  api.delete(
    "/public/chatbot/conversations/:id",
    wrap(async (req, res) => {
      const visitorId = requireVisitorId(req);
      const convId = parse(uuidSchema, req.params.id);
      await deleteConversation(visitorId, convId);
      res.json({ ok: true });
    }),
  );

  // Clear all conversations for a visitor
  api.delete(
    "/public/chatbot/conversations",
    wrap(async (req, res) => {
      const visitorId = requireVisitorId(req);
      await clearVisitorHistory(visitorId);
      res.json({ ok: true });
    }),
  );

  // Send a message (and persist if visitorId is provided)
  api.post(
    "/public/chatbot",
    chatLimit,
    wrap(async (req, res) => {
      const b = parse(chatSchema, req.body);
      const visitorId =
        b.visitorId ||
        (uuidSchema.safeParse(req.headers["x-visitor-id"]).data ?? null);

      let storedContext = {};
      let dbHistory = b.history;

      if (visitorId && b.conversationId) {
        const existing = await getConversation(visitorId, b.conversationId);
        storedContext = existing.conversation.context || {};
        dbHistory = existing.messages.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        }));
      }

      const path = destination(b.routePath);
      if (path && storedContext.routePath !== path) {
        // A different page starts a new selection without dropping chat history.
        storedContext = { project: null, ...pageGuide(path).context };
      }
      let out;
      let nextContext = {};
      if (isCrmQuery(b.message)) {
        out = await generateAnswer({
          message: b.message,
          records: [],
          sources: [],
          history: dbHistory,
        });
      } else {
        const retrieved = await retrievePublicContext(
          b.message,
          dbHistory,
          storedContext,
        );
        nextContext = retrieved.nextContext || {};
        out = await generateAnswer({
          message: b.message,
          records: retrieved.records,
          sources: retrieved.sources,
          options: retrieved.options,
          card: retrieved.card,
          cards: retrieved.cards,
          actions: retrieved.actions,
          galleryImages: retrieved.galleryImages,
          history: dbHistory,
        });
      }

      if (path) {
        if (storedContext.routePath !== path) {
          nextContext = {
            project: null,
            projectName: null,
            block: null,
            plot: null,
            house: null,
            tower: null,
            floor: null,
            apartmentId: null,
            apartment: null,
            facingDirection: null,
            pendingFloor: null,
            ...storedContext,
            ...nextContext,
          };
        }
        nextContext.routePath = path;
      }
      if (visitorId) {
        const saved = await appendExchange({
          visitorId,
          conversationId: b.conversationId || null,
          userText: b.message,
          assistantMsg: out,
          nextContext,
        });
        return res.json({
          ...out,
          conversationId: saved.conversationId,
          title: saved.title,
          context: saved.context,
        });
      }

      res.json(out);
    }),
  );
}

const featureSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(4).max(1000),
  purpose: z.string().trim().max(500).optional(),
  how_to_use: z.string().trim().max(500).optional(),
  route: z.string().trim().min(1).max(200).startsWith("/"),
  actions: z.array(z.string().max(80)).max(20).optional(),
  params: z.array(z.string().max(60)).max(20).optional(),
  enabled: z.boolean().optional(),
});

export function chatbotSyncAdminRoutes(api) {
  api.get(
    "/chatbot/sync/status",
    need("project:read", "settings:read"),
    wrap(async (_req, res) => {
      res.json(await getSyncStatus());
    }),
  );

  api.post(
    "/chatbot/sync",
    need("project:update", "settings:manage"),
    wrap(async (_req, res) => {
      const result = await syncChatbotKnowledge({ reason: "admin_manual" });
      res.json(result);
    }),
  );

  api.get(
    "/chatbot/features",
    need("project:read", "settings:read"),
    wrap(async (_req, res) => {
      res.json({ features: await getEnabledFeatures() });
    }),
  );

  api.post(
    "/chatbot/features",
    need("project:update", "settings:manage"),
    wrap(async (req, res) => {
      const data = parse(featureSchema, req.body);
      const feature = await registerFeature(data);
      const sync = await syncChatbotKnowledge({
        reason: `feature:${data.slug}`,
      });
      res
        .status(201)
        .json({ feature, knowledgeVersion: sync.knowledge_version });
    }),
  );

  api.delete(
    "/chatbot/features/:slug",
    need("project:delete", "settings:manage"),
    wrap(async (req, res) => {
      const deleted = await deleteFeature(req.params.slug);
      const sync = await syncChatbotKnowledge({
        reason: `feature_delete:${req.params.slug}`,
      });
      res.json({ ok: deleted, knowledgeVersion: sync.knowledge_version });
    }),
  );
}
