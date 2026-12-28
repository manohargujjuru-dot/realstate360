// Persistent anonymous-visitor conversation memory backed by Postgres / PGlite.
import { query, tx } from "../db.mjs";
import { HttpError } from "../lib.mjs";

export async function ensureVisitor(visitorId) {
  await query(
    `INSERT INTO chat_visitors(id) VALUES($1)
     ON CONFLICT (id) DO UPDATE SET last_seen_at = now()`,
    [visitorId],
  );
}

export async function listConversations(visitorId) {
  await ensureVisitor(visitorId);
  const { rows } = await query(
    `SELECT c.id, c.title, c.context, c.created_at, c.updated_at,
            COUNT(m.id)::int AS message_count
     FROM chat_conversations c
     LEFT JOIN chat_messages m ON m.conversation_id = c.id
     WHERE c.visitor_id = $1
     GROUP BY c.id
     ORDER BY c.updated_at DESC
     LIMIT 30`,
    [visitorId],
  );
  return rows;
}

export async function getConversation(visitorId, conversationId) {
  const { rows: convRows } = await query(
    `SELECT id, visitor_id, title, context, created_at, updated_at
     FROM chat_conversations
     WHERE id = $1 AND visitor_id = $2`,
    [conversationId, visitorId],
  );
  const conv = convRows[0];
  if (!conv) throw new HttpError(404, "Conversation not found");

  const { rows: messages } = await query(
    `SELECT id, seq, role, content, card, cards, options, actions, gallery_images AS "galleryImages", created_at
     FROM chat_messages
     WHERE conversation_id = $1
     ORDER BY seq ASC`,
    [conversationId],
  );
  return { conversation: conv, messages };
}

export async function createConversation(
  visitorId,
  title = "New conversation",
) {
  await ensureVisitor(visitorId);
  const cleanTitle =
    String(title || "New conversation")
      .trim()
      .slice(0, 80) || "New conversation";
  const { rows } = await query(
    `INSERT INTO chat_conversations(visitor_id, title)
     VALUES($1, $2)
     RETURNING id, title, context, created_at, updated_at`,
    [visitorId, cleanTitle],
  );
  return rows[0];
}

export async function appendExchange({
  visitorId,
  conversationId,
  userText,
  assistantMsg,
  nextContext,
}) {
  await ensureVisitor(visitorId);
  return tx(async (db) => {
    let conv;
    if (conversationId) {
      const { rows } = await db.query(
        `SELECT id, title, context FROM chat_conversations WHERE id = $1 AND visitor_id = $2`,
        [conversationId, visitorId],
      );
      conv = rows[0];
      if (!conv) throw new HttpError(404, "Conversation not found");
    } else {
      const autoTitle =
        userText.trim().slice(0, 48) + (userText.trim().length > 48 ? "…" : "");
      const { rows } = await db.query(
        `INSERT INTO chat_conversations(visitor_id, title, context)
         VALUES($1, $2, $3::jsonb)
         RETURNING id, title, context`,
        [
          visitorId,
          autoTitle || "New conversation",
          JSON.stringify(nextContext || {}),
        ],
      );
      conv = rows[0];
    }

    const { rows: maxRows } = await db.query(
      `SELECT COALESCE(MAX(seq), 0)::int AS max_seq FROM chat_messages WHERE conversation_id = $1`,
      [conv.id],
    );
    const baseSeq = maxRows[0]?.max_seq ?? 0;

    const uRes = await db.query(
      `INSERT INTO chat_messages(conversation_id, seq, role, content)
       VALUES($1, $2, 'user', $3)
       RETURNING id, seq, role, content, created_at`,
      [conv.id, baseSeq + 1, userText],
    );

    const aRes = await db.query(
      `INSERT INTO chat_messages(conversation_id, seq, role, content, card, cards, options, actions, gallery_images)
       VALUES($1, $2, 'assistant', $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb)
       RETURNING id, seq, role, content, card, cards, options, actions, gallery_images AS "galleryImages", created_at`,
      [
        conv.id,
        baseSeq + 2,
        assistantMsg.answer,
        assistantMsg.card ? JSON.stringify(assistantMsg.card) : null,
        assistantMsg.cards ? JSON.stringify(assistantMsg.cards) : null,
        assistantMsg.options ? JSON.stringify(assistantMsg.options) : null,
        assistantMsg.actions ? JSON.stringify(assistantMsg.actions) : null,
        assistantMsg.galleryImages
          ? JSON.stringify(assistantMsg.galleryImages)
          : null,
      ],
    );

    const mergedContext = { ...(conv.context || {}), ...(nextContext || {}) };
    const autoTitle =
      conv.title === "New conversation"
        ? userText.trim().slice(0, 48) +
          (userText.trim().length > 48 ? "…" : "")
        : conv.title;

    await db.query(
      `UPDATE chat_conversations
       SET context = $1::jsonb, title = $2, updated_at = now()
       WHERE id = $3`,
      [JSON.stringify(mergedContext), autoTitle, conv.id],
    );

    return {
      conversationId: conv.id,
      title: autoTitle,
      context: mergedContext,
      userMessage: uRes.rows[0],
      assistantMessage: aRes.rows[0],
    };
  });
}

export async function deleteConversation(visitorId, conversationId) {
  const { rowCount } = await query(
    `DELETE FROM chat_conversations WHERE id = $1 AND visitor_id = $2`,
    [conversationId, visitorId],
  );
  if (!rowCount) throw new HttpError(404, "Conversation not found");
  return { ok: true };
}

export async function clearVisitorHistory(visitorId) {
  await query(`DELETE FROM chat_conversations WHERE visitor_id = $1`, [
    visitorId,
  ]);
  return { ok: true };
}
