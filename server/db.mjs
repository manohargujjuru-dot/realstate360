// Database access. With DATABASE_URL set (your Neon connection string) every
// query goes to Neon over pg. Without it, and outside production, an embedded
// local Postgres (PGlite, stored in server/.data) is used so the CRM runs
// immediately for development and tests. Production refuses to start without
// DATABASE_URL.
import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
let impl = null;
export let mode = "neon";

async function open() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pool = new pg.Pool({
      connectionString: url,
      max: Number(process.env.DB_POOL_MAX || 8),
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
      // Neon requires TLS; `sslmode=require` in the URL also enables it.
      ssl: /sslmode=disable/.test(url) ? false : { rejectUnauthorized: true },
    });
    pool.on("error", (e) => console.error("[db] idle client error", e.message));
    mode = "neon";
    return {
      query: (text, params) => pool.query(text, params),
      exec: (text) => pool.query(text),
      async tx(fn) {
        const c = await pool.connect();
        try {
          await c.query("BEGIN");
          const out = await fn({ query: (t, p) => c.query(t, p) });
          await c.query("COMMIT");
          return out;
        } catch (e) {
          await c.query("ROLLBACK").catch(() => {});
          throw e;
        } finally {
          c.release();
        }
      },
      close: () => pool.end(),
    };
  }
  if (process.env.NODE_ENV === "production")
    throw new Error("DATABASE_URL is required in production");
  const { PGlite } = await import("@electric-sql/pglite");
  const dir =
    process.env.CRM_LOCAL_DB === "memory"
      ? undefined
      : process.env.CRM_LOCAL_DB || path.join(here, ".data", "crm");
  const db = new PGlite(dir);
  await db.waitReady;
  mode = "local";
  console.warn(
    "[db] DATABASE_URL not set: using the embedded local database (" +
      (dir || "memory") +
      "). Set DATABASE_URL to your Neon connection string to use Neon.",
  );
  return {
    query: (text, params) => db.query(text, params),
    exec: (text) => db.exec(text),
    tx: (fn) => db.transaction((t) => fn({ query: (x, p) => t.query(x, p) })),
    close: () => db.close(),
  };
}
const get = () => (impl ||= open());
export const query = async (text, params = []) =>
  (await get()).query(text, params);
export const exec = async (text) => (await get()).exec(text);
export const tx = async (fn) => (await get()).tx(fn);
export const close = async () => {
  if (impl) await (await impl).close();
  impl = null;
};
export const ready = async () => {
  await get();
  return mode;
};
