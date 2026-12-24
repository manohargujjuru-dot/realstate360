// Thin client for the CRM API. The token lives in localStorage; requests go to
// /api (proxied to the backend in development).
export type Role =
  | "SUPER_ADMIN"
  | "SALES_MANAGER"
  | "SALES_AGENT"
  | "INVENTORY_MANAGER"
  | "CHANNEL_PARTNER";
export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string | null;
  branch_id?: number | null;
  team_id?: number | null;
};
export type Stage = {
  id: number;
  name: string;
  position: number;
  color: string;
  is_won: boolean;
  is_lost: boolean;
};

const KEY = "avara.crm.token";
export const token = {
  get: () => localStorage.getItem(KEY),
  set: (t: string) => localStorage.setItem(KEY, t),
  clear: () => localStorage.removeItem(KEY),
};
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => (onUnauthorized = fn);

export async function api<T = any>(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  // eslint-disable-line @typescript-eslint/no-explicit-any
  // The free-tier backend sleeps when idle; a gateway error or dropped connection while it
  // wakes is retried a few times (GET always, other methods only if it was never reached).
  let res!: Response;
  const safe = method === "GET" || method === "HEAD";
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch("/api" + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token.get() ? { Authorization: "Bearer " + token.get() } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      if (attempt < 4) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      throw new ApiError(0, "Cannot reach the CRM server. Please try again in a moment.");
    }
    const transient =
      res.status === 502 ||
      res.status === 503 ||
      (safe && res.status === 504);
    if (transient && attempt < 4) {
      await new Promise((r) => setTimeout(r, 3000));
      continue;
    }
    break;
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    if (res.status === 401 && path !== "/auth/login") {
      token.clear();
      onUnauthorized();
    }
    const msg =
      (data as { error?: string } | null)?.error ||
      (res.status >= 500
        ? "Server error. Is the CRM backend running?"
        : "Request failed");
    throw new ApiError(res.status, msg);
  }
  return data as T;
}
export const get = <T = any>(p: string) => api<T>("GET", p); // eslint-disable-line @typescript-eslint/no-explicit-any
export const post = <T = any>(
  p: string,
  b?: unknown,
  h?: Record<string, string>,
) => api<T>("POST", p, b ?? {}, h); // eslint-disable-line @typescript-eslint/no-explicit-any
export const patch = <T = any>(p: string, b: unknown) => api<T>("PATCH", p, b); // eslint-disable-line @typescript-eslint/no-explicit-any
export const put = <T = any>(p: string, b: unknown) => api<T>("PUT", p, b); // eslint-disable-line @typescript-eslint/no-explicit-any
export const del = <T = any>(p: string) => api<T>("DELETE", p); // eslint-disable-line @typescript-eslint/no-explicit-any
export const qs = (
  o: Record<string, string | number | boolean | undefined | null>,
) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o))
    if (v !== undefined && v !== null && v !== "" && v !== false)
      p.set(k, String(v));
  const s = p.toString();
  return s ? "?" + s : "";
};
export async function download(path: string, name: string) {
  const res = await fetch("/api" + path, {
    headers: { Authorization: "Bearer " + token.get() },
  });
  if (!res.ok) {
    let m = "Export failed";
    try {
      m = (await res.json()).error || m;
    } catch {
      /* keep default */
    }
    throw new ApiError(res.status, m);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
export async function uploadFile(
  file: File,
): Promise<{ url: string; name: string }> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/uploads", {
    method: "POST",
    headers: { Authorization: "Bearer " + token.get() },
    body: fd,
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, j.error || "Upload failed");
  return j;
}

// ---- formatting ----
export const inr = (n: number | null | undefined) => {
  if (n == null || Number.isNaN(Number(n))) return "—";
  n = Number(n);
  if (Math.abs(n) >= 1e7)
    return "₹" + (n / 1e7).toFixed(2).replace(/\.?0+$/, "") + " Cr";
  if (Math.abs(n) >= 1e5)
    return "₹" + (n / 1e5).toFixed(2).replace(/\.?0+$/, "") + " L";
  return "₹" + Math.round(n).toLocaleString("en-IN");
};
export const inrFull = (n: number | null | undefined) =>
  n == null ? "—" : "₹" + Math.round(Number(n)).toLocaleString("en-IN");
export const dt = (s: string | null | undefined) =>
  s
    ? new Date(s).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
export const day = (s: string | null | undefined) =>
  s
    ? new Date(s).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
export function ago(s: string) {
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return m + "m ago";
  if (m < 1440) return Math.round(m / 60) + "h ago";
  return Math.round(m / 1440) + "d ago";
}
export const toLocalInput = (d = new Date()) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
export const isLate = (s: string | null | undefined) =>
  !!s && new Date(s).getTime() < Date.now();
export const nice = (s: string) => s.replace(/_/g, " ");

// One colour per status keeps badges consistent on every screen.
export const STATUS_COLORS: Record<string, string> = {
  available: "#4ade80",
  hold: "#facc15",
  booked: "#fb923c",
  sold: "#ef4444",
  inactive: "#94a3b8",
  pending: "#facc15",
  partially_paid: "#38bdf8",
  paid: "#4ade80",
  overdue: "#ef4444",
  cancelled: "#94a3b8",
  refunded: "#a78bfa",
  scheduled: "#38bdf8",
  completed: "#4ade80",
  no_show: "#fb923c",
  active: "#4ade80",
  open: "#38bdf8",
  won: "#4ade80",
  lost: "#ef4444",
  new: "#38bdf8",
  assigned: "#a78bfa",
  converted: "#4ade80",
  spam: "#94a3b8",
  closed: "#94a3b8",
  hot: "#ef4444",
  warm: "#fb923c",
  cold: "#38bdf8",
  high: "#ef4444",
  medium: "#facc15",
  low: "#94a3b8",
  approved: "#4ade80",
  rejected: "#ef4444",
  none: "#64748b",
  submitted: "#38bdf8",
  duplicate: "#fb923c",
  qualified: "#a78bfa",
  contacted: "#06b6d4",
  site_visit: "#a855f7",
  Active: "#4ade80",
  Planning: "#38bdf8",
  Completed: "#a78bfa",
  "On hold": "#facc15",
  Inactive: "#94a3b8",
  today: "#facc15",
  upcoming: "#38bdf8",
  completed_: "#4ade80",
};
