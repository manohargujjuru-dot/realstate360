// Role-based access control. Ported from the reference CRM's shared/rbac.js
// (five roles, resource:action permissions) and extended with database-backed
// per-role overrides so Super Admin can change permissions in Settings.
import { query } from "./db.mjs";

export const ROLES = Object.freeze({
  SUPER_ADMIN: "SUPER_ADMIN",
  SALES_MANAGER: "SALES_MANAGER",
  SALES_AGENT: "SALES_AGENT",
  INVENTORY_MANAGER: "INVENTORY_MANAGER",
  CHANNEL_PARTNER: "CHANNEL_PARTNER",
});
export const ROLE_LABELS = {
  SUPER_ADMIN: "Super Admin / Owner",
  SALES_MANAGER: "Sales Manager / Team Lead",
  SALES_AGENT: "Sales Agent / Executive",
  INVENTORY_MANAGER: "Inventory / Operations Manager",
  CHANNEL_PARTNER: "Channel Partner",
};
export const LEGACY = { admin: "SUPER_ADMIN", manager: "SALES_MANAGER", sales: "SALES_AGENT" };

// Every permission the system knows. Format resource:action.
export const PERMISSIONS = [
  "dashboard:read",
  "lead:read", "lead:create", "lead:update", "lead:delete", "lead:assign", "lead:export", "lead:import",
  "enquiry:read", "enquiry:update", "enquiry:convert",
  "call:read", "call:create", "call:update",
  "followup:read", "followup:create", "followup:update",
  "visit:read", "visit:create", "visit:update",
  "deal:read", "deal:create", "deal:update", "deal:approve",
  "project:read", "project:create", "project:update", "project:delete",
  "plot:read", "plot:create", "plot:update", "plot:delete", "plot:status", "plot:price",
  "unit:read", "unit:create", "unit:update", "unit:delete", "unit:status", "unit:price",
  "tour:read", "tour:manage",
  "catalog:read", "catalog:read_public", "match:read",
  "booking:read", "booking:create", "booking:update", "booking:cancel",
  "payment:read", "payment:create", "invoice:read", "invoice:create", "invoice:update",
  "team:read", "team:manage",
  "partner:read", "partner:manage", "referral:create", "referral:read_own", "referral:read",
  "commission:read", "commission:read_own", "commission:approve", "commission:pay",
  "report:read", "report:export",
  "settings:read", "settings:manage", "role:manage", "audit:read", "notification:read",
];

const all = (r, ...a) => a.map((x) => `${r}:${x}`);
export const DEFAULTS = {
  SUPER_ADMIN: ["*"],
  SALES_MANAGER: [
    "dashboard:read",
    ...all("lead", "read", "create", "update", "assign", "export", "import"),
    ...all("enquiry", "read", "update", "convert"),
    ...all("call", "read", "create", "update"),
    ...all("followup", "read", "create", "update"),
    ...all("visit", "read", "create", "update"),
    ...all("deal", "read", "create", "update", "approve"),
    "project:read", "plot:read", "unit:read", "tour:read", "catalog:read", "match:read",
    ...all("booking", "read", "create", "update", "cancel"),
    ...all("payment", "read", "create"), ...all("invoice", "read", "create", "update"),
    "team:read", "partner:read", "referral:read",
    "commission:read", "commission:approve",
    "report:read", "report:export", "notification:read", "settings:read",
  ],
  SALES_AGENT: [
    "dashboard:read",
    ...all("lead", "read", "create", "update"),
    "enquiry:read", "enquiry:convert",
    ...all("call", "read", "create", "update"),
    ...all("followup", "read", "create", "update"),
    ...all("visit", "read", "create", "update"),
    ...all("deal", "read", "create", "update"),
    "project:read", "plot:read", "unit:read", "tour:read", "catalog:read", "match:read",
    ...all("booking", "read", "create"), "payment:read", "invoice:read",
    "commission:read_own", "notification:read",
  ],
  INVENTORY_MANAGER: [
    "dashboard:read",
    ...all("project", "read", "create", "update", "delete"),
    ...all("plot", "read", "create", "update", "delete", "status", "price"),
    ...all("unit", "read", "create", "update", "delete", "status", "price"),
    ...all("tour", "read", "manage"),
    "catalog:read", "booking:read", "visit:read", "report:read", "notification:read",
  ],
  CHANNEL_PARTNER: ["catalog:read_public", "referral:create", "referral:read_own", "commission:read_own", "notification:read"],
};

let cache = null;
export const invalidatePermissions = () => (cache = null);
async function overrides() {
  if (cache && Date.now() - cache.t < 30_000) return cache.map;
  const { rows } = await query("SELECT role, permission, granted FROM role_permissions");
  const map = {};
  for (const r of rows) (map[r.role] ||= {})[r.permission] = r.granted;
  cache = { t: Date.now(), map };
  return map;
}
export async function permissionsFor(role) {
  if (role === ROLES.SUPER_ADMIN) return ["*"];
  const base = new Set(DEFAULTS[role] || []);
  const o = (await overrides())[role] || {};
  for (const [p, g] of Object.entries(o)) (g ? base.add(p) : base.delete(p));
  return [...base];
}
export const has = (perms, p) => perms.includes("*") || perms.includes(p);

// Row scope for leads: which leads a user may see.
//  SUPER_ADMIN: all. SALES_MANAGER: own, unassigned and anyone in their team or
//  branch. SALES_AGENT: only assigned to them. Others: none.
export function leadScope(user, vals, alias = "l") {
  const r = user.role;
  if (r === ROLES.SUPER_ADMIN) return "";
  if (r === ROLES.SALES_AGENT) {
    vals.push(user.id);
    return `${alias}.assigned_to = $${vals.length}`;
  }
  if (r === ROLES.SALES_MANAGER) {
    vals.push(user.id, user.team_id ?? null, user.branch_id ?? null);
    const n = vals.length;
    return `(${alias}.assigned_to IS NULL OR ${alias}.created_by = $${n - 2} OR ${alias}.assigned_to = $${n - 2}
      OR ${alias}.assigned_to IN (SELECT id FROM users WHERE ($${n - 1}::int IS NOT NULL AND team_id = $${n - 1}::int) OR ($${n}::int IS NOT NULL AND branch_id = $${n}::int)))`;
  }
  return "FALSE";
}
export const canSeeAllLeads = (u) => u.role === ROLES.SUPER_ADMIN;
