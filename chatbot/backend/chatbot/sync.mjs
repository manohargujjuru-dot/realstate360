// Automatic website-to-chatbot knowledge synchronisation engine.
// Indexes only public-approved projects, units, plots, static content, and enabled features.
import { projectKey } from "../../catalog.mjs";
import { query, tx } from "../db.mjs";
import { getKnowledge } from "./knowledge.mjs";
import { getEnabledFeatures } from "./features.mjs";

const PUBLISHED_PROJECT_STATUSES = new Set(["Active", "Completed"]);

let inFlight = null;
let schedulerTimer = null;

function tokenize(...parts) {
  const set = new Set();
  for (const p of parts) {
    if (!p) continue;
    const str = Array.isArray(p) ? p.join(" ") : String(p);
    for (const tok of str.toLowerCase().split(/[^a-z0-9-]+/)) {
      if (tok.length > 2) set.add(tok);
    }
  }
  return [...set].slice(0, 40);
}

export async function syncChatbotKnowledge({ reason = "manual" } = {}) {
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const staticData = getKnowledge();
      const features = await getEnabledFeatures();

      // Strictly public-approved projects (never Inactive / Planning / On hold)
      const { rows: projects } = await query(
        `SELECT id, code, name, location, address, description, type, status,
                land_area_sqft, total_units, amenities, images, layout_image, updated_at
         FROM projects
         WHERE status IN ('Active', 'Completed')
         ORDER BY created_at ASC`,
      );
      // Only the public catalogue belongs in the chatbot index.
      const projRows = projects.filter(
        (p) => projectKey(p.name) || projectKey(p.code),
      );
      const publishedIds = new Set(projRows.map((p) => p.id));

      // Public-safe units & plots belonging to published projects
      const { rows: unitRows } = await query(
        `SELECT u.id, u.project_id, u.unit_no, u.property_type, u.listing_type, u.bhk,
                u.area_sqft, u.facing, u.amenities, u.status, p.name AS project_name, p.code AS project_code
         FROM units u
         JOIN projects p ON p.id = u.project_id
         WHERE p.status IN ('Active', 'Completed') AND u.status <> 'inactive'`,
      );

      const { rows: plotRows } = await query(
        `SELECT pl.id, pl.project_id, pl.code, pl.block, pl.area_sqft, pl.width_ft,
                pl.depth_ft, pl.facing, pl.road_ft, pl.status,
                p.name AS project_name, p.code AS project_code
         FROM plots pl
         JOIN projects p ON p.id = pl.project_id
         WHERE p.status IN ('Active', 'Completed') AND pl.status <> 'inactive'`,
      );

      const docs = [];

      // 1. Static baseline docs
      for (const d of staticData.docs) {
        docs.push({
          doc_key: `static:${d.id}`,
          category: d.category,
          title: d.title,
          content: d.content,
          keywords: d.keywords || tokenize(d.title, d.content),
          metadata: { origin: "static", source: d.source },
        });
      }

      // 2. Published database projects
      for (const p of projRows) {
        if (!PUBLISHED_PROJECT_STATUSES.has(p.status)) continue;
        const projUnits = unitRows.filter((u) => u.project_id === p.id);
        const projPlots = plotRows.filter((pl) => pl.project_id === p.id);
        const amenities = Array.isArray(p.amenities) ? p.amenities : [];
        const images = Array.isArray(p.images) ? p.images : [];
        const summaryParts = [
          `${p.name} (${p.type})`,
          p.location ? `in ${p.location}` : null,
          p.description ? `— ${p.description}` : null,
          amenities.length ? `Amenities: ${amenities.join(", ")}.` : null,
        ].filter(Boolean);

        docs.push({
          doc_key: `project:${p.id}`,
          category: "project",
          title: p.name,
          content: summaryParts.join(" "),
          keywords: tokenize(
            p.name,
            p.code,
            p.location,
            p.type,
            p.description,
            amenities,
          ),
          metadata: {
            origin: "database",
            project_id: p.id,
            code: p.code,
            name: p.name,
            type: p.type,
            status: p.status,
            location: p.location,
            address: p.address,
            description: p.description,
            land_area_sqft: p.land_area_sqft ? Number(p.land_area_sqft) : null,
            total_units: p.total_units,
            amenities,
            images,
            layout_image: p.layout_image,
            available_plots: projPlots.filter((x) => x.status === "available")
              .length,
            available_units: projUnits.filter((x) => x.status === "available")
              .length,
          },
        });
      }

      // 3. Enabled website features
      for (const f of features) {
        docs.push({
          doc_key: `feature:${f.slug}`,
          category: "feature",
          title: f.name,
          content: `${f.name}: ${f.description}${f.how_to_use ? ` ${f.how_to_use}` : ""}`,
          keywords: tokenize(
            f.name,
            f.slug,
            f.description,
            f.purpose,
            f.actions,
          ),
          metadata: {
            origin: "feature_registry",
            slug: f.slug,
            name: f.name,
            description: f.description,
            purpose: f.purpose,
            how_to_use: f.how_to_use,
            route: f.route,
            actions: f.actions,
            params: f.params,
          },
        });
      }

      // Atomically replace index inside transaction (removes unpublished/deleted items)
      const state = await tx(async (db) => {
        const keys = docs.map((d) => d.doc_key);
        if (keys.length > 0) {
          await db.query(
            `DELETE FROM chatbot_knowledge_index WHERE NOT (doc_key = ANY($1::text[]))`,
            [keys],
          );
        } else {
          await db.query(`DELETE FROM chatbot_knowledge_index`);
        }

        for (const d of docs) {
          await db.query(
            `INSERT INTO chatbot_knowledge_index(doc_key, category, title, content, keywords, metadata, published, updated_at)
             VALUES($1, $2, $3, $4, $5::text[], $6::jsonb, true, now())
             ON CONFLICT (doc_key) DO UPDATE SET
               category = EXCLUDED.category,
               title = EXCLUDED.title,
               content = EXCLUDED.content,
               keywords = EXCLUDED.keywords,
               metadata = EXCLUDED.metadata,
               published = true,
               updated_at = now()`,
            [
              d.doc_key,
              d.category,
              d.title,
              d.content,
              d.keywords,
              JSON.stringify(d.metadata),
            ],
          );
        }

        const { rows } = await db.query(
          `UPDATE chatbot_sync_state
           SET knowledge_version = knowledge_version + 1,
               last_sync_at = now(),
               last_modified_at = now(),
               indexed_content_count = $1,
               indexed_feature_count = $2,
               pending_updates = 0,
               last_error = NULL
           WHERE id = 1
           RETURNING *`,
          [docs.length - features.length, features.length],
        );
        return rows[0];
      });

      return {
        ok: true,
        reason,
        publishedProjects: publishedIds.size,
        ...state,
      };
    } catch (err) {
      await query(
        `UPDATE chatbot_sync_state
         SET failed_syncs = failed_syncs + 1,
             last_error = $1
         WHERE id = 1`,
        [String(err?.message || err).slice(0, 500)],
      ).catch(() => {});
      throw err;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

export function scheduleChatbotSync(reason = "mutation") {
  // Non-blocking background refresh right after a successful mutation
  setImmediate(() => {
    syncChatbotKnowledge({ reason }).catch((err) => {
      console.warn(`[chatbot-sync] ${reason} failed:`, err.message);
    });
  });
}

export async function getSyncStatus() {
  const { rows } = await query(`SELECT * FROM chatbot_sync_state WHERE id = 1`);
  return rows[0] || null;
}

export function startSyncScheduler(intervalMs = 5 * 60_000) {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(() => {
    syncChatbotKnowledge({ reason: "scheduled" }).catch((err) => {
      console.warn("[chatbot-sync] scheduled sync failed:", err.message);
    });
  }, intervalMs);
  if (typeof schedulerTimer.unref === "function") schedulerTimer.unref();
}
