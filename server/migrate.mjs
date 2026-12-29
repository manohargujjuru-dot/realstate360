// npm run db:migrate  — applies SQL migrations in server/migrations (tracked in
// schema_migrations), seeds the plot inventory and creates the first admin.
// Safe to run repeatedly.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import bcrypt from "bcryptjs";
import { close, exec, query, ready } from "./db.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

async function applyMigrations(log) {
  await exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
  const files = fs.readdirSync(path.join(here, "migrations")).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(here, "migrations", f), "utf8");
    try {
      await exec("BEGIN;\n" + sql + "\nCOMMIT;");
    } catch (e) {
      await exec("ROLLBACK;").catch(() => {});
      throw new Error(`Migration ${f} failed: ${e.message}`);
    }
    await query("INSERT INTO schema_migrations(name) VALUES($1)", [f]);
    log(`[migrate] applied ${f}`);
  }
}

export async function migrate({ log = console.log } = {}) {
  const mode = await ready();
  await applyMigrations(log);

  // Plot inventory from the site's plot schedule (new plots only; existing
  // status, price and geometry are never overwritten). data.ts is TypeScript in a
  // CommonJS package, so load a temporary .mts copy (Node strips the types).
  const tmp = path.join(os.tmpdir(), `ag-plots-${process.pid}.mts`);
  fs.copyFileSync(path.join(here, "..", "src", "plots", "data.ts"), tmp);
  const { plots } = await import(pathToFileURL(tmp).href);
  fs.rmSync(tmp, { force: true });
  const project = (await query("SELECT id FROM projects ORDER BY created_at LIMIT 1")).rows[0];
  for (const p of plots) {
    // Normalised (0..1) polygon so the layout survives resizing.
    const geometry = JSON.stringify(p.shape.map(([x, y]) => [+(x / 1344).toFixed(5), +(y / 756).toFixed(5)]));
    await query(
      `INSERT INTO plots(project_id, code, block, area_sqft, width_ft, depth_ft, facing, road_ft, geometry)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (project_id, code) DO UPDATE SET geometry = COALESCE(plots.geometry, EXCLUDED.geometry), depth_ft = COALESCE(plots.depth_ft, EXCLUDED.depth_ft)`,
      [project.id, p.code, p.block, p.area, p.width, Math.round(p.area / p.width), p.facing, p.road || null, geometry],
    );
  }

  const { rows } = await query("SELECT count(*)::int AS n FROM users");
  let created = null;
  if (!rows[0].n) {
    const email = (process.env.ADMIN_EMAIL || "admin@avara.local").toLowerCase();
    const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString("base64url");
    await query(`INSERT INTO users(name, email, password_hash, role) VALUES($1,$2,$3,'SUPER_ADMIN')`, [
      "Administrator", email, await bcrypt.hash(password, 12),
    ]);
    created = { email, password, generated: !process.env.ADMIN_PASSWORD };
  }
  log(`[migrate] database ready (${mode}).`);
  if (created)
    log(
      `[migrate] admin account created: ${created.email}` +
        (created.generated ? `  password: ${created.password}  (shown once, change it after login)` : ""),
    );
  return created;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  migrate()
    .then(() => close())
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
