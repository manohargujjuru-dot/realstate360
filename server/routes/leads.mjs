// Leads, enquiries, calls, follow-ups and site visits.
import express from "express";
import { z } from "zod";
import { query, tx } from "../db.mjs";
import { ROLES, leadScope } from "../rbac.mjs";
import {
  HttpError, activity, audit, bad, conflict, can, managersOf, need, normEmail, normPhone, notFound, notify, page, parse, sendCsv, where, wrap, z_, dayStart, dayEnd } from "../lib.mjs";

export const LEAD_SELECT = `
  SELECT l.id, l.name, l.phone, l.email, l.source, l.project_id, pr.name AS project, l.stage_id, s.name AS stage, s.color AS stage_color,
         s.is_won, s.is_lost, l.assigned_to, u.name AS assignee, l.budget_min::float8 AS budget_min, l.budget_max::float8 AS budget_max,
         l.interested_block, l.interested_plot, l.preferred_location, l.property_type, l.bhk, l.interest_level, l.priority, l.score,
         l.notes, l.tags, l.next_follow_up, l.lost_reason, l.partner_id, l.created_at, l.updated_at, l.closed_at
  FROM leads l JOIN pipeline_stages s ON s.id=l.stage_id LEFT JOIN users u ON u.id=l.assigned_to LEFT JOIN projects pr ON pr.id=l.project_id`;

export function scoreOf(l) {
  let s = 10;
  s += { high: 25, medium: 10, low: 0 }[l.priority || "medium"] ?? 10;
  s += { hot: 20, warm: 8, cold: 0 }[l.interest_level || "warm"] ?? 8;
  s += { referral: 15, "walk-in": 15, website: 10, phone: 8, social: 6, partner: 12 }[l.source] || 4;
  if (Number(l.budget_min) > 0 || Number(l.budget_max) > 0) s += 12;
  if (l.phone) s += 5;
  if (l.email) s += 3;
  if (l.interested_plot || l.interested_block || l.project_id) s += 8;
  return Math.min(100, s);
}
export async function pickAssignee(db, req) {
  // Least-loaded active agent in the actor's branch when possible, else anywhere.
  const branch = req?.user?.branch_id ?? null;
  const { rows } = await db.query(
    `SELECT u.id FROM users u LEFT JOIN leads l ON l.assigned_to=u.id AND l.closed_at IS NULL
     WHERE u.active AND u.role IN ('SALES_AGENT','SALES_MANAGER')
     GROUP BY u.id ORDER BY (CASE WHEN $1::int IS NOT NULL AND u.branch_id = $1::int THEN 0 ELSE 1 END), count(l.id), u.created_at LIMIT 1`,
    [branch],
  );
  return rows[0]?.id ?? null;
}
// Returns an existing lead that clashes on phone or email (null if none).
export async function findDuplicate(db, phone, email, exceptId) {
  const p = normPhone(phone), e = normEmail(email);
  if (!p && !e) return null;
  const { rows } = await db.query(
    `SELECT l.id, l.name, l.assigned_to FROM leads l WHERE ($1::text IS NOT NULL AND l.phone_norm=$1) OR ($2::text IS NOT NULL AND l.email_norm=$2)
     ${exceptId ? "AND l.id <> '" + exceptId + "'" : ""} LIMIT 1`,
    [p, e],
  );
  return rows[0] || null;
}
async function leadOr404(req, id, db = { query }) {
  const vals = [id];
  const scope = leadScope(req.user, vals);
  const { rows } = await db.query(`SELECT l.* FROM leads l WHERE l.id=$1${scope ? " AND " + scope : ""}`, vals);
  if (!rows[0]) throw notFound("Lead not found");
  return rows[0];
}
export { leadOr404 };

const leadFields = {
  name: z_.person, phone: z_.phone, email: z_.email, source: z_.str(40), stage_id: z.coerce.number().int().positive().optional(),
  assigned_to: z_.idO, budget_min: z_.num, budget_max: z_.num, interested_block: z_.str(4), interested_plot: z_.str(10),
  preferred_location: z_.str(120), property_type: z_.str(40), bhk: z_.bhk, interest_level: z.enum(["cold", "warm", "hot"]).optional(),
  project_id: z_.idO, priority: z_.prio.optional(), notes: z_.str(4000), tags: z_.list().optional(), next_follow_up: z_.dateN,
};
const budgetRange = [(v) => v.budget_min == null || v.budget_max == null || v.budget_min <= v.budget_max, { message: "Maximum budget must be at least the minimum budget", path: ["budget_max"] }];
const patchSchema = z.object({
  ...leadFields, name: leadFields.name.optional(), phone: z_.phoneN, email: z_.emailN, assigned_to: z_.idN, project_id: z_.idN,
  budget_min: z_.numN, budget_max: z_.numN, interested_block: z_.strN(4), interested_plot: z_.strN(10), preferred_location: z_.strN(120),
  property_type: z_.strN(40), bhk: z_.bhkN, notes: z_.strN(4000),
}).strict().refine(...budgetRange);

export function leadsRoutes(api) {
  const r = express.Router();
  const SORTS = { created_at: "l.created_at", name: "l.name", score: "l.score", next_follow_up: "l.next_follow_up", updated_at: "l.updated_at" };

  function filters(req) {
    const q = req.query, w = where();
    const sc = leadScope(req.user, w.vals);
    if (sc) w.raw(sc);
    if (q.assigned === "unassigned") w.raw("l.assigned_to IS NULL");
    else if (q.assigned) w.add("l.assigned_to = ?", parse(z_.uuid, q.assigned));
    if (q.search) w.add("(l.name ILIKE ? OR l.phone ILIKE ? OR l.email ILIKE ?)", "%" + String(q.search).slice(0, 80) + "%");
    if (q.stage) w.add("l.stage_id = ?", Number(q.stage));
    if (q.source) w.add("l.source = ?", String(q.source));
    if (q.priority) w.add("l.priority = ?", String(q.priority));
    if (q.interest) w.add("l.interest_level = ?", String(q.interest));
    if (q.project) w.add("l.project_id = ?", parse(z_.uuid, q.project));
    if (q.status === "open") w.raw("l.closed_at IS NULL");
    if (q.status === "won") w.raw("s.is_won");
    if (q.status === "lost") w.raw("s.is_lost");
    if (q.from) w.add("l.created_at >= ?", dayStart(q.from));
    if (q.to) w.add("l.created_at < ?", dayEnd(q.to));
    if (q.followup === "overdue") w.raw("l.next_follow_up < now() AND l.closed_at IS NULL");
    return w;
  }

  r.get("/leads", need("lead:read"), wrap(async (req, res) => {
    const w = filters(req), p = page(req);
    const col = SORTS[req.query.sort] || "l.created_at", dir = req.query.dir === "asc" ? "ASC" : "DESC";
    const [rows, total] = await Promise.all([
      query(`${LEAD_SELECT}${w.sql()} ORDER BY ${col} ${dir} NULLS LAST, l.id LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals),
      query(`SELECT count(*)::int AS n FROM leads l JOIN pipeline_stages s ON s.id=l.stage_id${w.sql()}`, w.vals),
    ]);
    res.json({ items: rows.rows, total: total.rows[0].n, page: p.page, limit: p.limit });
  }));

  r.get("/leads/export.csv", need("lead:export"), wrap(async (req, res) => {
    const w = filters(req);
    const { rows } = await query(`${LEAD_SELECT}${w.sql()} ORDER BY l.created_at DESC LIMIT 20000`, w.vals);
    await audit({ query }, req, "export", "lead", null, { rows: rows.length });
    sendCsv(res, "avara-leads.csv", ["name", "phone", "email", "source", "project", "stage", "assignee", "interest_level", "priority", "score", "budget_min", "budget_max", "preferred_location", "property_type", "bhk", "interested_block", "interested_plot", "next_follow_up", "created_at", "notes"], rows);
  }));

  r.post("/leads/import", need("lead:import"), wrap(async (req, res) => {
    const { rows } = parse(z.object({ rows: z.array(z.record(z.string(), z.any())).min(1).max(1000) }), req.body);
    const out = await tx(async (db) => {
      const stage = (await db.query("SELECT id FROM pipeline_stages ORDER BY position LIMIT 1")).rows[0].id;
      let created = 0, skipped = 0;
      const errors = [];
      for (const [i, row] of rows.entries()) {
        const p = z.object({ name: leadFields.name, phone: leadFields.phone, email: leadFields.email, source: leadFields.source, notes: leadFields.notes, interested_block: leadFields.interested_block, interested_plot: leadFields.interested_plot })
          .safeParse({ ...row, source: row.source || "import" });
        if (!p.success || (!p.data.phone && !p.data.email)) {
          errors.push(`row ${i + 2}: ${p.success ? "phone or email required" : p.error.issues[0].message}`);
          continue;
        }
        const d = p.data;
        if (await findDuplicate(db, d.phone, d.email)) { skipped++; continue; }
        const assignee = await pickAssignee(db, req);
        const ins = await db.query(
          `INSERT INTO leads(name,phone,email,phone_norm,email_norm,source,stage_id,assigned_to,interested_block,interested_plot,notes,score,created_by)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
          [d.name, d.phone ?? null, d.email ?? null, normPhone(d.phone), normEmail(d.email), d.source ?? "import", stage, assignee, d.interested_block ?? null, d.interested_plot ?? null, d.notes ?? null, scoreOf({ ...d, priority: "medium" }), req.user.id],
        );
        await activity(db, ins.rows[0].id, req.user.id, "system", "Imported from file");
        created++;
      }
      await audit(db, req, "import", "lead", null, { created, skipped, failed: errors.length });
      return { created, skipped, errors: errors.slice(0, 20), failed: errors.length };
    });
    res.json(out);
  }));

  r.post("/leads", need("lead:create"), wrap(async (req, res) => {
    const b = parse(z.object(leadFields).refine((v) => v.phone || v.email, { message: "phone or email is required" }).refine(...budgetRange), req.body);
    const id = await tx(async (db) => {
      const dup = await findDuplicate(db, b.phone, b.email);
      if (dup) {
        let seen = req.user.role === ROLES.SUPER_ADMIN || dup.assigned_to === req.user.id;
        if (!seen && req.user.role === ROLES.SALES_MANAGER) seen = !!(await leadOr404(req, dup.id, db).catch(() => null));
        throw conflict(seen ? `Duplicate lead: "${dup.name}" already has this phone or email` : "A lead with this phone number or email already exists");
      }
      const stage = b.stage_id || (await db.query("SELECT id FROM pipeline_stages ORDER BY position LIMIT 1")).rows[0].id;
      let assignee = req.user.role === ROLES.SALES_AGENT ? req.user.id : b.assigned_to || (await pickAssignee(db, req));
      if (b.assigned_to && !can(req, "lead:assign") && b.assigned_to !== req.user.id) assignee = req.user.id;
      const { rows } = await db.query(
        `INSERT INTO leads(name,phone,email,phone_norm,email_norm,source,stage_id,assigned_to,budget_min,budget_max,interested_block,interested_plot,
          preferred_location,property_type,bhk,interest_level,project_id,priority,notes,tags,next_follow_up,score,created_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) RETURNING id`,
        [b.name, b.phone ?? null, b.email ?? null, normPhone(b.phone), normEmail(b.email), b.source || "manual", stage, assignee, b.budget_min ?? null, b.budget_max ?? null,
          b.interested_block ?? null, b.interested_plot ?? null, b.preferred_location ?? null, b.property_type ?? null, b.bhk ?? null, b.interest_level || "warm",
          b.project_id ?? null, b.priority || "medium", b.notes ?? null, b.tags || [], b.next_follow_up ?? null, scoreOf({ ...b, source: b.source || "manual" }), req.user.id],
      );
      await activity(db, rows[0].id, req.user.id, "system", "Lead created");
      await audit(db, req, "create", "lead", rows[0].id, { source: b.source || "manual" });
      if (assignee && assignee !== req.user.id) await notify(db, [assignee], "lead_assigned", "New lead assigned: " + b.name, null, "/crm/leads/" + rows[0].id);
      await notify(db, await managersOf(db, assignee || req.user.id), "new_lead", "New lead: " + b.name, b.source || "manual", "/crm/leads/" + rows[0].id);
      return rows[0].id;
    });
    res.status(201).json((await query(`${LEAD_SELECT} WHERE l.id=$1`, [id])).rows[0]);
  }));

  r.get("/leads/:id", need("lead:read"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    await leadOr404(req, id);
    const [lead, acts, tasks, visits, bookings, calls, deals] = await Promise.all([
      query(`${LEAD_SELECT} WHERE l.id=$1`, [id]),
      query(`SELECT a.id,a.type,a.body,a.meta,a.created_at,u.name AS user_name FROM activities a LEFT JOIN users u ON u.id=a.user_id WHERE a.lead_id=$1 ORDER BY a.created_at DESC, a.id DESC LIMIT 300`, [id]),
      query(`SELECT t.id,t.title,t.due_at,t.priority,t.done_at,t.completion_notes,u.name AS assignee FROM tasks t LEFT JOIN users u ON u.id=t.assigned_to WHERE t.lead_id=$1 ORDER BY t.done_at NULLS FIRST, t.due_at`, [id]),
      query(`SELECT v.id,v.plot_id,v.unit_id,v.scheduled_at,v.status,v.notes,v.feedback,v.checkin_at,pl.code AS plot_code,un.unit_no,pr.name AS project FROM site_visits v LEFT JOIN plots pl ON pl.id=v.plot_id LEFT JOIN units un ON un.id=v.unit_id LEFT JOIN projects pr ON pr.id=v.project_id WHERE v.lead_id=$1 ORDER BY v.scheduled_at DESC`, [id]),
      query(`SELECT b.id,COALESCE(pl.code,un.unit_no) AS item,b.total::float8 AS total,b.status,b.created_at,
              COALESCE((SELECT sum(CASE WHEN p.kind='refund' THEN -p.amount ELSE p.amount END) FROM payments p WHERE p.booking_id=b.id),0)::float8 AS paid
             FROM bookings b LEFT JOIN plots pl ON pl.id=b.plot_id LEFT JOIN units un ON un.id=b.unit_id WHERE b.lead_id=$1 ORDER BY b.created_at DESC`, [id]),
      query(`SELECT c.id,c.called_at,c.duration_seconds,c.outcome,c.direction,c.notes,c.callback_required,c.callback_at,u.name AS user_name FROM calls c LEFT JOIN users u ON u.id=c.user_id WHERE c.lead_id=$1 ORDER BY c.called_at DESC LIMIT 100`, [id]),
      query(`SELECT d.id,d.stage,d.offer_amount::float8 AS offer_amount,d.status,COALESCE(pl.code,un.unit_no) AS item FROM deals d LEFT JOIN plots pl ON pl.id=d.plot_id LEFT JOIN units un ON un.id=d.unit_id WHERE d.lead_id=$1 ORDER BY d.created_at DESC`, [id]),
    ]);
    res.json({ ...lead.rows[0], activities: acts.rows, tasks: tasks.rows, visits: visits.rows, bookings: bookings.rows, calls: calls.rows, deals: deals.rows });
  }));

  r.patch("/leads/:id", need("lead:update"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(patchSchema, req.body);
    await tx(async (db) => {
      const cur = await leadOr404(req, id, db);
      if ("assigned_to" in b && b.assigned_to !== cur.assigned_to && !can(req, "lead:assign")) throw new HttpError(403, "Only managers can reassign leads");
      if (("phone" in b || "email" in b)) {
        const dup = await findDuplicate(db, "phone" in b ? b.phone : cur.phone, "email" in b ? b.email : cur.email, id);
        if (dup) throw conflict("Another lead already uses this phone number or email");
      }
      const next = { ...cur, ...b };
      const sets = [], vals = [id];
      for (const [k, v] of Object.entries(b)) {
        if (v === undefined) continue;
        vals.push(v);
        sets.push(`${k}=$${vals.length}`);
      }
      if ("phone" in b) (vals.push(normPhone(b.phone)), sets.push(`phone_norm=$${vals.length}`));
      if ("email" in b) (vals.push(normEmail(b.email)), sets.push(`email_norm=$${vals.length}`));
      vals.push(scoreOf(next));
      sets.push(`score=$${vals.length}`, "updated_at=now()");
      await db.query(`UPDATE leads SET ${sets.join(",")} WHERE id=$1`, vals);
      if (b.assigned_to !== undefined && b.assigned_to !== cur.assigned_to) {
        const n = b.assigned_to ? (await db.query("SELECT name FROM users WHERE id=$1", [b.assigned_to])).rows[0]?.name : "nobody";
        await activity(db, id, req.user.id, "assignment", `Assigned to ${n}`);
        if (b.assigned_to) await notify(db, [b.assigned_to], "lead_assigned", "Lead assigned to you: " + cur.name, null, "/crm/leads/" + id);
      }
      await audit(db, req, "update", "lead", id, { fields: Object.keys(b) });
    });
    res.json((await query(`${LEAD_SELECT} WHERE l.id=$1`, [id])).rows[0]);
  }));

  r.delete("/leads/:id", need("lead:delete"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    await tx(async (db) => {
      await leadOr404(req, id, db);
      const x = await db.query("DELETE FROM leads WHERE id=$1", [id]).catch((e) => {
        if (e.code === "23503") throw conflict("This lead has bookings or deals and cannot be deleted");
        throw e;
      });
      if (!(x.affectedRows ?? x.rowCount)) throw notFound("Lead not found");
      await audit(db, req, "delete", "lead", id);
    });
    res.json({ ok: true });
  }));

  r.post("/leads/:id/stage", need("lead:update"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ stage_id: z.coerce.number().int().positive(), reason: z_.str(300) }), req.body);
    await tx(async (db) => {
      const cur = await leadOr404(req, id, db);
      const st = (await db.query("SELECT * FROM pipeline_stages WHERE id=$1", [b.stage_id])).rows[0];
      if (!st) throw bad("Unknown stage");
      if (st.is_won) throw bad("Booked and Closed won are set automatically by bookings and payments");
      if (st.is_lost && !b.reason) throw bad("Tell us why the lead was lost");
      const from = (await db.query("SELECT name FROM pipeline_stages WHERE id=$1", [cur.stage_id])).rows[0].name;
      await db.query(`UPDATE leads SET stage_id=$2, lost_reason=$3, closed_at=CASE WHEN $4 THEN now() ELSE NULL END, updated_at=now() WHERE id=$1`, [id, st.id, st.is_lost ? b.reason : null, st.is_lost]);
      await activity(db, id, req.user.id, "stage", `${from} → ${st.name}` + (b.reason ? ` (${b.reason})` : ""), { from: cur.stage_id, to: st.id });
      await audit(db, req, "stage", "lead", id, { from, to: st.name });
    });
    res.json((await query(`${LEAD_SELECT} WHERE l.id=$1`, [id])).rows[0]);
  }));

  r.post("/leads/:id/activities", need("lead:update"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ type: z.enum(["note", "call", "whatsapp", "email", "visit"]), body: z.string().trim().min(1).max(4000) }), req.body);
    await leadOr404(req, id);
    await activity({ query }, id, req.user.id, b.type, b.body);
    await query("UPDATE leads SET updated_at=now() WHERE id=$1", [id]);
    res.status(201).json({ ok: true });
  }));

  // ================= enquiries =================
  const enqSelect = `SELECT e.*, p.name AS project, u.name AS assignee, l.name AS lead_name FROM enquiries e LEFT JOIN projects p ON p.id=e.project_id LEFT JOIN users u ON u.id=e.assigned_to LEFT JOIN leads l ON l.id=e.lead_id`;
  r.get("/enquiries", need("enquiry:read"), wrap(async (req, res) => {
    const w = where(), p = page(req);
    if (req.user.role === ROLES.SALES_AGENT) w.add("(e.assigned_to = ? OR e.assigned_to IS NULL)", req.user.id);
    if (req.query.status) w.add("e.status = ?", String(req.query.status));
    if (req.query.search) w.add("(e.name ILIKE ? OR e.phone ILIKE ? OR e.email ILIKE ?)", "%" + String(req.query.search).slice(0, 60) + "%");
    const [rows, total] = await Promise.all([
      query(`${enqSelect}${w.sql()} ORDER BY e.created_at DESC LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals),
      query(`SELECT count(*)::int AS n FROM enquiries e${w.sql()}`, w.vals),
    ]);
    res.json({ items: rows.rows, total: total.rows[0].n, page: p.page, limit: p.limit });
  }));
  r.post("/enquiries", need("enquiry:update"), wrap(async (req, res) => {
    const b = parse(z.object({ name: z_.person, phone: z_.phone, email: z_.email, message: z_.str(1000), source: z_.str(40), project_id: z_.idO }).refine((v) => v.phone || v.email, { message: "phone or email is required" }), req.body);
    const { rows } = await query("INSERT INTO enquiries(name,phone,email,message,source,project_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id", [b.name, b.phone ?? null, b.email ?? null, b.message ?? null, b.source || "manual", b.project_id ?? null]);
    await audit({ query }, req, "create", "enquiry", rows[0].id);
    res.status(201).json({ id: rows[0].id });
  }));
  r.patch("/enquiries/:id", need("enquiry:update"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ assigned_to: z_.idN, status: z.enum(["new", "assigned", "spam", "closed"]).optional() }).strict(), req.body);
    await tx(async (db) => {
      const e = (await db.query("SELECT * FROM enquiries WHERE id=$1", [id])).rows[0];
      if (!e) throw notFound("Enquiry not found");
      if (e.status === "converted") throw bad("This enquiry is already converted");
      const assigned = "assigned_to" in b ? b.assigned_to : e.assigned_to;
      const status = b.status || (assigned && e.status === "new" ? "assigned" : e.status);
      await db.query("UPDATE enquiries SET assigned_to=$2, status=$3 WHERE id=$1", [id, assigned, status]);
      if (b.assigned_to && b.assigned_to !== e.assigned_to) await notify(db, [b.assigned_to], "lead_assigned", "Enquiry assigned: " + e.name, e.message, "/crm/enquiries");
      await audit(db, req, "update", "enquiry", id, b);
    });
    res.json({ ok: true });
  }));
  r.post("/enquiries/:id/convert", need("enquiry:convert"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const out = await tx(async (db) => {
      const e = (await db.query("SELECT * FROM enquiries WHERE id=$1 FOR UPDATE", [id])).rows[0];
      if (!e) throw notFound("Enquiry not found");
      if (e.status === "converted") throw conflict("This enquiry has already been converted");
      let leadId, existing = false;
      const dup = await findDuplicate(db, e.phone, e.email);
      if (dup) {
        // Never create a second lead for the same person: link and log instead.
        leadId = dup.id;
        existing = true;
        await activity(db, leadId, req.user.id, "system", "Enquiry received again: " + (e.message || "no message"));
      } else {
        const stage = (await db.query("SELECT id FROM pipeline_stages ORDER BY position LIMIT 1")).rows[0].id;
        const assignee = req.user.role === ROLES.SALES_AGENT ? req.user.id : e.assigned_to || (await pickAssignee(db, req));
        const ins = await db.query(
          `INSERT INTO leads(name,phone,email,phone_norm,email_norm,source,stage_id,assigned_to,project_id,notes,score,created_by)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
          [e.name, e.phone, e.email, normPhone(e.phone), normEmail(e.email), e.source, stage, assignee, e.project_id, e.message, scoreOf({ source: e.source, phone: e.phone, email: e.email, project_id: e.project_id }), req.user.id],
        );
        leadId = ins.rows[0].id;
        await activity(db, leadId, req.user.id, "system", "Converted from enquiry" + (e.message ? ": " + e.message : ""));
        if (assignee && assignee !== req.user.id) await notify(db, [assignee], "lead_assigned", "New lead assigned: " + e.name, null, "/crm/leads/" + leadId);
      }
      await db.query("UPDATE enquiries SET status='converted', lead_id=$2, converted_by=$3, converted_at=now() WHERE id=$1", [id, leadId, req.user.id]);
      await audit(db, req, "convert", "enquiry", id, { leadId, existing });
      return { lead_id: leadId, existing };
    });
    res.json(out);
  }));

  // ================= calls =================
  r.get("/calls", need("call:read"), wrap(async (req, res) => {
    const w = where(), p = page(req);
    const sc = leadScope(req.user, w.vals);
    if (sc) w.raw(sc);
    if (req.query.lead) w.add("c.lead_id = ?", parse(z_.uuid, req.query.lead));
    if (req.query.user) w.add("c.user_id = ?", parse(z_.uuid, req.query.user));
    if (req.query.outcome) w.add("c.outcome = ?", String(req.query.outcome));
    if (req.query.callback === "1") w.raw("c.callback_required AND (c.callback_at IS NULL OR c.callback_at >= now() - interval '7 days')");
    if (req.query.from) w.add("c.called_at >= ?", dayStart(req.query.from));
    if (req.query.to) w.add("c.called_at < ?", dayEnd(req.query.to));
    const [rows, total] = await Promise.all([
      query(`SELECT c.*, l.name AS lead_name, l.phone AS lead_phone, u.name AS user_name FROM calls c JOIN leads l ON l.id=c.lead_id LEFT JOIN users u ON u.id=c.user_id${w.sql()} ORDER BY c.called_at DESC LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals),
      query(`SELECT count(*)::int AS n FROM calls c JOIN leads l ON l.id=c.lead_id${w.sql()}`, w.vals),
    ]);
    res.json({ items: rows.rows, total: total.rows[0].n, page: p.page, limit: p.limit });
  }));
  const callBody = z.object({
    lead_id: z_.uuid, direction: z.enum(["inbound", "outbound"]).optional(), called_at: z_.date, duration_seconds: z_.int, outcome: z.enum(["connected", "no_answer", "busy", "wrong_number", "voicemail", "callback"]).optional(),
    status: z.enum(["completed", "missed", "scheduled"]).optional(), notes: z_.str(2000), callback_required: z.boolean().optional(), callback_at: z_.date, user_id: z_.idO,
  });
  r.post("/calls", need("call:create"), wrap(async (req, res) => {
    const b = parse(callBody, req.body);
    if ((b.duration_seconds ?? 0) < 0) throw bad("Duration cannot be negative");
    const id = await tx(async (db) => {
      const lead = await leadOr404(req, b.lead_id, db);
      const caller = b.user_id && can(req, "lead:assign") ? b.user_id : req.user.id;
      const { rows } = await db.query(
        `INSERT INTO calls(lead_id,user_id,direction,called_at,duration_seconds,outcome,status,notes,callback_required,callback_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [b.lead_id, caller, b.direction || "outbound", b.called_at || new Date(), b.duration_seconds ?? 0, b.outcome || "connected", b.status || "completed", b.notes ?? null, !!b.callback_required, b.callback_at ?? null],
      );
      await activity(db, b.lead_id, req.user.id, "call", `${(b.direction || "outbound")} call · ${b.outcome || "connected"} · ${Math.round((b.duration_seconds ?? 0) / 60)} min` + (b.notes ? ": " + b.notes : ""));
      if (b.callback_required) {
        await db.query("INSERT INTO tasks(lead_id,assigned_to,title,due_at,priority,created_by) VALUES($1,$2,$3,$4,'high',$5)", [b.lead_id, lead.assigned_to || req.user.id, "Call back " + lead.name, b.callback_at ?? new Date(Date.now() + 86400000), req.user.id]);
        await db.query("UPDATE leads SET next_follow_up=COALESCE($2,now()+interval '1 day') WHERE id=$1", [b.lead_id, b.callback_at ?? null]);
      }
      await db.query("UPDATE leads SET updated_at=now() WHERE id=$1", [b.lead_id]);
      await audit(db, req, "create", "call", rows[0].id, { lead: b.lead_id });
      return rows[0].id;
    });
    res.status(201).json({ id });
  }));
  r.patch("/calls/:id", need("call:update"), wrap(async (req, res) => {
    const id = Number(req.params.id);
    const b = parse(callBody.partial().omit({ lead_id: true }).strict(), req.body);
    const c = (await query("SELECT lead_id FROM calls WHERE id=$1", [id])).rows[0];
    if (!c) throw notFound("Call not found");
    await leadOr404(req, c.lead_id);
    await query(`UPDATE calls SET outcome=COALESCE($2,outcome), status=COALESCE($3,status), notes=COALESCE($4,notes), duration_seconds=COALESCE($5,duration_seconds),
      callback_required=COALESCE($6,callback_required), callback_at=COALESCE($7,callback_at) WHERE id=$1`,
      [id, b.outcome ?? null, b.status ?? null, b.notes ?? null, b.duration_seconds ?? null, b.callback_required ?? null, b.callback_at ?? null]);
    await audit({ query }, req, "update", "call", id);
    res.json({ ok: true });
  }));

  // ================= follow-ups (tasks) =================
  function taskScope(req, w) {
    const u = req.user;
    if (u.role === ROLES.SUPER_ADMIN) return;
    if (u.role === ROLES.SALES_AGENT) return w.add("t.assigned_to = ?", u.id);
    w.vals.push(u.id, u.team_id ?? null, u.branch_id ?? null);
    const n = w.vals.length;
    w.raw(`(t.assigned_to = $${n - 2} OR t.assigned_to IN (SELECT id FROM users WHERE ($${n - 1}::int IS NOT NULL AND team_id=$${n - 1}::int) OR ($${n}::int IS NOT NULL AND branch_id=$${n}::int)))`);
  }
  const BUCKET = `CASE WHEN t.done_at IS NOT NULL THEN 'completed' WHEN t.due_at IS NULL THEN 'pending' WHEN t.due_at < now() THEN 'overdue' WHEN t.due_at::date = current_date THEN 'today' ELSE 'upcoming' END`;
  r.get("/followups", need("followup:read"), wrap(async (req, res) => {
    const w = where(), p = page(req, 300, 50);
    taskScope(req, w);
    if (req.query.mine === "1") w.add("t.assigned_to = ?", req.user.id);
    if (req.query.assigned) w.add("t.assigned_to = ?", parse(z_.uuid, req.query.assigned));
    if (req.query.lead) w.add("t.lead_id = ?", parse(z_.uuid, req.query.lead));
    // Tab counts use the same scope/filters but NOT the selected tab, so every
    // tab shows its real number (previously only the open tab had a count).
    const baseSql = w.sql(), baseVals = [...w.vals];
    const b = String(req.query.bucket || "");
    if (b === "pending") w.raw("t.done_at IS NULL");
    else if (b) w.raw(`(${BUCKET}) = '${["today", "overdue", "upcoming", "completed"].includes(b) ? b : "pending"}'`);
    const [rows, total] = await Promise.all([
      query(`SELECT t.id,t.title,t.due_at,t.priority,t.done_at,t.completion_notes,t.lead_id,l.name AS lead_name,l.phone AS lead_phone,u.name AS assignee,t.assigned_to,(${BUCKET}) AS bucket
             FROM tasks t LEFT JOIN leads l ON l.id=t.lead_id LEFT JOIN users u ON u.id=t.assigned_to${w.sql()}
             ORDER BY t.done_at NULLS FIRST, t.due_at NULLS LAST LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals),
      query(`SELECT count(*)::int AS n FROM tasks t${w.sql()}`, w.vals),
    ]);
    const grouped = (await query(`SELECT (${BUCKET}) AS bucket, count(*)::int AS n FROM tasks t${baseSql} GROUP BY 1`, baseVals)).rows;
    const counts = { today: 0, overdue: 0, upcoming: 0, completed: 0, ...Object.fromEntries(grouped.map((c) => [c.bucket, c.n])) };
    // "All pending" = everything not completed (today + overdue + upcoming + undated).
    counts.pending = grouped.filter((c) => c.bucket !== "completed").reduce((n, c) => n + c.n, 0);
    res.json({ items: rows.rows, total: total.rows[0].n, counts, page: p.page, limit: p.limit });
  }));
  r.post("/followups", need("followup:create"), wrap(async (req, res) => {
    const b = parse(z.object({ title: z_.req(200, 2), lead_id: z_.idO, due_at: z_.dateN, priority: z_.prio.optional(), assigned_to: z_.idO }), req.body);
    const out = await tx(async (db) => {
      let lead = null;
      if (b.lead_id) lead = await leadOr404(req, b.lead_id, db);
      const assignee = req.user.role === ROLES.SALES_AGENT ? req.user.id : b.assigned_to || lead?.assigned_to || req.user.id;
      const { rows } = await db.query("INSERT INTO tasks(lead_id,assigned_to,title,due_at,priority,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id", [b.lead_id ?? null, assignee, b.title, b.due_at ?? null, b.priority || "medium", req.user.id]);
      if (b.lead_id) {
        await activity(db, b.lead_id, req.user.id, "system", "Follow-up added: " + b.title);
        if (b.due_at) await db.query("UPDATE leads SET next_follow_up=LEAST(COALESCE(next_follow_up,$2),$2) WHERE id=$1", [b.lead_id, b.due_at]);
      }
      if (assignee !== req.user.id) await notify(db, [assignee], "followup_due", "Follow-up assigned: " + b.title, b.due_at ? b.due_at.toISOString() : null, "/crm/followups");
      await audit(db, req, "create", "followup", rows[0].id);
      return { id: rows[0].id, assigned_to: assignee };
    });
    res.status(201).json(out);
  }));
  r.patch("/followups/:id", need("followup:update"), wrap(async (req, res) => {
    const id = Number(req.params.id);
    const b = parse(z.object({ done: z.boolean().optional(), title: z_.str(200), due_at: z_.dateN, priority: z_.prio.optional(), completion_notes: z_.str(1000), assigned_to: z_.idO }), req.body);
    await tx(async (db) => {
      const t = (await db.query("SELECT * FROM tasks WHERE id=$1", [id])).rows[0];
      if (!t) throw notFound("Follow-up not found");
      if (req.user.role === ROLES.SALES_AGENT && t.assigned_to !== req.user.id) throw notFound("Follow-up not found");
      if (b.assigned_to && !can(req, "lead:assign")) throw new HttpError(403, "Only managers can reassign follow-ups");
      await db.query(`UPDATE tasks SET title=COALESCE($2,title), due_at=CASE WHEN $3 THEN $4 ELSE due_at END, priority=COALESCE($5,priority),
        done_at=CASE WHEN $6::boolean IS NULL THEN done_at WHEN $6 THEN now() ELSE NULL END, completion_notes=COALESCE($7,completion_notes), assigned_to=COALESCE($8,assigned_to) WHERE id=$1`,
        [id, b.title ?? null, "due_at" in b, b.due_at ?? null, b.priority ?? null, b.done ?? null, b.completion_notes ?? null, b.assigned_to ?? null]);
      if (b.done && t.lead_id) await activity(db, t.lead_id, req.user.id, "system", "Follow-up completed: " + t.title + (b.completion_notes ? " — " + b.completion_notes : ""));
      await audit(db, req, b.done ? "complete" : "update", "followup", id);
    });
    res.json({ ok: true });
  }));
  r.delete("/followups/:id", need("followup:update"), wrap(async (req, res) => {
    const id = Number(req.params.id);
    const t = (await query("SELECT assigned_to FROM tasks WHERE id=$1", [id])).rows[0];
    if (!t || (req.user.role === ROLES.SALES_AGENT && t.assigned_to !== req.user.id)) throw notFound("Follow-up not found");
    await query("DELETE FROM tasks WHERE id=$1", [id]);
    await audit({ query }, req, "delete", "followup", id);
    res.json({ ok: true });
  }));

  // ================= site visits =================
  const visitSelect = `SELECT v.id,v.lead_id,l.name AS lead_name,l.phone,v.project_id,pr.name AS project,v.plot_id,pl.code AS plot_code,v.unit_id,un.unit_no,v.scheduled_at,v.duration_minutes,v.status,v.notes,v.feedback,v.checkin_at,v.checkin_lat::float8 AS checkin_lat,v.checkin_lng::float8 AS checkin_lng,v.assigned_to,u.name AS agent
    FROM site_visits v JOIN leads l ON l.id=v.lead_id LEFT JOIN projects pr ON pr.id=v.project_id LEFT JOIN plots pl ON pl.id=v.plot_id LEFT JOIN units un ON un.id=v.unit_id LEFT JOIN users u ON u.id=v.assigned_to`;
  r.get("/visits", need("visit:read"), wrap(async (req, res) => {
    const w = where(), p = page(req, 300, 100);
    const sc = leadScope(req.user, w.vals);
    if (sc) w.raw(sc);
    if (req.query.upcoming === "1") w.raw("v.scheduled_at >= now() - interval '1 day'");
    if (req.query.today === "1") w.raw("v.scheduled_at::date = current_date");
    if (req.query.status) w.add("v.status = ?", String(req.query.status));
    if (req.query.lead) w.add("v.lead_id = ?", parse(z_.uuid, req.query.lead));
    if (req.query.project) w.add("v.project_id = ?", parse(z_.uuid, req.query.project));
    const { rows } = await query(`${visitSelect}${w.sql()} ORDER BY v.scheduled_at DESC LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals);
    res.json(rows);
  }));
  r.post("/visits", need("visit:create"), wrap(async (req, res) => {
    const b = parse(z.object({
      lead_id: z_.uuid, scheduled_at: z.coerce.date(), duration_minutes: z.coerce.number().int().min(15).max(480).optional(),
      project_id: z_.idO, plot_id: z_.idO, unit_id: z_.idO, notes: z_.str(500), assigned_to: z_.idO,
    }).refine((v) => !(v.plot_id && v.unit_id), { message: "choose a plot or a unit, not both" }), req.body);
    if (b.scheduled_at < new Date(Date.now() - 5 * 60_000)) throw bad("Choose a time in the future");
    const id = await tx(async (db) => {
      const lead = await leadOr404(req, b.lead_id, db);
      let projectId = b.project_id ?? null;
      const key = b.plot_id || b.unit_id;
      if (b.plot_id) {
        const pl = (await db.query("SELECT project_id FROM plots WHERE id=$1", [b.plot_id])).rows[0];
        if (!pl) throw notFound("Plot not found");
        projectId = pl.project_id;
      }
      if (b.unit_id) {
        const un = (await db.query("SELECT project_id FROM units WHERE id=$1", [b.unit_id])).rows[0];
        if (!un) throw notFound("Unit not found");
        projectId = un.project_id;
      }
      const dur = b.duration_minutes || 60;
      if (key) {
        // Serialise bookings of the same property, then look for any overlap.
        await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["visit:" + key]);
        const clash = (await db.query(
          `SELECT v.id FROM site_visits v WHERE v.status='scheduled' AND (v.plot_id=$1 OR v.unit_id=$1)
             AND v.scheduled_at < $3::timestamptz + make_interval(mins => $4) AND v.scheduled_at + make_interval(mins => v.duration_minutes) > $2::timestamptz LIMIT 1`,
          [key, b.scheduled_at, b.scheduled_at, dur])).rows[0];
        if (clash) throw conflict("Another visit is already scheduled for this property at that time");
      }
      const agent = b.assigned_to && can(req, "lead:assign") ? b.assigned_to : lead.assigned_to || req.user.id;
      const { rows } = await db.query(
        `INSERT INTO site_visits(lead_id,project_id,plot_id,unit_id,scheduled_at,duration_minutes,notes,assigned_to) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [b.lead_id, projectId, b.plot_id ?? null, b.unit_id ?? null, b.scheduled_at, dur, b.notes ?? null, agent]);
      await activity(db, b.lead_id, req.user.id, "visit", `Site visit scheduled for ${b.scheduled_at.toISOString()}`);
      const target = (await db.query("SELECT id, position FROM pipeline_stages WHERE name='Site visit'")).rows[0];
      const cur = (await db.query("SELECT position FROM pipeline_stages WHERE id=$1", [lead.stage_id])).rows[0];
      if (target && cur.position < target.position && !lead.closed_at) await db.query("UPDATE leads SET stage_id=$2, updated_at=now() WHERE id=$1", [b.lead_id, target.id]);
      await notify(db, [agent], "site_visit", "Site visit scheduled: " + lead.name, b.scheduled_at.toISOString(), "/crm/visits");
      await audit(db, req, "create", "site_visit", rows[0].id, { lead: b.lead_id });
      return rows[0].id;
    });
    res.status(201).json({ id });
  }));
  r.patch("/visits/:id", need("visit:update"), wrap(async (req, res) => {
    const id = Number(req.params.id);
    const b = parse(z.object({ status: z.enum(["scheduled", "completed", "cancelled", "no_show"]).optional(), scheduled_at: z.coerce.date().optional(), feedback: z_.strN(1000), notes: z_.strN(500) }).strict(), req.body);
    await tx(async (db) => {
      const v = (await db.query("SELECT * FROM site_visits WHERE id=$1", [id])).rows[0];
      if (!v) throw notFound("Visit not found");
      await leadOr404(req, v.lead_id, db);
      const key = v.plot_id || v.unit_id;
      if (b.scheduled_at && key) {
        await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["visit:" + key]);
        const clash = (await db.query(
          `SELECT id FROM site_visits WHERE status='scheduled' AND id<>$1 AND (plot_id=$2 OR unit_id=$2)
             AND scheduled_at < $3::timestamptz + make_interval(mins => $4) AND scheduled_at + make_interval(mins => duration_minutes) > $3::timestamptz LIMIT 1`,
          [id, key, b.scheduled_at, v.duration_minutes])).rows[0];
        if (clash) throw conflict("Another visit is already scheduled for this property at that time");
      }
      await db.query(`UPDATE site_visits SET status=COALESCE($2,status), scheduled_at=COALESCE($3,scheduled_at), feedback=CASE WHEN $4 THEN $5 ELSE feedback END, notes=CASE WHEN $6 THEN $7 ELSE notes END WHERE id=$1`,
        [id, b.status ?? null, b.scheduled_at ?? null, "feedback" in b, b.feedback ?? null, "notes" in b, b.notes ?? null]);
      if (b.status) {
        await activity(db, v.lead_id, req.user.id, "visit", `Site visit ${b.status.replace("_", " ")}` + (b.feedback ? ": " + b.feedback : ""));
        if (b.status === "completed") {
          const q = (await db.query("SELECT id,position FROM pipeline_stages WHERE name='Qualified'")).rows[0];
          const cur = (await db.query("SELECT s.position FROM leads l JOIN pipeline_stages s ON s.id=l.stage_id WHERE l.id=$1", [v.lead_id])).rows[0];
          const sv = (await db.query("SELECT position FROM pipeline_stages WHERE name='Site visit'")).rows[0];
          if (q && sv && cur.position <= sv.position) await db.query("UPDATE leads SET stage_id=(SELECT id FROM pipeline_stages WHERE name='Negotiation'), updated_at=now() WHERE id=$1 AND closed_at IS NULL", [v.lead_id]);
        }
      }
      await audit(db, req, "update", "site_visit", id, b);
    });
    res.json({ ok: true });
  }));
  r.post("/visits/:id/checkin", need("visit:update"), wrap(async (req, res) => {
    const id = Number(req.params.id);
    const b = parse(z.object({ lat: z.coerce.number().min(-90).max(90).optional(), lng: z.coerce.number().min(-180).max(180).optional() }), req.body);
    if ((b.lat == null) !== (b.lng == null)) throw bad("Send both latitude and longitude, or neither");
    const v = (await query("SELECT * FROM site_visits WHERE id=$1", [id])).rows[0];
    if (!v) throw notFound("Visit not found");
    await leadOr404(req, v.lead_id);
    if (v.status !== "scheduled") throw bad("Only scheduled visits can be checked in");
    if (v.checkin_at) throw conflict("Already checked in");
    await query("UPDATE site_visits SET checkin_at=now(), checkin_lat=$2, checkin_lng=$3 WHERE id=$1", [id, b.lat ?? null, b.lng ?? null]);
    await activity({ query }, v.lead_id, req.user.id, "visit", "Checked in at the site" + (b.lat != null ? ` (${b.lat.toFixed(5)}, ${b.lng.toFixed(5)})` : ""));
    await audit({ query }, req, "checkin", "site_visit", id, { gps: b.lat != null });
    res.json({ ok: true });
  }));

  api.use(r);
}
