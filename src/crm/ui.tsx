// Shared building blocks for every CRM screen: toasts, dialogs, data hooks,
// searchable dropdowns, config-driven forms, tables, pager and charts.
import { AnimatePresence, CountUp, EASE, m } from "./motion";
import { createPortal } from "react-dom";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Loader2,
  Search,
  Upload,
  X,
} from "lucide-react";
import { STATUS_COLORS, get, nice, qs, uploadFile, type Row } from "./api";
import { Skyline, hashSeed } from "./art";

// ---------- portal layer ----------
// Dialogs, drawers and dropdown lists render on <body> (still inside a .crm scope),
// so no transformed / clipped / stacked page container can hide or shift them.
export function Layer({ children }: { children: React.ReactNode }) {
  const dark = !!document.querySelector(".crm.crmShell.dark");
  return createPortal(
    <div className={"crm crmAskLayer" + (dark ? " dark" : "")}>{children}</div>,
    document.body,
  );
}

// ---------- toasts ----------
// bad: true = error, "warn" = warning, otherwise success.
type Toast = { id: number; text: string; bad?: boolean | "warn" };
const ToastCtx = createContext<(text: string, bad?: boolean | "warn") => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function Toasts({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const n = useRef(0);
  const push = useCallback((text: string, bad?: boolean | "warn") => {
    const id = ++n.current;
    // Never stack the same message twice.
    setItems((s) => [...s.filter((t) => t.text !== text).slice(-3), { id, text, bad }]);
    setTimeout(
      () => setItems((s) => s.filter((t) => t.id !== id)),
      bad ? 6000 : 3800,
    );
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="crmToasts" role="status" aria-live="polite">
        <AnimatePresence initial={false}>
          {items.map((t) => (
            <m.div
              key={t.id}
              layout
              className={t.bad === "warn" ? "warn" : t.bad ? "bad" : ""}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.96 }}
              transition={{ duration: 0.28, ease: EASE }}
            >
              {t.text}
            </m.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- confirm / ask dialogs ----------
type AskOpts = {
  title: string;
  body?: string;
  label?: string;
  placeholder?: string;
  confirmLabel?: string;
  danger?: boolean;
  input?: boolean;
  required?: boolean;
};
const AskCtx = createContext<(o: AskOpts) => Promise<string | null>>(
  async () => null,
);
export const useAsk = () => useContext(AskCtx);
export function AskProvider({ children }: { children: React.ReactNode }) {
  const [o, setO] = useState<
    (AskOpts & { done: (v: string | null) => void }) | null
  >(null);
  const [v, setV] = useState("");
  const ask = useCallback(
    (opts: AskOpts) =>
      new Promise<string | null>((done) => (setV(""), setO({ ...opts, done }))),
    [],
  );
  const close = (r: string | null) => {
    o?.done(r);
    setO(null);
  };
  return (
    <AskCtx.Provider value={ask}>
      {children}
      {o && (
        <Modal title={o.title} onClose={() => close(null)} small>
          <form
            className="crmForm one"
            onSubmit={(e) => {
              e.preventDefault();
              if (o.input && o.required !== false && !v.trim()) return;
              close(o.input ? v.trim() : "ok");
            }}
          >
            {o.body && <p className="crmP">{o.body}</p>}
            {o.input && (
              <Field label={o.label || "Reason"}>
                <input
                  autoFocus
                  value={v}
                  placeholder={o.placeholder}
                  onChange={(e) => setV(e.target.value)}
                />
              </Field>
            )}
            <footer>
              <button
                type="button"
                className="crmBtn ghost"
                onClick={() => close(null)}
              >
                Cancel
              </button>
              <button className={"crmBtn" + (o.danger ? " danger" : "")}>
                {o.confirmLabel || "Confirm"}
              </button>
            </footer>
          </form>
        </Modal>
      )}
    </AskCtx.Provider>
  );
}

// ---------- data hooks ----------
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let dead = false;
    setLoading(true);
    fn()
      .then((d) => !dead && (setData(d), setError("")))
      .catch((e: Error) => !dead && setError(e.message))
      .finally(() => !dead && setLoading(false));
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return {
    data,
    error,
    loading,
    reload: useCallback(() => setTick((t) => t + 1), []),
    setData,
  };
}
// Paged list endpoint ({items,total} or a plain array).
export function useList(
  path: string,
  params: Record<string, string | number | boolean | undefined | null> = {},
  limit = 25,
) {
  const [page, setPage] = useState(1);
  const key = JSON.stringify(params);
  useEffect(() => setPage(1), [key]);
  const r = useLoad(async () => {
    const d = await get(path + qs({ ...params, page, limit }));
    return Array.isArray(d)
      ? { items: d as Row[], total: d.length, extra: {} as Row }
      : {
          items: (d.items || []) as Row[],
          total: (d.total ?? d.items?.length ?? 0) as number,
          extra: d as Row,
        };
  }, [path, key, page, limit]);
  return {
    items: r.data?.items ?? [],
    total: r.data?.total ?? 0,
    extra: r.data?.extra ?? {},
    page,
    setPage,
    limit,
    loading: r.loading,
    ready: !!r.data,
    error: r.error,
    reload: r.reload,
  };
}
export function useDebounced<T>(v: T, ms = 120) {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

// ---------- small components ----------
export function Modal({
  title,
  onClose,
  children,
  wide,
  small,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  small?: boolean;
}) {
  // Closing plays a short exit animation before the parent removes the dialog.
  const [leaving, setLeaving] = useState(false);
  const close = useCallback(() => {
    setLeaving((was) => {
      if (!was) setTimeout(onClose, 140);
      return true;
    });
  }, [onClose]);
  useEffect(() => {
    const k = (e: KeyboardEvent) =>
      e.key === "Escape" && (e.stopPropagation(), close());
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [close]);
  return (
    <Layer>
    <m.div
      className="crmModalBack"
      onMouseDown={(e) => e.target === e.currentTarget && close()}
      initial={{ opacity: 0 }}
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: 0.16 }}
    >
      <m.div
        className={"crmModal" + (wide ? " wide" : "") + (small ? " small" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={leaving ? { opacity: 0, y: 10, scale: 0.98 } : { opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: leaving ? 0.14 : 0.26, ease: EASE }}
      >
        <header>
          <h3>{title}</h3>
          <button className="crmGhost" onClick={close} aria-label="Close">
            <X size={16} />
          </button>
        </header>
        {children}
      </m.div>
    </m.div>
    </Layer>
  );
}
export function Drawer({
  title,
  onClose,
  children,
  actions,
}: {
  title: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) =>
      e.key === "Escape" &&
      !document.querySelector(".crmModalBack") &&
      onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <Layer>
    <div
      className="crmDrawerBack"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="crmDrawer" role="dialog" aria-label="Details">
        <header>
          <h3>{title}</h3>
          <div className="crmRow">
            {actions}
            <button className="crmGhost" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </header>
        <div className="body">{children}</div>
      </div>
    </div>
    </Layer>
  );
}
export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="crmTabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {t.count != null && <i>{t.count}</i>}
        </button>
      ))}
    </div>
  );
}
export const Field = ({
  label,
  children,
  hint,
  span,
  error,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  span?: 2;
  error?: string;
}) => (
  <label className={"crmField" + (span ? " full" : "") + (error ? " invalid" : "")}>
    <span>{label}</span>
    {children}
    {error ? (
      <small className="crmFieldErr" role="alert">
        {error}
      </small>
    ) : (
      hint && <small>{hint}</small>
    )}
  </label>
);
export const Badge = ({
  color,
  status,
  children,
}: {
  color?: string;
  status?: string;
  children?: React.ReactNode;
}) => {
  const c = color || (status && STATUS_COLORS[status]) || undefined;
  return (
    <span
      className="crmBadge"
      style={c ? ({ "--c": c } as React.CSSProperties) : undefined}
    >
      {children ?? nice(status || "")}
    </span>
  );
};
export const Empty = ({
  children,
  art,
}: {
  children: React.ReactNode;
  art?: React.ReactNode;
}) => (
  <div className="crmEmpty">
    {art}
    {children}
  </div>
);
export const ErrorBox = ({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) => (
  <div className="crmError" role="alert">
    {message} {retry && <button onClick={retry}>Retry</button>}
  </div>
);
// Page-level loader: a shimmering skeleton shaped like a CRM page (header, stat cards, rows).
export const Spinner = () => (
  <div className="crmSkel" role="status" aria-label="Loading">
    <i className="bar h" />
    <div className="grid">
      {[0, 1, 2, 3].map((i) => (
        <i key={i} className="card" style={{ animationDelay: i * 80 + "ms" }} />
      ))}
    </div>
    {[0, 1, 2, 3, 4].map((i) => (
      <i key={i} className="bar row" style={{ animationDelay: i * 80 + "ms", width: 100 - i * 6 + "%" }} />
    ))}
  </div>
);
export const PageHead = ({
  title,
  sub,
  children,
  count,
}: {
  title: string;
  sub?: string;
  children?: React.ReactNode;
  count?: number | string;
}) => (
  <div className="crmHead">
    <Skyline seed={hashSeed(title)} />
    <div>
      <h1>
        {title}
        {count != null && <small>{count}</small>}
      </h1>
    </div>
    <div className="crmActions">{children}</div>
  </div>
);
export const Stat = ({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  tone?: "good" | "bad" | "warn";
}) => (
  <div className={"crmStat" + (tone ? " " + tone : "")}>
    <small>{label}</small>
    <b>
      <CountUp value={value} />
    </b>
    {sub && <em>{sub}</em>}
  </div>
);

// ---------- search-term highlighting ----------
// One reusable matcher: case-insensitive, partial matches anywhere, each word of the
// search is highlighted wherever it appears.
const escRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const termRegex = (term: string) => {
  const t = term.trim().split(/\s+/).filter(Boolean).map(escRe);
  return t.length ? new RegExp("(" + t.join("|") + ")", "gi") : null;
};
export const matches = (text: string | undefined | null, term: string) => {
  const t = term.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const x = (text || "").toLowerCase();
  return t.every((w) => x.includes(w));
};
export function Highlight({ text, term }: { text: string; term?: string }) {
  const re = useMemo(() => (term ? termRegex(term) : null), [term]);
  if (!re || !text) return <>{text}</>;
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <mark key={i} className="crmMark">
            {p}
          </mark>
        ) : (
          p
        ),
      )}
    </>
  );
}
// Tables and lists: highlight with the CSS Highlight API (no DOM changes, so React is
// never disturbed). FilterBar publishes its search text here.
let pageTerm = "";
export const setPageTerm = (t: string) => {
  pageTerm = t;
  window.dispatchEvent(new Event("crm-term"));
};
export function PageHighlight() {
  useEffect(() => {
    const hs = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
    const HL = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (!hs || !HL) return;
    let raf = 0;
    const apply = () => {
      raf = 0;
      hs.delete("crmhl");
      const re = termRegex(pageTerm);
      const root = document.querySelector(".crmMain");
      if (!re || !root) return;
      const ranges: Range[] = [];
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n && ranges.length < 600; n = w.nextNode()) {
        const el = n.parentElement;
        if (!el || el.closest(".crmFilters,select,option,script,style,.crmHead,.crmTabs,th")) continue;
        const txt = n.nodeValue || "";
        re.lastIndex = 0;
        for (let m = re.exec(txt); m; m = re.exec(txt)) {
          if (!m[0]) break;
          const r = new Range();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          ranges.push(r);
        }
      }
      if (ranges.length) hs.set("crmhl", new HL(...ranges));
    };
    const sched = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    window.addEventListener("crm-term", sched);
    const root = document.querySelector(".crmMain");
    const mo = new MutationObserver(sched);
    if (root) mo.observe(root, { childList: true, subtree: true, characterData: true });
    sched();
    return () => {
      window.removeEventListener("crm-term", sched);
      mo.disconnect();
      hs.delete("crmhl");
    };
  }, []);
  return null;
}

// ---------- searchable dropdown ----------
export type Opt = { value: string; label: string; hint?: string };
export function Combo({
  value,
  onChange,
  options,
  load,
  placeholder = "Select…",
  clearable = true,
  disabled,
  valueLabel,
  className,
}: {
  value: string | null | undefined;
  onChange: (v: string, o?: Opt) => void;
  options?: Opt[];
  load?: (q: string) => Promise<Opt[]>;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  valueLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState<Opt[]>([]);
  const [busy, setBusy] = useState(false);
  const [hi, setHi] = useState(0);
  const [picked, setPicked] = useState<Opt | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const menuEl = useRef<HTMLDivElement>(null);
  const dq = useDebounced(q, 80);
  useEffect(() => {
    if (!open || !load) return;
    let dead = false;
    setBusy(true);
    load(dq)
      .then((o) => !dead && setRemote(o))
      .catch(() => !dead && setRemote([]))
      .finally(() => !dead && setBusy(false));
    return () => {
      dead = true;
    };
  }, [open, dq, load]);
  useEffect(() => {
    const c = (e: MouseEvent) =>
      root.current &&
      !root.current.contains(e.target as Node) &&
      !menuEl.current?.contains(e.target as Node) &&
      setOpen(false);
    document.addEventListener("mousedown", c);
    return () => document.removeEventListener("mousedown", c);
  }, []);
  const list = useMemo(() => {
    if (load) return remote;
    const s = q.toLowerCase();
    return (options || []).filter(
      (o) =>
        !s ||
        o.label.toLowerCase().includes(s) ||
        o.hint?.toLowerCase().includes(s),
    );
  }, [load, remote, options, q]);
  useEffect(() => setHi(0), [q, open]);
  const sel =
    (options || []).find((o) => o.value === value) ||
    (picked?.value === value ? picked : null);
  const label = sel?.label ?? valueLabel ?? (value ? "…" : "");
  const choose = (o: Opt) => {
    setPicked(o);
    onChange(o.value, o);
    setOpen(false);
    setQ("");
  };
  const searchable = !!load || (options?.length ?? 0) > 7;
  // The list is positioned against the viewport, so a header or card with
  // overflow:hidden can never clip it.
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxH: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = root.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom - 10,
        above = r.top - 10;
      const up = below < 180 && above > below;
      const maxH = Math.max(120, Math.min(300, up ? above : below));
      const width = Math.min(Math.max(r.width, 240), window.innerWidth - 16);
      setPos({
        left: Math.min(Math.max(8, r.left), window.innerWidth - width - 8),
        top: up ? Math.max(8, r.top - 4 - maxH) : r.bottom + 4,
        width,
        maxH,
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown")
      (e.preventDefault(), setHi((h) => Math.min(list.length - 1, h + 1)));
    else if (e.key === "ArrowUp")
      (e.preventDefault(), setHi((h) => Math.max(0, h - 1)));
    else if (e.key === "Enter")
      (e.preventDefault(), list[hi] && choose(list[hi]));
    else if (e.key === "Escape") setOpen(false);
  };
  return (
    <div className={"crmCombo " + (className || "")} ref={root}>
      {open && searchable ? (
        // One field: typing happens right here, no separate search box.
        <div className="crmComboField">
          <Search size={14} />
          <input
            autoFocus
            value={q}
            placeholder={value ? label : placeholder}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={keys}
            aria-label="Search"
            role="combobox"
            aria-expanded="true"
          />
          {busy ? (
            <Loader2 size={14} className="spin" />
          ) : (
            <button type="button" aria-label="Close" onClick={() => setOpen(false)}>
              <ChevronDown size={14} style={{ transform: "rotate(180deg)" }} />
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          className="crmComboBtn"
          disabled={disabled}
          onClick={() => setOpen(!open)}
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <span className={value ? "" : "ph"}>{value ? label : placeholder}</span>
          {value && clearable && !disabled ? (
            <i
              role="button"
              aria-label="Clear"
              onClick={(e) => (
                e.stopPropagation(),
                onChange(""),
                setPicked(null)
              )}
            >
              <X size={13} />
            </i>
          ) : (
            <ChevronDown size={14} />
          )}
        </button>
      )}
      {open && pos && (
        <Layer>
        <m.div
          ref={menuEl}
          className="crmComboMenu"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          initial={{ opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.16, ease: EASE }}
        >
          <ul role="listbox" style={{ maxHeight: pos.maxH }}>
            {list.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                className={i === hi ? "hi" : ""}
                onMouseEnter={() => setHi(i)}
                onMouseDown={(e) => (e.preventDefault(), choose(o))}
              >
                <span>
                  <Highlight text={o.label} term={q} />
                  {o.hint && (
                    <small>
                      <Highlight text={o.hint} term={q} />
                    </small>
                  )}
                </span>
                {o.value === value && <Check size={13} />}
              </li>
            ))}
            {!list.length && (
              <li className="none">{busy ? "Searching…" : "No matches"}</li>
            )}
          </ul>
        </m.div>
        </Layer>
      )}
    </div>
  );
}
// Filter dropdowns list "All …" for the empty choice, never the field's own name.
const allLabel = (label: string) => {
  const t = label.trim();
  if (/^(all|any)\b/i.test(t)) return t;
  if (/[/]/.test(t)) return "All";
  const w = t === t.toUpperCase() ? t : t.toLowerCase();
  if (/s$/i.test(w)) return "All " + w;
  return "All " + (/[^aeiou]y$/i.test(w) ? w.slice(0, -1) + "ies" : w + "s");
};
export const SelectBox = ({
  value,
  onChange,
  options,
  placeholder,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: (Opt | string)[];
  placeholder?: string;
  label: string;
}) => (
  <select
    aria-label={label}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    className={value ? "set" : ""}
  >
    <option value="">{placeholder || allLabel(label)}</option>
    {options.map((o) =>
      typeof o === "string" ? (
        <option key={o} value={o}>
          {nice(o)}
        </option>
      ) : (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ),
    )}
  </select>
);

// ---------- config-driven form ----------
// Digits only, max 10 (a leading +91 is allowed, then 10 more digits).
const cleanPhone = (raw: string) => {
  const v = raw.replace(/[^\d+]/g, "");
  if (v.startsWith("+")) return "+" + v.slice(1).replace(/\D/g, "").slice(0, 12);
  return v.replace(/\D/g, "").slice(0, 10);
};
export type FieldDef = {
  name: string;
  label: string;
  /** A person's name: letters, spaces . ' - only (digits are blocked). */
  person?: boolean;
  kind?:
    | "text"
    | "number"
    | "email"
    | "tel"
    | "textarea"
    | "select"
    | "combo"
    | "date"
    | "datetime"
    | "tags"
    | "file"
    | "check"
    | "password";
  required?: boolean;
  options?: Opt[] | ((v: Row) => Opt[]);
  load?: (q: string, v: Row) => Promise<Opt[]>;
  hint?: string;
  placeholder?: string;
  span?: 2;
  show?: (v: Row) => boolean;
  resets?: string[];
  min?: number;
  max?: number;
  step?: number;
  accept?: string;
  labelOf?: (v: Row) => string | undefined;
};
export function FormModal({
  title,
  fields,
  initial = {},
  onSubmit,
  onClose,
  submitLabel = "Save",
  wide,
  children,
}: {
  title: string;
  fields: FieldDef[];
  initial?: Row;
  onSubmit: (v: Row) => Promise<unknown>;
  onClose: () => void;
  submitLabel?: string;
  wide?: boolean;
  children?: React.ReactNode;
}) {
  const [v, setV] = useState<Row>(initial);
  const [err, setErr] = useState("");
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const toastRef = useToast();
  const [busy, setBusy] = useState(false);
  const set = (f: FieldDef, val: unknown) => {
    // Typing in a field clears its own error straight away.
    setFieldErr((e) => {
      if (!e[f.name]) return e;
      const { [f.name]: _gone, ...rest } = e;
      return rest;
    });
    setV((s) => {
      const n = { ...s, [f.name]: val };
      for (const r of f.resets || []) n[r] = "";
      return n;
    });
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return; // never submit twice
    setErr("");
    // ---- client-side checks, shown next to each field ----
    const bad: Record<string, string> = {};
    for (const f of fields) {
      if (f.show && !f.show(v)) continue;
      const raw = v[f.name];
      const txt = typeof raw === "string" ? raw.trim() : raw;
      const has = !(txt === "" || txt == null || (Array.isArray(txt) && !txt.length));
      if (f.required && !has && f.kind !== "check") bad[f.name] = f.label + " is required";
      else if (has && f.person && !/^\p{L}[\p{L}\s.'’-]*$/u.test(String(txt)))
        bad[f.name] = "Letters only (no numbers)";
      else if (has && f.person && String(txt).length < 2) bad[f.name] = "At least 2 letters";
      else if (has && f.kind === "tel") {
        const m = String(txt).replace(/[\s\-()]/g, "").match(/^(?:\+91)?(\d{10})$/);
        if (!m) bad[f.name] = "Enter exactly 10 digits";
        else if (!/^[6-9]/.test(m[1])) bad[f.name] = "Mobile numbers start with 6, 7, 8 or 9";
      } else if (has && f.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(txt)))
        bad[f.name] = "Enter a valid email address";
      else if (has && f.kind === "number") {
        const n = Number(txt);
        if (!Number.isFinite(n)) bad[f.name] = "Enter a number";
        else if (f.min !== undefined && n < Number(f.min)) bad[f.name] = "Must be at least " + f.min;
        else if (f.max !== undefined && n > Number(f.max)) bad[f.name] = "Must be at most " + f.max;
      }
    }
    if (Object.keys(bad).length) {
      setFieldErr(bad);
      toastRef("Please fix the highlighted fields", "warn");
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>(".crmModal .crmField.invalid input, .crmModal .crmField.invalid select, .crmModal .crmField.invalid textarea")?.focus(),
      );
      return;
    }
    setFieldErr({});
    setBusy(true);
    try {
      const out: Row = {};
      for (const f of fields) {
        if (f.show && !f.show(v)) continue;
        let x = v[f.name];
        if (f.person && x && !/^\p{L}[\p{L}\s.'’-]*$/u.test(String(x).trim()))
          throw new Error(f.label + " can contain letters only (no numbers)");
        if (f.person && x && String(x).trim().length < 2)
          throw new Error(f.label + " must be at least 2 letters");
        if (f.kind === "tel" && x) {
          // Mobile numbers: exactly 10 digits (an optional +91 is dropped).
          const m = String(x).replace(/[\s\-()]/g, "").match(/^(?:\+91)?(\d{10})$/);
          if (!m) throw new Error(f.label + " must be exactly 10 digits");
          if (!/^[6-9]/.test(m[1])) throw new Error(f.label + " must start with 6, 7, 8 or 9");
          x = m[1];
        }
        if (f.kind === "number" && x !== "" && x != null) x = Number(x);
        if (f.kind === "datetime" && x) x = new Date(x).toISOString();
        if (f.kind === "tags" && typeof x === "string")
          x = x
            .split(",")
            .map((s: string) => s.trim())
            .filter(Boolean);
        out[f.name] = x;
      }
      await onSubmit(out);
    } catch (x) {
      // The API reports "field: message; field2: message". Show each under its
      // field; anything else goes in the banner.
      const rest: string[] = [],
        mine: Record<string, string> = {};
      for (const part of String((x as Error).message).split("; ")) {
        const m = part.match(/^([\w.]+): (.+)$/);
        if (m && fields.some((f) => f.name === m[1])) mine[m[1]] = m[2];
        else rest.push(part);
      }
      setFieldErr(mine);
      if (rest.length) setErr(rest.join("; "));
      else toastRef("Please fix the highlighted fields", "warn");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={title} onClose={onClose} wide={wide}>
      <form onSubmit={submit} className="crmForm" noValidate>
        {fields.map((f) => {
          if (f.show && !f.show(v)) return null;
          const opts =
            typeof f.options === "function" ? f.options(v) : f.options;
          const val = v[f.name] ?? "";
          let input: React.ReactNode;
          if (f.kind === "select")
            input = (
              <select
                required={f.required}
                value={val}
                onChange={(e) => set(f, e.target.value)}
              >
                <option value="">{f.placeholder || "Select…"}</option>
                {(opts || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            );
          else if (f.kind === "combo")
            input = (
              <Combo
                value={val}
                placeholder={f.placeholder}
                options={opts}
                load={f.load ? (q) => f.load!(q, v) : undefined}
                onChange={(x) => set(f, x)}
                valueLabel={f.labelOf?.(v)}
              />
            );
          else if (f.kind === "textarea")
            input = (
              <textarea
                rows={3}
                required={f.required}
                value={val}
                placeholder={f.placeholder}
                onChange={(e) => set(f, e.target.value)}
              />
            );
          else if (f.kind === "check")
            input = (
              <input
                type="checkbox"
                checked={!!v[f.name]}
                onChange={(e) => set(f, e.target.checked)}
              />
            );
          else if (f.kind === "tags")
            input = (
              <input
                value={Array.isArray(val) ? val.join(", ") : val}
                placeholder={f.placeholder || "Comma separated"}
                onChange={(e) => set(f, e.target.value)}
              />
            );
          else if (f.kind === "file")
            input = (
              <FileInput
                value={val}
                accept={f.accept}
                onChange={(x) => set(f, x)}
              />
            );
          else
            input = (
              <input
                type={
                  f.kind === "datetime" ? "datetime-local" : f.kind || "text"
                }
                required={f.required}
                value={val}
                placeholder={f.placeholder}
                min={f.min}
                max={f.max}
                step={f.step}
                autoComplete={
                  f.kind === "password" ? "new-password" : undefined
                }
                {...(f.kind === "tel"
                  ? {
                      inputMode: "numeric" as const,
                      maxLength: 13,
                      pattern: "(\\+91)?[6-9][0-9]{9}",
                      title: "10-digit mobile number starting with 6, 7, 8 or 9",
                    }
                  : {})}
                {...(f.person
                  ? { maxLength: 120, title: "Letters, spaces . ' - only" }
                  : {})}
                onChange={(e) =>
                  set(
                    f,
                    f.kind === "tel"
                      ? cleanPhone(e.target.value)
                      : f.person
                        ? e.target.value.replace(/[^\p{L}\s.'’-]/gu, "")
                        : e.target.value,
                  )
                }
              />
            );
          return (
            <Field
              key={f.name}
              label={f.label + (f.required ? " *" : "")}
              hint={f.hint}
              span={f.span}
              error={fieldErr[f.name]}
            >
              {input}
            </Field>
          );
        })}
        {children}
        {err && (
          <div className="crmError full" role="alert">
            {err}
          </div>
        )}
        <footer className="full">
          <button type="button" className="crmBtn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="crmBtn" disabled={busy}>
            {busy ? "Saving…" : submitLabel}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
export function FileInput({
  value,
  onChange,
  accept = "image/png,image/jpeg,image/webp,application/pdf",
}: {
  value: string;
  onChange: (url: string) => void;
  accept?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="crmFile">
      <label className="crmBtn ghost small">
        {busy ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}{" "}
        {value ? "Replace" : "Choose file"}
        <input
          type="file"
          accept={accept}
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy(true);
            setErr("");
            try {
              onChange((await uploadFile(f)).url);
            } catch (x) {
              setErr((x as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {value &&
        (/\.pdf$/.test(value) ? (
          <a href={value} target="_blank" rel="noopener">
            PDF uploaded
          </a>
        ) : (
          <img src={value} alt="" />
        ))}
      {err && <small className="late">{err}</small>}
    </div>
  );
}

// ---------- table ----------
export type Col<T = Row> = {
  key: string;
  label: string;
  render?: (r: T) => React.ReactNode;
  sort?: string;
  right?: boolean;
  w?: number;
  mobile?: boolean;
};
export function DataTable<T = Row>({
  cols,
  rows,
  loading,
  onRow,
  sort,
  onSort,
  empty,
  rowKey = "id",
  selected,
  onSelect,
  rowClass,
  stable,
}: {
  cols: Col<T>[];
  rows: T[];
  loading?: boolean;
  onRow?: (r: T) => void;
  sort?: { key: string; dir: "asc" | "desc" };
  onSort?: (k: string) => void;
  empty?: React.ReactNode;
  rowKey?: string;
  selected?: Set<string>;
  onSelect?: (s: Set<string>) => void;
  rowClass?: (r: T) => string;
  /** Fixed column widths, so filtering never makes the columns jump. */
  stable?: boolean;
}) {
  const id = (r: T) => String((r as Row)[rowKey]);
  const all =
    rows.length > 0 && selected && rows.every((r) => selected.has(id(r)));
  return (
    <div className={"crmTableWrap" + (loading ? " loading" : "")}>
      <table className={"crmTable" + (stable ? " stable" : "")}>
        <thead>
          <tr>
            {onSelect && (
              <th className="chk">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={!!all}
                  onChange={() =>
                    onSelect(all ? new Set() : new Set(rows.map(id)))
                  }
                />
              </th>
            )}
            {cols.map((c) => (
              <th
                key={c.key}
                style={c.w ? { width: c.w } : undefined}
                className={
                  (c.sort ? "sortable " : "") +
                  (c.right ? "right " : "") +
                  (c.mobile === false ? "hm" : "")
                }
                onClick={c.sort && onSort ? () => onSort(c.sort!) : undefined}
                aria-sort={
                  sort?.key === c.sort
                    ? sort?.dir === "asc"
                      ? "ascending"
                      : "descending"
                    : undefined
                }
              >
                {c.label}{" "}
                {sort?.key === c.sort &&
                  c.sort &&
                  (sort!.dir === "asc" ? (
                    <ArrowUp size={11} />
                  ) : (
                    <ArrowDown size={11} />
                  ))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={id(r)}
              className={(onRow ? "click " : "") + (rowClass?.(r) || "")}
              tabIndex={onRow ? 0 : undefined}
              onClick={onRow ? () => onRow(r) : undefined}
              onKeyDown={
                onRow ? (e) => e.key === "Enter" && onRow(r) : undefined
              }
            >
              {onSelect && (
                <td className="chk" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    aria-label="Select row"
                    checked={!!selected?.has(id(r))}
                    onChange={() => {
                      const s = new Set(selected);
                      s.has(id(r)) ? s.delete(id(r)) : s.add(id(r));
                      onSelect(s);
                    }}
                  />
                </td>
              )}
              {cols.map((c) => (
                <td
                  key={c.key}
                  className={
                    (c.right ? "right " : "") + (c.mobile === false ? "hm" : "")
                  }
                >
                  {c.render ? c.render(r) : String((r as Row)[c.key] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
          {loading &&
            !rows.length &&
            Array.from({ length: 5 }).map((_, i) => (
              <tr key={"s" + i} className="skel">
                <td colSpan={cols.length + (onSelect ? 1 : 0)}>
                  <i />
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      {!loading && !rows.length && (empty ?? <Empty>Nothing here yet.</Empty>)}
    </div>
  );
}
export function Pager({
  page,
  limit,
  total,
  onPage,
}: {
  page: number;
  limit: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (total <= limit)
    return total ? (
      <div className="crmPager">
        <span>
          {total} {total === 1 ? "record" : "records"}
        </span>
      </div>
    ) : null;
  return (
    <div className="crmPager">
      <span>
        {(page - 1) * limit + 1}–{Math.min(total, page * limit)} of {total}
      </span>
      <button
        className="crmBtn ghost small"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Prev
      </button>
      <span>
        {page} / {pages}
      </span>
      <button
        className="crmBtn ghost small"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
export function FilterBar({
  children,
  search,
  onSearch,
  placeholder,
}: {
  children?: React.ReactNode;
  search?: string;
  onSearch?: (s: string) => void;
  placeholder?: string;
}) {
  const has = !!onSearch;
  useEffect(() => {
    if (!has) return;
    setPageTerm(search ?? "");
    return () => setPageTerm("");
  }, [search, has]);
  return (
    <div className="crmFilters">
      {onSearch && (
        <label className="crmSearch">
          <Search size={14} />
          <input
            value={search ?? ""}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={placeholder || "Search"}
            aria-label="Search"
          />
        </label>
      )}
      {children}
    </div>
  );
}

// ---------- charts (plain SVG) ----------
export function BarChart({
  data,
  series,
  height = 130,
}: {
  data: { label: string; [k: string]: number | string }[];
  series: { key: string; color: string; name: string }[];
  height?: number;
}) {
  const w = 520,
    p = 20,
    h = height;
  const max = Math.max(
    1,
    ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0)),
  );
  const bw = (w - p * 2) / data.length;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="crmChart" role="img">
      {[0, 0.5, 1].map((t) => (
        <line
          key={t}
          x1={p}
          x2={w - p}
          y1={h - 16 - t * (h - 30)}
          y2={h - 16 - t * (h - 30)}
        />
      ))}
      {data.map((d, i) =>
        series.map((s, j) => {
          const v = Number(d[s.key]) || 0,
            bh = (v / max) * (h - 30),
            sw = (bw - 6) / series.length;
          return (
            <rect
              key={i + s.key}
              x={p + i * bw + 3 + j * sw}
              y={h - 16 - bh}
              width={Math.max(2, sw - 1)}
              height={bh}
              rx={2}
              fill={s.color}
              style={{ ["--i" as string]: i }}
            >
              <title>{`${d.label} · ${s.name}: ${v}`}</title>
            </rect>
          );
        }),
      )}
      {data.map((d, i) =>
        i % Math.ceil(data.length / 6) === 0 ? (
          <text key={i} x={p + i * bw + bw / 2} y={h - 3} textAnchor="middle">
            {String(d.label).slice(2)}
          </text>
        ) : null,
      )}
    </svg>
  );
}
export function Donut({
  parts,
}: {
  parts: { label: string; value: number; color: string }[];
}) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  let acc = 0;
  const r = 38;
  return (
    <div className="crmDonut">
      <svg viewBox="0 0 100 100" role="img" aria-label="Breakdown">
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="var(--soft)"
          strokeWidth="14"
        />
        {parts.map((p, i) => {
          // pathLength=100 turns the ring into percentages, which lets CSS animate it.
          const len = total ? (p.value / total) * 100 : 0;
          const el = (
            <circle
              key={p.label}
              className="crmDonutArc"
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={p.color}
              strokeWidth="14"
              pathLength={100}
              strokeDasharray={`${len} ${100 - len}`}
              strokeDashoffset={-acc}
              transform="rotate(-90 50 50)"
              style={{ ["--i" as string]: i }}
            />
          );
          acc += len;
          return el;
        })}
        <text x="50" y="54" textAnchor="middle">
          {total}
        </text>
      </svg>
      <ul>
        {parts.map((p) => (
          <li key={p.label}>
            <i style={{ background: p.color }} />
            {p.label} <b>{p.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
export function Progress({ value, max }: { value: number; max: number }) {
  return (
    <div
      className="crmProg"
      title={`${Math.round((value / (max || 1)) * 100)}%`}
    >
      <i style={{ width: Math.min(100, (value / (max || 1)) * 100) + "%" }} />
    </div>
  );
}
