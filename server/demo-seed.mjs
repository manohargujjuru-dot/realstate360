// npm run db:demo — loads clearly fake sample data so the CRM can be tried.
// Refuses to run against Neon unless CRM_ALLOW_DEMO=1. Never run automatically.
import bcrypt from "bcryptjs";
import { close, query, ready, tx } from "./db.mjs";
import { migrate } from "./migrate.mjs";

await migrate({ log: () => {} });
if ((await ready()) === "neon" && process.env.CRM_ALLOW_DEMO !== "1") {
  console.error("Refusing to add demo data to the Neon database. Set CRM_ALLOW_DEMO=1 to override.");
  process.exit(1);
}
if ((await query("SELECT count(*)::int n FROM leads")).rows[0].n > 0) {
  console.log("Leads already exist; skipping demo data.");
  await close();
  process.exit(0);
}
const names = ["Aarav Sharma", "Diya Reddy", "Vikram Rao", "Ananya Iyer", "Rohan Gupta", "Sneha Patel", "Karthik Naidu", "Meera Nair", "Arjun Das", "Priya Menon", "Rahul Varma", "Lakshmi Prasad", "Sai Kiran", "Nikhil Joshi", "Divya Kumar", "Harsha Vardhan", "Pooja Singh", "Manoj Babu", "Swathi Rani", "Ravi Teja", "Neha Kapoor", "Suresh Reddy", "Kavya Shetty", "Anil Kumar", "Tara Mehta"];
const sources = ["website", "referral", "walk-in", "phone", "social", "broker"];
const demoPassword = process.env.DEMO_PASSWORD || "Demo-Pass-2026";
const pw = await bcrypt.hash(demoPassword, 12);
await tx(async (db) => {
  const branch = (await db.query("SELECT id FROM branches ORDER BY id LIMIT 1")).rows[0].id;
  const team = (await db.query("INSERT INTO teams(name,branch_id) VALUES('Sales Alpha',$1) ON CONFLICT DO NOTHING RETURNING id", [branch])).rows[0]?.id
    ?? (await db.query("SELECT id FROM teams WHERE name='Sales Alpha'")).rows[0].id;
  const mk = async (n, e, role, emp) => (await db.query(
    "INSERT INTO users(name,email,role,password_hash,branch_id,team_id,employee_id,designation) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name RETURNING id",
    [n, e, role, pw, branch, team, emp, role === "SALES_MANAGER" ? "Team lead" : role === "SALES_AGENT" ? "Sales executive" : "Inventory manager"])).rows[0].id;
  const mgr = await mk("Meena Manager", "manager@demo.avara", "SALES_MANAGER", "EMP-001");
  const a1 = await mk("Asha Agent", "asha@demo.avara", "SALES_AGENT", "EMP-002");
  const a2 = await mk("Ravi Agent", "ravi@demo.avara", "SALES_AGENT", "EMP-003");
  await mk("Inez Inventory", "inventory@demo.avara", "INVENTORY_MANAGER", "EMP-004");
  const users = [mgr, a1, a2];
  const stages = (await db.query("SELECT id,name FROM pipeline_stages WHERE name NOT IN ('Booked','Closed won') ORDER BY position")).rows;
  const proj = (await db.query("SELECT id FROM projects WHERE code='MEADOWS'")).rows[0].id;
  // A second project with towers and units so apartments appear in the demo too.
  const sky = (await db.query("INSERT INTO projects(code,name,developer,location,type,status,amenities,total_units) VALUES('SKYLINE','Skyline Residences','AVARA Builders','Madhurawada, Visakhapatnam','Apartments','Active',$1,24) RETURNING id", [["Clubhouse", "Gym", "Power backup", "Covered parking"]])).rows[0].id;
  for (const tw of ["Tower A", "Tower B"]) {
    const b = (await db.query("INSERT INTO buildings(project_id,name,type,floors) VALUES($1,$2,'Apartment',6) RETURNING id", [sky, tw])).rows[0].id;
    for (let fl = 1; fl <= 6; fl++)
      for (const [i, bhk] of [[1, 2], [2, 3]]) {
        const area = bhk === 2 ? 1180 : 1560;
        await db.query("INSERT INTO units(project_id,building_id,floor,unit_no,property_type,bhk,area_sqft,price,facing,amenities) VALUES($1,$2,$3,$4,'Apartment',$5,$6,$7,$8,$9)",
          [sky, b, fl, `${tw.slice(-1)}-${fl}0${i}`, bhk, area, area * (5400 + fl * 40), ["North", "East", "South"][(fl + i) % 3], ["Balcony", "Modular kitchen"]]);
      }
  }
  for (const [i, name] of names.slice(0, Number(process.env.DEMO_LEADS) || names.length).entries()) {
    const stage = stages[i % stages.length];
    const when = new Date(Date.now() - ((i * 37) % 28) * 86400000 - i * 3600000);
    const phone = "+91 90000 " + String(10000 + i * 137).slice(0, 5);
    const email = name.split(" ")[0].toLowerCase() + i + "@example.com";
    const { rows } = await db.query(
      `INSERT INTO leads(name,phone,email,phone_norm,email_norm,source,stage_id,assigned_to,budget_min,budget_max,interested_block,priority,interest_level,property_type,bhk,preferred_location,project_id,score,notes,created_at,updated_at,next_follow_up,closed_at,lost_reason,created_by)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$20,$21,$22,$23,$24) RETURNING id`,
      [name, phone, email, phone.replace(/\D/g, "").slice(-10), email, sources[i % sources.length], stage.id, users[i % users.length], 2500000 + (i % 5) * 500000, 4000000 + (i % 5) * 800000, "ABCD"[i % 4],
        ["low", "medium", "high"][i % 3], ["cold", "warm", "hot"][i % 3], i % 3 === 0 ? "Apartment" : "Plot", i % 3 === 0 ? 2 + (i % 2) : null, "Visakhapatnam", i % 3 === 0 ? sky : proj,
        30 + ((i * 11) % 65), "Sample lead for demonstration.", when, i % 4 === 0 ? new Date(Date.now() - 86400000) : new Date(Date.now() + (i % 6) * 86400000),
        stage.name === "Closed lost" ? when : null, stage.name === "Closed lost" ? "Budget too high" : null, mgr]);
    const lid = rows[0].id;
    await db.query("INSERT INTO activities(lead_id,type,body,created_at) VALUES($1,'system','Sample lead created',$2)", [lid, when]);
    if (i % 2 === 0) await db.query("INSERT INTO calls(lead_id,user_id,called_at,duration_seconds,outcome,notes) VALUES($1,$2,$3,$4,$5,'Introductory call')", [lid, users[i % users.length], new Date(+when + 3600000), 120 + i * 20, ["connected", "no_answer", "callback"][i % 3]]);
    if (i % 3 === 0) await db.query("INSERT INTO tasks(lead_id,assigned_to,title,due_at,priority) VALUES($1,$2,'Follow up call',$3,'medium')", [lid, users[i % users.length], new Date(Date.now() + ((i % 5) - 1) * 86400000)]);
    if (stage.name === "Site visit") await db.query("INSERT INTO site_visits(lead_id,project_id,scheduled_at,assigned_to) VALUES($1,$2,$3,$4)", [lid, proj, new Date(Date.now() + ((i % 4) + 1) * 3600000 * 5), users[i % users.length]]);
    if (stage.name === "Negotiation") await db.query("INSERT INTO deals(lead_id,project_id,stage,offer_amount,assigned_to,created_by) VALUES($1,$2,'Negotiation',$3,$4,$5)", [lid, proj, 3500000 + i * 50000, users[i % users.length], mgr]);
  }
  for (const [n, p, m] of [["Web Visitor One", "9811111111", "Interested in a corner plot"], ["Web Visitor Two", "9822222222", "Please call me about apartments"]])
    await db.query("INSERT INTO enquiries(name,phone,message,source,project_id) VALUES($1,$2,$3,'website',$4)", [n, p, m, proj]);
});
await query("UPDATE plots SET price_per_sqft=1450, price=area_sqft*1450 WHERE price IS NULL");
console.log("Demo data added. Demo logins (password Demo-Pass-2026): manager@demo.avara, asha@demo.avara, ravi@demo.avara, inventory@demo.avara");
await close();
