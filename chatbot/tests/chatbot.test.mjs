import assert from "node:assert/strict";
import { createApp as createChatbotApp } from "../../server/app.mjs";
import { migrate } from "../../server/migrate.mjs";
import { syncChatbotKnowledge } from "../backend/chatbot/sync.mjs";

process.env.DATABASE_URL = "";
process.env.CHATBOT_API_KEY = "";
process.env.CRM_LOCAL_DB = "memory";
process.env.CHATBOT_RATE_LIMIT = "200";

await migrate({ log: () => {} });
await syncChatbotKnowledge({ reason: "standalone_test" });

const app = createChatbotApp();
const server = app.listen(0);
const { port } = server.address();
const base = `http://127.0.0.1:${port}/api`;

async function req(path, opts = {}) {
  const res = await fetch(`${base}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

try {
  const st = await req("/public/chatbot/status");
  assert.equal(st.status, 200);
  assert.equal(st.data.available, true);

  // All 32 plots across Blocks A-D (8 per block)
  for (const b of ["A", "B", "C", "D"]) {
    const res = await req("/public/chatbot", {
      method: "POST",
      body: JSON.stringify({ message: `Show Block ${b} plots` }),
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.options?.items?.length, 8);
  }

  // Horizon Tower A -> 13 floors -> Floor 7 (4 apartments)
  const fl = await req("/public/chatbot", {
    method: "POST",
    body: JSON.stringify({ message: "Show floors in Tower A" }),
  });
  assert.equal(fl.status, 200);
  assert.equal(fl.data.options?.items?.length, 13);

  const fl7 = await req("/public/chatbot", {
    method: "POST",
    body: JSON.stringify({ message: "7th floor tower A in horizon, how many houses?" }),
  });
  assert.equal(fl7.status, 200);
  assert.equal(fl7.data.cards?.length, 4);

  // Persistent visitor memory
  const visitor = "55555555-5555-4555-8555-555555555555";
  const m1 = await req("/public/chatbot", {
    method: "POST",
    headers: { "x-visitor-id": visitor },
    body: JSON.stringify({ message: "Tell me about Plot D-04", visitorId: visitor }),
  });
  assert.equal(m1.status, 200);
  assert.ok(m1.data.conversationId);

  const m2 = await req("/public/chatbot", {
    method: "POST",
    headers: { "x-visitor-id": visitor },
    body: JSON.stringify({
      message: "What are its dimensions?",
      visitorId: visitor,
      conversationId: m1.data.conversationId,
      history: [],
    }),
  });
  assert.equal(m2.status, 200);
  assert.match(m2.data.answer, /3,520/);

  console.log("standalone chatbot tests: all passed");
} finally {
  server.close();
}
