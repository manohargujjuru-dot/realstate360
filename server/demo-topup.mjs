// npm run db:demo:topup — brings every CRM module up to FIVE demo records.
//
// * Idempotent: it counts the demo records already present and only adds the
//   difference, so running it again adds nothing.
// * Writes go through the real HTTP API (not raw SQL), so bookings reserve
//   plots, payments update invoices, audit logs are written, etc.
// * Never edits or deletes anything. Demo records are identifiable: they are
//   tied to demo customers, or carry the "[DEMO]" tag / @demo.avara email.
//
// Env: CRM_API_URL (default http://localhost:4000/api), DEMO_ADMIN_EMAIL,
// DEMO_ADMIN_PASSWORD (a Super Admin login), plus the usual DATABASE_URL for
// the read-only counts. Refuses to touch Neon unless CRM_ALLOW_DEMO=1.
import crypto from "node:crypto";
import { close, query, ready } from "./db.mjs";

let API = (process.env.CRM_API_URL || "").replace(/\/$/, "");
const TAG = "[DEMO]";
const TARGET = 5;

if ((await ready()) === "neon" && process.env.CRM_ALLOW_DEMO !== "1") {
  console.error("Refusing to add demo data to the Neon database. Set CRM_ALLOW_DEMO=1 to override.");
  process.exit(1);
}
const email = process.env.DEMO_ADMIN_EMAIL, password = process.env.DEMO_ADMIN_PASSWORD;
if (!email || !password) {
  console.error("Set DEMO_ADMIN_EMAIL and DEMO_ADMIN_PASSWORD (a Super Admin login).");
  process.exit(1);
}

async function call(method, path, body, extra = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}), ...extra },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${data.error || ""}`);
  return data;
}
// No CRM_API_URL: run the API inside this process (a local embedded database
// can only be opened by one process, and this keeps every write on the API path).
let inProcess = null;
if (!API) {
  const { createApp } = await import("./app.mjs");
  inProcess = await new Promise((done) => {
    const srv = createApp().listen(0, () => done(srv));
  });
  API = "http://127.0.0.1:" + inProcess.address().port + "/api";
}
let token = "";
token = (await call("POST", "/auth/login", { email, password })).token;

const one = async (sql, vals = []) => (await query(sql, vals)).rows;
const count = async (sql, vals = []) => (await one(sql, vals))[0].n;
const DEMO_LEAD = `(l.notes LIKE 'Sample lead%' OR l.notes LIKE '%${TAG}%')`;
const day = (d, h = 11) => {
  const t = new Date();
  t.setDate(t.getDate() + d);
  t.setHours(h, 0, 0, 0);
  return t.toISOString();
};
const report = [];
async function topUp(name, have, add) {
  const need = Math.max(0, TARGET - have);
  for (let i = 0; i < need; i++) await add(i);
  report.push(`${name.padEnd(12)} demo before ${have}, added ${need}`);
}

// ---- customers (leads)
const firstNames = ["Kiran Rao", "Bhavana Reddy", "Farhan Ali", "Gayatri Iyer", "Naveen Kumar"];
await topUp("leads", await count(`SELECT count(*)::int n FROM leads l WHERE ${DEMO_LEAD}`), (i) =>
  call("POST", "/leads", {
    name: firstNames[i],
    phone: "+91 9" + String(100000000 + Math.floor(Math.random() * 899999999)),
    source: ["website", "referral", "walk-in", "phone", "social"][i],
    interest_level: ["hot", "warm", "cold", "warm", "hot"][i],
    priority: ["high", "medium", "low", "medium", "high"][i],
    preferred_location: "Visakhapatnam",
    notes: TAG + " Demo customer for trying the CRM.",
  }),
);
const leads = await one(`SELECT l.id FROM leads l WHERE ${DEMO_LEAD} ORDER BY l.created_at`);
const leadAt = (i) => leads[i % leads.length].id;

// ---- enquiries
const enqNames = ["Sowmya P", "Rajesh Varma", "Anil Teja", "Hema Latha", "Vivek Nair"];
await topUp("enquiries", await count(`SELECT count(*)::int n FROM enquiries WHERE name LIKE 'Web Visitor%' OR message LIKE '%${TAG}%'`), (i) =>
  call("POST", "/enquiries", {
    name: enqNames[i],
    phone: "98" + String(40000000 + i * 1111111).slice(0, 8),
    message: TAG + " " + ["Price list for 30x40 plots", "Is a site visit possible on Sunday?", "Loan assistance available?", "Corner plot availability", "2BHK in Skyline Residences"][i],
    source: "website",
  }),
);

// ---- calls
await topUp("calls", await count(`SELECT count(*)::int n FROM calls c JOIN leads l ON l.id=c.lead_id WHERE ${DEMO_LEAD} OR c.notes LIKE '%${TAG}%'`), (i) =>
  call("POST", "/calls", {
    lead_id: leadAt(i),
    direction: i % 2 ? "inbound" : "outbound",
    duration_seconds: 90 + i * 45,
    outcome: ["connected", "callback", "connected", "no_answer", "connected"][i],
    notes: TAG + " " + ["Shared brochure", "Asked to call back after 6 pm", "Discussed budget", "No answer", "Confirmed site visit"][i],
  }),
);

// ---- follow-ups (tasks): spread over overdue / today / upcoming / undated
await topUp("follow-ups", await count(`SELECT count(*)::int n FROM tasks t LEFT JOIN leads l ON l.id=t.lead_id WHERE ${DEMO_LEAD} OR t.title LIKE '%${TAG}%'`), (i) =>
  call("POST", "/followups", {
    lead_id: leadAt(i),
    title: TAG + " " + ["Send price sheet", "Confirm visit time", "Share loan options", "Collect KYC documents", "Courtesy call"][i],
    due_at: [day(-1), day(0, 17), day(1), day(3), null][i],
    priority: ["high", "medium", "medium", "low", "low"][i],
  }),
);

// ---- site visits
const projects = await one("SELECT id FROM projects ORDER BY created_at");
await topUp("site visits", await count(`SELECT count(*)::int n FROM site_visits v JOIN leads l ON l.id=v.lead_id WHERE ${DEMO_LEAD} OR v.notes LIKE '%${TAG}%'`), (i) =>
  call("POST", "/visits", {
    lead_id: leadAt(i + 1),
    scheduled_at: day(i + 1, 10 + i),
    project_id: projects[i % projects.length]?.id,
    notes: TAG + " Demo site visit",
  }),
);

// ---- deals (pipeline)
const freePlots = await one("SELECT id, code FROM plots WHERE status='available' ORDER BY code");
let plotCursor = 0;
await topUp("deals", await count(`SELECT count(*)::int n FROM deals d JOIN leads l ON l.id=d.lead_id WHERE ${DEMO_LEAD} OR d.notes LIKE '%${TAG}%'`), (i) =>
  call("POST", "/deals", {
    lead_id: leadAt(i),
    plot_id: freePlots[plotCursor++]?.id,
    offer_amount: 3200000 + i * 250000,
    notes: TAG + " Demo deal",
  }),
);

// ---- bookings (reserves plots through the normal booking flow)
const bookable = await one("SELECT id FROM plots WHERE status='available' ORDER BY code DESC");
await topUp("bookings", await count(`SELECT count(*)::int n FROM bookings b JOIN leads l ON l.id=b.lead_id WHERE ${DEMO_LEAD} OR b.notes LIKE '%${TAG}%'`), (i) =>
  call("POST", "/bookings", {
    lead_id: leadAt(i),
    plot_id: bookable[i]?.id,
    total: 2800000 + i * 300000,
    token_amount: 100000,
    method: "bank_transfer",
    reference: "DEMO-BK-" + (i + 1),
    notes: TAG + " Demo booking",
  }),
);

// ---- payments against demo bookings
const demoBookings = await one(`SELECT b.id FROM bookings b JOIN leads l ON l.id=b.lead_id WHERE ${DEMO_LEAD} OR b.notes LIKE '%${TAG}%' ORDER BY b.id`);
await topUp("payments", await count(`SELECT count(*)::int n FROM payments p JOIN bookings b ON b.id=p.booking_id JOIN leads l ON l.id=b.lead_id WHERE ${DEMO_LEAD} OR p.note LIKE '%${TAG}%'`), (i) =>
  call(
    "POST",
    "/payments",
    { booking_id: demoBookings[i % demoBookings.length].id, amount: 50000 + i * 10000, method: ["upi", "bank_transfer", "cheque", "upi", "cash"][i], reference: "DEMO-PAY-" + (i + 1), note: TAG + " Demo instalment" },
    { "idempotency-key": "demo-topup-payment-" + i + "-" + demoBookings[i % demoBookings.length].id },
  ),
);

// ---- channel partners
const partnerNames = ["Sri Sai Realty", "Coastal Homes", "Vizag Property Point", "Green Acres Brokers", "Harbour Estates"];
await topUp("partners", await count("SELECT count(*)::int n FROM partners WHERE email LIKE '%@demo.avara' OR company LIKE '%[DEMO]%'"), (i) =>
  call("POST", "/partners", {
    name: partnerNames[i] + " (agent)",
    company: partnerNames[i] + " " + TAG,
    phone: "+91 97" + String(10000000 + i * 1234567).slice(0, 8),
    email: "partner" + (i + 1) + "@demo.avara",
    commission_pct: 1.5 + i * 0.25,
    password: crypto.randomBytes(12).toString("base64url"),
  }),
);

console.log(report.join("\n"));
inProcess?.close();
await close();
