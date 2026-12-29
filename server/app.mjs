// AG Builders CRM API (Express 5). Every query is parameterised, every body validated
// with zod, tokens are JWTs, and every route is permission-checked on the server.
import express from "express";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { query, tx, ready, mode } from "./db.mjs";
import { HttpError, attachPerms, audit, loadUser, notify, parse, wrap, z_ } from "./lib.mjs";
import { coreRoutes, uploadDir } from "./routes/core.mjs";
import { leadsRoutes } from "./routes/leads.mjs";
import { inventoryRoutes } from "./routes/inventory.mjs";
import { salesRoutes } from "./routes/sales.mjs";
import { reportRoutes } from "./routes/reports.mjs";
import { publicChatbotRoutes, chatbotSyncAdminRoutes } from "../chatbot/backend/routes/chatbot.mjs";

// Shown on the website until the owner saves real details in CRM > Settings > Website contact.
export const DEMO_CONTACT = {
  demo: true,
  phone: "9000000001",
  phone2: "",
  whatsapp: "9000000001",
  email: "hello@avara-demo.example",
  address: "Visakhapatnam, India",
  hours: "Mon to Sat, 9:30 am to 6:30 pm",
  agents: [
    { name: "Demo Agent One", role: "Senior Sales Advisor", phone: "9000000002", email: "agent1@avara-demo.example" },
    { name: "Demo Agent Two", role: "Site Visit Coordinator", phone: "9000000003", email: "agent2@avara-demo.example" },
  ],
};
const prod = process.env.NODE_ENV === "production";
if (prod && !process.env.JWT_SECRET) throw new Error("JWT_SECRET is required in production");
const SECRET = process.env.JWT_SECRET || "dev-only-secret-change-me";
if (!process.env.JWT_SECRET) console.warn("[auth] JWT_SECRET not set: using a development secret.");
const sign = (u) => jwt.sign({ sub: u.id, role: u.role }, SECRET, { expiresIn: "12h" });

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  if (process.env.CORS_ORIGIN) app.use(cors({ origin: process.env.CORS_ORIGIN.split(","), credentials: false }));
  app.use(express.json({ limit: "2mb" }));
  // NUL characters can never be stored by Postgres; refuse them up front (400, not a 500).
  app.use((req, res, next) => {
    const hasNul = (v) =>
      typeof v === "string" ? v.includes("\u0000") : v && typeof v === "object" ? Object.values(v).some(hasNul) : false;
    if (hasNul(decodeURIComponent(req.url.replace(/%(?![0-9a-f]{2})/gi, "%25"))) || hasNul(req.body))
      return res.status(400).json({ error: "Invalid characters in request" });
    next();
  });
  app.use("/uploads", express.static(uploadDir, { index: false, dotfiles: "deny", maxAge: "7d" }));

  const api = express.Router();
  app.use("/api", api);

  api.get("/health", wrap(async (_req, res) => {
    await ready();
    await query("SELECT 1");
    res.json({ ok: true, database: mode });
  }));

  // ----- public: website enquiry (lands in the enquiry inbox) -----
  const enquiryLimit = rateLimit({ windowMs: 60_000, limit: 6, standardHeaders: true, legacyHeaders: false });
  api.post("/public/enquiries", enquiryLimit, wrap(async (req, res) => {
    const b = parse(
      z.object({
        name: z_.person, phone: z_.phone, email: z_.email, message: z_.str(1000), project: z_.str(20), company: z.string().max(0).optional(), // honeypot
      }).refine((v) => v.phone || v.email, { message: "phone or email is required" }),
      req.body,
    );
    const id = await tx(async (db) => {
      const recent = (await db.query(
        `SELECT id FROM enquiries WHERE created_at > now() - interval '10 minutes' AND (($1::text IS NOT NULL AND phone=$1) OR ($2::text IS NOT NULL AND lower(email)=lower($2))) LIMIT 1`,
        [b.phone ?? null, b.email ?? null])).rows[0];
      if (recent) return recent.id; // double submit: same enquiry
      const proj = b.project ? (await db.query("SELECT id FROM projects WHERE upper(code)=upper($1)", [b.project])).rows[0] : null;
      const { rows } = await db.query("INSERT INTO enquiries(name,phone,email,message,source,project_id) VALUES($1,$2,$3,$4,'website',$5) RETURNING id", [b.name, b.phone ?? null, b.email ?? null, b.message ?? null, proj?.id ?? null]);
      const admins = (await db.query("SELECT id FROM users WHERE active AND role IN ('SUPER_ADMIN','SALES_MANAGER')")).rows.map((x) => x.id);
      await notify(db, admins, "new_lead", "New website enquiry: " + b.name, b.message ?? null, "/crm/enquiries");
      return rows[0].id;
    });
    res.status(201).json({ ok: true, reference: String(id).slice(0, 8) });
  }));

  // ----- public: AI property guide (anonymous visitor chat) -----
  publicChatbotRoutes(api);
  const chatbotAdmin = express.Router();
  chatbotSyncAdminRoutes(chatbotAdmin);
  // The standalone key is scoped to the chatbot router. CRM sessions use the same routes below.
  api.use((req, res, next) => {
    if (req.path.startsWith("/chatbot/") && req.headers["x-admin-key"] && !req.headers.authorization)
      return chatbotAdmin(req, res, next);
    next();
  });

  // ----- public: contact details + sales agents (edited by the owner in the CRM) -----
  api.get("/public/contact", wrap(async (_req, res) => {
    const row = (await query("SELECT value FROM settings WHERE key='contact'")).rows[0];
    res.set("Cache-Control", "no-cache");
    res.json(row ? { ...DEMO_CONTACT, ...row.value, demo: false } : DEMO_CONTACT);
  }));

  // ----- auth -----
  const loginLimit = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: true, legacyHeaders: false });
  api.post("/auth/login", loginLimit, wrap(async (req, res) => {
    const b = parse(z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) }), req.body);
    const { rows } = await query("SELECT * FROM users WHERE email=$1", [b.email]);
    const u = rows[0];
    // Same work and same answer for unknown users and wrong passwords.
    const ok = await bcrypt.compare(b.password, u?.password_hash || "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali");
    if (!u || !u.active || !ok) throw new HttpError(401, "Wrong email or password");
    await query("UPDATE users SET last_login_at=now() WHERE id=$1", [u.id]);
    await audit({ query }, { user: u, ip: req.ip }, "login", "user", u.id);
    res.json({ token: sign(u) });
  }));

  api.use(wrap(async (req, _res, next) => {
    const h = req.headers.authorization || "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : null;
    if (!token) throw new HttpError(401, "Sign in required");
    let p;
    try {
      p = jwt.verify(token, SECRET);
    } catch {
      throw new HttpError(401, "Session expired, sign in again");
    }
    const u = await loadUser(p.sub);
    if (!u || !u.active) throw new HttpError(401, "Account disabled");
    await attachPerms(req, u);
    next();
  }));

  coreRoutes(api);
  leadsRoutes(api);
  inventoryRoutes(api);
  salesRoutes(api);
  reportRoutes(api);
  api.use(chatbotAdmin);

  api.use((_req, _res, next) => next(new HttpError(404, "Not found")));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON" });
    if (err?.type === "entity.too.large") return res.status(413).json({ error: "Request too large" });
    if (err?.name === "MulterError") return res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "File is too large (25 MB max)" : "Upload failed" });
    // Database errors that mean "the request clashed with existing data".
    if (err?.code === "23505") return res.status(409).json({ error: "That record already exists" });
    if (err?.code === "23503") return res.status(409).json({ error: "This record is in use by other records" });
    if (err?.code === "23514" || err?.code === "22P02" || err?.code === "22003") return res.status(400).json({ error: "Invalid value" });
    if (err?.code === "40001" || err?.code === "40P01") return res.status(409).json({ error: "Another change happened at the same time. Please retry." });
    console.error("[api]", err);
    res.status(500).json({ error: "Something went wrong on our side" });
  });
  return app;
}
