// Dashboard, reports (with CSV export) and time-based reminders.
import express from "express";
import { z } from "zod";
import { query, tx } from "../db.mjs";
import { ROLES, leadScope } from "../rbac.mjs";
import { audit, bad, can, managersOf, need, notFound, notify, parse, sendCsv, where, wrap, z_, dayStart, dayEnd } from "../lib.mjs";
import { setPlotStatus, setUnitStatus } from "./inventory.mjs";

let lastSweep = 0;
// Reminders + hold expiry. Cheap and idempotent; throttled to once a minute.
export async function runReminders(force = false) {
  if (!force && Date.now() - lastSweep < 60_000) return;
  lastSweep = Date.now();
  await tx(async (db) => {
    const due = (await db.query(`SELECT t.id,t.title,t.assigned_to,t.lead_id FROM tasks t WHERE t.done_at IS NULL AND t.reminded_at IS NULL AND t.due_at IS NOT NULL AND t.due_at <= now() + interval '60 minutes' AND t.assigned_to IS NOT NULL LIMIT 200`)).rows;
    for (const t of due) {
      await notify(db, [t.assigned_to], "followup_due", "Follow-up due: " + t.title, null, t.lead_id ? "/crm/leads/" + t.lead_id : "/crm/followups");
      await db.query("UPDATE tasks SET reminded_at=now() WHERE id=$1", [t.id]);
    }
    await db.query(`UPDATE invoices SET status='overdue' WHERE status IN ('pending','partially_paid') AND due_date < current_date`);
    const inv = (await db.query(`SELECT i.id,i.number,i.amount::float8 AS amount,i.due_date,i.status,l.assigned_to FROM invoices i JOIN leads l ON l.id=i.lead_id
      WHERE i.status IN ('pending','partially_paid','overdue') AND i.due_date <= current_date + 3 LIMIT 200`)).rows;
    for (const i of inv) {
      const link = "/crm/payments?invoice=" + i.id;
      const seen = (await db.query("SELECT 1 FROM notifications WHERE link=$1 AND created_at::date=current_date LIMIT 1", [link])).rows[0];
      if (seen) continue;
      await notify(db, [i.assigned_to, ...(await managersOf(db, i.assigned_to || "00000000-0000-0000-0000-000000000000"))], "payment_due", `Invoice ${i.number} ${i.status === "overdue" ? "is overdue" : "is due soon"}`, "₹" + Math.round(i.amount).toLocaleString("en-IN"), link);
    }
    const holds = (await db.query("SELECT id,plot_id,unit_id FROM deals WHERE hold_status='approved' AND hold_until < now() AND status='open'")).rows;
    for (const h of holds) {
      await db.query("UPDATE deals SET hold_status='none', hold_until=NULL WHERE id=$1", [h.id]);
      if (h.plot_id && (await db.query("SELECT 1 FROM plots WHERE id=$1 AND status='hold'", [h.plot_id])).rows[0]) await setPlotStatus(db, null, h.plot_id, "available", "Hold expired");
      if (h.unit_id && (await db.query("SELECT 1 FROM units WHERE id=$1 AND status='hold'", [h.unit_id])).rows[0]) await setUnitStatus(db, h.unit_id, "available");
    }
  }).catch((e) => console.error("[reminders]", e.message));
}

export function reportRoutes(api) {
  const r = express.Router();

  // ================= dashboard =================
  r.get("/dashboard", need("dashboard:read"), wrap(async (req, res) => {
    await runReminders();
    const u = req.user;
    const full = [ROLES.SUPER_ADMIN, ROLES.SALES_MANAGER, ROLES.SALES_AGENT].includes(u.role);
    const out = { role: u.role };
    // Inventory is global; everything about customers is scoped.
    const inv = await query(`SELECT (SELECT count(*)::int FROM projects WHERE status='Active') AS active_projects,
      (SELECT count(*)::int FROM plots WHERE status='available') AS available_plots, (SELECT count(*)::int FROM units WHERE status='available') AS available_units,
      (SELECT count(*)::int FROM plots) AS plots, (SELECT count(*)::int FROM units) AS units`);
    out.inventory = inv.rows[0];
    out.plotStatus = (await query("SELECT status, count(*)::int AS n FROM plots GROUP BY status")).rows;
    out.projectSales = (await query(`SELECT pr.name AS project, count(b.id) FILTER (WHERE b.status<>'cancelled')::int AS bookings, COALESCE(sum(b.total) FILTER (WHERE b.status<>'cancelled'),0)::float8 AS value
      FROM projects pr LEFT JOIN bookings b ON b.project_id=pr.id GROUP BY pr.id ORDER BY value DESC LIMIT 8`)).rows;
    if (!full) return res.json(out);
    const w = where(); const sc = leadScope(u, w.vals); if (sc) w.raw(sc);
    const L = w.sql(), vals = w.vals;
    const andL = L ? L.replace(" WHERE ", " AND ") : "";
    // The signed-in user id is bound as a parameter, never spliced into SQL text.
    const owner = u.role === ROLES.SUPER_ADMIN;
    const mv = owner ? vals : [...vals, u.id], uid = "$" + mv.length;
    const [k, months, bookTrend, perf, recent, followups, visits, money] = await Promise.all([
      query(`SELECT count(*)::int total, count(*) FILTER (WHERE l.created_at > now()-interval '7 days')::int new_leads,
        count(*) FILTER (WHERE l.interest_level='hot' AND l.closed_at IS NULL)::int hot, count(*) FILTER (WHERE s.name='Qualified')::int qualified,
        count(*) FILTER (WHERE s.is_won)::int won, count(*) FILTER (WHERE s.is_lost)::int lost, count(*) FILTER (WHERE l.assigned_to IS NULL AND l.closed_at IS NULL)::int unassigned
        FROM leads l JOIN pipeline_stages s ON s.id=l.stage_id${L}`, vals),
      query(`SELECT to_char(m,'YYYY-MM') AS month, count(l.id)::int AS leads FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
        LEFT JOIN leads l ON date_trunc('month', l.created_at)=m${andL} GROUP BY m ORDER BY m`, vals),
      query(`SELECT to_char(m,'YYYY-MM') AS month, count(b.id)::int AS bookings, COALESCE(sum(b.total),0)::float8 AS value FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
        LEFT JOIN (SELECT bk.* FROM bookings bk JOIN leads l ON l.id=bk.lead_id WHERE bk.status<>'cancelled'${andL}) b ON date_trunc('month', b.created_at)=m GROUP BY m ORDER BY m`, vals),
      u.role === ROLES.SALES_AGENT ? { rows: [] } : query(`SELECT us.id, us.name, count(l.id)::int AS leads, count(l.id) FILTER (WHERE s.is_won)::int AS won,
          COALESCE((SELECT sum(b.total) FROM bookings b JOIN leads l2 ON l2.id=b.lead_id WHERE l2.assigned_to=us.id AND b.status<>'cancelled'),0)::float8 AS value
        FROM users us LEFT JOIN leads l ON l.assigned_to=us.id LEFT JOIN pipeline_stages s ON s.id=l.stage_id WHERE us.active AND us.role IN ('SALES_AGENT','SALES_MANAGER') GROUP BY us.id ORDER BY value DESC, won DESC LIMIT 10`),
      query(`SELECT a.id,a.type,a.body,a.created_at,l.id AS lead_id,l.name AS lead_name,us.name AS user_name FROM activities a JOIN leads l ON l.id=a.lead_id LEFT JOIN users us ON us.id=a.user_id${L} ORDER BY a.created_at DESC LIMIT 10`, vals),
      query(`SELECT t.id,t.title,t.due_at,t.priority,t.lead_id,l.name AS lead_name,(t.due_at < now()) AS overdue FROM tasks t LEFT JOIN leads l ON l.id=t.lead_id WHERE t.done_at IS NULL AND ${u.role === ROLES.SUPER_ADMIN ? "TRUE" : "t.assigned_to=$1"} ORDER BY t.due_at NULLS LAST LIMIT 8`, u.role === ROLES.SUPER_ADMIN ? [] : [u.id]),
      query(`SELECT v.id,v.scheduled_at,v.status,l.id AS lead_id,l.name AS lead_name,COALESCE(pl.code,un.unit_no) AS item,pr.name AS project FROM site_visits v JOIN leads l ON l.id=v.lead_id LEFT JOIN plots pl ON pl.id=v.plot_id LEFT JOIN units un ON un.id=v.unit_id LEFT JOIN projects pr ON pr.id=v.project_id
        WHERE v.scheduled_at::date = current_date AND v.status IN ('scheduled','completed')${andL} ORDER BY v.scheduled_at`, vals),
      query(`SELECT COALESCE((SELECT sum(o.offer_amount) FROM deals o JOIN leads l ON l.id=o.lead_id WHERE o.status='open'${andL}),0)::float8 AS pipeline_value,
        COALESCE((SELECT sum(CASE WHEN p.kind='refund' THEN -p.amount ELSE p.amount END) FROM payments p JOIN bookings b ON b.id=p.booking_id JOIN leads l ON l.id=b.lead_id WHERE TRUE${andL}),0)::float8 AS revenue,
        (SELECT count(*)::int FROM bookings b JOIN leads l ON l.id=b.lead_id WHERE b.status<>'cancelled'${andL}) AS bookings,
        (SELECT count(*)::int FROM site_visits v JOIN leads l ON l.id=v.lead_id WHERE v.scheduled_at::date=current_date AND v.status='scheduled'${andL}) AS visits_today,
        (SELECT count(*)::int FROM tasks t WHERE t.done_at IS NULL AND ${u.role === ROLES.SUPER_ADMIN ? "TRUE" : "t.assigned_to=" + uid}) AS pending_followups,
        (SELECT count(*)::int FROM tasks t WHERE t.done_at IS NULL AND t.due_at < now() AND ${u.role === ROLES.SUPER_ADMIN ? "TRUE" : "t.assigned_to=" + uid}) AS overdue_followups`, mv),
    ]);
    Object.assign(out, { kpis: { ...k.rows[0], ...money.rows[0], conversion: k.rows[0].total ? Math.round((k.rows[0].won / k.rows[0].total) * 1000) / 10 : 0 }, leadsByMonth: months.rows, bookingsByMonth: bookTrend.rows, performance: perf.rows, recent: recent.rows, followups: followups.rows, visitsToday: visits.rows });
    res.json(out);
  }));

  // ================= global search (command palette) =================
  r.get("/search", wrap(async (req, res) => {
    const q = String(req.query.q || "").trim().slice(0, 60);
    if (q.length < 1) return res.json([]);
    const like = "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
    // Every source is queried at the same time, so results arrive as fast as the slowest one.
    const groups = await Promise.all([
      (async () => {
        const out = [];
        if (can(req, "lead:read")) {
          const w = where(); const sc = leadScope(req.user, w.vals); if (sc) w.raw(sc);
          w.add("(l.name ILIKE ? OR l.phone ILIKE ? OR l.email ILIKE ?)", like);
          for (const l of (await query(`SELECT l.id,l.name,l.phone,s.name AS stage FROM leads l JOIN pipeline_stages s ON s.id=l.stage_id${w.sql()} ORDER BY l.updated_at DESC LIMIT 6`, w.vals)).rows)
            out.push({ type: "Lead", title: l.name, sub: [l.phone, l.stage].filter(Boolean).join(" · "), to: "/crm/leads/" + l.id });
        }
        return out;
      })(),
      (async () => {
        const out = [];
        if (can(req, "plot:read")) {
          for (const p of (await query(`SELECT p.id,p.code,p.status,pr.name AS project FROM plots p JOIN projects pr ON pr.id=p.project_id WHERE p.code ILIKE $1 ORDER BY p.code LIMIT 5`, [like])).rows)
            out.push({ type: "Plot", title: p.code, sub: `${p.project} · ${p.status}`, to: "/crm/plots?search=" + encodeURIComponent(p.code) });
        }
        return out;
      })(),
      (async () => {
        const out = [];
        if (can(req, "unit:read")) {
          for (const u of (await query(`SELECT u.id,u.unit_no,u.status,pr.name AS project FROM units u JOIN projects pr ON pr.id=u.project_id WHERE u.unit_no ILIKE $1 ORDER BY u.unit_no LIMIT 5`, [like])).rows)
            out.push({ type: "Unit", title: u.unit_no, sub: `${u.project} · ${u.status}`, to: "/crm/units?search=" + encodeURIComponent(u.unit_no) });
        }
        return out;
      })(),
      (async () => {
        const out = [];
        if (can(req, "project:read")) {
          for (const p of (await query(`SELECT id,name,code FROM projects WHERE name ILIKE $1 OR code ILIKE $1 LIMIT 4`, [like])).rows) out.push({ type: "Project", title: p.name, sub: p.code, to: "/crm/projects" });
        }
        return out;
      })(),
      (async () => {
        const out = [];
        if (can(req, "invoice:read")) {
          const w = where(); const sc = leadScope(req.user, w.vals); if (sc) w.raw(sc);
          w.add("i.number ILIKE ?", like);
          for (const i of (await query(`SELECT i.id,i.number,l.name FROM invoices i JOIN leads l ON l.id=i.lead_id${w.sql()} ORDER BY i.id DESC LIMIT 4`, w.vals)).rows)
            out.push({ type: "Invoice", title: i.number, sub: i.name, to: "/crm/payments?invoice=" + i.id });
        }
        return out;
      })(),
    ]);
    res.json(groups.flat());
  }));

  // ================= reports =================
  const f = (req) => {
    const q = req.query, w = where();
    return { q, w, from: q.from ? dayStart(q.from) : new Date(Date.now() - 90 * 86400000), to: q.to ? dayEnd(q.to) : new Date(Date.now() + 86400000) };
  };
  const REPORTS = {
    "lead-generation": { label: "Lead generation", cols: ["day", "source", "leads"], run: async (req, p) => {
      const sc = leadScope(req.user, p.vals); const extra = (sc ? " AND " + sc : "") + (p.q.project ? " AND l.project_id=" + (p.vals.push(parse(z_.uuid, p.q.project)), "$" + p.vals.length) : "") + (p.q.user ? " AND l.assigned_to=" + (p.vals.push(parse(z_.uuid, p.q.user)), "$" + p.vals.length) : "");
      return (await query(`SELECT to_char(l.created_at,'YYYY-MM-DD') AS day, l.source, count(*)::int AS leads FROM leads l WHERE l.created_at >= $1 AND l.created_at < $2${extra} GROUP BY 1,2 ORDER BY 1 DESC, 3 DESC`, p.vals)).rows;
    } },
    "lead-conversion": { label: "Lead conversion", cols: ["source", "leads", "booked", "lost", "conversion_pct"], run: async (req, p) => {
      const sc = leadScope(req.user, p.vals); const extra = (sc ? " AND " + sc : "") + (p.q.project ? " AND l.project_id=" + (p.vals.push(parse(z_.uuid, p.q.project)), "$" + p.vals.length) : "");
      return (await query(`SELECT l.source, count(*)::int AS leads, count(*) FILTER (WHERE s.is_won)::int AS booked, count(*) FILTER (WHERE s.is_lost)::int AS lost,
        round(100.0*count(*) FILTER (WHERE s.is_won)/NULLIF(count(*),0),1)::float8 AS conversion_pct FROM leads l JOIN pipeline_stages s ON s.id=l.stage_id WHERE l.created_at >= $1 AND l.created_at < $2${extra} GROUP BY 1 ORDER BY 2 DESC`, p.vals)).rows;
    } },
    "project-sales": { label: "Project sales", cols: ["project", "bookings", "value", "collected"], run: async (_req, p) =>
      (await query(`SELECT pr.name AS project, count(b.id) FILTER (WHERE b.status<>'cancelled')::int AS bookings, COALESCE(sum(b.total) FILTER (WHERE b.status<>'cancelled'),0)::float8 AS value,
        COALESCE((SELECT sum(CASE WHEN py.kind='refund' THEN -py.amount ELSE py.amount END) FROM payments py JOIN bookings b2 ON b2.id=py.booking_id WHERE b2.project_id=pr.id AND py.paid_at >= $1 AND py.paid_at < $2),0)::float8 AS collected
        FROM projects pr LEFT JOIN bookings b ON b.project_id=pr.id AND b.created_at >= $1 AND b.created_at < $2 GROUP BY pr.id ORDER BY value DESC`, p.vals)).rows },
    "plot-availability": { label: "Plot availability", cols: ["project", "block", "available", "hold", "booked", "sold", "inactive", "total"], run: async () =>
      (await query(`SELECT pr.name AS project, p.block, count(*) FILTER (WHERE p.status='available')::int AS available, count(*) FILTER (WHERE p.status='hold')::int AS hold, count(*) FILTER (WHERE p.status='booked')::int AS booked,
        count(*) FILTER (WHERE p.status='sold')::int AS sold, count(*) FILTER (WHERE p.status='inactive')::int AS inactive, count(*)::int AS total FROM plots p JOIN projects pr ON pr.id=p.project_id GROUP BY pr.name, p.block ORDER BY 1,2`)).rows },
    "unit-availability": { label: "Unit availability", cols: ["project", "building", "available", "hold", "booked", "sold", "inactive", "total"], run: async () =>
      (await query(`SELECT pr.name AS project, COALESCE(b.name,'—') AS building, count(*) FILTER (WHERE u.status='available')::int AS available, count(*) FILTER (WHERE u.status='hold')::int AS hold, count(*) FILTER (WHERE u.status='booked')::int AS booked,
        count(*) FILTER (WHERE u.status='sold')::int AS sold, count(*) FILTER (WHERE u.status='inactive')::int AS inactive, count(*)::int AS total FROM units u JOIN projects pr ON pr.id=u.project_id LEFT JOIN buildings b ON b.id=u.building_id GROUP BY 1,2 ORDER BY 1,2`)).rows },
    bookings: { label: "Bookings", cols: ["booking_date", "project", "item", "customer", "agent", "total", "paid", "status"], run: async (req, p) => {
      const sc = leadScope(req.user, p.vals); const extra = (sc ? " AND " + sc : "") + (p.q.project ? " AND b.project_id=" + (p.vals.push(parse(z_.uuid, p.q.project)), "$" + p.vals.length) : "");
      return (await query(`SELECT to_char(b.booking_date,'YYYY-MM-DD') AS booking_date, pr.name AS project, COALESCE(pl.code,un.unit_no) AS item, l.name AS customer, us.name AS agent, b.total::float8 AS total,
        COALESCE((SELECT sum(CASE WHEN py.kind='refund' THEN -py.amount ELSE py.amount END) FROM payments py WHERE py.booking_id=b.id),0)::float8 AS paid, b.status
        FROM bookings b JOIN leads l ON l.id=b.lead_id LEFT JOIN users us ON us.id=l.assigned_to LEFT JOIN projects pr ON pr.id=b.project_id LEFT JOIN plots pl ON pl.id=b.plot_id LEFT JOIN units un ON un.id=b.unit_id
        WHERE b.created_at >= $1 AND b.created_at < $2${extra} ORDER BY b.created_at DESC`, p.vals)).rows;
    } },
    collections: { label: "Payment collection", cols: ["month", "method", "payments", "received", "refunded", "net"], run: async (_r, p) =>
      (await query(`SELECT to_char(paid_at,'YYYY-MM') AS month, method, count(*)::int AS payments, COALESCE(sum(amount) FILTER (WHERE kind='payment'),0)::float8 AS received, COALESCE(sum(amount) FILTER (WHERE kind='refund'),0)::float8 AS refunded,
        COALESCE(sum(CASE WHEN kind='refund' THEN -amount ELSE amount END),0)::float8 AS net FROM payments WHERE paid_at >= $1 AND paid_at < $2 GROUP BY 1,2 ORDER BY 1 DESC, 2`, p.vals)).rows },
    outstanding: { label: "Outstanding payments", cols: ["invoice", "customer", "project", "item", "due_date", "days_overdue", "amount", "paid", "balance"], run: async (req, p) => {
      const sc = leadScope(req.user, p.vals); const extra = sc ? " AND " + sc : "";
      return (await query(`SELECT i.number AS invoice, l.name AS customer, pr.name AS project, COALESCE(pl.code,un.unit_no) AS item, to_char(i.due_date,'YYYY-MM-DD') AS due_date, GREATEST(0, current_date - i.due_date)::int AS days_overdue,
        i.amount::float8 AS amount, COALESCE(x.paid,0)::float8 AS paid, (i.amount-COALESCE(x.paid,0))::float8 AS balance
        FROM invoices i JOIN leads l ON l.id=i.lead_id JOIN bookings b ON b.id=i.booking_id LEFT JOIN projects pr ON pr.id=i.project_id LEFT JOIN plots pl ON pl.id=b.plot_id LEFT JOIN units un ON un.id=b.unit_id
        LEFT JOIN (SELECT invoice_id, sum(CASE WHEN kind='refund' THEN -amount ELSE amount END) AS paid FROM payments GROUP BY 1) x ON x.invoice_id=i.id
        WHERE i.status IN ('pending','partially_paid','overdue') AND $1::timestamptz IS NOT NULL AND $2::timestamptz IS NOT NULL${extra} ORDER BY i.due_date`, p.vals)).rows;
    } },
    salesperson: { label: "Salesperson performance", cols: ["name", "role", "leads", "calls", "visits_done", "bookings", "booked_value"], run: async (_r, p) =>
      (await query(`SELECT us.name, us.role, (SELECT count(*)::int FROM leads l WHERE l.assigned_to=us.id AND l.created_at >= $1 AND l.created_at < $2) AS leads,
        (SELECT count(*)::int FROM calls c WHERE c.user_id=us.id AND c.called_at >= $1 AND c.called_at < $2) AS calls,
        (SELECT count(*)::int FROM site_visits v WHERE v.assigned_to=us.id AND v.status='completed' AND v.scheduled_at >= $1 AND v.scheduled_at < $2) AS visits_done,
        (SELECT count(*)::int FROM bookings b JOIN leads l ON l.id=b.lead_id WHERE l.assigned_to=us.id AND b.status<>'cancelled' AND b.created_at >= $1 AND b.created_at < $2) AS bookings,
        COALESCE((SELECT sum(b.total) FROM bookings b JOIN leads l ON l.id=b.lead_id WHERE l.assigned_to=us.id AND b.status<>'cancelled' AND b.created_at >= $1 AND b.created_at < $2),0)::float8 AS booked_value
        FROM users us WHERE us.active AND us.role IN ('SALES_AGENT','SALES_MANAGER') ORDER BY booked_value DESC, leads DESC`, p.vals)).rows },
    team: { label: "Team performance", cols: ["team", "branch", "members", "leads", "bookings", "booked_value"], run: async (_r, p) =>
      (await query(`SELECT COALESCE(t.name,'No team') AS team, COALESCE(b.name,'—') AS branch, count(DISTINCT us.id)::int AS members,
        count(DISTINCT l.id)::int AS leads, count(DISTINCT bk.id)::int AS bookings, COALESCE(sum(DISTINCT bk.total),0)::float8 AS booked_value
        FROM users us LEFT JOIN teams t ON t.id=us.team_id LEFT JOIN branches b ON b.id=us.branch_id
        LEFT JOIN leads l ON l.assigned_to=us.id AND l.created_at >= $1 AND l.created_at < $2 LEFT JOIN bookings bk ON bk.lead_id=l.id AND bk.status<>'cancelled'
        WHERE us.active AND us.role IN ('SALES_AGENT','SALES_MANAGER') GROUP BY 1,2 ORDER BY booked_value DESC`, p.vals)).rows },
    partners: { label: "Channel partner performance", cols: ["partner", "referrals", "booked", "commission_pending", "commission_approved", "commission_paid"], run: async () =>
      (await query(`SELECT pa.name AS partner, (SELECT count(*)::int FROM referrals r WHERE r.partner_id=pa.id) AS referrals,
        (SELECT count(*)::int FROM leads l JOIN pipeline_stages s ON s.id=l.stage_id WHERE l.partner_id=pa.id AND s.is_won) AS booked,
        COALESCE((SELECT sum(amount) FROM commissions c WHERE c.partner_id=pa.id AND c.status='pending'),0)::float8 AS commission_pending,
        COALESCE((SELECT sum(amount) FROM commissions c WHERE c.partner_id=pa.id AND c.status='approved'),0)::float8 AS commission_approved,
        COALESCE((SELECT sum(amount) FROM commissions c WHERE c.partner_id=pa.id AND c.status='paid'),0)::float8 AS commission_paid FROM partners pa ORDER BY referrals DESC`)).rows },
    "site-visits": { label: "Site visits", cols: ["status", "visits", "checked_in", "avg_minutes"], run: async (req, p) => {
      const sc = leadScope(req.user, p.vals); const extra = sc ? " AND " + sc : "";
      return (await query(`SELECT v.status, count(*)::int AS visits, count(v.checkin_at)::int AS checked_in, round(avg(v.duration_minutes))::int AS avg_minutes FROM site_visits v JOIN leads l ON l.id=v.lead_id WHERE v.scheduled_at >= $1 AND v.scheduled_at < $2${extra} GROUP BY 1 ORDER BY 2 DESC`, p.vals)).rows;
    } },
    followups: { label: "Follow-up performance", cols: ["assignee", "total", "completed", "overdue", "on_time_pct"], run: async (_r, p) =>
      (await query(`SELECT COALESCE(us.name,'Unassigned') AS assignee, count(*)::int AS total, count(*) FILTER (WHERE t.done_at IS NOT NULL)::int AS completed,
        count(*) FILTER (WHERE t.done_at IS NULL AND t.due_at < now())::int AS overdue,
        round(100.0*count(*) FILTER (WHERE t.done_at IS NOT NULL AND (t.due_at IS NULL OR t.done_at <= t.due_at + interval '1 hour'))/NULLIF(count(*) FILTER (WHERE t.done_at IS NOT NULL),0),1)::float8 AS on_time_pct
        FROM tasks t LEFT JOIN users us ON us.id=t.assigned_to WHERE t.created_at >= $1 AND t.created_at < $2 GROUP BY 1 ORDER BY total DESC`, p.vals)).rows },
  };
  r.get("/reports", need("report:read"), (_q, res) => res.json(Object.entries(REPORTS).map(([key, v]) => ({ key, label: v.label, cols: v.cols }))));
  r.get("/reports/:name", need("report:read"), wrap(async (req, res) => {
    const rep = REPORTS[req.params.name];
    if (!rep) throw notFound("Unknown report");
    const p = f(req);
    p.vals = [p.from, p.to];
    const rows = await rep.run(req, p);
    if (req.query.format === "csv") {
      if (!can(req, "report:export")) throw bad("You may not export reports");
      await audit({ query }, req, "export", "report", req.params.name, { rows: rows.length });
      return sendCsv(res, `${req.params.name}.csv`, rep.cols, rows);
    }
    res.json({ key: req.params.name, label: rep.label, cols: rep.cols, rows, from: p.from, to: p.to });
  }));

  api.use(r);
}
