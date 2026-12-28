// A small, free, rule-based language engine. No network, no keys, no model:
// it normalises the text, pulls out entities (block, tower, floor, plot code,
// dates, names…) and lets every registered action score itself against it.
// An optional local LLM (Ollama) can be plugged in behind it – see llm.ts.

export type Entities = {
  raw: string; // original text
  text: string; // normalised text
  block?: string; // plot block A–D
  tower?: string; // Horizon tower A–C
  floor?: number;
  unit?: number;
  plotCode?: string; // e.g. A105
  project?: string; // free text project/phase name
  bhk?: number;
  day?: "today" | "yesterday" | "tomorrow" | "week" | "month";
  status?: string;
  name?: string; // lead / customer name or phone to search
  phone?: string;
  number?: number;
};

const SYN: [RegExp, string][] = [
  [/\b(follow[\s-]?ups?|followups?|follow up|reminders?|callbacks?)\b/g, "followup"],
  [/\b(enquiries|enquiry|inquiries|inquiry)\b/g, "enquiry"],
  [/\b(leads?|prospects?)\b/g, "lead"],
  [/\b(customers?|clients?|buyers?)\b/g, "customer"],
  [/\b(bookings?|reservations?|booked)\b/g, "booking"],
  [/\b(payments?|dues?|invoices?|instal+ments?|collections?|receivables?)\b/g, "payment"],
  [/\b(visits?|site visits?)\b/g, "visit"],
  [/\b(plots?|lands?|sites?)\b/g, "plot"],
  [/\b(apartments?|flats?)\b/g, "flat"],
  [/\b(villas?|houses?)\b/g, "villa"],
  [/\b(units?|inventory|stock)\b/g, "unit"],
  [/\b(buildings?|towers?)\b/g, "tower"],
  [/\b(calls?)\b/g, "call"],
  [/\b(projects?|developments?|phases?)\b/g, "project"],
  [/\b(360|360°|360 degree|three sixty|panoram\w*|virtual tours?|vr)\b/g, "tour360"],
  [/\b(reports?|analytics|statistics|stats)\b/g, "report"],
  [/\b(pipeline|deals?)\b/g, "pipeline"],
  [/\b(dashboard|overview|home page|homepage)\b/g, "dashboard"],
  [/\b(team|staff|employees?|users?)\b/g, "team"],
  [/\b(settings?|preferences?|configuration)\b/g, "settings"],
  [/\b(partners?|brokers?|channel partners?)\b/g, "partner"],
  [/\b(catalog|catalogue|brochures?)\b/g, "catalog"],
];

export function normalise(input: string) {
  let t = " " + input.toLowerCase().replace(/[’']/g, "'") + " ";
  t = t.replace(/[^a-z0-9°'\s-]/g, " ");
  for (const [re, to] of SYN) t = t.replace(re, to);
  return t.replace(/\s+/g, " ").trim();
}

const WORD_NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, first: 1, second: 2, third: 3, fourth: 4, fifth: 5,
};
const num = (s: string) => (/^\d+$/.test(s) ? Number(s) : WORD_NUM[s]);

export function extract(raw: string): Entities {
  const text = normalise(raw);
  const e: Entities = { raw, text };
  const low = " " + raw.toLowerCase() + " ";
  let m: RegExpMatchArray | null;

  // plot block: "block A", "project A", "phase b"
  if ((m = low.match(/\b(?:block|project|phase|sector)\s+([a-d])\b/))) e.block = m[1].toUpperCase();
  // tower: "building A", "tower b"
  if ((m = low.match(/\b(?:building|tower)\s+([a-c])\b/))) e.tower = m[1].toUpperCase();
  // floor / level
  if ((m = low.match(/\b(?:floor|level|storey|story)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen)\b/)))
    e.floor = num(m[1]);
  else if ((m = low.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+(?:floor|level)\b/))) e.floor = Number(m[1]);
  else if ((m = low.match(/\b(first|second|third|fourth|fifth)\s+(?:floor|level)\b/))) e.floor = WORD_NUM[m[1]];
  if ((m = low.match(/\b(?:unit|flat|apartment|apt)\s*(?:no\.?|number|#)?\s*(\d)\b/))) e.unit = Number(m[1]);
  // plot code: A105, a-05, "plot a 5", "plot a105"
  if ((m = low.match(/\b([a-d])\s*-?\s*(1\d\d)\b/))) e.plotCode = m[1].toUpperCase() + m[2];
  else if ((m = low.match(/\bplots?\s+([a-d])\s*-?\s*(\d{1,2})\b/)))
    e.plotCode = m[1].toUpperCase() + "1" + m[2].padStart(2, "0");
  else if ((m = low.match(/\b([a-d])\s*-\s*(0[1-8])\b/))) e.plotCode = m[1].toUpperCase() + "1" + m[2];
  if (e.plotCode) e.block = e.block || e.plotCode[0];
  if ((m = low.match(/\b(\d)\s*-?\s*bhk\b/))) e.bhk = Number(m[1]);
  // phone (10 digits) – used for lead search / creation
  if ((m = raw.replace(/[\s-]/g, "").match(/(?:\+?91)?([6-9]\d{9})\b/))) e.phone = m[1];

  if (/\btoday'?s?\b/.test(text)) e.day = "today";
  else if (/\byesterday\b/.test(text)) e.day = "yesterday";
  else if (/\btomorrow\b/.test(text)) e.day = "tomorrow";
  else if (/\b(this week|last 7 days|past week|week)\b/.test(text)) e.day = "week";
  else if (/\b(this month|last 30 days|month)\b/.test(text)) e.day = "month";

  for (const s of ["available", "booked", "sold", "hold", "pending", "overdue", "paid", "hot", "warm", "cold", "completed", "upcoming", "unassigned", "new", "open", "lost", "won"])
    if (new RegExp("\\b" + s + "\\b").test(text)) {
      e.status = s;
      break;
    }

  // names: "find lead Ravi Kumar", "search customer 98765…", "lead called Meera"
  if (
    (m = raw.match(/\b(?:find|search(?: for)?|look ?up|show|get|open|details? (?:of|for)|about|named|called|for)\s+(?:the\s+)?(?:lead|customer|client|enquiry|person)\s*(?:named|called)?\s+([A-Za-z][A-Za-z.' -]{1,40})$/i)) ||
    (m = raw.match(/\b(?:lead|customer|client)\s+(?:named|called)\s+([A-Za-z][A-Za-z.' -]{1,40})$/i)) ||
    (m = raw.match(/\b(?:find|search(?: for)?|look ?up)\s+([A-Za-z][A-Za-z.' -]{1,40})$/i))
  )
    e.name = m[1].trim();

  if ((m = text.match(/\b(\d{1,4})\b/))) e.number = Number(m[1]);
  return e;
}

// ---- scoring helpers used by the registry ----
/** all groups must match; each group is a list of alternative regex sources */
export function score(t: string, required: string[][], boost: string[][] = [], base = 1): number {
  let s = base;
  for (const g of required) {
    if (!g.some((p) => new RegExp("\\b(?:" + p + ")\\b").test(t))) return 0;
    s += 1;
  }
  for (const g of boost) if (g.some((p) => new RegExp("\\b(?:" + p + ")\\b").test(t))) s += 0.6;
  return s;
}
export const has = (t: string, ...alts: string[]) => alts.some((p) => new RegExp("\\b(?:" + p + ")\\b").test(t));

export const OPEN_WORDS = "open|go|goto|go to|navigate|take|take me|show me the|bring up|launch|visit|switch|head|jump|module|page|section|screen|tab";
export const isNavigational = (t: string) => has(t, OPEN_WORDS);
/** "leads", "open leads", "go to the leads module" – short noun phrases are navigation too */
export const shortPhrase = (t: string) => t.split(" ").filter((w) => !["the", "a", "an", "my", "me", "please", "to", "of", "module", "page", "section", "screen", "tab", "open", "go", "show"].includes(w)).length <= 2;

// ---- date ranges ----
const iso = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
};
export function dayRange(day: Entities["day"], fallback: Entities["day"] = "today") {
  const d = day || fallback;
  const now = new Date();
  const from = new Date(now), to = new Date(now);
  if (d === "yesterday") (from.setDate(now.getDate() - 1), to.setDate(now.getDate() - 1));
  else if (d === "tomorrow") (from.setDate(now.getDate() + 1), to.setDate(now.getDate() + 1));
  else if (d === "week") from.setDate(now.getDate() - 6);
  else if (d === "month") from.setDate(now.getDate() - 29);
  return { from: iso(from), to: iso(to), label: d === "week" ? "in the last 7 days" : d === "month" ? "in the last 30 days" : d };
}

// light fuzzy match for "did you mean…" suggestions
export function similarity(a: string, b: string) {
  const A = new Set(a.split(" ")), B = new Set(b.split(" "));
  let hit = 0;
  for (const w of A) if (w.length > 2 && B.has(w)) hit++;
  return hit / Math.max(1, Math.min(A.size, B.size));
}
