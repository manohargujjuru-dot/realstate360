// The central action registry. Every capability of the assistant is one entry
// here: how to recognise it (match), what it needs (sign-in / permission) and
// what it does (navigate, read through the existing API, or – after an explicit
// confirmation – write through the existing API). Permissions are checked here
// AND by the server, so the assistant can never do more than the user can.
import { get, patch, post, ApiError } from "../crm/api";
import { towers, levels, units as unitNos } from "../tour/data";
import {
  type Entities,
  dayRange,
  has,
  isNavigational,
  score,
  shortPhrase,
  similarity,
} from "./nlp";

// ---------------------------------------------------------------- types
export type Item = { title: string; sub?: string; badge?: string; to?: string };
export type Link = { label: string; to: string; state?: unknown };
export type Flow = { prompt: string; chips?: string[]; next: (input: string, ctx: Ctx) => Promise<Reply> };
export type Confirm = { summary: string; yesLabel?: string; yes: () => Promise<Reply> };
export type Reply = {
  text: string;
  items?: Item[];
  links?: Link[];
  chips?: string[];
  flow?: Flow;
  confirm?: Confirm;
  tone?: "info" | "ok" | "warn" | "error";
};
export type Session = {
  user: { id: string; name: string; role: string };
  perms: string[];
  roleLabel: string;
} | null;
export type Ctx = {
  navigate: (to: string, state?: unknown) => void;
  session: Session;
  projects: { id: string; code: string; name: string; type?: string }[];
  pathname: string;
  can: (...p: string[]) => boolean;
  owner: boolean;
};
export type Action = {
  id: string;
  group: "Navigate" | "Look up" | "Create" | "Tours" | "Help" | "Safety";
  title: string;
  examples: string[];
  needs?: { auth?: boolean; perm?: string[]; owner?: boolean; what?: string };
  match: (e: Entities, ctx: Ctx) => number;
  run: (e: Entities, ctx: Ctx) => Promise<Reply>;
};

// ---------------------------------------------------------------- helpers
const inr = (n: number) =>
  "₹" + Math.round(n || 0).toLocaleString("en-IN");
const plural = (n: number, w: string) => {
  // "new enquiry" -> "new enquiries", "follow-up" -> "follow-ups"
  const last = w.split(" ").pop() || w;
  const many = /[^aeiou]y$/.test(last) ? w.slice(0, -1) + "ies" : w + "s";
  return `${n} ${n === 1 ? w : many}`;
};
const dt = (s?: string | null) =>
  s ? new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";
const d_ = (s?: string | null) => (s ? new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—");
const rows = <T,>(d: unknown): T[] => (Array.isArray(d) ? d : (d as { items?: T[] })?.items || []) as T[];
const totalOf = (d: unknown, fallback: number) => (d as { total?: number })?.total ?? fallback;
const errText = (e: unknown) => (e instanceof ApiError ? e.message : (e as Error)?.message || "Something went wrong");
const CREATE = "create|add|register|enter|capture|make|new entry|start|raise|log|record";
const SHOW = "show|list|find|get|see|display|fetch|give|tell|what|which|how many|count|view|check|any|all|who|total|number";

const blockOf = (e: Entities) => e.block;
function projectFrom(e: Entities, ctx: Ctx) {
  const words = e.text.split(" ");
  return ctx.projects.find((p) => {
    const toks = (p.name + " " + p.code).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !["residences", "homes", "home", "the"].includes(w));
    return toks.some((w) => words.includes(w));
  });
}

// ---------------------------------------------------------------- CRM modules
type Mod = { key: string; label: string; path: string; perm?: string; owner?: boolean; noun: string[]; hint?: string };
export const CRM_MODULES: Mod[] = [
  { key: "dashboard", label: "Dashboard", path: "/crm", perm: "dashboard:read", noun: ["dashboard"] },
  { key: "leads", label: "Leads", path: "/crm/leads", perm: "lead:read", noun: ["lead", "customer"] },
  { key: "enquiries", label: "Enquiries", path: "/crm/enquiries", perm: "enquiry:read", noun: ["enquiry"] },
  { key: "calls", label: "Calls", path: "/crm/calls", perm: "call:read", noun: ["call"] },
  { key: "followups", label: "Follow-ups", path: "/crm/followups", perm: "followup:read", noun: ["followup"] },
  { key: "visits", label: "Site visits", path: "/crm/visits", perm: "visit:read", noun: ["visit"] },
  { key: "pipeline", label: "Deal pipeline", path: "/crm/pipeline", perm: "deal:read", noun: ["pipeline"] },
  { key: "matching", label: "Property matching", path: "/crm/matching", perm: "match:read", noun: ["matching", "match"] },
  { key: "projects", label: "Projects", path: "/crm/projects", perm: "project:read", noun: ["project"] },
  { key: "masterplan", label: "Master plan", path: "/crm/masterplan", perm: "plot:read", noun: ["master plan", "masterplan"] },
  { key: "plots", label: "Plots", path: "/crm/plots", perm: "plot:read", noun: ["plot"] },
  { key: "units", label: "Units & inventory", path: "/crm/units", perm: "unit:read", noun: ["unit", "flat", "villa"] },
  { key: "tours", label: "Tours manager", path: "/crm/tours", perm: "tour:read", noun: ["tours? manager", "tours? module"] },
  { key: "catalog", label: "Catalog", path: "/crm/catalog", perm: "catalog:read", noun: ["catalog"] },
  { key: "bookings", label: "Bookings", path: "/crm/bookings", perm: "booking:read", noun: ["booking"] },
  { key: "payments", label: "Payments", path: "/crm/payments", perm: "invoice:read", noun: ["payment"] },
  { key: "partners", label: "Channel partners", path: "/crm/partners", perm: "partner:read", noun: ["partner"] },
  { key: "reports", label: "Reports", path: "/crm/reports", perm: "report:read", noun: ["report"] },
  { key: "team", label: "Team", path: "/crm/team", owner: true, noun: ["team"] },
  { key: "settings", label: "Settings", path: "/crm/settings", owner: true, noun: ["settings"] },
];
const SITE_PAGES: { key: string; label: string; path: string; noun: string[] }[] = [
  { key: "home", label: "Home", path: "/", noun: ["home", "homepage", "main page", "landing"] },
  { key: "properties", label: "Properties", path: "/properties", noun: ["propert(?:y|ies)", "listings?", "homes? for sale"] },
  { key: "gallery", label: "Gallery", path: "/gallery", noun: ["gallery", "photos?", "pictures?", "images?"] },
  { key: "projects", label: "Projects", path: "/projects", noun: ["project"] },
  { key: "contact", label: "Contact", path: "/contact", noun: ["contact", "enquire now", "reach (?:you|us|the team)", "talk to (?:sales|someone)", "get in touch"] },
  { key: "about", label: "About", path: "/about", noun: ["about(?: us)?", "who are you", "company"] },
  { key: "legacy", label: "Legacy", path: "/legacy", noun: ["legacy", "our story", "history"] },
  { key: "privacy", label: "Privacy policy", path: "/privacy", noun: ["privacy", "policy"] },
];

const nounHit = (t: string, nouns: string[]) => nouns.some((n) => new RegExp("\\b(?:" + n + ")\\b").test(t));

// ---------------------------------------------------------------- reply builders
const needSignIn = (what: string): Reply => ({
  text: `Please sign in to the CRM first so I can ${what}. I only ever use your own permissions.`,
  links: [{ label: "Sign in to CRM", to: "/crm" }],
  tone: "warn",
});
const denied = (ctx: Ctx, what: string): Reply => ({
  text: `Your role (${ctx.session?.roleLabel || "current user"}) doesn't have access to ${what}. Ask an administrator if you need it.`,
  tone: "warn",
});
const openLink = (label: string, to: string): Link => ({ label, to });

// ---------------------------------------------------------------- actions
export const actions: Action[] = [];
const add = (a: Action) => actions.push(a);

// ---- help / small talk -------------------------------------------------
add({
  id: "help", group: "Help", title: "What can you do?",
  examples: ["help", "what can you do"],
  match: (e) => (has(e.text, "help|what can you do|commands|capabilities|features|how to use|what do you do|menu|guide me") || e.text === "?" ? 6 : 0),
  run: async (_e, ctx) => ({
    text:
      "I can open any page, look things up and — after you confirm — add records. Try:",
    items: [
      { title: "Open modules", sub: "“Open the bookings module”, “go to follow-ups”, “open reports”" },
      { title: "Look things up", sub: "“Today's new leads”, “pending payments”, “overdue follow-ups”, “find lead Ravi”" },
      { title: "Inventory", sub: "“Available plots in Block A”, “available 3 BHK flats”, “list projects”" },
      { title: "Tours & 360°", sub: "“Open Building A, Floor 2”, “360° apartment tour”, “open plot A105 in 360”" },
      { title: "Create", sub: "“Create a new lead”, “add a follow-up”, “mark a follow-up done” (I always ask first)" },
      { title: "Website", sub: "“Show properties”, “open the gallery”, “contact page”" },
    ],
    chips: ctx.session
      ? ["Today's new leads", "Overdue follow-ups", "Pending payments", "Available plots in Block A", "Open Building A, Floor 2", "Create a new lead"]
      : ["Open Building A, Floor 2", "360° apartment tour", "Open plot A105 in 360", "Show properties", "Sign in to CRM"],
  }),
});
add({
  id: "greet", group: "Help", title: "Greeting", examples: ["hi"],
  match: (e) => (has(e.text, "hi|hello|hey|namaste|hii+|good morning|good afternoon|good evening") && e.text.split(" ").length <= 3 ? 5 : 0),
  run: async (_e, ctx) => ({
    text: `Hello${ctx.session ? " " + ctx.session.user.name.split(" ")[0] : ""}! I'm the Avara assistant. Tell me what to open or find.`,
    chips: ["What can you do?", "Today's new leads", "Open Building A, Floor 2"],
  }),
});
add({
  id: "thanks", group: "Help", title: "Thanks", examples: ["thanks"],
  match: (e) => (has(e.text, "thanks|thank you|thx|great|awesome|perfect|nice|cool") && e.text.split(" ").length <= 4 ? 5 : 0),
  run: async () => ({ text: "You're welcome! Anything else?", chips: ["What can you do?"] }),
});
add({
  id: "whoami", group: "Help", title: "Who am I", examples: ["who am i", "what can I access"],
  match: (e) => (has(e.text, "who am i|my role|my permissions|what can i access|logged in as|am i (?:logged|signed) in|my account") ? 6 : 0),
  run: async (_e, ctx) => {
    if (!ctx.session) return { ...needSignIn("check your account"), text: "You're not signed in to the CRM. The website and tours are open to everyone." };
    const mods = CRM_MODULES.filter((m) => (m.owner ? ctx.owner : !m.perm || ctx.can(m.perm))).map((m) => m.label);
    return { text: `You're signed in as ${ctx.session.user.name} — ${ctx.session.roleLabel}.`, items: [{ title: "You can open", sub: mods.join(", ") }] };
  },
});

// ---- navigation: CRM modules ------------------------------------------
for (const m of CRM_MODULES) {
  add({
    id: "nav." + m.key, group: "Navigate", title: "Open " + m.label,
    examples: [`open ${m.label.toLowerCase()}`],
    needs: m.owner ? { auth: true, owner: true, what: m.label } : { auth: true, perm: m.perm ? [m.perm] : [], what: m.label },
    match: (e, ctx) => {
      if (!nounHit(e.text, m.noun)) return 0;
      // On the public website, ambiguous words mean the website pages.
      const ambiguous = ["projects", "properties"].includes(m.key);
      const inCrm = ctx.pathname.startsWith("/crm");
      const explicit = has(e.text, "crm|admin|module|backend|dashboard");
      if (ambiguous && !inCrm && !explicit) return 0;
      if (e.text.includes("master plan") && m.key === "plots") return 0;
      // 360 / tour wording belongs to the tour actions
      if (has(e.text, "tour360|virtual tour|walk ?through")) return 0;
      if (!(isNavigational(e.text) || shortPhrase(e.text))) return 0;
      // asking for data ("show pending payments") is handled by lookup actions
      if (e.status && has(e.text, SHOW) && !isNavigational(e.text)) return 0;
      return 3 + (isNavigational(e.text) ? 0.6 : 0) + (inCrm ? 0.4 : 0) + (m.key === "dashboard" ? -0.2 : 0);
    },
    run: async (_e, ctx) => {
      ctx.navigate(m.path);
      return { text: `Opening ${m.label}…`, tone: "ok", links: [openLink("Open " + m.label, m.path)] };
    },
  });
}

// ---- navigation: website pages ------------------------------------------
for (const p of SITE_PAGES) {
  add({
    id: "site." + p.key, group: "Navigate", title: "Open website " + p.label, examples: [`open ${p.label.toLowerCase()} page`],
    match: (e, ctx) => {
      if (!nounHit(e.text, p.noun)) return 0;
      if (has(e.text, "tour360|virtual tour")) return 0;
      if (!(isNavigational(e.text) || shortPhrase(e.text) || has(e.text, "show|see|view|browse|visit"))) return 0;
      const inCrm = ctx.pathname.startsWith("/crm");
      const explicit = has(e.text, "website|public|site|page|web");
      // "projects" also exists in the CRM; "properties" does not, so it always means the website.
      if (p.key === "projects" && inCrm && !explicit) return 0;
      if (p.key === "home" && has(e.text, "dashboard")) return 0;
      if (e.status && has(e.text, "available|pending|overdue|sold|booked") && ["projects", "properties"].includes(p.key)) return 0;
      return 3 + (explicit ? 0.5 : 0) + (inCrm ? 0 : 0.4);
    },
    run: async (_e, ctx) => {
      ctx.navigate(p.path);
      return { text: `Opening the ${p.label} page…`, tone: "ok", links: [openLink("Open " + p.label, p.path)] };
    },
  });
}

// ---- 3D & virtual tours --------------------------------------------------
const validFloor = (f: number) => levels.includes(f);
add({
  id: "tour.tower", group: "Tours", title: "Open a building / floor / flat", examples: ["Open Building A, Floor 2", "tower B floor 13 unit 2"],
  match: (e) => {
    if (!(e.tower || has(e.text, "tower|horizon"))) return 0;
    if (!(e.tower || e.floor)) return has(e.text, "horizon") && !has(e.text, "tour360") ? 3.5 : 0;
    if (has(e.text, "tour360|walk ?through|panoram|interior")) return 0;
    return 5;
  },
  run: async (e, ctx) => {
    const tower = e.tower || "";
    if (!tower && !e.floor) {
      ctx.navigate("/tour/horizon");
      return { text: "Opening The Horizon virtual tour — pick a building to start.", tone: "ok", links: [openLink("The Horizon tour", "/tour/horizon")] };
    }
    if (!tower)
      return {
        text: `Which building — ${towers.map((t) => t.id).join(", ")}? (Floor ${e.floor})`,
        chips: towers.map((t) => `Building ${t.id}, floor ${e.floor}`),
        flow: undefined,
      };
    if (e.floor !== undefined && !validFloor(e.floor))
      return { text: `The Horizon has floors ${levels[levels.length - 1]}–${levels[0]}. Which floor in Building ${tower}?`, chips: ["Floor 2", "Floor 8", "Floor 13"], tone: "warn" };
    const unit = e.unit && unitNos.includes(e.unit) ? e.unit : undefined;
    const path = "/tour/horizon/" + tower + (e.floor ? "/" + e.floor + (unit ? "/" + unit : "") : "");
    ctx.navigate(path);
    return {
      text: `Opening Building ${tower}${e.floor ? ", floor " + e.floor : ""}${unit ? ", unit " + unit : ""}…`,
      tone: "ok",
      links: [openLink("Open in tour", path)],
      chips: e.floor && !unit ? [`Building ${tower}, floor ${e.floor}, unit 1`, `Building ${tower}, floor ${e.floor}, unit 2`] : undefined,
    };
  },
});
add({
  id: "tour.flat360", group: "Tours", title: "360° / walkthrough of an apartment", examples: ["Navigate to the 360° apartment tour", "walk through a flat"],
  match: (e) => {
    const t = e.text;
    if (!(has(t, "tour360|walk ?through|virtual tour|interior|inside") && has(t, "flat|apartment|room|bedroom|living|kitchen|home|interior|tower|horizon|unit|bhk"))) return 0;
    if (has(t, "villa|sunset|community|plot|block")) return 0;
    return 6;
  },
  run: async (e, ctx) => {
    const tower = e.tower || "B", floor = e.floor && validFloor(e.floor) ? e.floor : 13, unit = e.unit && unitNos.includes(e.unit) ? e.unit : 2;
    const path = `/tour/horizon/${tower}/${floor}/${unit}`;
    ctx.navigate(path);
    return {
      text: `Opening a sample apartment — Building ${tower}, floor ${floor}, unit ${unit}. Use “360° Panorama Tour” for room-by-room 360° photos, or “Walk through this home” for the 3D walkthrough.`,
      tone: "ok",
      links: [openLink("Apartment page", path)],
      chips: ["Open Building A, Floor 2", "Photo tour"],
    };
  },
});
add({
  id: "tour.photos", group: "Tours", title: "Photo tour", examples: ["photo tour"],
  match: (e) => (has(e.text, "photo tour|photo walk|photos? of (?:the )?horizon") ? 6 : 0),
  run: async (_e, ctx) => (ctx.navigate("/tour/horizon/photos"), { text: "Opening the Horizon photo tour…", tone: "ok", links: [openLink("Photo tour", "/tour/horizon/photos")] }),
});
add({
  id: "tour.villa", group: "Tours", title: "Sunset Home villa tour", examples: ["open the villa tour", "sunset home 360"],
  match: (e) => (has(e.text, "villa|sunset|indohouse|community|independent house") && has(e.text, "tour|tour360|walk ?through|open|show|view|visit|navigate|go|take") ? 5 : 0),
  run: async (_e, ctx) => (ctx.navigate("/tour/sunset-community"), { text: "Opening The Sunset Home community tour…", tone: "ok", links: [openLink("Villa tour", "/tour/sunset-community")] }),
});
add({
  id: "tour.plots", group: "Tours", title: "Plot map / 360° plot site visit", examples: ["open plot A105 in 360", "show the plot map", "block B 360"],
  match: (e) => {
    const t = e.text;
    const wantsTour = has(t, "tour360|site visit|walk ?through|virtual");
    const plotish = e.plotCode || e.block || has(t, "plot");
    if (has(t, "tower|building|flat|floor")) return 0;
    if (e.plotCode && !has(t, "available|sold|booked|price|how many|find|list")) return wantsTour || isNavigational(t) || shortPhrase(t) ? 6 : 0;
    if (has(t, "plot") && has(t, "map|view|layout|aerial|satellite|site plan|meadows|master plan|plan") && !has(t, "available|pending|sold|booked|how many|find|list|count")) return 5;
    if (e.block && wantsTour) return 5.5;
    if (has(t, "meadows") && (isNavigational(t) || wantsTour || shortPhrase(t))) return 4.5;
    if (plotish && wantsTour) return 5;
    return 0;
  },
  run: async (e, ctx) => {
    const want360 = has(e.text, "tour360|site visit|walk ?through|virtual|panoram");
    const state = want360 ? { assistantOpen: "360" } : undefined;
    let path = "/tour/plots";
    if (e.plotCode) path += `/${e.plotCode[0]}/${e.plotCode.slice(1)}`;
    else if (e.block) path += "/" + e.block;
    ctx.navigate(path, state);
    const what = e.plotCode ? `plot ${e.plotCode}` : e.block ? `Block ${e.block}` : "The Meadows plot map";
    return {
      text: want360 ? `Opening the 360° site view of ${what}…` : `Opening ${what}… tap “360° site visit” for the panorama.`,
      tone: "ok",
      links: [openLink(what, path)],
      chips: e.plotCode ? [`Plot ${e.plotCode} walkthrough`] : e.block ? [`Available plots in Block ${e.block}`] : ["Open plot A105 in 360", "Open Block B in 360"],
    };
  },
});

// ---- CRM look-ups (read-only API calls) --------------------------------------
function lookup(
  id: string, title: string, examples: string[],
  needs: Action["needs"], match: Action["match"],
  run: (e: Entities, ctx: Ctx) => Promise<Reply>,
) {
  add({ id, group: "Look up", title, examples, needs, match, run });
}
const leadItem = (l: Record<string, any>): Item => ({ title: l.name, sub: [l.phone, l.stage, l.assignee && "→ " + l.assignee].filter(Boolean).join(" · "), badge: l.interest_level, to: "/crm/leads/" + l.id });
const createVerb = (t: string) => has(t, CREATE) && !has(t, "show|list|find|how many|search");

lookup("leads.new", "New leads", ["Show today's new leads"], { auth: true, perm: ["lead:read"], what: "Leads" },
  (e) => (e.text.includes("lead") && !createVerb(e.text) && !e.name && !e.phone && (e.day || has(e.text, "new|latest|recent|fresh|added|created")) && !e.status?.match(/hot|unassigned|overdue/) ? 4.2 : 0),
  async (e) => {
    const r = dayRange(e.day, e.day ? "today" : "week");
    const d = await get(`/leads?from=${r.from}&to=${r.to}&limit=8`);
    const list = rows<any>(d), n = totalOf(d, list.length);
    if (!n) return { text: `No new leads ${r.label}.`, chips: ["New leads this week", "Hot leads"], links: [openLink("Open Leads", "/crm/leads")] };
    return { text: `${plural(n, "new lead")} ${r.label}${n > list.length ? ` (showing ${list.length})` : ""}:`, items: list.map(leadItem), links: [openLink("Open all leads", "/crm/leads")], chips: ["Hot leads", "Unassigned leads"] };
  });
lookup("leads.hot", "Hot leads", ["hot leads"], { auth: true, perm: ["lead:read"], what: "Leads" },
  (e) => (e.text.includes("lead") && e.status === "hot" ? 4.5 : 0),
  async () => {
    const d = await get("/leads?interest=hot&status=open&limit=8");
    const list = rows<any>(d), n = totalOf(d, list.length);
    return n ? { text: `${plural(n, "hot open lead")}:`, items: list.map(leadItem), links: [openLink("Open Leads", "/crm/leads")] } : { text: "No hot leads right now." };
  });
lookup("leads.unassigned", "Unassigned leads", ["unassigned leads"], { auth: true, perm: ["lead:read"], what: "Leads" },
  (e) => (e.text.includes("lead") && (e.status === "unassigned" || has(e.text, "not assigned|without (?:an )?owner")) ? 4.5 : 0),
  async () => {
    const d = await get("/leads?assigned=unassigned&status=open&limit=8");
    const list = rows<any>(d), n = totalOf(d, list.length);
    return n ? { text: `${plural(n, "unassigned lead")}:`, items: list.map(leadItem), links: [openLink("Open Leads", "/crm/leads")] } : { text: "Every open lead has an owner." };
  });
lookup("leads.search", "Find a lead", ["find lead Ravi", "search 98765…"], { auth: true, perm: ["lead:read"], what: "Leads" },
  (e) => ((e.name || e.phone) && has(e.text, "find|search|look ?up|lead|customer|who is|show|get|open|details") && !createVerb(e.text) && !has(e.text, "followup|plot|flat|tower") ? 4.6 : 0),
  async (e) => {
    const q = e.phone || e.name || "";
    const d = await get(`/leads?search=${encodeURIComponent(q)}&limit=6`);
    const list = rows<any>(d), n = totalOf(d, list.length);
    return n ? { text: `${plural(n, "match")} for “${q}”:`, items: list.map(leadItem) } : { text: `No lead matches “${q}”.`, chips: ["Create a new lead"] };
  });
lookup("enquiries.new", "New enquiries", ["new enquiries"], { auth: true, perm: ["enquiry:read"], what: "Enquiries" },
  (e) => (e.text.includes("enquiry") && !createVerb(e.text) && (has(e.text, SHOW + "|new|latest|pending|unassigned|today") ) && !(isNavigational(e.text) && !has(e.text, "new|latest|pending|unassigned|today|how many")) ? 4 : 0),
  async (e) => {
    const d = await get("/enquiries?status=new&limit=8");
    const list = rows<any>(d), n = totalOf(d, list.length);
    return n
      ? { text: `${plural(n, "new enquiry")} waiting:`, items: list.map((q: any) => ({ title: q.name, sub: [q.phone, q.project, q.message].filter(Boolean).join(" · ").slice(0, 90), badge: q.status, to: "/crm/enquiries" })), links: [openLink("Open Enquiries", "/crm/enquiries")] }
      : { text: "No new enquiries — all clear." };
  });
lookup("followups.list", "Follow-ups", ["Find overdue follow-ups", "today's follow-ups"], { auth: true, perm: ["followup:read"], what: "Follow-ups" },
  (e) => (e.text.includes("followup") && !has(e.text, CREATE + "|complete|done|finish|mark|close|tick|reschedule") && !(isNavigational(e.text) && !e.status && !e.day) ? 4.4 : 0),
  async (e) => {
    const bucket = e.status === "overdue" ? "overdue" : e.status === "completed" ? "completed" : e.status === "upcoming" || e.day === "tomorrow" ? "upcoming" : e.day === "today" ? "today" : "pending";
    const d = await get(`/followups?bucket=${bucket}&limit=8`);
    const list = rows<any>(d), n = totalOf(d, list.length);
    const c = (d as any).counts || {};
    if (!n) return { text: `No ${bucket === "pending" ? "pending" : bucket} follow-ups. 🎉`, chips: ["Add a follow-up"] };
    return {
      text: `${plural(n, bucket + " follow-up")}${bucket === "overdue" ? " — these need attention" : ""}:`,
      items: list.map((t: any) => ({ title: t.title, sub: `${t.lead_name || "General"} · due ${dt(t.due_at)}${t.assignee ? " · " + t.assignee : ""}`, badge: t.priority, to: t.lead_id ? "/crm/leads/" + t.lead_id : "/crm/followups" })),
      links: [openLink("Open Follow-ups", "/crm/followups")],
      chips: [bucket !== "overdue" && c.overdue ? `Overdue follow-ups (${c.overdue})` : "", "Mark a follow-up done"].filter(Boolean),
    };
  });
lookup("visits.list", "Site visits", ["today's site visits"], { auth: true, perm: ["visit:read"], what: "Site visits" },
  (e) => (e.text.includes("visit") && !createVerb(e.text) && !has(e.text, "schedule|book") && (e.day || has(e.text, SHOW + "|upcoming|scheduled|pending")) && !(isNavigational(e.text) && !e.day) ? 4.3 : 0),
  async (e) => {
    const today = e.day === "today" || !e.day;
    const d = await get(`/visits?${today ? "today=1" : "upcoming=1"}`);
    const list = rows<any>(d);
    if (!list.length) return { text: today ? "No site visits today." : "No upcoming site visits.", links: [openLink("Open Site visits", "/crm/visits")] };
    return { text: `${plural(list.length, "site visit")} ${today ? "today" : "coming up"}:`, items: list.slice(0, 8).map((v: any) => ({ title: v.lead_name, sub: `${dt(v.scheduled_at)} · ${v.plot_code || v.unit_no || v.project || "site"}${v.agent ? " · " + v.agent : ""}`, badge: v.status, to: "/crm/visits" })), links: [openLink("Open Site visits", "/crm/visits")] };
  });
lookup("calls.list", "Calls", ["calls today"], { auth: true, perm: ["call:read"], what: "Calls" },
  (e) => (e.text.includes("call") && !createVerb(e.text) && !has(e.text, "tour|callback required") && e.day ? 4 : 0),
  async (e) => {
    const r = dayRange(e.day, "today");
    const d = await get(`/calls?from=${r.from}&to=${r.to}&limit=8`);
    const list = rows<any>(d), n = totalOf(d, list.length);
    return n ? { text: `${plural(n, "call")} ${r.label}:`, items: list.map((c: any) => ({ title: c.lead_name, sub: `${c.direction} · ${c.outcome} · ${Math.round(c.duration_seconds / 60)} min · ${c.user_name || ""}`, to: "/crm/leads/" + c.lead_id })), links: [openLink("Open Calls", "/crm/calls")] } : { text: `No calls logged ${r.label}.` };
  });
lookup("payments.pending", "Pending payments", ["Show all pending payments"], { auth: true, perm: ["invoice:read"], what: "Payments" },
  (e) => (e.text.includes("payment") && !has(e.text, CREATE + "|record|collect now|take|receive|refund") && (has(e.text, "pending|overdue|outstanding|unpaid|due|balance|owed|receivable|late") ) ? 4.8 : 0),
  async (e) => {
    const status = e.status === "overdue" || has(e.text, "overdue|late") ? "overdue" : "pending";
    const d = await get(`/invoices?status=${status}&limit=8`);
    const list = rows<any>(d), n = totalOf(d, list.length);
    const sums = (d as any).sums || {};
    if (!n) return { text: `No ${status} payments.`, links: [openLink("Open Payments", "/crm/payments")] };
    const balance = list.reduce((s: number, i: any) => s + (i.amount - (i.paid || 0)), 0);
    return {
      text: `${plural(n, status + " payment")}${sums.open_amount ? ` — ${inr(sums.open_amount)} outstanding` : ""}:`,
      items: list.map((i: any) => ({ title: `${i.customer} · ${inr(i.amount - (i.paid || 0))}`, sub: `${i.milestone || i.number} · ${i.project || ""} ${i.item || ""} · due ${d_(i.due_date)}`, badge: i.status, to: "/crm/payments" })),
      links: [openLink("Open Payments", "/crm/payments")],
      chips: status === "pending" ? ["Show overdue payments"] : ["Show all pending payments"],
      tone: status === "overdue" ? "warn" : "info",
      ...(balance ? {} : {}),
    };
  });
lookup("bookings.list", "Bookings", ["how many bookings", "show bookings"], { auth: true, perm: ["booking:read"], what: "Bookings" },
  (e) => (e.text.includes("booking") && !createVerb(e.text) && !has(e.text, "cancel|delete|refund") && has(e.text, SHOW + "|active|recent|latest|total|summary") && !(isNavigational(e.text) && !has(e.text, "how many|count|recent|latest|active|total|summary")) ? 4.2 : 0),
  async () => {
    const d = await get("/bookings?status=active&limit=8");
    const list = rows<any>(d), n = totalOf(d, list.length);
    if (!n) return { text: "No active bookings yet.", links: [openLink("Open Bookings", "/crm/bookings")] };
    const value = list.reduce((s: number, b: any) => s + (b.total || 0), 0);
    return { text: `${plural(n, "active booking")}${n <= list.length ? ` worth ${inr(value)}` : ""}:`, items: list.map((b: any) => ({ title: `${b.customer} · ${b.item || ""}`, sub: `${b.project || ""} · ${inr(b.total)} · paid ${inr(b.paid || 0)}`, badge: b.status, to: "/crm/bookings" })), links: [openLink("Open Bookings", "/crm/bookings")] };
  });
lookup("plots.status", "Plots by status", ["Find available plots in Project A", "how many plots are sold"], { auth: true, perm: ["plot:read"], what: "Plots" },
  (e) => {
    const t = e.text;
    if (!t.includes("plot") || has(t, "tour360|site visit|walk ?through|map|view|layout|master plan") || createVerb(t)) return 0;
    if (e.plotCode && !has(t, "available|price|status|sold|booked|how much")) return 0;
    if (has(t, "available|free|vacant|sold|booked|hold|status|price|how many|count|list|find|show|inventory|left|remaining|unsold")) return 4.7;
    return 0;
  },
  async (e, ctx) => {
    const st = e.status && ["available", "booked", "sold", "hold"].includes(e.status) ? e.status : has(e.text, "left|remaining|unsold|free|vacant") || !e.status ? "available" : "available";
    const proj = projectFrom(e, ctx);
    const q = new URLSearchParams({ status: st, limit: "10" });
    if (e.block) q.set("block", e.block);
    if (e.plotCode) q.set("search", e.plotCode);
    if (proj) q.set("project", proj.id);
    const d = await get("/plots?" + q);
    const list = rows<any>(d), n = totalOf(d, list.length);
    const scope = e.plotCode ? `plot ${e.plotCode}` : e.block ? `Block ${e.block}` : proj ? proj.name : "all projects";
    if (!n) return { text: `No ${st} plots in ${scope}.`, chips: ["Available plots in Block B", "Available plots in Block C"] };
    return {
      text: `${plural(n, st + " plot")} in ${scope}${n > list.length ? ` (showing ${list.length})` : ""}:`,
      items: list.map((p: any) => ({ title: `${p.code} · ${Math.round(p.area_sqft).toLocaleString("en-IN")} sq ft`, sub: `${p.project} · Block ${p.block}${p.facing ? " · " + p.facing + "-facing" : ""}${p.price ? " · " + inr(p.price) : ""}${p.customer ? " · " + p.customer : ""}`, badge: p.status, to: `/tour/plots/${p.block}/${String(p.code).slice(1)}` })),
      links: [openLink("Open Plots", "/crm/plots"), ...(e.block ? [openLink(`360° view of Block ${e.block}`, "/tour/plots/" + e.block)] : [])],
      chips: e.block ? [`Open Block ${e.block} in 360`, "Pending payments"] : ["Available plots in Block A", "Sold plots"],
    };
  });
lookup("units.status", "Flats / villas / units", ["available 3 BHK flats"], { auth: true, perm: ["unit:read"], what: "Units" },
  (e) => {
    const t = e.text;
    if (!has(t, "flat|villa|unit|bhk")) return 0;
    if (has(t, "tour360|walk ?through|tower|floor|virtual|sunset|photo")) return 0;
    if (createVerb(t) || e.plotCode) return 0;
    return has(t, "available|free|vacant|sold|booked|how many|count|list|find|show|inventory|price|left") ? 4.6 : 0;
  },
  async (e, ctx) => {
    const st = e.status && ["available", "booked", "sold", "hold"].includes(e.status) ? e.status : "available";
    const proj = projectFrom(e, ctx);
    const q = new URLSearchParams({ status: st, limit: "10" });
    if (e.bhk) q.set("bhk", String(e.bhk));
    if (proj) q.set("project", proj.id);
    if (has(e.text, "villa")) q.set("type", "Villa");
    else if (has(e.text, "flat")) q.set("type", "Apartment");
    const d = await get("/units?" + q);
    const list = rows<any>(d), n = totalOf(d, list.length);
    if (!n) return { text: `No ${st} units match that.`, chips: ["Available flats", "Available 3 BHK flats"] };
    return {
      text: `${plural(n, st + " unit")}${e.bhk ? " (" + e.bhk + " BHK)" : ""}${proj ? " in " + proj.name : ""}${n > list.length ? ` — showing ${list.length}` : ""}:`,
      items: list.map((u: any) => ({ title: `${u.unit_no}${u.bhk ? " · " + u.bhk + " BHK" : ""} · ${Math.round(u.area_sqft || 0).toLocaleString("en-IN")} sq ft`, sub: `${u.project}${u.building ? " · " + u.building : ""}${u.floor ? " · floor " + u.floor : ""}${u.price ? " · " + inr(u.price) : ""}`, badge: u.status, to: "/crm/units" })),
      links: [openLink("Open Units", "/crm/units")],
    };
  });
lookup("projects.list", "Projects", ["list projects"], { auth: true, perm: ["project:read", "catalog:read"], what: "Projects" },
  (e, ctx) => (e.text.includes("project") && !e.block && ctx.pathname !== "/" && has(e.text, SHOW + "|status|active|summary|availability") && !createVerb(e.text) && !(isNavigational(e.text) && !has(e.text, "how many|status|summary|list|all")) ? 4.1 : 0),
  async () => {
    const list = rows<any>(await get("/projects"));
    if (!list.length) return { text: "No projects yet." };
    return { text: `${plural(list.length, "project")}:`, items: list.map((p: any) => ({ title: p.name, sub: `${p.type || ""} · ${p.plots ? p.plots_available + "/" + p.plots + " plots free" : ""}${p.units ? " " + p.units_available + "/" + p.units + " units free" : ""} · ${p.bookings} bookings`, badge: p.status, to: "/crm/projects/" + p.id })), links: [openLink("Open Projects", "/crm/projects")] };
  });
lookup("dashboard.summary", "Business summary", ["give me a summary", "how are we doing"], { auth: true, perm: ["dashboard:read"], what: "the dashboard" },
  (e) => (has(e.text, "summary|kpi|numbers|stats|performance|snapshot|how are we doing|business|overview") && !has(e.text, "plot|flat|tower|lead|payment|booking") ? 4.4 : 0),
  async () => {
    const d: any = await get("/dashboard");
    const k = d.kpis || {}, inv = d.inventory || {};
    return {
      text: "Here's the snapshot:",
      items: [
        { title: `${k.total ?? 0} leads`, sub: `${k.new_leads ?? 0} new this week · ${k.hot ?? 0} hot · ${k.unassigned ?? 0} unassigned`, to: "/crm/leads" },
        { title: `${k.pending_followups ?? 0} pending follow-ups`, sub: `${k.overdue_followups ?? 0} overdue`, to: "/crm/followups", badge: k.overdue_followups ? "attention" : undefined },
        { title: `${k.bookings ?? 0} bookings`, sub: `Revenue collected ${inr(k.revenue || 0)}`, to: "/crm/bookings" },
        { title: `${k.visits_today ?? 0} site visits today`, to: "/crm/visits" },
        ...(inv.available_units !== undefined ? [{ title: `${inv.available_units} units available`, sub: `${inv.available_plots ?? ""} plots available`, to: "/crm/units" }] : []),
      ],
      links: [openLink("Open Dashboard", "/crm")],
    };
  });

// ---- guided writes (always confirmed) ------------------------------------------
const NAME_RE = /^\p{L}[\p{L}\s.'’-]*$/u;
function guessName(raw: string) {
  const cleaned = raw
    .replace(/[+]?\d[\d\s-]{7,}/g, " ")
    .replace(/\b(please|can you|could you|i want to|i'd like to|i need to|let'?s|create|add|register|enter|capture|make|start|new|a|an|the|lead|customer|client|for|named|called|with|phone|mobile|number|follow[\s-]?ups?|reminder|task|schedule|set|up|on|at|to)\b/gi, " ")
    .replace(/[^\p{L}\s.'’-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 2 && NAME_RE.test(cleaned) ? cleaned : "";
}
const mobileOk = (s: string) => {
  const m = s.replace(/[\s\-()]/g, "").match(/^(?:\+?91)?(\d{10})$/);
  return m && /^[6-9]/.test(m[1]) ? m[1] : "";
};
const cancelWords = /^(cancel|stop|never ?mind|no|nope|abort|exit|quit|forget it)\b/i;

add({
  id: "lead.create", group: "Create", title: "Create a new lead", examples: ["Create a new lead"],
  needs: { auth: true, perm: ["lead:create"], what: "create leads" },
  match: (e) => (e.text.includes("lead") && createVerb(e.text) && !has(e.text, "followup|show|list|find") ? 6 : e.text.includes("customer") && createVerb(e.text) && !has(e.text, "followup") ? 5 : 0),
  run: async (e) => {
    const ask = (data: { name?: string; phone?: string }): Reply => {
      if (!data.name)
        return { text: "Let's add a lead. What is the customer's full name?", flow: { prompt: "name", chips: ["Cancel"], next: async (inp) => {
          const n = inp.trim();
          if (!NAME_RE.test(n) || n.length < 2) return { ...ask({}), text: "Names can only contain letters, spaces and . ' - (no numbers). Try again?", tone: "warn", flow: ask({}).flow };
          return ask({ ...data, name: n });
        } } };
      if (!data.phone)
        return { text: `Thanks. What is ${data.name.split(" ")[0]}'s 10-digit mobile number?`, flow: { prompt: "phone", chips: ["Cancel"], next: async (inp) => {
          const p = mobileOk(inp);
          if (!p) return { text: "Mobile numbers are exactly 10 digits and start with 6, 7, 8 or 9. Try again?", tone: "warn", flow: ask(data).flow };
          return ask({ ...data, phone: p });
        } } };
      const d = data as { name: string; phone: string };
      return {
        text: "Ready to save this lead?",
        items: [{ title: d.name, sub: "Mobile " + d.phone + " · source: manual" }],
        confirm: {
          summary: `Create lead ${d.name} (${d.phone})`,
          yesLabel: "Yes, create lead",
          yes: async () => {
            try {
              const l: any = await post("/leads", { name: d.name, phone: d.phone, source: "manual" });
              return { text: `Lead created: ${l.name}. It's assigned to ${l.assignee || "the team"}.`, tone: "ok", links: [openLink("Open lead", "/crm/leads/" + l.id)], chips: ["Add a follow-up", "Today's new leads"] };
            } catch (err) {
              return { text: "Couldn't create the lead: " + errText(err), tone: "error", chips: ["Create a new lead"] };
            }
          },
        },
      };
    };
    const name = guessName(e.raw);
    return ask({ name: name || undefined, phone: e.phone });
  },
});

// follow-up creation
function parseDue(s: string): Date | null {
  const t = s.toLowerCase();
  const d = new Date();
  d.setHours(10, 0, 0, 0);
  if (/\btoday\b/.test(t)) return (d.setHours(Math.max(new Date().getHours() + 1, 10)), d);
  if (/\btomorrow\b/.test(t)) return (d.setDate(d.getDate() + 1), d);
  let m = t.match(/\bin\s+(\d{1,2})\s+days?\b/);
  if (m) return (d.setDate(d.getDate() + Number(m[1])), d);
  if (/\bnext week\b/.test(t)) return (d.setDate(d.getDate() + 7), d);
  m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/);
  if (m) {
    const mon = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(m[2]);
    const x = new Date(d.getFullYear(), mon, Number(m[1]), 10);
    if (x < new Date()) x.setFullYear(x.getFullYear() + 1);
    return x;
  }
  m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 10);
  return null;
}
add({
  id: "followup.create", group: "Create", title: "Add a follow-up", examples: ["Add a follow-up for Ravi tomorrow"],
  needs: { auth: true, perm: ["followup:create"], what: "add follow-ups" },
  match: (e) => (e.text.includes("followup") && has(e.text, CREATE + "|schedule|set|remind|set up|put") && !has(e.text, "show|list|find|how many|complete|done|mark") ? 6 : 0),
  run: async (e) => {
    type D = { lead?: { id: string; name: string }; title?: string; due?: Date };
    const step = async (d: D, hint?: string): Promise<Reply> => {
      if (!d.lead) {
        const name = hint ? guessName(hint) : "";
        if (!name) return { text: "Which customer is this follow-up for? (name or phone)", flow: { prompt: "lead", chips: ["Cancel"], next: (inp) => step(d, inp) } };
        const q = mobileOk(name) || name;
        const found = rows<any>(await get(`/leads?search=${encodeURIComponent(q)}&limit=5`));
        if (!found.length) return { text: `I couldn't find a lead matching “${name}”. Try another name or phone.`, tone: "warn", flow: { prompt: "lead", chips: ["Create a new lead", "Cancel"], next: (inp) => step(d, inp) } };
        if (found.length > 1)
          return { text: "Which one?", chips: found.map((l: any) => l.name + " · " + l.phone), flow: { prompt: "pick", next: async (inp) => {
            const hit = found.find((l: any) => inp.includes(l.name) || (l.phone && inp.includes(l.phone))) || found[Number(inp.trim()) - 1];
            return hit ? step({ ...d, lead: { id: hit.id, name: hit.name } }) : { text: "Please pick one of the names above.", tone: "warn", chips: found.map((l: any) => l.name + " · " + l.phone), flow: { prompt: "pick", next: async (i2) => step(d, i2) } };
          } } };
        return step({ ...d, lead: { id: found[0].id, name: found[0].name } });
      }
      if (!d.title) {
        const askTitle = (note?: string): Reply => ({
          text: note || `What should the reminder for ${d.lead!.name} say?`,
          tone: note ? "warn" : undefined,
          chips: ["Follow-up call", "Send brochure", "Confirm site visit", "Cancel"],
          flow: { prompt: "title", next: async (inp) => { const t = inp.trim(); return t.length < 2 || t.length > 200 ? askTitle("Please enter 2–200 characters.") : step({ ...d, title: t }); } },
        });
        return askTitle();
      }
      if (!d.due)
        return { text: "When is it due?", chips: ["Today", "Tomorrow", "In 3 days", "Next week", "Cancel"], flow: { prompt: "due", next: async (inp) => {
          const due = parseDue(inp);
          return due ? step({ ...d, due }) : { text: "I understood today, tomorrow, “in 3 days”, “next week” or a date like “30 Dec”.", tone: "warn", chips: ["Today", "Tomorrow", "Next week"], flow: { prompt: "due", next: async (i2) => step({ ...d, due: parseDue(i2) || undefined }) } };
        } } };
      const dd = d as Required<D>;
      return {
        text: "Add this follow-up?",
        items: [{ title: dd.title, sub: `${dd.lead.name} · due ${dt(dd.due.toISOString())}` }],
        confirm: {
          summary: `Add follow-up “${dd.title}” for ${dd.lead.name}`, yesLabel: "Yes, add it",
          yes: async () => {
            try {
              await post("/followups", { lead_id: dd.lead.id, title: dd.title, due_at: dd.due.toISOString(), priority: "medium" });
              return { text: "Follow-up added.", tone: "ok", links: [openLink("Open Follow-ups", "/crm/followups")], chips: ["Upcoming follow-ups"] };
            } catch (err) {
              return { text: "Couldn't add it: " + errText(err), tone: "error" };
            }
          },
        },
      };
    };
    return step({ due: parseDue(e.raw) || undefined }, e.raw);
  },
});
add({
  id: "followup.complete", group: "Create", title: "Mark a follow-up done", examples: ["mark a follow-up done"],
  needs: { auth: true, perm: ["followup:update"], what: "update follow-ups" },
  match: (e) => (e.text.includes("followup") && has(e.text, "complete|done|finish|finished|mark|close|tick|completed") && !has(e.text, "show|list|how many") ? 6 : 0),
  run: async () => {
    const d = await get("/followups?bucket=pending&limit=6");
    const list = rows<any>(d);
    if (!list.length) return { text: "You have no pending follow-ups. 🎉" };
    const pick = (inp: string): any => list[Number(inp.replace(/\D/g, "")) - 1] || list.find((t: any) => inp.toLowerCase().includes(String(t.title).toLowerCase()));
    const flow = (): Flow => ({ prompt: "which", chips: list.map((_: any, i: number) => "Complete " + (i + 1)).concat("Cancel"), next: async (inp) => {
      const t = pick(inp);
      if (!t) return { text: "Which one? Say its number.", tone: "warn", flow: flow() };
      return {
        text: "Mark this follow-up as completed?",
        items: [{ title: t.title, sub: `${t.lead_name || "General"} · due ${dt(t.due_at)}` }],
        confirm: { summary: `Complete “${t.title}”`, yesLabel: "Yes, mark done", yes: async () => {
          try { await patch("/followups/" + t.id, { done: true }); return { text: "Marked as done ✅", tone: "ok", chips: ["Pending follow-ups"] }; }
          catch (err) { return { text: "Couldn't update it: " + errText(err), tone: "error" }; }
        } },
      };
    } });
    return { text: "Which follow-up is done?", items: list.map((t: any, i: number) => ({ title: `${i + 1}. ${t.title}`, sub: `${t.lead_name || "General"} · due ${dt(t.due_at)}` })), chips: list.map((_: any, i: number) => "Complete " + (i + 1)), flow: flow() };
  },
});

// ---- safety net: destructive / money / booking actions are never executed from chat ----
add({
  id: "guard.sensitive", group: "Safety", title: "Deleting, booking and payment changes", examples: ["delete a lead", "book plot A105", "record a payment"],
  needs: { auth: true, what: "do that" },
  match: (e) => {
    const t = e.text;
    if (has(t, "delete|remove|erase|cancel booking|refund|discard")) return has(t, "lead|booking|payment|plot|unit|project|followup|customer|enquiry|record|call|visit|user|team|document|invoice") ? 6.5 : 0;
    if (has(t, "book|reserve|hold") && has(t, "plot|flat|unit|villa") && !has(t, "available|how many|show|list|find")) return 6.5;
    if (has(t, "record|add|take|receive|collect|enter|change|edit|update|waive|modify") && has(t, "payment|invoice|discount|price|refund")) return 6.5;
    if (has(t, "schedule|book|create|add|arrange") && has(t, "visit")) return 6;
    return 0;
  },
  run: async (e, ctx) => {
    const t = e.text;
    const [label, path, perm, owner] = has(t, "payment|invoice|discount|refund")
      ? ["Payments", "/crm/payments", "invoice:read", false]
      : has(t, "visit")
        ? ["Site visits", "/crm/visits", "visit:read", false]
        : has(t, "booking|book|reserve|hold|plot|flat|unit|villa")
          ? ["Bookings", "/crm/bookings", "booking:read", false]
          : has(t, "lead|customer|enquiry")
            ? ["Leads", "/crm/leads", "lead:read", false]
            : has(t, "user|team")
              ? ["Team", "/crm/team", "", true]
              : ["Projects", "/crm/projects", "project:read", false];
    if (owner ? !ctx.owner : perm && !ctx.can(perm as string)) return denied(ctx, label as string);
    const act = has(t, "delete|remove|erase|discard") ? "Deleting" : has(t, "payment|invoice|discount|refund") ? "Changing payments" : "Bookings and scheduling";
    return {
      text: `${act} can't be undone or involves money, so I don't do it from chat — it's done in the ${label} module where every detail is validated and audited. Want me to open it?`,
      tone: "warn",
      confirm: { summary: `Open ${label}`, yesLabel: `Yes, open ${label}`, yes: async () => (ctx.navigate(path as string), { text: `Opening ${label}…`, tone: "ok" }) },
    };
  },
});

// ---------------------------------------------------------------- engine entry
export type Choice = { action: Action; score: number };
export function rank(e: Entities, ctx: Ctx): Choice[] {
  return actions.map((a) => ({ action: a, score: a.match(e, ctx) })).filter((c) => c.score > 0).sort((a, b) => b.score - a.score);
}

/** Checks sign-in / permission / owner-only, then runs. */
export async function execute(a: Action, e: Entities, ctx: Ctx): Promise<Reply> {
  const n = a.needs;
  if (n?.auth && !ctx.session) return needSignIn(n.what ? "open " + n.what : "do that");
  if (n?.owner && !ctx.owner) return denied(ctx, (n.what || "that area") + " (owner only)");
  if (n?.perm?.length && !ctx.can(...n.perm)) return denied(ctx, n.what || "that");
  try {
    return await a.run(e, ctx);
  } catch (err) {
    if (err instanceof ApiError && err.status === 0) return { text: "I can't reach the server right now. Please try again in a moment.", tone: "error" };
    if (err instanceof ApiError && err.status === 403) return denied(ctx, n?.what || "that");
    return { text: "That didn't work: " + errText(err), tone: "error" };
  }
}

export function suggest(e: Entities, ctx: Ctx): string[] {
  const pool = actions
    .filter((a) => a.examples.length && (!a.needs?.auth || ctx.session))
    .map((a) => ({ a, s: similarity(e.text, a.examples.join(" ").toLowerCase().replace(/[^a-z0-9 ]/g, "")) }))
    .sort((x, y) => y.s - x.s)
    .slice(0, 3);
  return pool.map((p) => p.a.examples[0]).map((s) => s[0].toUpperCase() + s.slice(1));
}
