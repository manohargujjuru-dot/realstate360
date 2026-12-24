// Shared helpers for the CRM API.
import { z } from "zod";
import { query } from "./db.mjs";
import { has, permissionsFor } from "./rbac.mjs";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const bad = (m) => new HttpError(400, m);
export const forbidden = (m = "You do not have access to this") => new HttpError(403, m);
export const notFound = (m = "Not found") => new HttpError(404, m);
export const conflict = (m) => new HttpError(409, m);
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Date filters from the query string: bad input is a 400, never a database error.
export const dayStart = (v) => {
  const d = new Date(String(v));
  if (Number.isNaN(+d) || d.getFullYear() < 2000 || d.getFullYear() > 2100) throw new HttpError(400, "Invalid date");
  return d;
};
export const dayEnd = (v) => new Date(+dayStart(v) + 86400000);
export const parse = (schema, data) => {
  const r = schema.safeParse(data);
  if (!r.success)
    throw new HttpError(400, r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "));
  return r.data;
};

// ---- zod building blocks ----
const empty = (v) => (v === "" || v === undefined ? undefined : v);
const nul = (v) => (v === "" ? null : v);
const tenDigitPhone = z.string().trim().transform((v, ctx) => {
  const m = v.replace(/[\s\-()]/g, "").match(/^(?:\+91)?(\d{10})$/);
  if (!m) {
    ctx.addIssue({ code: "custom", message: "Phone number must be exactly 10 digits" });
    return z.NEVER;
  }
  // Indian mobile numbers start with 6, 7, 8 or 9.
  if (!/^[6-9]/.test(m[1])) {
    ctx.addIssue({ code: "custom", message: "Enter a valid Indian mobile number (starts with 6, 7, 8 or 9)" });
    return z.NEVER;
  }
  return m[1];
});
// Passwords: at least 10 characters with a letter and a digit.
export const strongPassword = z.string().min(10, "Password must be at least 10 characters").max(200)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Password must contain a letter and a digit");
const sane = (d) => d.getFullYear() >= 2000 && d.getFullYear() <= 2100;
// People's names: letters (any language), spaces and . ' - only; no digits.
const personName = z.string().trim().min(2, "Name must be at least 2 letters").max(120)
  .regex(/^\p{L}[\p{L}\s.'’-]*$/u, "Name can contain letters only (no numbers)");
export const z_ = {
  person: personName,
  uuid: z.string().uuid(),
  str: (n = 200) => z.preprocess(empty, z.string().trim().max(n).optional()),
  strN: (n = 200) => z.preprocess(nul, z.string().trim().max(n).nullable().optional()),
  req: (n = 200, min = 1) => z.string().trim().min(min).max(n),
  num: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.number().nonnegative("Must be zero or more").max(1e12, "Value is too large").optional()),
  numN: z.preprocess(nul, z.coerce.number().nonnegative("Must be zero or more").max(1e12, "Value is too large").nullable().optional()),
  bhk: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.number().int().min(1, "BHK must be 1 to 10").max(10, "BHK must be 1 to 10").optional()),
  bhkN: z.preprocess(nul, z.coerce.number().int().min(1, "BHK must be 1 to 10").max(10, "BHK must be 1 to 10").nullable().optional()),
  int: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.number().int().optional()),
  intN: z.preprocess(nul, z.coerce.number().int().nullable().optional()),
  idN: z.preprocess(nul, z.string().uuid().nullable().optional()),
  idO: z.preprocess(empty, z.string().uuid().optional()),
  date: z.preprocess(empty, z.coerce.date().refine(sane, "Enter a valid date").optional()),
  dateN: z.preprocess(nul, z.coerce.date().refine(sane, "Enter a valid date").nullable().optional()),
  // Mobile numbers: exactly 10 digits (an optional +91 is accepted and dropped).
  phone: z.preprocess(empty, tenDigitPhone.optional()),
  phoneN: z.preprocess(nul, tenDigitPhone.nullable().optional()),
  email: z.preprocess(empty, z.string().trim().toLowerCase().email().max(200).optional()),
  emailN: z.preprocess(nul, z.string().trim().toLowerCase().email().max(200).nullable().optional()),
  prio: z.enum(["low", "medium", "high"]),
  list: (n = 40) => z.array(z.string().trim().min(1).max(n)).max(60),
};
export const normPhone = (p) => {
  const d = String(p || "").replace(/\D/g, "");
  return d.length >= 7 ? d.slice(-10) : null;
};
export const normEmail = (e) => (e ? String(e).trim().toLowerCase() : null);

// ---- audit + notifications + activity ----
export const audit = (db, req, action, entity, entityId, meta = {}) =>
  db.query("INSERT INTO audit_logs(user_id,action,entity,entity_id,meta,ip) VALUES($1,$2,$3,$4,$5,$6)", [
    req?.user?.id ?? null, action, entity, entityId == null ? null : String(entityId), JSON.stringify(meta), req?.ip ?? null,
  ]);
export const activity = (db, leadId, userId, type, body, meta = {}) =>
  db.query("INSERT INTO activities(lead_id,user_id,type,body,meta) VALUES($1,$2,$3,$4,$5)", [leadId, userId ?? null, type, body ?? null, JSON.stringify(meta)]);

// Creates in-app notifications for each user who has not switched the type off.
export async function notify(db, userIds, type, title, body, link) {
  const ids = [...new Set(userIds.filter(Boolean))];
  for (const id of ids) {
    const pref = (await db.query("SELECT in_app FROM notification_prefs WHERE user_id=$1 AND type=$2", [id, type])).rows[0];
    if (pref && !pref.in_app) continue;
    await db.query("INSERT INTO notifications(user_id,type,title,body,link) VALUES($1,$2,$3,$4,$5)", [id, type, title, body ?? null, link ?? null]);
  }
}
export const managersOf = async (db, userId) =>
  (await db.query(
    `SELECT id FROM users WHERE active AND role IN ('SUPER_ADMIN','SALES_MANAGER')
     AND (role='SUPER_ADMIN' OR team_id = (SELECT team_id FROM users WHERE id=$1) OR branch_id = (SELECT branch_id FROM users WHERE id=$1))`,
    [userId],
  )).rows.map((r) => r.id);

// ---- authorisation middleware ----
export const need = (...perms) => (req, _res, next) => {
  if (perms.some((p) => has(req.perms, p))) return next();
  next(forbidden());
};
export const roleIs = (...roles) => (req, _res, next) =>
  roles.includes(req.user.role) ? next() : next(forbidden());
export const can = (req, p) => has(req.perms, p);

export async function loadUser(id) {
  const { rows } = await query(
    "SELECT id,name,email,role,phone,active,branch_id,team_id,manager_id,employee_id,designation FROM users WHERE id=$1", [id]);
  return rows[0];
}
export async function attachPerms(req, user) {
  req.user = user;
  req.perms = await permissionsFor(user.role);
}

// ---- pagination ----
export function page(req, max = 200, def = 25) {
  const p = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(max, Math.max(1, Number(req.query.limit) || def));
  return { page: p, limit, offset: (p - 1) * limit };
}

// ---- query-builder for dynamic WHERE ----
export function where() {
  const parts = [], vals = [];
  return {
    vals,
    add(sql, v) {
      vals.push(v);
      parts.push(sql.replaceAll("?", "$" + vals.length));
    },
    raw: (sql) => sql && parts.push(sql),
    sql: () => (parts.length ? " WHERE " + parts.join(" AND ") : ""),
  };
}
export const csvCell = (v) => {
  let s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // never let spreadsheets run cell text as a formula
  return '"' + s.replace(/"/g, '""') + '"';
};
export const toCsv = (cols, rows) =>
  "\ufeff" + [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\r\n");
export const sendCsv = (res, name, cols, rows) => {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
  res.send(toCsv(cols, rows));
};
