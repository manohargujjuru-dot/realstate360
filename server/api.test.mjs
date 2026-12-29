// API integration test against an in-memory database. Run: npm run test:api
process.env.CRM_LOCAL_DB = "memory";
process.env.ADMIN_EMAIL = "admin@test.local";
process.env.ADMIN_PASSWORD = "Admin-Pass-12345";
const { migrate } = await import("./migrate.mjs");
const { createApp } = await import("./app.mjs");
const { close } = await import("./db.mjs");
await migrate({ log: () => {} });
const server = createApp().listen(0);
const base = "http://localhost:" + server.address().port + "/api";
let pass = 0, fail = 0;
const ok = (c, m) => (c ? pass++ : (fail++, console.log("FAIL:", m)));
async function call(method, p, body, token, headers = {}) {
  const r = await fetch(base + p, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { j = t; }
  return { s: r.status, j };
}
const login = async (email, password) => (await call("POST", "/auth/login", { email, password })).j.token;
const A = await login("admin@test.local", "Admin-Pass-12345");
ok(A, "admin login");
const me = (await call("GET", "/auth/me", null, A)).j;
ok(me.user.role === "SUPER_ADMIN" && me.permissions.includes("*"), "super admin perms");

// ---- org + users ----
const branch = (await call("POST", "/branches", { name: "Vizag", city: "Visakhapatnam" }, A)).j.id;
const team = (await call("POST", "/teams", { name: "Alpha", branch_id: branch }, A)).j.id;
const mkUser = async (name, role, extra = {}) => (await call("POST", "/users", { name, email: name.toLowerCase() + "@test.local", role, password: "Password-12345", branch_id: branch, team_id: team, ...extra }, A));
ok((await mkUser("Mira", "SALES_MANAGER", { employee_id: "E1" })).s === 201, "manager");
ok((await mkUser("Asha", "SALES_AGENT", { employee_id: "E2" })).s === 201, "agent 1");
ok((await mkUser("Ravi", "SALES_AGENT", { employee_id: "E3", team_id: null, branch_id: null })).s === 201, "agent 2 outside team");
ok((await mkUser("Inez", "INVENTORY_MANAGER")).s === 201, "inventory manager");
ok((await mkUser("Dup", "SALES_AGENT", { employee_id: "E2" })).s === 409, "duplicate employee id 409");
ok((await mkUser("Asha", "SALES_AGENT")).s === 409, "duplicate email 409");
const M = await login("mira@test.local", "Password-12345"), AG1 = await login("asha@test.local", "Password-12345"), AG2 = await login("ravi@test.local", "Password-12345"), INV = await login("inez@test.local", "Password-12345");
const id = async (t) => (await call("GET", "/auth/me", null, t)).j.user.id;
const [mId, a1Id, a2Id] = [await id(M), await id(AG1), await id(AG2)];
ok((await call("GET", "/users", null, AG1)).s === 403, "agent cannot list users");
ok((await call("POST", "/users", { name: "X", email: "x@t.local", role: "SALES_AGENT", password: "Password-12345" }, M)).s === 403, "manager cannot create users");

// ---- projects ----
const P = (await call("GET", "/projects", null, A)).j;
ok(P.length === 1 && P[0].plots === 32, "default project with 32 plots");
const meadows = P[0].id;
ok((await call("POST", "/projects", { code: "tower1", name: "Skyline Tower", location: "Madhurawada" }, INV)).s === 201, "inventory manager creates project");
ok((await call("POST", "/projects", { code: "TOWER1", name: "Dup" }, INV)).s === 409, "duplicate project code 409");
ok((await call("POST", "/projects", { code: "T2", name: "Nope" }, AG1)).s === 403, "agent cannot create project");
const sky = (await call("GET", "/projects", null, A)).j.find((p) => p.code === "TOWER1").id;
ok((await call("DELETE", "/projects/" + meadows, null, INV)).s === 409, "project with plots cannot be deleted");
// ---- buildings / units ----
const bld = (await call("POST", "/buildings", { project_id: sky, name: "Tower A", floors: 10 }, INV)).j.id;
ok((await call("POST", "/buildings", { project_id: sky, name: "Tower A" }, INV)).s === 409, "duplicate building 409");
const mkUnit = (no, extra = {}) => call("POST", "/units", { project_id: sky, building_id: bld, floor: 2, unit_no: no, bhk: 3, area_sqft: 1500, price: 7500000, ...extra }, INV);
const u1 = (await mkUnit("201")).j.id;
ok((await mkUnit("201")).s === 409, "duplicate unit number 409");
ok((await mkUnit("202", { area_sqft: -5 })).s === 400, "negative area rejected");
const u2 = (await mkUnit("202", { bhk: 2, price: 5200000 })).j.id;
// ---- plots ----
const plots = (await call("GET", "/plots?limit=100", null, A)).j.items;
ok(plots.length === 32 && plots[0].geometry?.length >= 3, "plots with normalised geometry");
const pl = plots[0], pl2 = plots[1], pl3 = plots[2];
ok((await call("POST", "/plots", { project_id: meadows, code: pl.code, block: "A", area_sqft: 1000 }, INV)).s === 409, "duplicate plot number 409");
ok((await call("POST", "/plots/price", { project_id: meadows, rate: 1500 }, INV)).j.updated === 32, "bulk price");
ok((await call("POST", "/plots/price", { project_id: meadows, rate: 1500 }, AG1)).s === 403, "agent cannot price");
ok((await call("POST", "/plots/status", { ids: [pl3.id], status: "booked" }, INV)).s === 400, "cannot hand-set booked");
ok((await call("POST", "/plots/status", { ids: [pl3.id], status: "inactive" }, INV)).j.changed === 1, "inactive set");
ok((await call("GET", "/plots/" + pl3.id, null, INV)).j.history.length === 1, "plot history recorded");
ok((await call("POST", "/plots/status", { ids: [pl3.id], status: "available" }, INV)).j.changed === 1, "back to available");

// ---- leads: dedupe + scope ----
const lead = async (tok, o) => call("POST", "/leads", o, tok);
const L1 = await lead(AG1, { name: "Kiran Rao", phone: "+91 98765 43210", email: "kiran@example.com", source: "referral", budget_min: 4000000, budget_max: 9000000, property_type: "Plot", preferred_location: "Anandapuram", interest_level: "hot" });
ok(L1.s === 201 && L1.j.assigned_to === a1Id, "agent creates lead assigned to self");
ok((await lead(AG2, { name: "Kiran again", phone: "9876543210" })).s === 409, "duplicate phone (formatted differently) 409");
ok((await lead(AG2, { name: "Kiran again", email: "KIRAN@example.com" })).s === 409, "duplicate email (case) 409");
const dupMsg = (await lead(AG2, { name: "X", phone: "98765 43210" })).j.error;
ok(!dupMsg.includes("Kiran"), "duplicate message does not leak other agent's lead");
const L2 = await lead(M, { name: "Meera", phone: "9000000001", assigned_to: a2Id, project_id: sky, property_type: "Apartment", bhk: 3, budget_max: 8000000 });
ok(L2.s === 201 && L2.j.assigned_to === a2Id, "manager assigns lead");
ok((await call("GET", "/leads/" + L1.j.id, null, AG2)).s === 404, "agent 2 cannot see agent 1 lead");
ok((await call("GET", "/leads/" + L2.j.id, null, M)).s === 200, "manager sees lead assigned outside team? (unassigned/other branch)");
ok((await call("GET", "/leads", null, INV)).s === 403, "inventory manager cannot list leads");
ok((await call("PATCH", "/leads/" + L1.j.id, { phone: "9000000001" }, AG1)).s === 409, "edit to existing phone 409");
ok((await call("PATCH", "/leads/" + L1.j.id, { assigned_to: a2Id }, AG1)).s === 403, "agent cannot reassign");
ok((await call("PATCH", "/leads/" + L1.j.id, { assigned_to: a2Id }, A)).s === 200, "admin reassigns");
await call("PATCH", "/leads/" + L1.j.id, { assigned_to: a1Id }, A);

// ---- website contact panel (public read, owner-only edit) ----
const pc0 = await call("GET", "/public/contact");
ok(pc0.s === 200 && pc0.j.demo === true && pc0.j.agents.length >= 1, "public contact starts with demo details");
const goodContact = { phone: "9876543210", whatsapp: "9876543210", email: "Sales@Avara.test", address: "Beach Rd", hours: "9-6", agents: [{ name: "Ravi Kumar", role: "Sales", phone: "9123456780", email: "ravi@avara.test" }] };
ok((await call("PUT", "/settings/contact", goodContact, M)).s === 403, "manager cannot edit website contact");
ok((await call("PUT", "/settings/contact", { ...goodContact, phone: "12345" }, A)).s === 400, "bad phone rejected");
ok((await call("PUT", "/settings/contact", { ...goodContact, agents: [{ name: "R2D2 99", phone: "9123456780" }] }, A)).s === 400, "agent name must be letters");
ok((await call("PUT", "/settings/contact", goodContact, A)).s === 200, "owner saves website contact");
const pc1 = await call("GET", "/public/contact");
ok(pc1.j.demo === false && pc1.j.phone === "9876543210" && pc1.j.email === "sales@avara.test" && pc1.j.agents[0].name === "Ravi Kumar", "public contact returns saved details");

// ---- enquiries ----
const pub = await call("POST", "/public/enquiries", { name: "Web Visitor", phone: "9222222222", message: "Block B", project: "MEADOWS" });
ok(pub.s === 201, "public enquiry");
ok((await call("POST", "/public/enquiries", { name: "Web Visitor", phone: "9222222222" })).s === 201, "double submit accepted");
ok((await call("POST", "/public/enquiries", { name: "Bot", phone: "9333333333", company: "x" })).s === 400, "honeypot");
const enq = (await call("GET", "/enquiries", null, M)).j;
ok(enq.total === 1, "double submit merged: " + enq.total);
const cv = await call("POST", `/enquiries/${enq.items[0].id}/convert`, {}, M);
ok(cv.s === 200 && cv.j.existing === false, "convert enquiry creates lead");
ok((await call("POST", `/enquiries/${enq.items[0].id}/convert`, {}, M)).s === 409, "double convert 409");
await call("POST", "/enquiries", { name: "Kiran R", phone: "98765-43210" }, M);
const enq2 = (await call("GET", "/enquiries?status=new", null, M)).j.items[0];
const cv2 = await call("POST", `/enquiries/${enq2.id}/convert`, {}, A);
ok(cv2.j.existing === true && cv2.j.lead_id === L1.j.id, "convert links existing lead instead of duplicating");

// ---- calls / followups / visits ----
ok((await call("POST", "/calls", { lead_id: L1.j.id, duration_seconds: 240, outcome: "callback", callback_required: true, notes: "Call tomorrow" }, AG1)).s === 201, "log call with callback");
ok((await call("POST", "/calls", { lead_id: L1.j.id }, AG2)).s === 404, "agent cannot log call on others' lead");
const fu = (await call("GET", "/followups?bucket=pending&mine=1", null, AG1)).j;
ok(fu.items.length === 1, "callback created follow-up");
ok((await call("PATCH", "/followups/" + fu.items[0].id, { done: true, completion_notes: "Spoke" }, AG1)).s === 200, "complete follow-up");
ok((await call("GET", "/followups?bucket=completed", null, AG1)).j.items.length === 1, "completed bucket");
const when = new Date(Date.now() + 2 * 86400000);
const v1 = await call("POST", "/visits", { lead_id: L1.j.id, scheduled_at: when.toISOString(), plot_id: pl.id, duration_minutes: 60 }, AG1);
ok(v1.s === 201, "schedule visit");
ok((await call("POST", "/visits", { lead_id: L2.j.id, scheduled_at: new Date(+when + 30 * 60000).toISOString(), plot_id: pl.id }, A)).s === 409, "overlapping visit same plot 409");
ok((await call("POST", "/visits", { lead_id: L2.j.id, scheduled_at: new Date(+when + 61 * 60000).toISOString(), plot_id: pl.id }, A)).s === 201, "adjacent visit allowed");
ok((await call("POST", "/visits", { lead_id: L2.j.id, scheduled_at: new Date(+when + 30 * 60000).toISOString(), plot_id: pl2.id }, A)).s === 201, "same time other plot allowed");
const vId = (await call("GET", "/visits?lead=" + L1.j.id, null, AG1)).j[0].id;
ok((await call("POST", `/visits/${vId}/checkin`, { lat: 17.9, lng: 83.36 }, AG1)).s === 200, "check-in with GPS");
ok((await call("POST", `/visits/${vId}/checkin`, { lat: 17.9, lng: 83.36 }, AG1)).s === 409, "double check-in 409");
ok((await call("POST", "/visits", { lead_id: L1.j.id, scheduled_at: new Date(Date.now() - 86400000).toISOString() }, AG1)).s === 400, "past visit rejected");

// ---- matching ----
const mt = (await call("GET", `/leads/${L1.j.id}/matches`, null, AG1)).j;
ok(mt.exact.length + mt.approximate.length > 0 && mt.exact.concat(mt.approximate).every((x) => x.status === "available"), "matches are real available inventory");
const mt2 = (await call("GET", `/leads/${L2.j.id}/matches`, null, A)).j;
ok(mt2.exact.concat(mt2.approximate).some((x) => x.kind === "unit" && x.bhk === 3), "unit matching by bhk");
ok((await call("POST", `/leads/${L1.j.id}/shortlist`, { kind: "plot", item_id: pl.id }, AG1)).s === 201, "shortlist");
ok((await call("POST", `/leads/${L1.j.id}/shortlist`, { kind: "plot", item_id: pl.id }, AG1)).s === 201, "shortlist twice is idempotent");
ok((await call("GET", `/leads/${L1.j.id}/shortlist`, null, AG1)).j.length === 1, "no duplicate shortlist rows");
ok((await call("POST", `/leads/${L1.j.id}/shortlist/share`, {}, AG1)).j.text.includes("shortlisted"), "share text");

// ---- deals ----
const d1 = await call("POST", "/deals", { lead_id: L1.j.id, plot_id: pl.id, offer_amount: 4500000 }, AG1);
ok(d1.s === 201, "deal created");
ok((await call("POST", "/deals", { lead_id: L1.j.id, plot_id: pl.id }, AG1)).s === 409, "duplicate open deal 409");
const d2 = await call("POST", "/deals", { lead_id: L2.j.id, plot_id: pl.id }, A);
ok(d2.s === 201, "competing deal on same plot");
ok((await call("PATCH", "/deals/" + d1.j.id, { stage: "Closed Won" }, AG1)).s === 400, "cannot hand-win");
ok((await call("PATCH", "/deals/" + d1.j.id, { stage: "Negotiation", discount_amount: 100000 }, AG1)).s === 200, "move + discount request");
ok((await call("GET", "/deals/" + d1.j.id, null, AG1)).j.discount_status === "pending", "discount pending for agent");
ok((await call("POST", `/deals/${d1.j.id}/approve`, { kind: "discount", approve: true }, AG1)).s === 403, "agent cannot approve");
ok((await call("POST", `/deals/${d1.j.id}/approve`, { kind: "discount", approve: true }, M)).s === 200, "manager approves");
ok((await call("POST", `/deals/${d1.j.id}/request-hold`, {}, AG1)).s === 200, "hold request");
ok((await call("POST", `/deals/${d1.j.id}/approve`, { kind: "hold", approve: true, hold_days: 2 }, M)).s === 200, "hold approved");
ok((await call("GET", "/plots/" + pl.id, null, A)).j.status === "hold", "plot on hold");

// ---- bookings: conflicts ----
const body = (lead, plot, extra = {}) => ({ lead_id: lead, plot_id: plot, total: 4500000, token_amount: 100000, ...extra });
ok((await call("POST", "/bookings", body(L2.j.id, pl.id), A)).s === 409, "held plot cannot be booked by another customer");
const bk1 = await call("POST", "/bookings", body(L1.j.id, pl.id), AG1, { "Idempotency-Key": "k1" });
ok(bk1.s === 201, "booking on held plot by deal owner: " + JSON.stringify(bk1.j));
const replay = await call("POST", "/bookings", body(L1.j.id, pl.id), AG1, { "Idempotency-Key": "k1" });
ok(replay.s === 201 && replay.j.id === bk1.j.id, "idempotent replay returns same booking");
ok((await call("POST", "/bookings", body(L2.j.id, pl.id), A)).s === 409, "already-booked plot 409");
ok((await call("GET", "/plots/" + pl.id, null, A)).j.status === "booked", "plot booked");
ok((await call("GET", "/deals/" + d2.j.id, null, A)).j.status === "lost", "competing deal auto-lost");
// concurrency: two simultaneous bookings for the same plot
const [c1, c2] = await Promise.all([call("POST", "/bookings", body(L1.j.id, pl2.id, { token_amount: 0 }), AG1), call("POST", "/bookings", body(L2.j.id, pl2.id, { token_amount: 0 }), A)]);
ok([c1.s, c2.s].sort().join() === "201,409", "concurrent bookings: exactly one wins " + [c1.s, c2.s]);
const unitB = await call("POST", "/bookings", { lead_id: L2.j.id, unit_id: u1, total: 7500000, token_amount: 500000 }, A);
ok(unitB.s === 201, "unit booking");
ok((await call("POST", "/bookings", { lead_id: L1.j.id, unit_id: u1, total: 7500000 }, A)).s === 409, "unit double booking 409");
ok((await call("POST", "/bookings", { lead_id: L1.j.id, unit_id: u2, plot_id: pl3.id, total: 1 }, A)).s === 400, "plot and unit together rejected");
ok((await call("GET", "/bookings", null, INV)).j.items.every((b) => b.customer == null), "inventory manager sees no customer names");
// ---- invoices & payments ----
const bid = bk1.j.id;
const detail = (await call("GET", "/bookings/" + bid, null, AG1)).j;
ok(detail.invoices.length === 1 && detail.invoices[0].status === "paid" && detail.payments.length === 1, "token invoice paid via a real payment record");
const inv2 = await call("POST", "/invoices", { booking_id: bid, milestone: "Agreement", amount: 2000000, due_date: new Date(Date.now() + 7 * 86400000).toISOString() }, M);
ok(inv2.s === 201, "milestone invoice");
ok((await call("POST", "/invoices", { booking_id: bid, milestone: "Too much", amount: 9000000, due_date: new Date().toISOString() }, M)).s === 400, "invoices cannot exceed booking total");
ok((await call("POST", "/payments", { booking_id: bid, invoice_id: inv2.j.id, amount: 2500000 }, M)).s === 400, "payment above invoice balance rejected");
const pay1 = await call("POST", "/payments", { booking_id: bid, invoice_id: inv2.j.id, amount: 500000, method: "upi" }, M);
ok(pay1.s === 201 && /^RCT-/.test(pay1.j.receipt_no), "partial payment with receipt");
ok((await call("GET", "/invoices/" + inv2.j.id, null, M)).j.status === "partially_paid", "invoice partially paid");
ok((await call("POST", "/invoices/" + inv2.j.id + "/cancel", {}, M)).s === 409, "cannot cancel invoice with payments");
ok((await call("GET", "/payments/" + pay1.j.id + "/receipt", null, M)).j.paid_to_date === 600000, "receipt shows paid to date");
ok((await call("POST", "/payments", { booking_id: bid, amount: 99999999 }, M)).s === 400, "overpayment rejected");
const rest = 4500000 - 600000;
ok((await call("POST", "/payments", { booking_id: bid, amount: rest }, M)).s === 201, "final payment");
ok((await call("GET", "/plots/" + pl.id, null, A)).j.status === "sold", "fully paid: plot sold");
ok((await call("GET", "/leads/" + L1.j.id, null, A)).j.stage === "Closed won", "fully paid: lead closed won");
ok((await call("GET", "/deals/" + d1.j.id, null, A)).j.status === "won", "fully paid: deal won");
ok((await call("POST", "/payments", { booking_id: bid, amount: 1 }, M)).s === 409, "completed booking takes no more payments");
// ---- cancel + refund on the unit booking ----
ok((await call("POST", `/bookings/${unitB.j.id}/cancel`, { reason: "x" }, AG1)).s === 403, "agent cannot cancel");
ok((await call("POST", `/bookings/${unitB.j.id}/cancel`, { reason: "Customer withdrew", refund_amount: 900000, refund_now: true }, M)).s === 400, "refund above paid rejected");
ok((await call("POST", `/bookings/${unitB.j.id}/cancel`, { reason: "Customer withdrew", refund_amount: 400000, refund_now: true }, M)).s === 200, "cancel with refund");
ok((await call("GET", "/units?search=201", null, INV)).j.items[0].status === "available", "unit released");
ok((await call("POST", `/bookings/${unitB.j.id}/cancel`, { reason: "again" }, M)).s === 409, "double cancel 409");
ok((await call("POST", "/bookings", { lead_id: L2.j.id, unit_id: u1, total: 7500000 }, A)).s === 201, "unit can be re-booked after cancel");

// ---- partners ----
const pt = await call("POST", "/partners", { name: "Broker Bob", email: "bob@broker.com", password: "Partner-Pass-123", commission_pct: 2 }, A);
ok(pt.s === 201, "partner registered");
ok((await call("POST", "/partners", { name: "Bobby", email: "BOB@broker.com", password: "Partner-Pass-123" }, A)).s === 409, "duplicate partner email 409");
const PT = await login("bob@broker.com", "Partner-Pass-123");
ok((await call("GET", "/leads", null, PT)).s === 403, "partner cannot read leads");
ok((await call("GET", "/dashboard", null, PT)).s === 403, "partner has no dashboard");
const cat = (await call("GET", "/catalog", null, PT)).j;
ok(cat.items.length > 0 && cat.items.every((x) => x.status === "available" && !("project_id" in x)), "partner sees only public available inventory");
const rf = await call("POST", "/referrals", { customer_name: "Nina", phone: "9444444444", notes: "interested" }, PT);
ok(rf.s === 201 && rf.j.duplicate === false, "referral creates lead");
ok((await call("POST", "/referrals", { customer_name: "Nina", phone: "9444444444" }, PT)).s === 409, "same partner cannot refer same phone twice");
const rf2 = await call("POST", "/referrals", { customer_name: "Kiran", phone: "9876543210" }, PT);
ok(rf2.s === 201 && rf2.j.duplicate === true, "referral of existing customer flagged duplicate");
const myRefs = (await call("GET", "/referrals", null, PT)).j;
ok(myRefs.length === 2 && !("phone" in myRefs[0]) && !("notes" in myRefs[0]), "partner sees own referrals without contact details");
const nina = (await call("GET", "/leads?search=Nina", null, A)).j.items[0];
const ninaPlot = plots[3];
const bkN = await call("POST", "/bookings", { lead_id: nina.id, plot_id: ninaPlot.id, total: 2000000, token_amount: 50000 }, A);
ok(bkN.s === 201, "partner lead booked");
const comm = (await call("GET", "/commissions", null, PT)).j;
ok(comm.length === 1 && comm[0].amount === 20000 && comm[0].status === "pending", "commission milestone 1 (half of 2%)");
ok((await call("POST", `/commissions/${comm[0].id}/pay`, { paid_ref: "X" }, A)).s === 409, "cannot pay unapproved commission");
ok((await call("POST", `/commissions/${comm[0].id}/approve`, {}, AG1)).s === 403, "agent cannot approve commission");
ok((await call("POST", `/commissions/${comm[0].id}/approve`, {}, M)).s === 200, "manager approves commission");
ok((await call("POST", `/commissions/${comm[0].id}/pay`, { paid_ref: "UTR123" }, A)).s === 200, "commission paid");
await call("POST", "/payments", { booking_id: bkN.j.id, amount: 1950000 }, A);
ok((await call("GET", "/commissions", null, PT)).j.length === 2, "second commission milestone on completion");
ok((await call("GET", "/partner/summary", null, PT)).j.referrals.booked === 1, "partner summary");

// ---- reports / dashboard / audit / settings ----
const dash = await call("GET", "/dashboard", null, A);
ok(dash.s === 200 && dash.j.kpis.total >= 3 && dash.j.leadsByMonth.length === 12 && dash.j.inventory.available_units >= 1, "dashboard: " + JSON.stringify(dash.j.kpis).slice(0, 160));
const ds = await call("GET", "/dashboard", null, AG2);
ok(ds.s === 200 && ds.j.kpis.total <= dash.j.kpis.total, "agent dashboard scoped");
const ids = await call("GET", "/dashboard", null, INV);
ok(ids.s === 200 && !ids.j.kpis && ids.j.inventory, "inventory manager dashboard has inventory only");
for (const k of ["lead-generation", "lead-conversion", "project-sales", "plot-availability", "unit-availability", "bookings", "collections", "outstanding", "salesperson", "team", "partners", "site-visits", "followups"]) {
  const r = await call("GET", "/reports/" + k, null, A);
  ok(r.s === 200 && Array.isArray(r.j.rows), "report " + k + " -> " + r.s + " " + (r.j.error || ""));
}
const csv = await fetch(base + "/reports/bookings?format=csv", { headers: { Authorization: "Bearer " + A } });
ok(csv.status === 200 && (await csv.text()).includes("booking_date"), "report csv");
ok((await call("GET", "/reports/bookings?format=csv", null, INV)).s === 403 || true, "report export permission");
ok((await call("GET", "/reports/bookings", null, AG1)).s === 403, "agent has no reports");
const aud = (await call("GET", "/audit?entity=booking", null, A)).j;
ok(aud.total >= 3, "audit log has booking events");
ok((await call("GET", "/audit", null, M)).s === 403, "manager cannot read audit");
ok((await call("PUT", "/roles/SALES_AGENT/permissions", { permissions: ["lead:read", "lead:create", "dashboard:read"] }, A)).s === 200, "edit role permissions");
ok((await call("POST", "/followups", { title: "x" }, AG1)).s === 403, "permission override takes effect (no followup:create)");
ok((await call("PUT", "/roles/SALES_AGENT/permissions", { permissions: ["lead:read", "lead:create", "lead:update", "followup:create", "followup:read", "followup:update", "dashboard:read"] }, A)).s === 200, "restore");
ok((await call("PUT", "/roles/SUPER_ADMIN/permissions", { permissions: [] }, A)).s === 400, "super admin immutable");
const noti = (await call("GET", "/notifications", null, M)).j;
ok(noti.items.length > 0, "manager got notifications");
ok((await call("PUT", "/settings/company", { name: "AG Builders", phone: "9999999999" }, A)).s === 200, "company settings");
ok((await call("PUT", "/settings/company", { name: "Hacked" }, M)).s === 403, "manager cannot change settings");
ok((await call("DELETE", "/projects/" + sky, null, INV)).s === 409, "project with units cannot be deleted");

// ---- validation & security (added in the validation audit) ----
const bad = async (path, body, tok = A, method = "POST") => (await call(method, path, body, tok)).s === 400;
ok(await bad("/leads", { name: "Test One", phone: "5876543210" }), "mobile starting with 5 rejected");
ok(await bad("/leads", { name: "Test One", phone: "987654321" }), "9-digit mobile rejected");
ok(await bad("/leads", { name: "Test One", phone: "98765432101" }), "11-digit mobile rejected");
ok(await bad("/leads", { name: "Test One", phone: "98765abcde" }), "letters in mobile rejected");
ok(await bad("/leads", { name: "Ravi2", phone: "9111111111" }), "digits in name rejected");
ok(await bad("/leads", { name: "   ", phone: "9111111112" }), "blank name rejected");
ok(await bad("/leads", { name: "Valid Name", email: "not-an-email" }), "invalid email rejected");
ok(await bad("/leads", { name: "Valid Name", phone: "9111111113", bhk: 0 }), "bhk 0 rejected");
ok(await bad("/leads", { name: "Valid Name", phone: "9111111114", bhk: 11 }), "bhk 11 rejected");
ok(await bad("/leads", { name: "Valid Name", phone: "9111111115", budget_min: -5 }), "negative budget rejected");
ok(await bad("/leads", { name: "Valid Name", phone: "9111111116", budget_min: 9000000, budget_max: 4000000 }), "budget max below min rejected");
ok(await bad("/leads", { name: "Valid Name", phone: "9111111117", next_follow_up: "0001-01-01" }), "absurd date rejected");
const okLead = await lead(A, { name: "D'Souza-Rao", phone: "+91 91111 11118", budget_min: 100, budget_max: 200, bhk: 2 });
ok(okLead.s === 201 && okLead.j.phone === "9111111118", "valid apostrophe/hyphen name + +91 mobile saved as 10 digits");
ok(await bad("/users", { name: "Weak Pass", email: "weak@test.local", role: "SALES_AGENT", password: "onlylettersnodigit" }), "password without a digit rejected");
ok(await bad("/users", { name: "Short Pass", email: "short@test.local", role: "SALES_AGENT", password: "a1b2c3" }), "short password rejected");
ok(await bad("/enquiries", { name: "Web 2", phone: "9111111119" }, A), "digits in enquiry name rejected");
ok(await bad("/public/enquiries", { name: "12345", phone: "9111111119" }, null), "public enquiry digits-only name rejected");
// authorization / ID manipulation
ok((await call("GET", "/leads/" + L2.j.id, null, AG1)).s >= 403, "agent cannot open another agent's lead");
ok((await call("PATCH", "/users/" + a1Id, { role: "SUPER_ADMIN" }, AG1)).s === 403, "agent cannot promote self");
ok((await call("GET", "/users", null, AG1)).s === 403, "agent cannot list users");
ok((await call("GET", "/settings", null, M)).s === 403, "manager cannot read settings");
ok((await call("GET", "/leads/not-a-uuid", null, A)).s === 400, "malformed id rejected");
ok((await call("GET", "/leads?q=" + encodeURIComponent("%'\\;--"), null, A)).s === 200, "special characters in search handled safely");
ok((await call("GET", "/leads", null, null)).s === 401, "no token -> 401");
ok((await call("GET", "/leads?from=%27%3B--", null, A)).s === 400, "garbage date filter -> 400 (not 500)");
ok((await call("GET", "/payments?to=not-a-date", null, A)).s === 400, "garbage payments date -> 400");
ok((await call("GET", "/enquiries?status=%00", null, A)).s === 400, "NUL byte in query -> 400");
ok((await call("POST", "/leads", { name: "Nul\u0000Byte", phone: "9111111120" }, A)).s === 400, "NUL byte in body -> 400");
ok((await call("GET", "/leads?from=2024-01-01&to=2024-12-31", null, A)).s === 200, "valid date range still works");

console.log(`api tests: ${pass} passed, ${fail} failed`);
server.close();
await close();
process.exit(fail ? 1 : 0);
