// Auth, users, teams/branches, roles & permissions, settings, notifications,
// audit log and file uploads.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import express from "express";
import multer from "multer";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query, tx } from "../db.mjs";
import { DEFAULTS, PERMISSIONS, ROLES, ROLE_LABELS, invalidatePermissions, permissionsFor } from "../rbac.mjs";
import { HttpError, audit, bad, conflict, need, notFound, page, parse, roleIs, where, wrap, z_, sendCsv, can, strongPassword, dayStart, dayEnd } from "../lib.mjs";

export const uploadDir = process.env.UPLOAD_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "uploads");
const ALLOWED = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "application/pdf": ".pdf" };
const upload = multer({
  storage: multer.diskStorage({
    destination: (_r, _f, cb) => (fs.mkdirSync(uploadDir, { recursive: true }), cb(null, uploadDir)),
    filename: (_r, f, cb) => cb(null, crypto.randomBytes(16).toString("hex") + ALLOWED[f.mimetype]),
  }),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (_r, f, cb) => (ALLOWED[f.mimetype] ? cb(null, true) : cb(new HttpError(400, "Only PNG, JPEG, WebP and PDF files are allowed"))),
});

export function coreRoutes(api) {
  const r = express.Router();

  // ----- me / password -----
  r.get("/auth/me", wrap(async (req, res) => {
    res.json({ user: req.user, permissions: req.perms, roleLabel: ROLE_LABELS[req.user.role] });
  }));
  r.post("/auth/password", wrap(async (req, res) => {
    const b = parse(z.object({ current: z.string().min(1), next: z.string().min(10, "use at least 10 characters").max(200) }), req.body);
    const { rows } = await query("SELECT password_hash FROM users WHERE id=$1", [req.user.id]);
    if (!(await bcrypt.compare(b.current, rows[0].password_hash))) throw bad("Current password is wrong");
    await query("UPDATE users SET password_hash=$2 WHERE id=$1", [req.user.id, await bcrypt.hash(b.next, 12)]);
    await audit({ query }, req, "password_change", "user", req.user.id);
    res.json({ ok: true });
  }));

  // ----- lookups (anyone signed in; no personal data beyond names) -----
  r.get("/stages", wrap(async (_q, res) => res.json((await query("SELECT id,name,position,color,is_won,is_lost FROM pipeline_stages ORDER BY position")).rows)));
  r.get("/team", wrap(async (req, res) => {
    // Assignable staff. Channel partners cannot list staff.
    if (req.user.role === ROLES.CHANNEL_PARTNER) throw new HttpError(403, "Not available");
    res.json((await query("SELECT id,name,role,team_id,branch_id FROM users WHERE active AND role <> 'CHANNEL_PARTNER' ORDER BY name")).rows);
  }));
  r.get("/lookups", wrap(async (_q, res) => {
    const [branches, teams, projects] = await Promise.all([
      query("SELECT id,name,city FROM branches WHERE active ORDER BY name"),
      query("SELECT id,name,branch_id FROM teams ORDER BY name"),
      query("SELECT id,code,name,status,type FROM projects ORDER BY name"),
    ]);
    res.json({ branches: branches.rows, teams: teams.rows, projects: projects.rows });
  }));

  // ----- users -----
  const userCols = "u.id,u.name,u.email,u.phone,u.role,u.active,u.last_login_at,u.created_at,u.employee_id,u.designation,u.department,u.branch_id,u.team_id,u.manager_id,b.name AS branch,t.name AS team,m.name AS manager";
  const userFrom = "FROM users u LEFT JOIN branches b ON b.id=u.branch_id LEFT JOIN teams t ON t.id=u.team_id LEFT JOIN users m ON m.id=u.manager_id";
  r.get("/users", need("team:read"), wrap(async (req, res) => {
    const w = where();
    if (req.query.role) w.add("u.role = ?", String(req.query.role));
    if (req.query.active) w.add("u.active = ?", req.query.active === "1");
    if (req.query.search) w.add("(u.name ILIKE ? OR u.email ILIKE ? OR u.employee_id ILIKE ?)", "%" + String(req.query.search).slice(0, 60) + "%");
    res.json((await query(`SELECT ${userCols} ${userFrom}${w.sql()} ORDER BY u.created_at`, w.vals)).rows);
  }));
  const userBody = {
    name: z_.person, phone: z_.phone, employee_id: z_.str(40), designation: z_.str(80), department: z_.str(80),
    branch_id: z_.intN, team_id: z_.intN, manager_id: z_.idN,
  };
  r.post("/users", need("team:manage"), wrap(async (req, res) => {
    const b = parse(z.object({ ...userBody, email: z.string().trim().toLowerCase().email(), role: z.nativeEnum(ROLES), password: strongPassword }), req.body);
    if (b.role === ROLES.CHANNEL_PARTNER) throw bad("Create partners from the Partners screen");
    const id = await tx(async (db) => {
      const { rows } = await db.query(
        `INSERT INTO users(name,email,phone,role,password_hash,employee_id,designation,department,branch_id,team_id,manager_id)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [b.name, b.email, b.phone ?? null, b.role, await bcrypt.hash(b.password, 12), b.employee_id ?? null, b.designation ?? null, b.department ?? null, b.branch_id ?? null, b.team_id ?? null, b.manager_id ?? null],
      );
      await audit(db, req, "create", "user", rows[0].id, { email: b.email, role: b.role });
      return rows[0].id;
    }).catch((e) => {
      if (e.code === "23505") throw conflict("That email or employee ID is already in use");
      throw e;
    });
    res.status(201).json({ id });
  }));
  r.patch("/users/:id", need("team:manage"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({
      name: z_.str(120), phone: z_.phoneN, role: z.nativeEnum(ROLES).optional(), active: z.boolean().optional(), password: strongPassword.optional(),
      employee_id: z_.strN(40), designation: z_.strN(80), department: z_.strN(80), branch_id: z_.intN, team_id: z_.intN, manager_id: z_.idN,
    }).strict(), req.body);
    if (id === req.user.id && (b.active === false || (b.role && b.role !== ROLES.SUPER_ADMIN))) throw bad("You cannot demote or disable your own account");
    if (b.role === ROLES.CHANNEL_PARTNER) throw bad("Partners are managed from the Partners screen");
    const sets = [], vals = [id];
    for (const [k, v] of Object.entries(b)) {
      if (v === undefined) continue;
      vals.push(k === "password" ? await bcrypt.hash(v, 12) : v);
      sets.push(`${k === "password" ? "password_hash" : k}=$${vals.length}`);
    }
    if (!sets.length) return res.json({ ok: true });
    await tx(async (db) => {
      const r2 = await db.query(`UPDATE users SET ${sets.join(",")} WHERE id=$1`, vals);
      if (!(r2.affectedRows ?? r2.rowCount)) throw notFound("User not found");
      await audit(db, req, "update", "user", id, { fields: Object.keys(b).filter((k) => k !== "password"), passwordReset: "password" in b });
    }).catch((e) => {
      if (e.code === "23505") throw conflict("That employee ID is already in use");
      throw e;
    });
    res.json({ ok: true });
  }));
  r.get("/users/performance", need("team:read"), wrap(async (_q, res) => {
    res.json((await query(
      `SELECT u.id,u.name,u.role,
         count(l.id)::int AS leads, count(l.id) FILTER (WHERE s.is_won)::int AS won,
         count(l.id) FILTER (WHERE l.closed_at IS NULL)::int AS open_leads,
         (SELECT count(*)::int FROM calls c WHERE c.user_id=u.id AND c.called_at > now()-interval '30 days') AS calls_30d,
         (SELECT count(*)::int FROM site_visits v WHERE v.assigned_to=u.id AND v.status='completed') AS visits_done,
         COALESCE((SELECT sum(b.total) FROM bookings b JOIN leads l2 ON l2.id=b.lead_id WHERE l2.assigned_to=u.id AND b.status<>'cancelled'),0)::float8 AS booked_value
       FROM users u LEFT JOIN leads l ON l.assigned_to=u.id LEFT JOIN pipeline_stages s ON s.id=l.stage_id
       WHERE u.role IN ('SALES_MANAGER','SALES_AGENT') AND u.active GROUP BY u.id ORDER BY booked_value DESC, won DESC`)).rows);
  }));

  // ----- branches & teams -----
  r.get("/branches", need("team:read"), wrap(async (_q, res) => res.json((await query("SELECT * FROM branches ORDER BY name")).rows)));
  r.post("/branches", need("settings:manage"), wrap(async (req, res) => {
    const b = parse(z.object({ name: z_.req(80), city: z_.str(80), address: z_.str(300), phone: z_.phone }), req.body);
    const { rows } = await query("INSERT INTO branches(name,city,address,phone) VALUES($1,$2,$3,$4) RETURNING id", [b.name, b.city ?? null, b.address ?? null, b.phone ?? null])
      .catch((e) => { if (e.code === "23505") throw conflict("A branch with that name exists"); throw e; });
    await audit({ query }, req, "create", "branch", rows[0].id, b);
    res.status(201).json({ id: rows[0].id });
  }));
  r.patch("/branches/:id", need("settings:manage"), wrap(async (req, res) => {
    const b = parse(z.object({ name: z_.str(80), city: z_.strN(80), address: z_.strN(300), phone: z_.phoneN, active: z.boolean().optional() }).strict(), req.body);
    await query(`UPDATE branches SET name=COALESCE($2,name), city=CASE WHEN $3 THEN $4 ELSE city END, address=CASE WHEN $5 THEN $6 ELSE address END,
      phone=CASE WHEN $7 THEN $8 ELSE phone END, active=COALESCE($9,active) WHERE id=$1`,
      [Number(req.params.id), b.name ?? null, "city" in b, b.city ?? null, "address" in b, b.address ?? null, "phone" in b, b.phone ?? null, b.active ?? null]);
    await audit({ query }, req, "update", "branch", req.params.id, b);
    res.json({ ok: true });
  }));
  r.get("/teams", need("team:read"), wrap(async (_q, res) => res.json((await query(
    "SELECT t.*, b.name AS branch FROM teams t LEFT JOIN branches b ON b.id=t.branch_id ORDER BY t.name")).rows)));
  r.post("/teams", need("team:manage"), wrap(async (req, res) => {
    const b = parse(z.object({ name: z_.req(80), branch_id: z_.intN }), req.body);
    const { rows } = await query("INSERT INTO teams(name,branch_id) VALUES($1,$2) RETURNING id", [b.name, b.branch_id ?? null])
      .catch((e) => { if (e.code === "23505") throw conflict("That team already exists in the branch"); throw e; });
    await audit({ query }, req, "create", "team", rows[0].id, b);
    res.status(201).json({ id: rows[0].id });
  }));

  // ----- roles & permissions (Super Admin) -----
  r.get("/roles", need("role:manage"), wrap(async (_q, res) => {
    const out = {};
    for (const role of Object.values(ROLES)) out[role] = { label: ROLE_LABELS[role], permissions: await permissionsFor(role) };
    res.json({ permissions: PERMISSIONS, roles: out });
  }));
  r.put("/roles/:role/permissions", need("role:manage"), wrap(async (req, res) => {
    const role = req.params.role;
    if (!ROLES[role]) throw notFound("Unknown role");
    if (role === ROLES.SUPER_ADMIN) throw bad("Super Admin always has every permission");
    const b = parse(z.object({ permissions: z.array(z.enum(PERMISSIONS)) }), req.body);
    const want = new Set(b.permissions), base = new Set(DEFAULTS[role]);
    await tx(async (db) => {
      await db.query("DELETE FROM role_permissions WHERE role=$1", [role]);
      for (const p of PERMISSIONS) if (want.has(p) !== base.has(p)) await db.query("INSERT INTO role_permissions(role,permission,granted) VALUES($1,$2,$3)", [role, p, want.has(p)]);
      await audit(db, req, "permissions", "role", role, { count: want.size });
    });
    invalidatePermissions();
    res.json({ ok: true });
  }));

  // ----- settings & notification preferences -----
  r.get("/settings", need("settings:read"), wrap(async (_q, res) => {
    const rows = (await query("SELECT key,value FROM settings")).rows;
    res.json(Object.fromEntries(rows.map((x) => [x.key, x.value])));
  }));
  r.put("/settings/company", need("settings:manage"), wrap(async (req, res) => {
    const b = parse(z.object({ name: z_.req(120), email: z_.email, phone: z_.str(30), address: z_.str(300), gstin: z_.str(20), logo: z_.str(300) }), req.body);
    await query(`INSERT INTO settings(key,value,updated_by) VALUES('company',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_by=$2, updated_at=now()`, [JSON.stringify(b), req.user.id]);
    await audit({ query }, req, "update", "settings", "company", { name: b.name });
    res.json({ ok: true });
  }));
  // The public "Contact our team" panel: phone numbers, email and sales agents. Owner only.
  r.put("/settings/contact", need("settings:manage"), wrap(async (req, res) => {
    const agent = z.object({ name: z_.person, role: z_.str(60), phone: z_.phone, email: z_.email });
    const b = parse(
      z.object({ phone: z_.phone, phone2: z_.phone, whatsapp: z_.phone, email: z_.email, address: z_.str(300), hours: z_.str(120), agents: z.array(agent).max(12).default([]) }),
      req.body,
    );
    const clean = { phone: b.phone || "", phone2: b.phone2 || "", whatsapp: b.whatsapp || "", email: b.email || "", address: b.address || "", hours: b.hours || "",
      agents: b.agents.map((a) => ({ name: a.name, role: a.role || "", phone: a.phone || "", email: a.email || "" })) };
    await query(`INSERT INTO settings(key,value,updated_by) VALUES('contact',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_by=$2, updated_at=now()`, [JSON.stringify(clean), req.user.id]);
    await audit({ query }, req, "update", "settings", "contact", { agents: clean.agents.length });
    res.json({ ok: true });
  }));
  const NTYPES = ["new_lead", "lead_assigned", "followup_due", "site_visit", "new_booking", "payment_due", "booking_cancelled"];
  r.get("/notification-prefs", wrap(async (req, res) => {
    const rows = (await query("SELECT type,in_app,email FROM notification_prefs WHERE user_id=$1", [req.user.id])).rows;
    const m = Object.fromEntries(rows.map((x) => [x.type, x]));
    res.json(NTYPES.map((t) => ({ type: t, in_app: m[t]?.in_app ?? true, email: m[t]?.email ?? false })));
  }));
  r.put("/notification-prefs", wrap(async (req, res) => {
    const b = parse(z.array(z.object({ type: z.enum(NTYPES), in_app: z.boolean(), email: z.boolean() })), req.body);
    for (const p of b)
      await query(`INSERT INTO notification_prefs(user_id,type,in_app,email) VALUES($1,$2,$3,$4) ON CONFLICT (user_id,type) DO UPDATE SET in_app=$3,email=$4`, [req.user.id, p.type, p.in_app, p.email]);
    res.json({ ok: true });
  }));

  // ----- notifications -----
  r.get("/notifications", wrap(async (req, res) => {
    const [items, unread] = await Promise.all([
      query("SELECT id,type,title,body,link,read_at,created_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 40", [req.user.id]),
      query("SELECT count(*)::int AS n FROM notifications WHERE user_id=$1 AND read_at IS NULL", [req.user.id]),
    ]);
    res.json({ items: items.rows, unread: unread.rows[0].n });
  }));
  r.post("/notifications/read", wrap(async (req, res) => {
    const b = parse(z.object({ ids: z.array(z.coerce.number().int()).optional() }), req.body);
    if (b.ids?.length) await query("UPDATE notifications SET read_at=now() WHERE user_id=$1 AND id = ANY($2::bigint[]) AND read_at IS NULL", [req.user.id, b.ids]);
    else await query("UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL", [req.user.id]);
    res.json({ ok: true });
  }));

  // ----- audit log -----
  r.get("/audit", need("audit:read"), wrap(async (req, res) => {
    const p = page(req, 200, 50), w = where();
    if (req.query.entity) w.add("a.entity = ?", String(req.query.entity));
    if (req.query.user) w.add("a.user_id = ?", parse(z_.uuid, req.query.user));
    if (req.query.from) w.add("a.created_at >= ?", dayStart(req.query.from));
    if (req.query.to) w.add("a.created_at < ?", dayEnd(req.query.to));
    const [rows, total] = await Promise.all([
      query(`SELECT a.id,a.action,a.entity,a.entity_id,a.meta,a.created_at,u.name AS user_name FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id${w.sql()} ORDER BY a.created_at DESC, a.id DESC LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals),
      query(`SELECT count(*)::int AS n FROM audit_logs a${w.sql()}`, w.vals),
    ]);
    res.json({ items: rows.rows, total: total.rows[0].n, page: p.page, limit: p.limit });
  }));

  // ----- uploads -----
  r.post("/uploads", (req, res, next) => (can(req, "project:update") || can(req, "plot:update") || can(req, "booking:create") || can(req, "settings:manage") || can(req, "tour:manage") || can(req, "unit:update") ? next() : next(new HttpError(403, "You do not have access to this"))),
    upload.single("file"), wrap(async (req, res) => {
      if (!req.file) throw bad("Choose a file to upload");
      await audit({ query }, req, "upload", "file", req.file.filename, { size: req.file.size, type: req.file.mimetype });
      res.status(201).json({ url: "/uploads/" + req.file.filename, name: req.file.originalname.slice(0, 120), size: req.file.size });
    }));

  api.use(r);
}
export { roleIs };
