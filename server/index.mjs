// npm run server  — starts the CRM API (default port 4000).
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import { createApp } from "./app.mjs";
import { migrate } from "./migrate.mjs";
import { syncChatbotKnowledge, startSyncScheduler } from "../chatbot/backend/chatbot/sync.mjs";

const port = Number(process.env.PORT || 4000);
const admin = await migrate({ log: () => {} });
if (admin)
  console.log(
    `[crm] first admin created: ${admin.email}` +
      (admin.generated ? `  password: ${admin.password}  (shown once)` : ""),
  );
const app = createApp();
await syncChatbotKnowledge({ reason: "startup" }).catch((e) => console.warn("[chatbot-sync] startup:", e.message));
startSyncScheduler();
// Optionally serve the built site too (npm run build, then run this server).
const dist = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "dist",
);
if (process.env.SERVE_DIST === "1" && fs.existsSync(dist))
  app.use(express.static(dist));
app.listen(port, () =>
  console.log(`[crm] API listening on http://localhost:${port}/api`),
);
