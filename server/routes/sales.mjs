// Deals pipeline, bookings, invoices, payments, partners, referrals, commissions.
import express from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query, tx } from "../db.mjs";
import { ROLES, leadScope } from "../rbac.mjs";
import { activity, audit, bad, can, conflict, managersOf, need, normEmail, normPhone, notFound, notify, page, parse, where, wrap, z_, strongPassword, dayStart, dayEnd } from "../lib.mjs";
import { findDuplicate, leadOr404, pickAssignee, scoreOf } from "./leads.mjs";
import { setPlotStatus, setUnitStatus } from "./inventory.mjs";

export const DEAL_STAGES = ["New Inquiry", "Site Visit Scheduled", "Negotiation", "Token / Offer Made", "Documentation & Loan", "Closed Won", "Closed Lost"];
const money = (n) => "₹" + Math.round(Number(n)).toLocaleString("en-IN");
const stageId = async (db, name) => (await db.query("SELECT id FROM pipeline_stages WHERE name=$1", [name])).rows[0]?.id;

// ---- invoice accounting ----
export const NET_PAID = `COALESCE((SELECT sum(CASE WHEN p.kind='refund' THEN -p.amount ELSE p.amount END) FROM payments p WHERE p.booking_id=b.id),0)`;
export async function refreshInvoice(db, invoiceId) {
  const inv = (await db.query("SELECT id,amount,due_date,status FROM invoices WHERE id=$1 FOR UPDATE", [invoiceId])).rows[0];
  if (!inv || inv.status === "cancelled" || inv.status === "refunded") return inv?.status;
  const paid = Number((await db.query("SELECT COALESCE(sum(CASE WHEN kind='refund' THEN -amount ELSE amount END),0) AS s FROM payments WHERE invoice_id=$1", [invoiceId])).rows[0].s);
  const late = new Date(inv.due_date) < new Date(new Date().toDateString());
  const status = paid >= Number(inv.amount) - 0.001 ? "paid" : paid > 0 ? (late ? "overdue" : "partially_paid") : late ? "overdue" : "pending";
  if (status !== inv.status) await db.query("UPDATE invoices SET status=$2 WHERE id=$1", [invoiceId, status]);
  return status;
}
const INV_STATUS = `CASE WHEN i.status IN ('paid','cancelled','refunded') THEN i.status WHEN i.due_date < current_date THEN 'overdue' ELSE i.status END`;

// Replays the stored response when the same Idempotency-Key is sent again.
async function idempotent(req, res, route, fn) {
  const key = String(req.headers["idempotency-key"] || "").slice(0, 100);
  if (!key) {
    const out = await fn();
    return res.status(out.status).json(out.body);
  }
  const hit = (await query("SELECT status,response FROM idempotency_keys WHERE key=$1 AND user_id=$2 AND route=$3", [key, req.user.id, route])).rows[0];
  if (hit) return res.status(hit.status).set("Idempotent-Replay", "true").json(hit.response);
  const out = await fn();
  await query("INSERT INTO idempotency_keys(key,user_id,route,status,response) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING", [key, req.user.id, route, out.status, JSON.stringify(out.body)]);
  return res.status(out.status).json(out.body);
}
const nextNo = async (db, seq, prefix) => `${prefix}-${new Date().getFullYear()}-${String((await db.query(`SELECT nextval('${seq}') AS n`)).rows[0].n).padStart(6, "0")}`;

async function finishBooking(db, req, bk) {
  // Fully paid: inventory is sold and the lead/deal are won.
  if (bk.plot_id) await setPlotStatus(db, req, bk.plot_id, "sold", "Booking fully paid");
  if (bk.unit_id) await setUnitStatus(db, bk.unit_id, "sold");
  await db.query("UPDATE bookings SET status='completed' WHERE id=$1", [bk.id]);
  const won = await stageId(db, "Closed won");
  await db.query("UPDATE leads SET stage_id=$2, closed_at=COALESCE(closed_at,now()), updated_at=now() WHERE id=$1", [bk.lead_id, won]);
  await activity(db, bk.lead_id, req.user.id, "system", "Booking fully paid. Lead closed won.");
  if (bk.deal_id) {
    await db.query("UPDATE deals SET stage='Closed Won', status='won', closed_at=now(), updated_at=now() WHERE id=$1 AND status='open'", [bk.deal_id]);
    await db.query("INSERT INTO deal_stage_history(deal_id,from_stage,to_stage,user_id,note) VALUES($1,'Documentation & Loan','Closed Won',$2,'Fully paid')", [bk.deal_id, req.user.id]);
  }
  // Second commission milestone.
  const first = (await db.query("SELECT * FROM commissions WHERE booking_id=$1 AND milestone='Booking' AND status<>'cancelled'", [bk.id])).rows[0];
  if (first) {
    const total = Math.round((Number(bk.total) * Number(first.percent)) / 100);
    const rest = total - Number(first.amount);
    if (rest > 0) await db.query("INSERT INTO commissions(partner_id,referral_id,booking_id,milestone,percent,amount) VALUES($1,$2,$3,'Completion',$4,$5) ON CONFLICT DO NOTHING", [first.partner_id, first.referral_id, bk.id, first.percent, rest]);
  }
}

export function salesRoutes(api) {
  const r = express.Router();

  // ================= deals =================
  const dealSelect = `SELECT d.id,d.lead_id,l.name AS lead_name,l.phone AS lead_phone,d.project_id,pr.name AS project,d.plot_id,d.unit_id,COALESCE(pl.code,un.unit_no) AS item,
      d.stage,d.offer_amount::float8 AS offer_amount,d.discount_amount::float8 AS discount_amount,d.discount_status,d.hold_status,d.hold_until,d.status,d.lost_reason,d.notes,
      d.assigned_to,u.name AS assignee,d.created_at,d.updated_at,COALESCE(pl.price,un.price)::float8 AS list_price,COALESCE(pl.status,un.status) AS item_status
    FROM deals d JOIN leads l ON l.id=d.lead_id LEFT JOIN projects pr ON pr.id=d.project_id LEFT JOIN plots pl ON pl.id=d.plot_id LEFT JOIN units un ON un.id=d.unit_id LEFT JOIN users u ON u.id=d.assigned_to`;
  async function dealOr404(req, id, db = { query }) {
    const vals = [id];
    const sc = leadScope(req.user, vals);
    const row = (await db.query(`${dealSelect} WHERE d.id=$1${sc ? " AND " + sc : ""}`, vals)).rows[0];
    if (!row) throw notFound("Deal not found");
    return row;
  }
  r.get("/deals", need("deal:read"), wrap(async (req, res) => {
    const w = where();
    const sc = leadScope(req.user, w.vals);
    if (sc) w.raw(sc);
    if (req.query.status) w.add("d.status = ?", String(req.query.status));
    if (req.query.assigned) w.add("d.assigned_to = ?", parse(z_.uuid, req.query.assigned));
    if (req.query.project) w.add("d.project_id = ?", parse(z_.uuid, req.query.project));
    if (req.query.search) w.add("(l.name ILIKE ? OR COALESCE(pl.code,un.unit_no) ILIKE ?)", "%" + String(req.query.search).slice(0, 50) + "%");
    res.json((await query(`${dealSelect}${w.sql()} ORDER BY d.updated_at DESC LIMIT 500`, w.vals)).rows);
  }));
  r.get("/deals/:id", need("deal:read"), wrap(async (req, res) => {
    const d = await dealOr404(req, parse(z_.uuid, req.params.id));
    const history = (await query("SELECT h.*, u.name AS user_name FROM deal_stage_history h LEFT JOIN users u ON u.id=h.user_id WHERE h.deal_id=$1 ORDER BY h.created_at DESC", [d.id])).rows;
    res.json({ ...d, history });
  }));
  r.post("/deals", need("deal:create"), wrap(async (req, res) => {
    const b = parse(z.object({ lead_id: z_.uuid, assigned_to: z_.idO, plot_id: z_.idO, unit_id: z_.idO, offer_amount: z_.num, notes: z_.str(1000) }).refine((v) => !(v.plot_id && v.unit_id), { message: "choose a plot or a unit, not both" }), req.body);
    const id = await tx(async (db) => {
      const lead = await leadOr404(req, b.lead_id, db);
      let projectId = null, item = null;
      if (b.plot_id) item = (await db.query("SELECT project_id,status,code FROM plots WHERE id=$1", [b.plot_id])).rows[0];
      if (b.unit_id) item = (await db.query("SELECT project_id,status,unit_no AS code FROM units WHERE id=$1", [b.unit_id])).rows[0];
      if ((b.plot_id || b.unit_id) && !item) throw notFound("Property not found");
      if (item) {
        projectId = item.project_id;
        if (!["available", "hold"].includes(item.status)) throw conflict(`${item.code} is ${item.status} and cannot be offered`);
      }
      const { rows } = await db.query(
        `INSERT INTO deals(lead_id,project_id,plot_id,unit_id,offer_amount,notes,assigned_to,created_by,stage) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'New Inquiry') RETURNING id`,
        [b.lead_id, projectId, b.plot_id ?? null, b.unit_id ?? null, b.offer_amount ?? null, b.notes ?? null, (b.assigned_to && can(req, "lead:assign") ? b.assigned_to : lead.assigned_to) || req.user.id, req.user.id])
        .catch((e) => { if (e.code === "23505") throw conflict("This customer already has an open deal on that property"); throw e; });
      await db.query("INSERT INTO deal_stage_history(deal_id,to_stage,user_id) VALUES($1,'New Inquiry',$2)", [rows[0].id, req.user.id]);
      await activity(db, b.lead_id, req.user.id, "system", "Deal created" + (item ? " for " + item.code : ""));
      await audit(db, req, "create", "deal", rows[0].id, { lead: b.lead_id });
      return rows[0].id;
    });
    res.status(201).json({ id });
  }));
  r.patch("/deals/:id", need("deal:update"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ stage: z.enum(DEAL_STAGES).optional(), offer_amount: z_.numN, discount_amount: z_.num, notes: z_.strN(1000), lost_reason: z_.str(200), expected_updated_at: z.string().optional() }).strict(), req.body);
    await tx(async (db) => {
      const d = (await db.query("SELECT * FROM deals WHERE id=$1 FOR UPDATE", [id])).rows[0];
      if (!d) throw notFound("Deal not found");
      await dealOr404(req, id, db);
      if (b.expected_updated_at && new Date(b.expected_updated_at).getTime() !== new Date(d.updated_at).getTime()) throw conflict("Someone else changed this deal. Refresh and try again.");
      if (d.status !== "open") throw conflict("This deal is closed");
      if (b.stage && b.stage !== d.stage) {
        if (b.stage === "Closed Won") throw bad("A deal is won when its booking is fully paid");
        if (b.stage === "Closed Lost" && !b.lost_reason) throw bad("Tell us why the deal was lost");
        if (["Token / Offer Made", "Documentation & Loan"].includes(b.stage) && d.hold_status === "rejected") { /* allowed */ }
        await db.query("INSERT INTO deal_stage_history(deal_id,from_stage,to_stage,user_id,note) VALUES($1,$2,$3,$4,$5)", [id, d.stage, b.stage, req.user.id, b.lost_reason ?? null]);
        await activity(db, d.lead_id, req.user.id, "stage", `Deal: ${d.stage} → ${b.stage}`);
        await audit(db, req, "stage", "deal", id, { from: d.stage, to: b.stage });
      }
      const lost = b.stage === "Closed Lost";
      let discountStatus = d.discount_status;
      if (b.discount_amount != null && Number(b.discount_amount) !== Number(d.discount_amount)) {
        discountStatus = b.discount_amount > 0 ? (can(req, "deal:approve") ? "approved" : "pending") : "none";
        if (discountStatus === "pending") await notify(db, await managersOf(db, d.assigned_to || req.user.id), "lead_assigned", "Discount approval needed", money(b.discount_amount), "/crm/pipeline");
      }
      await db.query(
        `UPDATE deals SET stage=COALESCE($2,stage), offer_amount=CASE WHEN $3 THEN $4 ELSE offer_amount END, discount_amount=COALESCE($5,discount_amount), discount_status=$6,
           notes=CASE WHEN $7 THEN $8 ELSE notes END, status=CASE WHEN $9 THEN 'lost' ELSE status END, lost_reason=CASE WHEN $9 THEN $10 ELSE lost_reason END, closed_at=CASE WHEN $9 THEN now() ELSE closed_at END, updated_at=now() WHERE id=$1`,
        [id, b.stage ?? null, "offer_amount" in b, b.offer_amount ?? null, b.discount_amount ?? null, discountStatus, "notes" in b, b.notes ?? null, lost, b.lost_reason ?? null]);
    });
    res.json({ ok: true });
  }));
  r.post("/deals/:id/approve", need("deal:approve"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ kind: z.enum(["discount", "hold"]), approve: z.boolean(), hold_days: z.coerce.number().int().min(1).max(30).optional() }), req.body);
    await tx(async (db) => {
      const d = (await db.query("SELECT * FROM deals WHERE id=$1 FOR UPDATE", [id])).rows[0];
      if (!d) throw notFound("Deal not found");
      await dealOr404(req, id, db);
      if (b.kind === "discount") {
        if (d.discount_status !== "pending") throw bad("No discount is waiting for approval");
        await db.query("UPDATE deals SET discount_status=$2, updated_at=now() WHERE id=$1", [id, b.approve ? "approved" : "rejected"]);
      } else {
        if (d.hold_status !== "pending") throw bad("No hold is waiting for approval");
        if (b.approve) {
          const until = new Date(Date.now() + (b.hold_days || 3) * 86400000);
          if (d.plot_id) {
            const p = (await db.query("SELECT status FROM plots WHERE id=$1 FOR UPDATE", [d.plot_id])).rows[0];
            if (p.status !== "available") throw conflict("The plot is no longer available to hold");
            await setPlotStatus(db, req, d.plot_id, "hold", "Hold approved for deal");
          } else if (d.unit_id) {
            const u = (await db.query("SELECT status FROM units WHERE id=$1 FOR UPDATE", [d.unit_id])).rows[0];
            if (u.status !== "available") throw conflict("The unit is no longer available to hold");
            await setUnitStatus(db, d.unit_id, "hold");
          }
          await db.query("UPDATE deals SET hold_status='approved', hold_until=$2, updated_at=now() WHERE id=$1", [id, until]);
        } else await db.query("UPDATE deals SET hold_status='rejected', updated_at=now() WHERE id=$1", [id]);
      }
      await notify(db, [d.assigned_to, d.created_by], "lead_assigned", `${b.kind} ${b.approve ? "approved" : "rejected"}`, null, "/crm/pipeline");
      await audit(db, req, b.approve ? "approve" : "reject", "deal", id, { kind: b.kind });
    });
    res.json({ ok: true });
  }));
  r.post("/deals/:id/request-hold", need("deal:update"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    await tx(async (db) => {
      const d = await dealOr404(req, id, db);
      if (!d.plot_id && !d.unit_id) throw bad("Attach a property before requesting a hold");
      if (d.hold_status === "pending" || d.hold_status === "approved") throw conflict("A hold is already " + d.hold_status);
      await db.query("UPDATE deals SET hold_status='pending', updated_at=now() WHERE id=$1", [id]);
      await notify(db, await managersOf(db, d.assigned_to || req.user.id), "lead_assigned", `Hold requested for ${d.item}`, d.lead_name, "/crm/pipeline");
      await audit(db, req, "request_hold", "deal", id);
    });
    res.json({ ok: true });
  }));

  // ================= bookings =================
  const bookingSelect = (see) => `SELECT b.id,b.lead_id,${see ? "l.name" : "NULL::text"} AS customer,b.project_id,pr.name AS project,b.plot_id,b.unit_id,COALESCE(pl.code,un.unit_no) AS item,b.deal_id,
      b.total::float8 AS total,b.token_amount::float8 AS token_amount,b.booking_date,b.status,b.notes,b.cancellation_reason,b.cancelled_at,b.refund_amount::float8 AS refund_amount,b.refund_status,b.created_at,
      ${NET_PAID}::float8 AS paid
    FROM bookings b JOIN leads l ON l.id=b.lead_id LEFT JOIN projects pr ON pr.id=b.project_id LEFT JOIN plots pl ON pl.id=b.plot_id LEFT JOIN units un ON un.id=b.unit_id`;
  const seeCustomer = (req) => ![ROLES.INVENTORY_MANAGER, ROLES.CHANNEL_PARTNER].includes(req.user.role);
  r.get("/bookings", need("booking:read"), wrap(async (req, res) => {
    const w = where(), p = page(req, 200, 50);
    if (seeCustomer(req)) { const sc = leadScope(req.user, w.vals); if (sc) w.raw(sc); }
    if (req.query.status) w.add("b.status = ?", String(req.query.status));
    if (req.query.project) w.add("b.project_id = ?", parse(z_.uuid, req.query.project));
    if (req.query.lead) w.add("b.lead_id = ?", parse(z_.uuid, req.query.lead));
    if (req.query.search) w.add("(l.name ILIKE ? OR COALESCE(pl.code,un.unit_no) ILIKE ?)", "%" + String(req.query.search).slice(0, 50) + "%");
    const [rows, total] = await Promise.all([
      query(`${bookingSelect(seeCustomer(req))}${w.sql()} ORDER BY b.created_at DESC LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals),
      query(`SELECT count(*)::int AS n FROM bookings b JOIN leads l ON l.id=b.lead_id LEFT JOIN plots pl ON pl.id=b.plot_id LEFT JOIN units un ON un.id=b.unit_id${w.sql()}`, w.vals),
    ]);
    res.json({ items: rows.rows, total: total.rows[0].n, page: p.page, limit: p.limit });
  }));
  r.get("/bookings/:id", need("booking:read"), wrap(async (req, res) => {
    const id = Number(req.params.id);
    const w = where(); w.add("b.id = ?", id);
    if (seeCustomer(req)) { const sc = leadScope(req.user, w.vals); if (sc) w.raw(sc); }
    const b = (await query(`${bookingSelect(seeCustomer(req))}${w.sql()}`, w.vals)).rows[0];
    if (!b) throw notFound("Booking not found");
    const [inv, pay, docs] = await Promise.all([
      query(`SELECT i.id,i.number,i.milestone,i.amount::float8 AS amount,i.due_date,(${INV_STATUS}) AS status,COALESCE((SELECT sum(CASE WHEN p.kind='refund' THEN -p.amount ELSE p.amount END) FROM payments p WHERE p.invoice_id=i.id),0)::float8 AS paid FROM invoices i WHERE i.booking_id=$1 ORDER BY i.due_date`, [id]),
      query("SELECT id,amount::float8 AS amount,method,reference,paid_at,kind,receipt_no,invoice_id,note FROM payments WHERE booking_id=$1 ORDER BY paid_at DESC", [id]),
      query("SELECT id,name,url,created_at FROM booking_documents WHERE booking_id=$1 ORDER BY created_at DESC", [id]),
    ]);
    res.json({ ...b, invoices: inv.rows, payments: pay.rows, documents: docs.rows });
  }));
  r.post("/bookings", need("booking:create"), wrap(async (req, res) => {
    const b = parse(z.object({
      lead_id: z_.uuid, plot_id: z_.idO, unit_id: z_.idO, deal_id: z_.idO, total: z.coerce.number().positive().max(1e12), token_amount: z_.num, booking_date: z_.date,
      method: z_.str(30), reference: z_.str(80), notes: z_.str(500),
    }).refine((v) => !!v.plot_id !== !!v.unit_id, { message: "choose exactly one plot or one unit" }), req.body);
    if ((b.token_amount ?? 0) > b.total) throw bad("Token amount cannot exceed the total");
    await idempotent(req, res, "booking", async () => {
      const out = await tx(async (db) => {
        const lead = await leadOr404(req, b.lead_id, db);
        // Row lock: the second of two simultaneous bookings waits, then sees 'booked'.
        const item = b.plot_id
          ? (await db.query("SELECT id,project_id,status,code AS label FROM plots WHERE id=$1 FOR UPDATE", [b.plot_id])).rows[0]
          : (await db.query("SELECT id,project_id,status,unit_no AS label FROM units WHERE id=$1 FOR UPDATE", [b.unit_id])).rows[0];
        if (!item) throw notFound("Property not found");
        if (item.status === "hold") {
          const held = (await db.query("SELECT 1 FROM deals WHERE lead_id=$1 AND status='open' AND hold_status='approved' AND (plot_id=$2 OR unit_id=$2) AND (hold_until IS NULL OR hold_until > now())", [b.lead_id, item.id])).rows[0];
          if (!held) throw conflict(`${item.label} is on hold for another customer`);
        } else if (item.status !== "available") throw conflict(`${item.label} is ${item.status} and cannot be booked`);
        const live = (await db.query("SELECT 1 FROM bookings WHERE (plot_id=$1 OR unit_id=$1) AND status<>'cancelled'", [item.id])).rows[0];
        if (live) throw conflict(`${item.label} already has a booking`);
        const dealId = b.deal_id ?? (await db.query("SELECT id FROM deals WHERE lead_id=$1 AND status='open' AND (plot_id=$2 OR unit_id=$2)", [b.lead_id, item.id])).rows[0]?.id ?? null;
        const ins = await db.query(
          `INSERT INTO bookings(lead_id,plot_id,unit_id,project_id,deal_id,total,token_amount,booking_date,notes,created_by,plot_code) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
          [b.lead_id, b.plot_id ?? null, b.unit_id ?? null, item.project_id, dealId, b.total, b.token_amount ?? 0, b.booking_date || new Date(), b.notes ?? null, req.user.id, b.plot_id ? item.label : null],
        ).catch((e) => { if (e.code === "23505") throw conflict(`${item.label} already has a booking`); throw e; });
        const bid = ins.rows[0].id;
        if (b.plot_id) await setPlotStatus(db, req, b.plot_id, "booked", "Booked for " + lead.name);
        else await setUnitStatus(db, b.unit_id, "booked");
        await db.query("UPDATE leads SET stage_id=$2, closed_at=now(), lost_reason=NULL, updated_at=now() WHERE id=$1", [lead.id, await stageId(db, "Booked")]);
        if (dealId) {
          const d = (await db.query("SELECT stage FROM deals WHERE id=$1", [dealId])).rows[0];
          if (["New Inquiry", "Site Visit Scheduled", "Negotiation"].includes(d.stage)) {
            await db.query("UPDATE deals SET stage='Token / Offer Made', hold_status=CASE WHEN hold_status='approved' THEN 'none' ELSE hold_status END, updated_at=now() WHERE id=$1", [dealId]);
            await db.query("INSERT INTO deal_stage_history(deal_id,from_stage,to_stage,user_id,note) VALUES($1,$2,'Token / Offer Made',$3,'Booking created')", [dealId, d.stage, req.user.id]);
          }
        }
        // Any other customer's open deal on the same property is lost.
        const others = (await db.query("SELECT id,stage FROM deals WHERE status='open' AND (plot_id=$1 OR unit_id=$1) AND id IS DISTINCT FROM $2", [item.id, dealId])).rows;
        for (const o of others) {
          await db.query("UPDATE deals SET stage='Closed Lost', status='lost', lost_reason='Property booked by another customer', closed_at=now() WHERE id=$1", [o.id]);
          await db.query("INSERT INTO deal_stage_history(deal_id,from_stage,to_stage,user_id,note) VALUES($1,$2,'Closed Lost',$3,'Property booked by another customer')", [o.id, o.stage, req.user.id]);
        }
        if ((b.token_amount ?? 0) > 0) {
          const inv = await db.query("INSERT INTO invoices(number,booking_id,lead_id,project_id,milestone,description,amount,due_date,created_by) VALUES($1,$2,$3,$4,'Token','Booking token',$5,current_date,$6) RETURNING id", [await nextNo(db, "invoice_seq", "INV"), bid, lead.id, item.project_id, b.token_amount, req.user.id]);
          await db.query("INSERT INTO payments(booking_id,invoice_id,amount,method,reference,receipt_no,note,created_by) VALUES($1,$2,$3,$4,$5,$6,'Token amount',$7)", [bid, inv.rows[0].id, b.token_amount, b.method || "bank_transfer", b.reference ?? null, await nextNo(db, "receipt_seq", "RCT"), req.user.id]);
          await refreshInvoice(db, inv.rows[0].id);
          await activity(db, lead.id, req.user.id, "payment", `Token ${money(b.token_amount)} received`);
        }
        // Partner commission (first milestone = half).
        if (lead.partner_id) {
          const pt = (await db.query("SELECT commission_pct FROM partners WHERE id=$1", [lead.partner_id])).rows[0];
          if (pt) await db.query("INSERT INTO commissions(partner_id,referral_id,booking_id,milestone,percent,amount) VALUES($1,$2,$3,'Booking',$4,$5) ON CONFLICT DO NOTHING",
            [lead.partner_id, lead.referral_id, bid, pt.commission_pct, Math.round((b.total * Number(pt.commission_pct)) / 200)]);
        }
        await activity(db, lead.id, req.user.id, "booking", `${item.label} booked for ${money(b.total)}`, { booking: bid });
        await notify(db, [lead.assigned_to, ...(await managersOf(db, lead.assigned_to || req.user.id))], "new_booking", `New booking: ${item.label}`, `${lead.name} · ${money(b.total)}`, "/crm/bookings");
        await audit(db, req, "create", "booking", bid, { item: item.label, total: b.total });
        return bid;
      });
      return { status: 201, body: { id: out } };
    });
  }));
  r.post("/bookings/:id/cancel", need("booking:cancel"), wrap(async (req, res) => {
    const id = Number(req.params.id);
    const b = parse(z.object({ reason: z_.req(300, 3), refund_amount: z_.num, refund_now: z.boolean().optional(), method: z_.str(30), reference: z_.str(80) }), req.body);
    await tx(async (db) => {
      const bk = (await db.query("SELECT * FROM bookings WHERE id=$1 FOR UPDATE", [id])).rows[0];
      if (!bk) throw notFound("Booking not found");
      await leadOr404(req, bk.lead_id, db);
      if (bk.status === "cancelled") throw conflict("Already cancelled");
      const paid = Number((await db.query("SELECT COALESCE(sum(CASE WHEN kind='refund' THEN -amount ELSE amount END),0) AS s FROM payments WHERE booking_id=$1", [id])).rows[0].s);
      const refund = b.refund_amount ?? 0;
      if (refund > paid + 0.001) throw bad(`Refund cannot exceed the ${money(paid)} received`);
      await db.query("UPDATE bookings SET status='cancelled', cancellation_reason=$2, cancelled_at=now(), refund_amount=$3, refund_status=$4 WHERE id=$1", [id, b.reason, refund, refund > 0 ? (b.refund_now ? "refunded" : "pending") : "none"]);
      if (bk.plot_id) await setPlotStatus(db, req, bk.plot_id, "available", "Booking cancelled: " + b.reason);
      if (bk.unit_id) await setUnitStatus(db, bk.unit_id, "available");
      if (refund > 0 && b.refund_now) {
        const rno = await nextNo(db, "receipt_seq", "RFD");
        await db.query("INSERT INTO payments(booking_id,amount,kind,method,reference,receipt_no,note,created_by) VALUES($1,$2,'refund',$3,$4,$5,$6,$7)", [id, refund, b.method || "bank_transfer", b.reference ?? null, rno, "Refund: " + b.reason, req.user.id]);
      }
      // Unpaid invoices are cancelled; paid ones become refunded once fully refunded.
      await db.query("UPDATE invoices SET status='cancelled', cancelled_at=now() WHERE booking_id=$1 AND status IN ('pending','overdue','partially_paid') AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id=invoices.id AND p.kind='payment')", [id]);
      if (refund > 0 && b.refund_now) await db.query("UPDATE invoices SET status='refunded' WHERE booking_id=$1 AND status IN ('paid','partially_paid')", [id]);
      await db.query("UPDATE commissions SET status='cancelled' WHERE booking_id=$1 AND status IN ('pending','approved')", [id]);
      if (bk.deal_id) {
        await db.query("UPDATE deals SET stage='Closed Lost', status='lost', lost_reason=$2, closed_at=now() WHERE id=$1 AND status='open'", [bk.deal_id, "Booking cancelled: " + b.reason]);
        await db.query("INSERT INTO deal_stage_history(deal_id,to_stage,user_id,note) VALUES($1,'Closed Lost',$2,$3)", [bk.deal_id, req.user.id, b.reason]);
      }
      await db.query("UPDATE leads SET stage_id=$2, closed_at=NULL, updated_at=now() WHERE id=$1", [bk.lead_id, await stageId(db, "Negotiation")]);
      await activity(db, bk.lead_id, req.user.id, "booking", `Booking cancelled: ${b.reason}` + (refund ? `. Refund ${money(refund)} ${b.refund_now ? "paid" : "pending"}` : ""));
      const lead = (await db.query("SELECT assigned_to FROM leads WHERE id=$1", [bk.lead_id])).rows[0];
      await notify(db, [lead.assigned_to, ...(await managersOf(db, lead.assigned_to || req.user.id))], "booking_cancelled", "Booking cancelled", b.reason, "/crm/bookings");
      await audit(db, req, "cancel", "booking", id, { reason: b.reason, refund });
    });
    res.json({ ok: true });
  }));
  r.post("/bookings/:id/documents", need("booking:update", "booking:create"), wrap(async (req, res) => {
    const id = Number(req.params.id);
    const b = parse(z.object({ name: z_.req(120), url: z.string().regex(/^\/uploads\/[a-f0-9]{32}\.(png|jpg|webp|pdf)$/, "upload the file first") }), req.body);
    const bk = (await query("SELECT lead_id FROM bookings WHERE id=$1", [id])).rows[0];
    if (!bk) throw notFound("Booking not found");
    await leadOr404(req, bk.lead_id);
    await query("INSERT INTO booking_documents(booking_id,name,url,uploaded_by) VALUES($1,$2,$3,$4)", [id, b.name, b.url, req.user.id]);
    await audit({ query }, req, "document", "booking", id, { name: b.name });
    res.status(201).json({ ok: true });
  }));

  // ================= invoices & payments =================
  r.get("/invoices", need("invoice:read"), wrap(async (req, res) => {
    const w = where(), p = page(req, 200, 50);
    const sc = leadScope(req.user, w.vals);
    if (sc) w.raw(sc);
    const q = req.query;
    if (q.status) w.raw(`(${INV_STATUS}) = '${["pending", "partially_paid", "paid", "overdue", "cancelled", "refunded"].includes(q.status) ? q.status : "pending"}'`);
    if (q.booking) w.add("i.booking_id = ?", Number(q.booking));
    if (q.project) w.add("i.project_id = ?", parse(z_.uuid, q.project));
    if (q.from) w.add("i.due_date >= ?", dayStart(q.from));
    if (q.to) w.add("i.due_date <= ?", dayStart(q.to));
    if (q.search) w.add("(i.number ILIKE ? OR l.name ILIKE ?)", "%" + String(q.search).slice(0, 40) + "%");
    const from = "FROM invoices i JOIN leads l ON l.id=i.lead_id JOIN bookings b ON b.id=i.booking_id LEFT JOIN plots pl ON pl.id=b.plot_id LEFT JOIN units un ON un.id=b.unit_id LEFT JOIN projects pr ON pr.id=i.project_id";
    const [rows, total, sums] = await Promise.all([
      query(`SELECT i.id,i.number,i.milestone,i.amount::float8 AS amount,i.due_date,(${INV_STATUS}) AS status,l.name AS customer,pr.name AS project,COALESCE(pl.code,un.unit_no) AS item,i.booking_id,
        COALESCE((SELECT sum(CASE WHEN py.kind='refund' THEN -py.amount ELSE py.amount END) FROM payments py WHERE py.invoice_id=i.id),0)::float8 AS paid ${from}${w.sql()} ORDER BY i.due_date DESC, i.id DESC LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals),
      query(`SELECT count(*)::int AS n ${from}${w.sql()}`, w.vals),
      query(`SELECT COALESCE(sum(i.amount) FILTER (WHERE (${INV_STATUS}) IN ('pending','partially_paid','overdue')),0)::float8 AS open_amount,
              COALESCE(sum(i.amount) FILTER (WHERE (${INV_STATUS})='overdue'),0)::float8 AS overdue_amount ${from}${w.sql()}`, w.vals),
    ]);
    res.json({ items: rows.rows, total: total.rows[0].n, sums: sums.rows[0], page: p.page, limit: p.limit });
  }));
  r.post("/invoices", need("invoice:create"), wrap(async (req, res) => {
    const b = parse(z.object({ booking_id: z.coerce.number().int(), milestone: z_.req(60), description: z_.str(300), amount: z.coerce.number().positive().max(1e12), due_date: z.coerce.date() }), req.body);
    const id = await tx(async (db) => {
      const bk = (await db.query("SELECT b.*, l.assigned_to FROM bookings b JOIN leads l ON l.id=b.lead_id WHERE b.id=$1 FOR UPDATE OF b", [b.booking_id])).rows[0];
      if (!bk) throw notFound("Booking not found");
      await leadOr404(req, bk.lead_id, db);
      if (bk.status === "cancelled") throw bad("This booking is cancelled");
      const invoiced = Number((await db.query("SELECT COALESCE(sum(amount),0) AS s FROM invoices WHERE booking_id=$1 AND status NOT IN ('cancelled','refunded')", [b.booking_id])).rows[0].s);
      if (invoiced + b.amount > Number(bk.total) + 0.001) throw bad(`Invoices would exceed the booking total. ${money(Number(bk.total) - invoiced)} can still be invoiced.`);
      const { rows } = await db.query("INSERT INTO invoices(number,booking_id,lead_id,project_id,milestone,description,amount,due_date,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id",
        [await nextNo(db, "invoice_seq", "INV"), b.booking_id, bk.lead_id, bk.project_id, b.milestone, b.description ?? null, b.amount, b.due_date, req.user.id]);
      await activity(db, bk.lead_id, req.user.id, "payment", `Invoice raised: ${b.milestone} ${money(b.amount)}`);
      await audit(db, req, "create", "invoice", rows[0].id, { booking: b.booking_id, amount: b.amount });
      return rows[0].id;
    });
    res.status(201).json({ id });
  }));
  r.get("/invoices/:id", need("invoice:read"), wrap(async (req, res) => {
    const id = Number(req.params.id);
    const w = where(); w.add("i.id = ?", id);
    const sc = leadScope(req.user, w.vals); if (sc) w.raw(sc);
    const inv = (await query(`SELECT i.id,i.number,i.milestone,i.description,i.amount::float8 AS amount,i.due_date,i.issued_at,(${INV_STATUS}) AS status,i.booking_id,l.name AS customer,l.phone,l.email,pr.name AS project,COALESCE(pl.code,un.unit_no) AS item
      FROM invoices i JOIN leads l ON l.id=i.lead_id JOIN bookings b ON b.id=i.booking_id LEFT JOIN plots pl ON pl.id=b.plot_id LEFT JOIN units un ON un.id=b.unit_id LEFT JOIN projects pr ON pr.id=i.project_id${w.sql()}`, w.vals)).rows[0];
    if (!inv) throw notFound("Invoice not found");
    const pays = (await query("SELECT id,amount::float8 AS amount,method,reference,paid_at,kind,receipt_no FROM payments WHERE invoice_id=$1 ORDER BY paid_at", [id])).rows;
    const company = (await query("SELECT value FROM settings WHERE key='company'")).rows[0]?.value || {};
    res.json({ ...inv, payments: pays, company });
  }));
  r.post("/invoices/:id/cancel", need("invoice:update"), wrap(async (req, res) => {
    const id = Number(req.params.id);
    await tx(async (db) => {
      const inv = (await db.query("SELECT i.*, l.assigned_to FROM invoices i JOIN leads l ON l.id=i.lead_id WHERE i.id=$1 FOR UPDATE OF i", [id])).rows[0];
      if (!inv) throw notFound("Invoice not found");
      await leadOr404(req, inv.lead_id, db);
      if (inv.status === "cancelled") throw conflict("Already cancelled");
      const n = (await db.query("SELECT count(*)::int AS n FROM payments WHERE invoice_id=$1", [id])).rows[0].n;
      if (n) throw conflict("Payments exist for this invoice. Cancel the booking with a refund instead.");
      await db.query("UPDATE invoices SET status='cancelled', cancelled_at=now() WHERE id=$1", [id]);
      await audit(db, req, "cancel", "invoice", id);
    });
    res.json({ ok: true });
  }));
  r.get("/payments", need("payment:read"), wrap(async (req, res) => {
    const w = where(), p = page(req, 200, 50);
    const sc = leadScope(req.user, w.vals); if (sc) w.raw(sc);
    if (req.query.booking) w.add("p.booking_id = ?", Number(req.query.booking));
    if (req.query.from) w.add("p.paid_at >= ?", dayStart(req.query.from));
    if (req.query.to) w.add("p.paid_at < ?", dayEnd(req.query.to));
    const { rows } = await query(`SELECT p.id,p.amount::float8 AS amount,p.kind,p.method,p.reference,p.paid_at,p.receipt_no,i.number AS invoice,l.name AS customer,COALESCE(pl.code,un.unit_no) AS item
      FROM payments p JOIN bookings b ON b.id=p.booking_id JOIN leads l ON l.id=b.lead_id LEFT JOIN invoices i ON i.id=p.invoice_id LEFT JOIN plots pl ON pl.id=b.plot_id LEFT JOIN units un ON un.id=b.unit_id${w.sql()} ORDER BY p.paid_at DESC LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals);
    res.json(rows);
  }));
  r.post("/payments", need("payment:create"), wrap(async (req, res) => {
    const b = parse(z.object({ booking_id: z.coerce.number().int(), invoice_id: z.coerce.number().int().optional(), amount: z.coerce.number().positive().max(1e12), method: z_.str(30), reference: z_.str(80), paid_at: z_.date, note: z_.str(300) }), req.body);
    await idempotent(req, res, "payment", async () => {
      const out = await tx(async (db) => {
        const bk = (await db.query("SELECT b.*, l.name AS lead_name, l.assigned_to FROM bookings b JOIN leads l ON l.id=b.lead_id WHERE b.id=$1 FOR UPDATE OF b", [b.booking_id])).rows[0];
        if (!bk) throw notFound("Booking not found");
        await leadOr404(req, bk.lead_id, db);
        if (bk.status !== "active") throw conflict(`This booking is ${bk.status}`);
        const paid = Number((await db.query("SELECT COALESCE(sum(CASE WHEN kind='refund' THEN -amount ELSE amount END),0) AS s FROM payments WHERE booking_id=$1", [b.booking_id])).rows[0].s);
        if (paid + b.amount > Number(bk.total) + 0.001) throw bad(`Payment exceeds the balance of ${money(Number(bk.total) - paid)}`);
        let invoiceId = null;
        if (b.invoice_id) {
          const inv = (await db.query("SELECT * FROM invoices WHERE id=$1 AND booking_id=$2 FOR UPDATE", [b.invoice_id, b.booking_id])).rows[0];
          if (!inv) throw notFound("Invoice not found on this booking");
          if (["cancelled", "refunded", "paid"].includes(inv.status)) throw conflict(`This invoice is ${inv.status}`);
          const ip = Number((await db.query("SELECT COALESCE(sum(CASE WHEN kind='refund' THEN -amount ELSE amount END),0) AS s FROM payments WHERE invoice_id=$1", [inv.id])).rows[0].s);
          if (ip + b.amount > Number(inv.amount) + 0.001) throw bad(`Payment exceeds the invoice balance of ${money(Number(inv.amount) - ip)}`);
          invoiceId = inv.id;
        }
        const rno = await nextNo(db, "receipt_seq", "RCT");
        const { rows } = await db.query("INSERT INTO payments(booking_id,invoice_id,amount,method,reference,paid_at,receipt_no,note,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id",
          [b.booking_id, invoiceId, b.amount, b.method || "bank_transfer", b.reference ?? null, b.paid_at || new Date(), rno, b.note ?? null, req.user.id]);
        if (invoiceId) await refreshInvoice(db, invoiceId);
        await activity(db, bk.lead_id, req.user.id, "payment", `Payment ${money(b.amount)} received (${rno})`);
        await audit(db, req, "create", "payment", rows[0].id, { booking: b.booking_id, amount: b.amount, receipt: rno });
        if (paid + b.amount >= Number(bk.total) - 0.001) await finishBooking(db, req, bk);
        return { id: rows[0].id, receipt_no: rno };
      });
      return { status: 201, body: out };
    });
  }));
  r.get("/payments/:id/receipt", need("payment:read"), wrap(async (req, res) => {
    const id = Number(req.params.id);
    const w = where(); w.add("p.id = ?", id);
    const sc = leadScope(req.user, w.vals); if (sc) w.raw(sc);
    const p = (await query(`SELECT p.id,p.amount::float8 AS amount,p.kind,p.method,p.reference,p.paid_at,p.receipt_no,i.number AS invoice,l.name AS customer,l.phone,pr.name AS project,COALESCE(pl.code,un.unit_no) AS item,b.total::float8 AS booking_total,
        ${NET_PAID}::float8 AS paid_to_date
      FROM payments p JOIN bookings b ON b.id=p.booking_id JOIN leads l ON l.id=b.lead_id LEFT JOIN invoices i ON i.id=p.invoice_id LEFT JOIN plots pl ON pl.id=b.plot_id LEFT JOIN units un ON un.id=b.unit_id LEFT JOIN projects pr ON pr.id=b.project_id${w.sql()}`, w.vals)).rows[0];
    if (!p) throw notFound("Receipt not found");
    const company = (await query("SELECT value FROM settings WHERE key='company'")).rows[0]?.value || {};
    res.json({ ...p, company });
  }));

  // ================= partners, referrals, commissions =================
  r.get("/partners", need("partner:read"), wrap(async (_q, res) => {
    res.json((await query(`SELECT p.*, (SELECT count(*)::int FROM referrals r WHERE r.partner_id=p.id) AS referrals,
      (SELECT count(*)::int FROM leads l JOIN pipeline_stages s ON s.id=l.stage_id WHERE l.partner_id=p.id AND s.is_won) AS bookings,
      COALESCE((SELECT sum(amount) FROM commissions c WHERE c.partner_id=p.id AND c.status IN ('approved','paid')),0)::float8 AS approved,
      COALESCE((SELECT sum(amount) FROM commissions c WHERE c.partner_id=p.id AND c.status='paid'),0)::float8 AS paid FROM partners p ORDER BY p.created_at DESC`)).rows);
  }));
  r.post("/partners", need("partner:manage"), wrap(async (req, res) => {
    const b = parse(z.object({ name: z_.person, company: z_.str(120), phone: z_.phone, email: z.string().trim().toLowerCase().email(), rera_no: z_.str(40), commission_pct: z.coerce.number().min(0).max(100).optional(), password: strongPassword, branch_id: z_.intN }), req.body);
    const id = await tx(async (db) => {
      const u = await db.query("INSERT INTO users(name,email,phone,role,password_hash,branch_id) VALUES($1,$2,$3,'CHANNEL_PARTNER',$4,$5) RETURNING id", [b.name, b.email, b.phone ?? null, await bcrypt.hash(b.password, 12), b.branch_id ?? null])
        .catch((e) => { if (e.code === "23505") throw conflict("That email already has an account"); throw e; });
      const { rows } = await db.query("INSERT INTO partners(name,company,phone,email,rera_no,commission_pct,user_id,branch_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
        [b.name, b.company ?? null, b.phone ?? null, b.email, b.rera_no ?? null, b.commission_pct ?? 2, u.rows[0].id, b.branch_id ?? null]);
      await audit(db, req, "create", "partner", rows[0].id, { email: b.email });
      return rows[0].id;
    });
    res.status(201).json({ id });
  }));
  r.patch("/partners/:id", need("partner:manage"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ name: z_.str(120), company: z_.strN(120), phone: z_.phoneN, rera_no: z_.strN(40), commission_pct: z.coerce.number().min(0).max(100).optional(), status: z.enum(["pending", "active", "inactive"]).optional() }).strict(), req.body);
    await tx(async (db) => {
      const p = (await db.query("SELECT user_id FROM partners WHERE id=$1 FOR UPDATE", [id])).rows[0];
      if (!p) throw notFound("Partner not found");
      await db.query(`UPDATE partners SET name=COALESCE($2,name), company=CASE WHEN $3 THEN $4 ELSE company END, phone=CASE WHEN $5 THEN $6 ELSE phone END, rera_no=CASE WHEN $7 THEN $8 ELSE rera_no END, commission_pct=COALESCE($9,commission_pct), status=COALESCE($10,status) WHERE id=$1`,
        [id, b.name ?? null, "company" in b, b.company ?? null, "phone" in b, b.phone ?? null, "rera_no" in b, b.rera_no ?? null, b.commission_pct ?? null, b.status ?? null]);
      if (b.status && p.user_id) await db.query("UPDATE users SET active=$2 WHERE id=$1", [p.user_id, b.status === "active"]);
      await audit(db, req, "update", "partner", id, b);
    });
    res.json({ ok: true });
  }));
  const myPartner = async (req) => {
    const p = (await query("SELECT * FROM partners WHERE user_id=$1", [req.user.id])).rows[0];
    if (!p || p.status !== "active") throw bad("Your partner account is not active");
    return p;
  };
  const REF_STATUS = `CASE WHEN r.status IN ('duplicate','rejected') THEN r.status WHEN s.name IS NULL THEN r.status WHEN s.is_won THEN 'booked' WHEN s.name='Site visit' THEN 'site_visit' WHEN s.name IN ('Qualified','Negotiation') THEN 'qualified' WHEN s.name='Contacted' THEN 'contacted' WHEN s.is_lost THEN 'rejected' ELSE 'submitted' END`;
  r.get("/referrals", wrap(async (req, res) => {
    const w = where();
    if (can(req, "referral:read")) { if (req.query.partner) w.add("r.partner_id = ?", parse(z_.uuid, req.query.partner)); }
    else if (can(req, "referral:read_own")) w.add("r.partner_id = (SELECT id FROM partners WHERE user_id = ?)", req.user.id);
    else throw bad("Not available");
    const own = !can(req, "referral:read");
    const rows = (await query(`SELECT r.id,r.partner_id,pa.name AS partner,r.customer_name,r.phone,r.email,r.project_id,pr.name AS project,r.notes,(${REF_STATUS}) AS status,r.created_at
      FROM referrals r JOIN partners pa ON pa.id=r.partner_id LEFT JOIN projects pr ON pr.id=r.project_id LEFT JOIN leads l ON l.id=r.lead_id LEFT JOIN pipeline_stages s ON s.id=l.stage_id${w.sql()} ORDER BY r.created_at DESC LIMIT 300`, w.vals)).rows;
    // Partners see their own submissions only, without internal notes or CRM details.
    res.json(own ? rows.map(({ id, customer_name, project, status, created_at }) => ({ id, customer_name, project, status, created_at })) : rows);
  }));
  r.post("/referrals", need("referral:create"), wrap(async (req, res) => {
    const b = parse(z.object({ customer_name: z_.person, phone: z_.phone, email: z_.email, project_id: z_.idO, notes: z_.str(500) }).refine((v) => v.phone || v.email, { message: "phone or email is required" }), req.body);
    const partner = await myPartner(req);
    const out = await tx(async (db) => {
      const dup = await findDuplicate(db, b.phone, b.email);
      if (dup) {
        const { rows } = await db.query("INSERT INTO referrals(partner_id,customer_name,phone,email,project_id,notes,status) VALUES($1,$2,$3,$4,$5,$6,'duplicate') RETURNING id", [partner.id, b.customer_name, b.phone ?? null, b.email ?? null, b.project_id ?? null, b.notes ?? null])
          .catch((e) => { if (e.code === "23505") throw conflict("You already submitted this customer"); throw e; });
        await audit(db, req, "duplicate", "referral", rows[0].id);
        return { id: rows[0].id, duplicate: true };
      }
      const ref = await db.query("INSERT INTO referrals(partner_id,customer_name,phone,email,project_id,notes) VALUES($1,$2,$3,$4,$5,$6) RETURNING id", [partner.id, b.customer_name, b.phone ?? null, b.email ?? null, b.project_id ?? null, b.notes ?? null])
        .catch((e) => { if (e.code === "23505") throw conflict("You already submitted this customer"); throw e; });
      const stage = (await db.query("SELECT id FROM pipeline_stages ORDER BY position LIMIT 1")).rows[0].id;
      const assignee = await pickAssignee(db, { user: { branch_id: partner.branch_id } });
      const lead = await db.query(`INSERT INTO leads(name,phone,email,phone_norm,email_norm,source,stage_id,assigned_to,project_id,notes,score,partner_id,referral_id,created_by)
        VALUES($1,$2,$3,$4,$5,'partner',$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [b.customer_name, b.phone ?? null, b.email ?? null, normPhone(b.phone), normEmail(b.email), stage, assignee, b.project_id ?? null, b.notes ?? null, scoreOf({ source: "partner", phone: b.phone, email: b.email, project_id: b.project_id }), partner.id, ref.rows[0].id, req.user.id]);
      await db.query("UPDATE referrals SET lead_id=$2 WHERE id=$1", [ref.rows[0].id, lead.rows[0].id]);
      await activity(db, lead.rows[0].id, req.user.id, "system", `Referred by partner ${partner.name}`);
      await notify(db, [assignee, ...(await managersOf(db, assignee || req.user.id))], "new_lead", "New partner referral: " + b.customer_name, partner.name, "/crm/leads/" + lead.rows[0].id);
      await audit(db, req, "create", "referral", ref.rows[0].id);
      return { id: ref.rows[0].id, duplicate: false };
    });
    res.status(201).json(out);
  }));
  r.get("/commissions", wrap(async (req, res) => {
    const w = where();
    if (can(req, "commission:read")) { if (req.query.partner) w.add("c.partner_id = ?", parse(z_.uuid, req.query.partner)); if (req.query.status) w.add("c.status = ?", String(req.query.status)); }
    else if (can(req, "commission:read_own")) w.add("c.partner_id = (SELECT id FROM partners WHERE user_id = ?)", req.user.id);
    else throw bad("Not available");
    const rows = (await query(`SELECT c.id,c.partner_id,pa.name AS partner,c.milestone,c.percent::float8 AS percent,c.amount::float8 AS amount,c.status,c.approved_at,c.paid_at,c.paid_ref,c.created_at,
        COALESCE(pl.code,un.unit_no) AS item, l.name AS customer
      FROM commissions c JOIN partners pa ON pa.id=c.partner_id LEFT JOIN bookings b ON b.id=c.booking_id LEFT JOIN plots pl ON pl.id=b.plot_id LEFT JOIN units un ON un.id=b.unit_id LEFT JOIN leads l ON l.id=b.lead_id${w.sql()} ORDER BY c.created_at DESC LIMIT 300`, w.vals)).rows;
    res.json(can(req, "commission:read") ? rows : rows.map(({ customer, ...x }) => x));
  }));
  r.post("/commissions/:id/approve", need("commission:approve"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const x = await query("UPDATE commissions SET status='approved', approved_by=$2, approved_at=now() WHERE id=$1 AND status='pending'", [id, req.user.id]);
    if (!(x.affectedRows ?? x.rowCount)) throw conflict("Only pending commissions can be approved");
    await audit({ query }, req, "approve", "commission", id);
    res.json({ ok: true });
  }));
  r.post("/commissions/:id/pay", need("commission:pay"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ paid_ref: z_.req(80) }), req.body);
    const x = await query("UPDATE commissions SET status='paid', paid_at=now(), paid_ref=$2 WHERE id=$1 AND status='approved'", [id, b.paid_ref]);
    if (!(x.affectedRows ?? x.rowCount)) throw conflict("Only approved commissions can be paid");
    await audit({ query }, req, "pay", "commission", id, { ref: b.paid_ref });
    res.json({ ok: true });
  }));
  r.get("/partner/summary", wrap(async (req, res) => {
    if (req.user.role !== ROLES.CHANNEL_PARTNER) throw bad("Not available");
    const p = (await query("SELECT id,name,company,commission_pct::float8 AS commission_pct,status FROM partners WHERE user_id=$1", [req.user.id])).rows[0];
    if (!p) throw notFound("Partner profile not found");
    const [refs, comm] = await Promise.all([
      query(`SELECT (${REF_STATUS}) AS status, count(*)::int AS n FROM referrals r LEFT JOIN leads l ON l.id=r.lead_id LEFT JOIN pipeline_stages s ON s.id=l.stage_id WHERE r.partner_id=$1 GROUP BY 1`, [p.id]),
      query("SELECT status, COALESCE(sum(amount),0)::float8 AS amount FROM commissions WHERE partner_id=$1 GROUP BY status", [p.id]),
    ]);
    res.json({ partner: p, referrals: Object.fromEntries(refs.rows.map((x) => [x.status, x.n])), commissions: Object.fromEntries(comm.rows.map((x) => [x.status, x.amount])) });
  }));

  api.use(r);
}
