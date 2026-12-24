// Projects, master plan layout, plots, buildings, units, 360° tours,
// property catalogue and customer-to-property matching.
import express from "express";
import { z } from "zod";
import { query, tx } from "../db.mjs";
import { ROLES } from "../rbac.mjs";
import { activity, audit, bad, can, conflict, need, notFound, page, parse, sendCsv, where, wrap, z_ } from "../lib.mjs";
import { leadOr404 } from "./leads.mjs";

const PLOT_STATUS = ["available", "hold", "booked", "sold", "inactive"];
const SYSTEM_STATUS = ["booked", "sold"]; // only bookings and payments may set these
const ring = z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])).min(3).max(60);

export async function setPlotStatus(db, req, plotId, to, note) {
  const cur = (await db.query("SELECT status FROM plots WHERE id=$1 FOR UPDATE", [plotId])).rows[0];
  if (!cur) throw notFound("Plot not found");
  if (cur.status === to) return;
  await db.query("UPDATE plots SET status=$2, updated_at=now() WHERE id=$1", [plotId, to]);
  await db.query("INSERT INTO plot_history(plot_id,user_id,from_status,to_status,note) VALUES($1,$2,$3,$4,$5)", [plotId, req?.user?.id ?? null, cur.status, to, note ?? null]);
}
export async function setUnitStatus(db, unitId, to) {
  await db.query("UPDATE units SET status=$2, updated_at=now() WHERE id=$1", [unitId, to]);
}

export function inventoryRoutes(api) {
  const r = express.Router();

  // ================= projects =================
  const projectBody = {
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, "2–20 letters, digits or dashes"), name: z_.req(120, 2), developer: z_.str(120), location: z_.str(160),
    address: z_.str(300), description: z_.str(4000), type: z_.str(60), status: z.enum(["Planning", "Active", "Completed", "On hold", "Inactive"]).optional(),
    land_area_sqft: z_.num, total_units: z_.int, amenities: z_.list(60).optional(), images: z_.list(300).optional(), branch_id: z_.intN,
  };
  r.get("/projects", need("project:read", "catalog:read"), wrap(async (req, res) => {
    const w = where();
    if (req.query.status) w.add("p.status = ?", String(req.query.status));
    if (req.query.search) w.add("(p.name ILIKE ? OR p.code ILIKE ? OR p.location ILIKE ?)", "%" + String(req.query.search).slice(0, 60) + "%");
    res.json((await query(
      `SELECT p.*, (SELECT count(*)::int FROM plots x WHERE x.project_id=p.id) AS plots,
         (SELECT count(*)::int FROM plots x WHERE x.project_id=p.id AND x.status='available') AS plots_available,
         (SELECT count(*)::int FROM units x WHERE x.project_id=p.id) AS units,
         (SELECT count(*)::int FROM units x WHERE x.project_id=p.id AND x.status='available') AS units_available,
         (SELECT count(*)::int FROM bookings b WHERE b.project_id=p.id AND b.status<>'cancelled') AS bookings
       FROM projects p${w.sql()} ORDER BY p.created_at`, w.vals)).rows);
  }));
  r.get("/projects/:id", need("project:read"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const [p, docs] = await Promise.all([query("SELECT * FROM projects WHERE id=$1", [id]), query("SELECT * FROM project_documents WHERE project_id=$1 ORDER BY created_at DESC", [id])]);
    if (!p.rows[0]) throw notFound("Project not found");
    res.json({ ...p.rows[0], documents: docs.rows });
  }));
  r.post("/projects", need("project:create"), wrap(async (req, res) => {
    const b = parse(z.object(projectBody), req.body);
    const id = await tx(async (db) => {
      const { rows } = await db.query(
        `INSERT INTO projects(code,name,developer,location,address,description,type,status,land_area_sqft,total_units,amenities,images,branch_id,created_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
        [b.code, b.name, b.developer ?? null, b.location ?? null, b.address ?? null, b.description ?? null, b.type || "Residential plots", b.status || "Active", b.land_area_sqft ?? null, b.total_units ?? null, b.amenities || [], b.images || [], b.branch_id ?? null, req.user.id])
        .catch((e) => { if (e.code === "23505") throw conflict("A project with that code already exists"); throw e; });
      await audit(db, req, "create", "project", rows[0].id, { code: b.code });
      return rows[0].id;
    });
    res.status(201).json({ id });
  }));
  r.patch("/projects/:id", need("project:update"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ ...projectBody, code: projectBody.code.optional(), name: projectBody.name.optional(), layout_image: z_.strN(300) }).strict(), req.body);
    const sets = [], vals = [id];
    for (const [k, v] of Object.entries(b)) if (v !== undefined) (vals.push(v), sets.push(`${k}=$${vals.length}`));
    if (!sets.length) return res.json({ ok: true });
    await tx(async (db) => {
      const x = await db.query(`UPDATE projects SET ${sets.join(",")}, updated_at=now() WHERE id=$1`, vals).catch((e) => { if (e.code === "23505") throw conflict("A project with that code already exists"); throw e; });
      if (!(x.affectedRows ?? x.rowCount)) throw notFound("Project not found");
      await audit(db, req, "update", "project", id, { fields: Object.keys(b) });
    });
    res.json({ ok: true });
  }));
  r.delete("/projects/:id", need("project:delete"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const dep = (await query(
      `SELECT (SELECT count(*)::int FROM plots WHERE project_id=$1) AS plots, (SELECT count(*)::int FROM units WHERE project_id=$1) AS units,
        (SELECT count(*)::int FROM buildings WHERE project_id=$1) AS buildings, (SELECT count(*)::int FROM bookings WHERE project_id=$1) AS bookings,
        (SELECT count(*)::int FROM deals WHERE project_id=$1) AS deals, (SELECT count(*)::int FROM leads WHERE project_id=$1) AS leads`, [id])).rows[0];
    const used = Object.entries(dep).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`);
    if (used.length) throw conflict(`This project still has ${used.join(", ")}. Remove or reassign them first, or mark the project Inactive.`);
    const x = await query("DELETE FROM projects WHERE id=$1", [id]);
    if (!(x.affectedRows ?? x.rowCount)) throw notFound("Project not found");
    await audit({ query }, req, "delete", "project", id);
    res.json({ ok: true });
  }));
  r.post("/projects/:id/documents", need("project:update"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ name: z_.req(120), url: z.string().regex(/^\/uploads\/[a-f0-9]{32}\.(png|jpg|webp|pdf)$/, "upload the file first"), kind: z_.str(30) }), req.body);
    const { rows } = await query("INSERT INTO project_documents(project_id,name,url,kind,uploaded_by) VALUES($1,$2,$3,$4,$5) RETURNING id", [id, b.name, b.url, b.kind || "document", req.user.id])
      .catch((e) => { if (e.code === "23503") throw notFound("Project not found"); throw e; });
    await audit({ query }, req, "create", "project_document", rows[0].id, { project: id });
    res.status(201).json({ id: rows[0].id });
  }));
  r.delete("/projects/:id/documents/:doc", need("project:update"), wrap(async (req, res) => {
    await query("DELETE FROM project_documents WHERE id=$1 AND project_id=$2", [Number(req.params.doc), parse(z_.uuid, req.params.id)]);
    res.json({ ok: true });
  }));
  r.get("/projects/:id/summary", need("project:read"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const [p, plots, units, bk, deals, leads, tours] = await Promise.all([
      query("SELECT id FROM projects WHERE id=$1", [id]),
      query("SELECT status, count(*)::int AS n FROM plots WHERE project_id=$1 GROUP BY 1", [id]),
      query("SELECT status, count(*)::int AS n FROM units WHERE project_id=$1 GROUP BY 1", [id]),
      query("SELECT count(*) FILTER (WHERE status<>'cancelled')::int AS n, COALESCE(sum(total) FILTER (WHERE status<>'cancelled'),0)::float8 AS value FROM bookings WHERE project_id=$1", [id]),
      query("SELECT count(*)::int AS n FROM deals WHERE project_id=$1 AND status='open'", [id]),
      query("SELECT count(*)::int AS n FROM leads WHERE project_id=$1", [id]),
      query("SELECT count(*)::int AS n, count(*) FILTER (WHERE active)::int AS active FROM tours WHERE project_id=$1", [id]),
    ]);
    if (!p.rows[0]) throw notFound("Project not found");
    const by = (rows) => Object.fromEntries(rows.map((r2) => [r2.status, r2.n]));
    res.json({ plots: by(plots.rows), units: by(units.rows), bookings: bk.rows[0], openDeals: deals.rows[0].n, leads: leads.rows[0].n, tours: tours.rows[0] });
  }));
  // Master plan: the uploaded layout image and normalised plot polygons.
  r.get("/projects/:id/layout", need("plot:read"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const p = (await query("SELECT id,name,layout_image FROM projects WHERE id=$1", [id])).rows[0];
    if (!p) throw notFound("Project not found");
    const plots = (await query("SELECT id,code,block,area_sqft,status,geometry,width_ft::float8 AS width_ft,depth_ft::float8 AS depth_ft,price::float8 AS price FROM plots WHERE project_id=$1 ORDER BY code", [id])).rows;
    res.json({ project: p, plots });
  }));
  r.put("/projects/:id/layout", need("plot:update"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({
      layout_image: z.string().regex(/^\/uploads\/[a-f0-9]{32}\.(png|jpg|webp)$/).nullable().optional(),
      plots: z.array(z.object({ id: z_.uuid, geometry: ring.nullable() })).max(2000).optional(),
    }), req.body);
    await tx(async (db) => {
      if ("layout_image" in b) await db.query("UPDATE projects SET layout_image=$2, updated_at=now() WHERE id=$1", [id, b.layout_image ?? null]);
      for (const p of b.plots || []) await db.query("UPDATE plots SET geometry=$3, updated_at=now() WHERE id=$1 AND project_id=$2", [p.id, id, p.geometry ? JSON.stringify(p.geometry) : null]);
      await audit(db, req, "layout", "project", id, { plots: b.plots?.length ?? 0, image: "layout_image" in b });
    });
    res.json({ ok: true });
  }));

  // ================= plots =================
  const plotSelect = `SELECT p.id,p.project_id,pr.name AS project,pr.code AS project_code,p.code,p.block,p.area_sqft,p.width_ft::float8 AS width_ft,p.depth_ft::float8 AS depth_ft,p.facing,p.road_ft,
      p.price_per_sqft::float8 AS price_per_sqft,p.price::float8 AS price,p.status,p.geometry,
      b.id AS booking_id, CASE WHEN $ROLE THEN l.name END AS customer, CASE WHEN $ROLE THEN l.id END AS lead_id
    FROM plots p JOIN projects pr ON pr.id=p.project_id LEFT JOIN bookings b ON b.plot_id=p.id AND b.status<>'cancelled' LEFT JOIN leads l ON l.id=b.lead_id`;
  const seeCustomer = (req) => req.user.role !== ROLES.INVENTORY_MANAGER && req.user.role !== ROLES.CHANNEL_PARTNER;
  const plotSql = (req) => plotSelect.replaceAll("$ROLE", seeCustomer(req) ? "TRUE" : "FALSE");
  r.get("/plots", need("plot:read"), wrap(async (req, res) => {
    const w = where(), p = page(req, 500, 200);
    if (req.query.project) w.add("p.project_id = ?", parse(z_.uuid, req.query.project));
    if (req.query.block) w.add("p.block = ?", String(req.query.block));
    if (req.query.status) w.add("p.status = ?", String(req.query.status));
    if (req.query.facing) w.add("p.facing = ?", String(req.query.facing));
    if (req.query.search) w.add("(p.code ILIKE ? OR p.block ILIKE ?)", "%" + String(req.query.search).slice(0, 30) + "%");
    const [rows, total] = await Promise.all([
      query(`${plotSql(req)}${w.sql()} ORDER BY pr.name, p.code LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals),
      query(`SELECT count(*)::int AS n FROM plots p${w.sql()}`, w.vals),
    ]);
    res.json({ items: rows.rows, total: total.rows[0].n, page: p.page, limit: p.limit });
  }));
  r.get("/plots/:id", need("plot:read"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const row = (await query(`${plotSql(req)} WHERE p.id=$1`, [id])).rows[0];
    if (!row) throw notFound("Plot not found");
    const hist = (await query("SELECT h.id,h.from_status,h.to_status,h.note,h.created_at,u.name AS user_name FROM plot_history h LEFT JOIN users u ON u.id=h.user_id WHERE h.plot_id=$1 ORDER BY h.created_at DESC LIMIT 100", [id])).rows;
    res.json({ ...row, history: hist });
  }));
  const plotBody = {
    code: z.string().trim().min(1).max(12), block: z_.req(6), area_sqft: z.coerce.number().int().positive().max(1_000_000), width_ft: z_.num, depth_ft: z_.num,
    facing: z_.str(20), road_ft: z_.int, price_per_sqft: z_.num, price: z_.num, geometry: ring.optional(),
  };
  r.post("/plots", need("plot:create"), wrap(async (req, res) => {
    const b = parse(z.object({ project_id: z_.uuid, ...plotBody }), req.body);
    const total = b.price ?? (b.price_per_sqft ? Math.round(b.price_per_sqft * b.area_sqft) : null);
    const id = await tx(async (db) => {
      const { rows } = await db.query(
        `INSERT INTO plots(project_id,code,block,area_sqft,width_ft,depth_ft,facing,road_ft,price_per_sqft,price,geometry) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [b.project_id, b.code.toUpperCase(), b.block.toUpperCase(), b.area_sqft, b.width_ft ?? null, b.depth_ft ?? null, b.facing ?? null, b.road_ft ?? null, b.price_per_sqft ?? null, total, b.geometry ? JSON.stringify(b.geometry) : null])
        .catch((e) => { if (e.code === "23505") throw conflict("That plot number already exists in the project"); if (e.code === "23503") throw notFound("Project not found"); throw e; });
      await audit(db, req, "create", "plot", rows[0].id, { code: b.code });
      return rows[0].id;
    });
    res.status(201).json({ id });
  }));
  r.patch("/plots/:id", need("plot:update"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ ...plotBody, code: plotBody.code.optional(), block: plotBody.block.optional(), area_sqft: plotBody.area_sqft.optional(), geometry: ring.nullable().optional(), price: z_.numN, price_per_sqft: z_.numN }).strict(), req.body);
    if (("price" in b || "price_per_sqft" in b) && !can(req, "plot:price")) throw bad("You may not change prices");
    await tx(async (db) => {
      const cur = (await db.query("SELECT * FROM plots WHERE id=$1 FOR UPDATE", [id])).rows[0];
      if (!cur) throw notFound("Plot not found");
      if (["booked", "sold"].includes(cur.status) && ("area_sqft" in b || "code" in b || "price" in b || "price_per_sqft" in b)) throw conflict("A booked or sold plot's number, area and price are locked");
      const sets = [], vals = [id];
      for (const [k, v] of Object.entries(b)) {
        if (v === undefined) continue;
        vals.push(k === "geometry" ? (v ? JSON.stringify(v) : null) : k === "code" || k === "block" ? String(v).toUpperCase() : v);
        sets.push(`${k}=$${vals.length}`);
      }
      if ("price_per_sqft" in b && !("price" in b) && b.price_per_sqft != null) (vals.push(Math.round(b.price_per_sqft * (b.area_sqft ?? cur.area_sqft))), sets.push(`price=$${vals.length}`));
      if (sets.length) await db.query(`UPDATE plots SET ${sets.join(",")}, updated_at=now() WHERE id=$1`, vals).catch((e) => { if (e.code === "23505") throw conflict("That plot number already exists in the project"); throw e; });
      await audit(db, req, "update", "plot", id, { fields: Object.keys(b) });
    });
    res.json({ ok: true });
  }));
  r.delete("/plots/:id", need("plot:delete"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    await tx(async (db) => {
      const x = await db.query("DELETE FROM plots WHERE id=$1", [id]).catch((e) => { if (e.code === "23503") throw conflict("This plot has bookings and cannot be deleted. Mark it inactive instead."); throw e; });
      if (!(x.affectedRows ?? x.rowCount)) throw notFound("Plot not found");
      await audit(db, req, "delete", "plot", id);
    });
    res.json({ ok: true });
  }));
  r.post("/plots/status", need("plot:status"), wrap(async (req, res) => {
    const b = parse(z.object({ ids: z.array(z_.uuid).min(1).max(500), status: z.enum(PLOT_STATUS), note: z_.str(200) }), req.body);
    if (SYSTEM_STATUS.includes(b.status)) throw bad("Booked and sold are set by bookings and payments, not by hand");
    const out = await tx(async (db) => {
      let changed = 0; const skipped = [];
      for (const id of b.ids) {
        const cur = (await db.query("SELECT code,status FROM plots WHERE id=$1 FOR UPDATE", [id])).rows[0];
        if (!cur) { skipped.push("unknown plot"); continue; }
        if (SYSTEM_STATUS.includes(cur.status)) { skipped.push(`${cur.code} is ${cur.status}`); continue; }
        if (cur.status === b.status) continue;
        await setPlotStatus(db, req, id, b.status, b.note); changed++;
      }
      await audit(db, req, "status", "plot", null, { to: b.status, changed, skipped: skipped.length });
      return { changed, skipped };
    });
    res.json(out);
  }));
  r.post("/plots/price", need("plot:price"), wrap(async (req, res) => {
    const b = parse(z.object({ project_id: z_.uuid, rate: z.coerce.number().positive().max(10_000_000), ids: z.array(z_.uuid).max(500).optional(), only_unpriced: z.boolean().optional() }), req.body);
    const vals = [b.project_id, b.rate];
    let extra = "";
    if (b.ids?.length) (vals.push(b.ids), (extra += ` AND id = ANY($${vals.length}::uuid[])`));
    if (b.only_unpriced) extra += " AND price IS NULL";
    const x = await query(`UPDATE plots SET price_per_sqft=$2::numeric, price=round(area_sqft*$2::numeric), updated_at=now() WHERE project_id=$1 AND status IN ('available','hold')${extra}`, vals);
    await audit({ query }, req, "price", "plot", null, { project: b.project_id, rate: b.rate });
    res.json({ updated: x.affectedRows ?? x.rowCount });
  }));
  r.get("/plots-export.csv", need("plot:read"), wrap(async (req, res) => {
    const { rows } = await query(`${plotSql(req)} ORDER BY pr.name, p.code`);
    sendCsv(res, "plots.csv", ["project", "code", "block", "area_sqft", "width_ft", "depth_ft", "facing", "road_ft", "price_per_sqft", "price", "status", "customer"], rows);
  }));

  // ================= buildings & units =================
  r.get("/buildings", need("unit:read"), wrap(async (req, res) => {
    const w = where();
    if (req.query.project) w.add("b.project_id = ?", parse(z_.uuid, req.query.project));
    res.json((await query(`SELECT b.*, pr.name AS project, (SELECT count(*)::int FROM units u WHERE u.building_id=b.id) AS units FROM buildings b JOIN projects pr ON pr.id=b.project_id${w.sql()} ORDER BY pr.name, b.name`, w.vals)).rows);
  }));
  r.post("/buildings", need("unit:create"), wrap(async (req, res) => {
    const b = parse(z.object({ project_id: z_.uuid, name: z_.req(80), type: z.enum(["Apartment", "Villa", "Commercial"]).optional(), floors: z_.int }), req.body);
    const { rows } = await query("INSERT INTO buildings(project_id,name,type,floors) VALUES($1,$2,$3,$4) RETURNING id", [b.project_id, b.name, b.type || "Apartment", b.floors ?? null])
      .catch((e) => { if (e.code === "23505") throw conflict("That building already exists in the project"); if (e.code === "23503") throw notFound("Project not found"); throw e; });
    await audit({ query }, req, "create", "building", rows[0].id, b);
    res.status(201).json({ id: rows[0].id });
  }));
  r.patch("/buildings/:id", need("unit:update"), wrap(async (req, res) => {
    const b = parse(z.object({ name: z_.str(80), floors: z_.intN, active: z.boolean().optional() }).strict(), req.body);
    await query("UPDATE buildings SET name=COALESCE($2,name), floors=CASE WHEN $3 THEN $4 ELSE floors END, active=COALESCE($5,active) WHERE id=$1", [parse(z_.uuid, req.params.id), b.name ?? null, "floors" in b, b.floors ?? null, b.active ?? null])
      .catch((e) => { if (e.code === "23505") throw conflict("That building already exists in the project"); throw e; });
    await audit({ query }, req, "update", "building", req.params.id, b);
    res.json({ ok: true });
  }));
  r.delete("/buildings/:id", need("unit:delete"), wrap(async (req, res) => {
    await query("DELETE FROM buildings WHERE id=$1", [parse(z_.uuid, req.params.id)]).catch((e) => { if (e.code === "23503") throw conflict("This building still has units"); throw e; });
    await audit({ query }, req, "delete", "building", req.params.id);
    res.json({ ok: true });
  }));

  const unitSelect = `SELECT u.id,u.project_id,pr.name AS project,u.building_id,b.name AS building,u.floor,u.unit_no,u.property_type,u.listing_type,u.bhk,u.area_sqft::float8 AS area_sqft,u.price::float8 AS price,
      u.facing,u.floor_plan,u.images,u.amenities,u.status, bk.id AS booking_id, CASE WHEN $ROLE THEN l.name END AS customer
    FROM units u JOIN projects pr ON pr.id=u.project_id LEFT JOIN buildings b ON b.id=u.building_id LEFT JOIN bookings bk ON bk.unit_id=u.id AND bk.status<>'cancelled' LEFT JOIN leads l ON l.id=bk.lead_id`;
  const unitSql = (req) => unitSelect.replaceAll("$ROLE", seeCustomer(req) ? "TRUE" : "FALSE");
  r.get("/units", need("unit:read"), wrap(async (req, res) => {
    const w = where(), p = page(req, 500, 100);
    const q = req.query;
    if (q.project) w.add("u.project_id = ?", parse(z_.uuid, q.project));
    if (q.building) w.add("u.building_id = ?", parse(z_.uuid, q.building));
    if (q.status) w.add("u.status = ?", String(q.status));
    if (q.type) w.add("u.property_type = ?", String(q.type));
    if (q.bhk) w.add("u.bhk = ?", Number(q.bhk));
    if (q.search) w.add("u.unit_no ILIKE ?", "%" + String(q.search).slice(0, 30) + "%");
    const [rows, total] = await Promise.all([
      query(`${unitSql(req)}${w.sql()} ORDER BY pr.name, b.name NULLS FIRST, u.floor NULLS FIRST, u.unit_no LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals),
      query(`SELECT count(*)::int AS n FROM units u${w.sql()}`, w.vals),
    ]);
    res.json({ items: rows.rows, total: total.rows[0].n, page: p.page, limit: p.limit });
  }));
  const unitBody = {
    building_id: z_.idN, floor: z_.intN, unit_no: z_.req(20), property_type: z.enum(["Apartment", "Villa", "Commercial"]).optional(), listing_type: z.enum(["sale", "rent"]).optional(), bhk: z_.intN,
    area_sqft: z.coerce.number().positive().max(10_000_000), price: z_.numN, facing: z_.strN(20), floor_plan: z_.strN(300), amenities: z_.list(60).optional(), images: z_.list(300).optional(),
  };
  r.post("/units", need("unit:create"), wrap(async (req, res) => {
    const b = parse(z.object({ project_id: z_.uuid, ...unitBody }), req.body);
    const id = await tx(async (db) => {
      if (b.building_id) {
        const bd = (await db.query("SELECT project_id FROM buildings WHERE id=$1", [b.building_id])).rows[0];
        if (!bd || bd.project_id !== b.project_id) throw bad("That building belongs to a different project");
      }
      const { rows } = await db.query(
        `INSERT INTO units(project_id,building_id,floor,unit_no,property_type,listing_type,bhk,area_sqft,price,facing,floor_plan,amenities,images) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [b.project_id, b.building_id ?? null, b.floor ?? null, b.unit_no, b.property_type || "Apartment", b.listing_type || "sale", b.bhk ?? null, b.area_sqft, b.price ?? null, b.facing ?? null, b.floor_plan ?? null, b.amenities || [], b.images || []])
        .catch((e) => { if (e.code === "23505") throw conflict("That unit number already exists in this building"); if (e.code === "23503") throw notFound("Project not found"); throw e; });
      await audit(db, req, "create", "unit", rows[0].id, { unit: b.unit_no });
      return rows[0].id;
    });
    res.status(201).json({ id });
  }));
  r.patch("/units/:id", need("unit:update"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ ...unitBody, unit_no: unitBody.unit_no.optional(), area_sqft: unitBody.area_sqft.optional() }).strict(), req.body);
    if ("price" in b && !can(req, "unit:price")) throw bad("You may not change prices");
    await tx(async (db) => {
      const cur = (await db.query("SELECT status FROM units WHERE id=$1 FOR UPDATE", [id])).rows[0];
      if (!cur) throw notFound("Unit not found");
      if (["booked", "sold"].includes(cur.status) && ("price" in b || "area_sqft" in b || "unit_no" in b)) throw conflict("A booked or sold unit's number, area and price are locked");
      const sets = [], vals = [id];
      for (const [k, v] of Object.entries(b)) if (v !== undefined) (vals.push(v), sets.push(`${k}=$${vals.length}`));
      if (sets.length) await db.query(`UPDATE units SET ${sets.join(",")}, updated_at=now() WHERE id=$1`, vals).catch((e) => { if (e.code === "23505") throw conflict("That unit number already exists in this building"); throw e; });
      await audit(db, req, "update", "unit", id, { fields: Object.keys(b) });
    });
    res.json({ ok: true });
  }));
  r.delete("/units/:id", need("unit:delete"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const x = await query("DELETE FROM units WHERE id=$1", [id]).catch((e) => { if (e.code === "23503") throw conflict("This unit has bookings and cannot be deleted. Mark it inactive instead."); throw e; });
    if (!(x.affectedRows ?? x.rowCount)) throw notFound("Unit not found");
    await audit({ query }, req, "delete", "unit", id);
    res.json({ ok: true });
  }));
  r.post("/units/status", need("unit:status"), wrap(async (req, res) => {
    const b = parse(z.object({ ids: z.array(z_.uuid).min(1).max(500), status: z.enum(PLOT_STATUS) }), req.body);
    if (SYSTEM_STATUS.includes(b.status)) throw bad("Booked and sold are set by bookings and payments, not by hand");
    const out = await tx(async (db) => {
      let changed = 0; const skipped = [];
      for (const id of b.ids) {
        const cur = (await db.query("SELECT unit_no,status FROM units WHERE id=$1 FOR UPDATE", [id])).rows[0];
        if (!cur) continue;
        if (SYSTEM_STATUS.includes(cur.status)) { skipped.push(`${cur.unit_no} is ${cur.status}`); continue; }
        if (cur.status !== b.status) { await setUnitStatus(db, id, b.status); changed++; }
      }
      await audit(db, req, "status", "unit", null, { to: b.status, changed });
      return { changed, skipped };
    });
    res.json(out);
  }));

  // ================= tours =================
  r.get("/tours", need("tour:read"), wrap(async (req, res) => {
    const w = where();
    if (req.query.project) w.add("t.project_id = ?", parse(z_.uuid, req.query.project));
    res.json((await query(`SELECT t.*, p.name AS project, b.name AS building, (SELECT count(*)::int FROM tour_scenes s WHERE s.tour_id=t.id) AS scenes FROM tours t JOIN projects p ON p.id=t.project_id LEFT JOIN buildings b ON b.id=t.building_id${w.sql()} ORDER BY t.created_at DESC`, w.vals)).rows);
  }));
  r.get("/tours/:id", need("tour:read"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const t = (await query("SELECT * FROM tours WHERE id=$1", [id])).rows[0];
    if (!t) throw notFound("Tour not found");
    const scenes = (await query("SELECT * FROM tour_scenes WHERE tour_id=$1 ORDER BY position, name", [id])).rows;
    const hs = (await query("SELECT h.*, s2.name AS target_name FROM tour_hotspots h JOIN tour_scenes s ON s.id=h.scene_id JOIN tour_scenes s2 ON s2.id=h.target_scene_id WHERE s.tour_id=$1", [id])).rows;
    res.json({ ...t, scenes: scenes.map((s) => ({ ...s, hotspots: hs.filter((h) => h.scene_id === s.id).map((h) => ({ ...h, yaw: Number(h.yaw), pitch: Number(h.pitch) })) })) });
  }));
  r.post("/tours", need("tour:manage"), wrap(async (req, res) => {
    const b = parse(z.object({ project_id: z_.uuid, building_id: z_.idO, name: z_.req(120) }), req.body);
    const { rows } = await query("INSERT INTO tours(project_id,building_id,name) VALUES($1,$2,$3) RETURNING id", [b.project_id, b.building_id ?? null, b.name]).catch((e) => { if (e.code === "23503") throw notFound("Project or building not found"); throw e; });
    await audit({ query }, req, "create", "tour", rows[0].id, b);
    res.status(201).json({ id: rows[0].id });
  }));
  r.patch("/tours/:id", need("tour:manage"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ name: z_.str(120), active: z.boolean().optional() }).strict(), req.body);
    if (b.active) {
      const n = (await query("SELECT count(*)::int AS n FROM tour_scenes WHERE tour_id=$1", [id])).rows[0].n;
      if (!n) throw bad("Add at least one panorama before activating a tour");
    }
    await query("UPDATE tours SET name=COALESCE($2,name), active=COALESCE($3,active) WHERE id=$1", [id, b.name ?? null, b.active ?? null]);
    await audit({ query }, req, "update", "tour", id, b);
    res.json({ ok: true });
  }));
  r.delete("/tours/:id", need("tour:manage"), wrap(async (req, res) => {
    await query("DELETE FROM tours WHERE id=$1", [parse(z_.uuid, req.params.id)]);
    await audit({ query }, req, "delete", "tour", req.params.id);
    res.json({ ok: true });
  }));
  r.post("/tours/:id/scenes", need("tour:manage"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ name: z_.req(80), image_url: z.string().regex(/^\/uploads\/[a-f0-9]{32}\.(png|jpg|webp)$/, "upload a 360° image first") }), req.body);
    const pos = (await query("SELECT COALESCE(max(position),-1)+1 AS p FROM tour_scenes WHERE tour_id=$1", [id])).rows[0].p;
    const { rows } = await query("INSERT INTO tour_scenes(tour_id,name,image_url,position) VALUES($1,$2,$3,$4) RETURNING id", [id, b.name, b.image_url, pos]).catch((e) => { if (e.code === "23503") throw notFound("Tour not found"); throw e; });
    res.status(201).json({ id: rows[0].id });
  }));
  r.put("/tours/:id/order", need("tour:manage"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ scene_ids: z.array(z_.uuid).min(1).max(200) }), req.body);
    await tx(async (db) => { for (const [i, sid] of b.scene_ids.entries()) await db.query("UPDATE tour_scenes SET position=$3 WHERE id=$1 AND tour_id=$2", [sid, id, i]); });
    res.json({ ok: true });
  }));
  r.delete("/tour-scenes/:id", need("tour:manage"), wrap(async (req, res) => {
    await query("DELETE FROM tour_scenes WHERE id=$1", [parse(z_.uuid, req.params.id)]);
    res.json({ ok: true });
  }));
  r.post("/tour-scenes/:id/hotspots", need("tour:manage"), wrap(async (req, res) => {
    const id = parse(z_.uuid, req.params.id);
    const b = parse(z.object({ target_scene_id: z_.uuid, yaw: z.coerce.number().min(-180).max(180), pitch: z.coerce.number().min(-90).max(90).optional(), label: z_.str(60) }), req.body);
    if (b.target_scene_id === id) throw bad("A hotspot cannot link a panorama to itself");
    const same = (await query("SELECT (SELECT tour_id FROM tour_scenes WHERE id=$1) = (SELECT tour_id FROM tour_scenes WHERE id=$2) AS ok", [id, b.target_scene_id])).rows[0].ok;
    if (!same) throw bad("Both panoramas must belong to the same tour");
    const { rows } = await query("INSERT INTO tour_hotspots(scene_id,target_scene_id,yaw,pitch,label) VALUES($1,$2,$3,$4,$5) RETURNING id", [id, b.target_scene_id, b.yaw, b.pitch ?? 0, b.label ?? null]);
    res.status(201).json({ id: rows[0].id });
  }));
  r.delete("/tour-hotspots/:id", need("tour:manage"), wrap(async (req, res) => {
    await query("DELETE FROM tour_hotspots WHERE id=$1", [parse(z_.uuid, req.params.id)]);
    res.json({ ok: true });
  }));

  // ================= catalogue (plots + units) =================
  const CAT = (publicOnly) => `
    SELECT * FROM (
      SELECT 'plot'::text AS kind, p.id, p.project_id, pr.name AS project, pr.location AS location, p.code AS title, 'Residential plot'::text AS property_type, 'sale'::text AS listing_type,
             NULL::int AS bhk, p.area_sqft::float8 AS area_sqft, p.price::float8 AS price, p.status, p.facing, ARRAY[]::text[] AS images, ARRAY[]::text[] AS amenities, p.block AS group_name
      FROM plots p JOIN projects pr ON pr.id=p.project_id
      UNION ALL
      SELECT 'unit', u.id, u.project_id, pr.name, pr.location, COALESCE(b.name || ' · ', '') || u.unit_no, u.property_type, u.listing_type, u.bhk, u.area_sqft::float8, u.price::float8, u.status, u.facing, u.images, u.amenities, COALESCE(b.name, '')
      FROM units u JOIN projects pr ON pr.id=u.project_id LEFT JOIN buildings b ON b.id=u.building_id
    ) c ${publicOnly ? "WHERE c.status = 'available'" : "WHERE TRUE"}`;
  function catalogFilter(req) {
    const q = req.query, w = where();
    if (q.kind) w.add("c.kind = ?", String(q.kind));
    if (q.project) w.add("c.project_id = ?", parse(z_.uuid, q.project));
    if (q.type) w.add("c.property_type = ?", String(q.type));
    if (q.listing) w.add("c.listing_type = ?", String(q.listing));
    if (q.bhk) w.add("c.bhk = ?", Number(q.bhk));
    if (q.status && !req.publicOnly) w.add("c.status = ?", String(q.status));
    if (q.minPrice) w.add("c.price >= ?", Number(q.minPrice));
    if (q.maxPrice) w.add("c.price <= ?", Number(q.maxPrice));
    if (q.minArea) w.add("c.area_sqft >= ?", Number(q.minArea));
    if (q.maxArea) w.add("c.area_sqft <= ?", Number(q.maxArea));
    if (q.location) w.add("(c.location ILIKE ? OR c.project ILIKE ?)", "%" + String(q.location).slice(0, 60) + "%");
    if (q.search) w.add("(c.title ILIKE ? OR c.project ILIKE ?)", "%" + String(q.search).slice(0, 60) + "%");
    return w;
  }
  r.get("/catalog", wrap(async (req, res) => {
    const pub = !can(req, "catalog:read");
    if (pub && !can(req, "catalog:read_public")) throw bad("Not available");
    req.publicOnly = pub;
    const w = catalogFilter(req), p = page(req, 200, 24);
    const base = CAT(pub);
    const [rows, total] = await Promise.all([
      query(`${base}${w.sql().replace(" WHERE ", " AND ")} ORDER BY project, title LIMIT ${p.limit} OFFSET ${p.offset}`, w.vals),
      query(`SELECT count(*)::int AS n FROM (${base}) c${w.sql().replace(" WHERE ", pub ? " WHERE " : " WHERE ")}`.replace(") c WHERE TRUE", ") c"), w.vals).catch(() => ({ rows: [{ n: 0 }] })),
    ]);
    // Partners see only public fields of available inventory.
    const items = pub ? rows.rows.map(({ kind, id, project, location, title, property_type, listing_type, bhk, area_sqft, price, images, amenities, status }) => ({ kind, id, project, location, title, property_type, listing_type, bhk, area_sqft, price, images, amenities, status })) : rows.rows;
    res.json({ items, total: total.rows[0].n, page: p.page, limit: p.limit });
  }));
  r.get("/catalog/:kind/:id", wrap(async (req, res) => {
    const pub = !can(req, "catalog:read");
    if (pub && !can(req, "catalog:read_public")) throw bad("Not available");
    const kind = req.params.kind, id = parse(z_.uuid, req.params.id);
    if (!["plot", "unit"].includes(kind)) throw notFound();
    const row = (await query(`${CAT(pub)} AND c.kind=$1 AND c.id=$2`, [kind, id])).rows[0];
    if (!row) throw notFound("Property not found");
    const project = (await query("SELECT id,name,location,address,description,amenities,images,developer FROM projects WHERE id=$1", [row.project_id])).rows[0];
    const tours = (await query("SELECT id,name FROM tours WHERE project_id=$1 AND active", [row.project_id])).rows;
    res.json({ ...row, project_info: project, tours });
  }));

  // ================= matching =================
  r.get("/leads/:id/matches", need("match:read"), wrap(async (req, res) => {
    const lead = await leadOr404(req, parse(z_.uuid, req.params.id));
    const { rows } = await query(`${CAT(false)} AND c.status='available'`);
    const bMin = lead.budget_min != null ? Number(lead.budget_min) : null, bMax = lead.budget_max != null ? Number(lead.budget_max) : null;
    const want = String(lead.property_type || "").toLowerCase();
    const loc = String(lead.preferred_location || "").toLowerCase().trim();
    const out = rows.map((c) => {
      let got = 0, max = 0;
      const reasons = [];
      if (want) {
        max += 25;
        const have = c.property_type.toLowerCase();
        if (have.includes(want) || want.includes(have) || (want.includes("plot") && c.kind === "plot")) (got += 25, reasons.push("type"));
      }
      if (bMin != null || bMax != null) {
        max += 30;
        if (c.price != null) {
          const hi = bMax ?? Infinity, lo = bMin ?? 0;
          if (c.price >= lo && c.price <= hi) (got += 30, reasons.push("budget"));
          else if (c.price > hi && c.price <= hi * 1.15) (got += 15, reasons.push("slightly over budget"));
          else if (c.price < lo && c.price >= lo * 0.85) (got += 20, reasons.push("below budget"));
        }
      }
      if (loc) {
        max += 20;
        if (String(c.location || "").toLowerCase().includes(loc) || String(c.project || "").toLowerCase().includes(loc)) (got += 20, reasons.push("location"));
      }
      if (lead.project_id) {
        max += 10;
        if (c.project_id === lead.project_id) (got += 10, reasons.push("project"));
      }
      if (lead.bhk != null && c.kind === "unit") {
        max += 15;
        if (c.bhk === lead.bhk) (got += 15, reasons.push("bhk"));
        else if (c.bhk != null && Math.abs(c.bhk - lead.bhk) === 1) (got += 7, reasons.push("bhk ±1"));
      }
      if (lead.interested_block && c.kind === "plot") {
        max += 10;
        if (c.group_name === lead.interested_block) (got += 10, reasons.push("block"));
      }
      return { ...c, match: max ? Math.round((got / max) * 100) : 0, criteria: max, reasons };
    }).filter((c) => c.criteria > 0 && c.match >= 40).sort((a, b) => b.match - a.match).slice(0, 60);
    const short = (await query("SELECT plot_id,unit_id,shared_at FROM lead_shortlist WHERE lead_id=$1", [lead.id])).rows;
    res.json({
      lead: { id: lead.id, name: lead.name },
      noCriteria: !out.length && !lead.property_type && lead.budget_min == null && lead.budget_max == null && !lead.preferred_location && !lead.project_id,
      exact: out.filter((c) => c.match >= 90), approximate: out.filter((c) => c.match < 90),
      shortlist: short,
    });
  }));
  r.get("/leads/:id/shortlist", need("match:read"), wrap(async (req, res) => {
    const lead = await leadOr404(req, parse(z_.uuid, req.params.id));
    res.json((await query(
      `SELECT s.id,s.shared_at,s.plot_id,s.unit_id, COALESCE(p.code,u.unit_no) AS title, COALESCE(pp.name,pu.name) AS project, COALESCE(p.price,u.price)::float8 AS price, COALESCE(p.status,u.status) AS status
       FROM lead_shortlist s LEFT JOIN plots p ON p.id=s.plot_id LEFT JOIN units u ON u.id=s.unit_id LEFT JOIN projects pp ON pp.id=p.project_id LEFT JOIN projects pu ON pu.id=u.project_id
       WHERE s.lead_id=$1 ORDER BY s.created_at DESC`, [lead.id])).rows);
  }));
  r.post("/leads/:id/shortlist", need("match:read"), wrap(async (req, res) => {
    const lead = await leadOr404(req, parse(z_.uuid, req.params.id));
    const b = parse(z.object({ kind: z.enum(["plot", "unit"]), item_id: z_.uuid }), req.body);
    await query(`INSERT INTO lead_shortlist(lead_id,${b.kind}_id,created_by) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`, [lead.id, b.item_id, req.user.id])
      .catch((e) => { if (e.code === "23503") throw notFound("Property not found"); throw e; });
    await activity({ query }, lead.id, req.user.id, "system", "Property shortlisted");
    res.status(201).json({ ok: true });
  }));
  r.delete("/shortlist/:id", need("match:read"), wrap(async (req, res) => {
    const s = (await query("SELECT lead_id FROM lead_shortlist WHERE id=$1", [Number(req.params.id)])).rows[0];
    if (!s) throw notFound();
    await leadOr404(req, s.lead_id);
    await query("DELETE FROM lead_shortlist WHERE id=$1", [Number(req.params.id)]);
    res.json({ ok: true });
  }));
  r.post("/leads/:id/shortlist/share", need("match:read"), wrap(async (req, res) => {
    const lead = await leadOr404(req, parse(z_.uuid, req.params.id));
    const items = (await query(
      `SELECT s.id, COALESCE(p.code,u.unit_no) AS title, COALESCE(pp.name,pu.name) AS project, COALESCE(p.price,u.price)::float8 AS price, COALESCE(p.area_sqft,u.area_sqft)::float8 AS area
       FROM lead_shortlist s LEFT JOIN plots p ON p.id=s.plot_id LEFT JOIN units u ON u.id=s.unit_id LEFT JOIN projects pp ON pp.id=p.project_id LEFT JOIN projects pu ON pu.id=u.project_id
       WHERE s.lead_id=$1 AND COALESCE(p.status,u.status)='available'`, [lead.id])).rows;
    if (!items.length) throw bad("Nothing available is shortlisted for this customer");
    await query("UPDATE lead_shortlist SET shared_at=now() WHERE lead_id=$1", [lead.id]);
    await activity({ query }, lead.id, req.user.id, "system", `Shared ${items.length} shortlisted properties with the customer`);
    const text = `Hello ${lead.name}, here are properties shortlisted for you:\n` + items.map((i) => `• ${i.project} – ${i.title}, ${Math.round(i.area)} sq ft${i.price ? ", ₹" + Math.round(i.price).toLocaleString("en-IN") : ""}`).join("\n");
    res.json({ text, whatsapp: lead.phone ? `https://wa.me/${String(lead.phone).replace(/\D/g, "")}?text=${encodeURIComponent(text)}` : null, email: lead.email ? `mailto:${lead.email}?subject=${encodeURIComponent("Shortlisted properties")}&body=${encodeURIComponent(text)}` : null });
  }));

  api.use(r);
}
