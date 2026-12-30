// AG Builders CRM shell: sign-in, permission-aware navigation, global search,
// notifications and routes. Mounted at /crm.
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { Eye, EyeOff, LogOut, Menu, Moon, Search, Sun } from "lucide-react";
import { Boxes, Briefcase, ShieldCheck, UserRound } from "lucide-react";
import { Bell as BellI } from "lucide-react";
import {
  ApiError,
  ago,
  api,
  get,
  post,
  setUnauthorizedHandler,
  token,
  type Row,
  type User,
  type Stage,
} from "./api";
import { AskProvider, ErrorBox, Highlight, PageHighlight, Spinner, Toasts, matches, useAsk } from "./ui";
import { EASE, RouteBar, m } from "./motion";
import { SessionCtx, hasPerm, type Session } from "./session";
import Sidebar from "./Sidebar";
import "./crm.css";

const P = (f: () => Promise<{ default: React.ComponentType }>) => lazy(f);
const Dashboard = P(() => import("./pages/Dashboard"));
const Leads = P(() => import("./pages/Leads"));
const LeadPage = P(() => import("./pages/LeadPage"));
const Enquiries = P(() => import("./pages/Enquiries"));
const Calls = P(() => import("./pages/Calls"));
const FollowUps = P(() => import("./pages/FollowUps"));
const Visits = P(() => import("./pages/Visits"));
const Pipeline = P(() => import("./pages/Pipeline"));
const Matching = P(() => import("./pages/Matching"));
const Projects = P(() => import("./pages/Projects"));
const ProjectPage = P(() => import("./pages/ProjectPage"));
const MasterPlan = P(() => import("./pages/MasterPlan"));
const Plots = P(() => import("./pages/Plots"));
const Units = P(() => import("./pages/Units"));
const Tours = P(() => import("./pages/Tours"));
const Catalog = P(() => import("./pages/Catalog"));
const Bookings = P(() => import("./pages/Bookings"));
const Payments = P(() => import("./pages/Payments"));
const Partners = P(() => import("./pages/Partners"));
const PartnerPortal = P(() => import("./pages/PartnerPortal"));
const Reports = P(() => import("./pages/Reports"));
const Team = P(() => import("./pages/Team"));
const Settings = P(() => import("./pages/Settings"));

import { demoLogins as quick } from "./quickLogins";
const taglines = [
  "Every lead, plot and tower in one place.",
  "From first enquiry to keys in hand.",
  "Know your pipeline. Close with confidence.",
];

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState(
    () => localStorage.getItem("avara.crm.email") || "",
  );
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const [show, setShow] = useState(true);
  const [caps, setCaps] = useState(false);
  const [tag, setTag] = useState(0);
  const [picked, setPicked] = useState("");
  useEffect(() => {
    const t = setInterval(() => setTag((n) => (n + 1) % taglines.length), 4200);
    return () => clearInterval(t);
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ token: string }>("POST", "/auth/login", {
        email,
        password,
      });
      localStorage.setItem("avara.crm.email", email);
      token.set(r.token);
      setOk(true);
      setTimeout(onDone, 650);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="royalLogin">
      <div className={"royalCard" + (ok ? " done" : "")}>
        <div className="royalCrest">
          <img className="logoFull" src="./logo-full.png" alt="AG Builders" />
          <small>Client Relationship Suite</small>
        </div>
        <p className="royalTag" key={tag}>
          {taglines[tag]}
        </p>
        <form onSubmit={submit} autoComplete="on">
          <label className="royalField">
            <input
              type="email"
              name="email"
              autoComplete="username"
              required
              placeholder=" "
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus={!email}
            />
            <span>Email address</span>
          </label>
          <label className="royalField">
            <input
              type={show ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              required
              placeholder=" "
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
              autoFocus={!!email}
            />
            <span>Password</span>
            <button
              type="button"
              className="royalEye"
              aria-label={show ? "Hide password" : "Show password"}
              aria-pressed={show}
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
              <b>{show ? "Hide" : "Show"}</b>
            </button>
          </label>
          {caps && <div className="royalHint">Caps Lock is on</div>}
          {err && (
            <div className="royalErr" role="alert">
              {err}
            </div>
          )}
          <button className="royalBtn" disabled={busy || ok}>
            <span>{ok ? "Welcome ✓" : busy ? "Signing in…" : "Enter the suite"}</span>
          </button>
        </form>
        {quick.length > 0 && (
          <div className="royalQuick">
            <small>Tap an icon to fill the login</small>
            <div>
              {quick.map((q) => {
                const I = q.role === "Admin" ? ShieldCheck : q.role.includes("manager") && q.role.startsWith("Sales") ? Briefcase : q.role.startsWith("Inventory") ? Boxes : UserRound;
                return (
                  <button
                    type="button"
                    key={q.email}
                    title={q.role + " · " + q.email}
                    aria-label={"Fill " + q.role + " login: " + q.email}
                    className={picked === q.email ? "on" : ""}
                    onClick={() => {
                      setEmail(q.email);
                      setPassword(q.password);
                      setPicked(q.email);
                      setErr("");
                    }}
                  >
                    <I size={22} />
                    <span>{q.role === "Sales agent" ? q.email.split("@")[0] : q.role.replace("Sales ", "").replace(" manager", "")}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <Link className="royalBack" to="/">
          ← Back to website
        </Link>
      </div>
    </div>
  );
}

// Sign-out asks first, so a stray tap doesn't end the session.
function SignOut({ onConfirm }: { onConfirm: () => void }) {
  const ask = useAsk();
  return (
    <button
      className="crmGhost"
      aria-label="Sign out"
      title="Sign out"
      onClick={async () => {
        const ok = await ask({
          title: "Sign out?",
          body: "You will need to sign in again to use the CRM.",
          confirmLabel: "Sign out",
          danger: true,
        });
        if (ok) onConfirm();
      }}
    >
      <LogOut size={16} />
    </button>
  );
}

// Inline search in the top bar: results drop down right under the field.
function GlobalSearch() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [on, setOn] = useState(false);
  const term = q.trim();
  const [res, setRes] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const cache = useRef(new Map<string, Row[]>());
  const last = useRef<{ q: string; rows: Row[] }>({ q: "", rows: [] });
  useEffect(() => {
    const key = term.toLowerCase();
    if (!key) return (setRes([]), setBusy(false), undefined);
    const hit = cache.current.get(key);
    if (hit) return (setRes(hit), setBusy(false), setHi(0), undefined);
    // Show something at once: narrow the previous answer while the new one loads.
    const prev = last.current;
    if (prev.q && key.startsWith(prev.q))
      setRes(prev.rows.filter((r) => matches(r.title + " " + r.sub, key)));
    setBusy(true);
    let dead = false;
    const t = setTimeout(() => {
      get<Row[]>("/search?q=" + encodeURIComponent(term))
        .then((r) => {
          if (dead) return;
          cache.current.set(key, r);
          last.current = { q: key, rows: r };
          setRes(r);
          setHi(0);
        })
        .catch(() => {})
        .finally(() => !dead && setBusy(false));
    }, 50);
    return () => {
      dead = true;
      clearTimeout(t);
    };
  }, [term]);
  useEffect(() => {
    const c = (e: MouseEvent) =>
      box.current && !box.current.contains(e.target as Node) && setOn(false);
    document.addEventListener("mousedown", c);
    return () => document.removeEventListener("mousedown", c);
  }, []);
  const close = () => (setOn(false), setQ(""), setRes([]));
  const go = (r: Row) => (nav(r.to), close());
  return (
    <div className={"crmGS" + (on ? " on" : "")} ref={box}>
      <label className="crmGlobal">
        <Search size={14} />
        <input
          value={q}
          placeholder="Search everything"
          aria-label="Search everything"
          onFocus={() => setOn(true)}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") (close(), (e.target as HTMLElement).blur());
            else if (e.key === "ArrowDown")
              (e.preventDefault(), setHi((h) => Math.min(res.length - 1, h + 1)));
            else if (e.key === "ArrowUp")
              (e.preventDefault(), setHi((h) => Math.max(0, h - 1)));
            else if (e.key === "Enter" && res[hi]) go(res[hi]);
          }}
        />
      </label>
      {on && term.length >= 1 && (
        <ul className="crmGSList crmList click">
          {res.map((r, i) => (
            <li
              key={r.type + r.to + r.title}
              onMouseDown={(e) => (e.preventDefault(), go(r))}
              style={i === hi ? { background: "var(--hover)" } : undefined}
            >
              <div>
                <b>
                  <Highlight text={r.title} term={term} />
                </b>
                <small>
                  <Highlight text={r.sub || ""} term={term} />
                </small>
              </div>
              <span className="crmBadge">{r.type}</span>
            </li>
          ))}
          {!res.length && (
            <li className="muted">{busy ? "Searching…" : "No results found"}</li>
          )}
        </ul>
      )}
    </div>
  );
}

function NotifBell() {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<{ items: Row[]; unread: number }>({
    items: [],
    unread: 0,
  });
  const box = useRef<HTMLDivElement>(null);
  const load = useCallback(
    () =>
      get("/notifications")
        .then(setD)
        .catch(() => {}),
    [],
  );
  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    const c = (e: MouseEvent) =>
      box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", c);
    return () => document.removeEventListener("mousedown", c);
  }, []);
  return (
    <div className="crmBell" ref={box}>
      <button
        className="crmGhost"
        aria-label="Notifications"
        onClick={() => setOpen(!open)}
      >
        <BellI size={17} />
        {d.unread > 0 && <i>{d.unread > 9 ? "9+" : d.unread}</i>}
      </button>
      {open && (
        <div className="crmPop">
          <header>
            Notifications{" "}
            <button
              className="crmBtn ghost small"
              onClick={() => post("/notifications/read", {}).then(load)}
            >
              Mark all read
            </button>
          </header>
          <ul>
            {d.items.map((n) => (
              <li
                key={n.id}
                className={n.read_at ? "" : "unread"}
                onClick={() => {
                  post("/notifications/read", { ids: [n.id] }).then(load);
                  if (n.link) nav(n.link);
                  setOpen(false);
                }}
              >
                <b>{n.title}</b>
                {n.body && <small>{n.body}</small>}
                <small>{ago(n.created_at)}</small>
              </li>
            ))}
            {!d.items.length && (
              <li className="muted">You're all caught up.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function CrmApp() {
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<"boot" | "out" | "in" | "down">("boot");
  const [nav, setNav] = useState(false);
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem("avara.crm.collapsed") === "1",
  );
  const setCollapse = (v: boolean) => {
    localStorage.setItem("avara.crm.collapsed", v ? "1" : "0");
    setCollapsed(v);
  };
  const [dark, setDark] = useState(
    () => localStorage.getItem("avara.crm.theme") === "dark",
  );
  const loc = useLocation();
  const toggleTheme = () =>
    setDark((d) => {
      localStorage.setItem("avara.crm.theme", d ? "light" : "dark");
      return !d;
    });
  const loadLookups = useCallback(async () => {
    const lookups = await get("/lookups");
    setSession((s) => (s ? { ...s, lookups } : s));
  }, []);
  const boot = useCallback(async () => {
    if (!token.get()) return setState("out");
    try {
      const me = await get<{
        user: User;
        permissions: string[];
        roleLabel: string;
      }>("/auth/me");
      const partner = me.user.role === "CHANNEL_PARTNER";
      const [stages, team, lookups] = partner
        ? [[] as Stage[], [], await get("/lookups")]
        : await Promise.all([
            get<Stage[]>("/stages"),
            get("/team"),
            get("/lookups"),
          ]);
      setSession({
        user: me.user,
        perms: me.permissions,
        roleLabel: me.roleLabel,
        stages,
        team,
        lookups,
        refreshLookups: loadLookups,
      });
      setState("in");
    } catch (e) {
      setState(e instanceof ApiError && e.status === 0 ? "down" : "out");
    }
  }, [loadLookups]);
  useEffect(() => {
    document.title = "CRM | AG Builders";
    setUnauthorizedHandler(() => (setSession(null), setState("out")));
    boot();
  }, [boot]);

  if (state === "boot")
    return (
      <div className="crm">
        <Spinner />
      </div>
    );
  if (state === "down")
    return (
      <div className="crm crmCenter">
        <ErrorBox
          message="Cannot reach the CRM server. Start it with `npm run server` and reload."
          retry={boot}
        />
      </div>
    );
  if (state === "out" || !session)
    return (
      <div className="crm">
        <Login onDone={boot} />
      </div>
    );

  const u = session.user,
    has = (p: string) => hasPerm(session.perms, p);
  const out = () => {
    token.clear();
    setSession(null);
    setState("out");
    navigate("/crm");
  };
  const home =
    u.role === "CHANNEL_PARTNER" ? (
      <PartnerPortal />
    ) : has("dashboard:read") ? (
      <Dashboard />
    ) : (
      <Navigate to="/crm/leads" replace />
    );
  const guard = (perm: string, el: React.ReactNode) =>
    has(perm) ? el : <Navigate to="/crm" replace />;
  // Team and Settings: main Super Admin / Owner only.
  const ownerOnly = (el: React.ReactNode) =>
    u.role === "SUPER_ADMIN" ? el : <Navigate to="/crm" replace />;
  return (
    <SessionCtx.Provider value={session}>
      <Toasts>
        <AskProvider>
          <div
            className={
              "crm crmShell" +
              (nav ? " navOpen" : "") +
              (collapsed ? " navCollapsed" : "") +
              (dark ? " dark" : "")
            }
          >
            <PageHighlight />
            <RouteBar routeKey={loc.pathname} />
            <div className="crmScrim" onClick={() => setNav(false)} />
            <div className="crmNav">
              <Link to="/crm" className="crmBrand">
                <img className="logoImg" src="./logo-mark.png" alt="" />
                <span className="crmBrandText">
                  <b>AG</b>
                  <small>BUILDERS CRM</small>
                </span>
              </Link>
              <Sidebar
                session={session}
                collapsed={collapsed}
                onExpand={() => setCollapse(false)}
                onNavigate={() => setNav(false)}
              />

              <div className="crmUser">
                <div>
                  <b>{u.name}</b>
                  <small>{session.roleLabel}</small>
                </div>
                <SignOut onConfirm={out} />
              </div>
            </div>
            <div className="crmTop">
              <button
                className="crmGhost crmBurger"
                aria-label="Open or close menu"
                onClick={() =>
                  window.matchMedia("(max-width: 900px)").matches
                    ? setNav(!nav)
                    : setCollapse(!collapsed)
                }
              >
                <Menu size={18} />
              </button>
              <GlobalSearch />
              <div className="crmTopSpace" />
              <button
                className="crmGhost"
                aria-label="Toggle theme"
                onClick={toggleTheme}
              >
                {dark ? <Sun size={16} /> : <Moon size={16} />}
              </button>
              <NotifBell />
            </div>
            <main className="crmMain">
              <Suspense fallback={<Spinner />}>
                <m.div
                  key={loc.pathname + loc.search}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, ease: EASE }}
                >
                  <Routes>
                    <Route index element={home} />
                    <Route
                      path="leads"
                      element={guard("lead:read", <Leads />)}
                    />
                    <Route
                      path="leads/:id"
                      element={guard("lead:read", <LeadPage />)}
                    />
                    <Route
                      path="enquiries"
                      element={guard("enquiry:read", <Enquiries />)}
                    />
                    <Route
                      path="calls"
                      element={guard("call:read", <Calls />)}
                    />
                    <Route
                      path="followups"
                      element={guard("followup:read", <FollowUps />)}
                    />
                    <Route
                      path="visits"
                      element={guard("visit:read", <Visits />)}
                    />
                    <Route
                      path="pipeline"
                      element={guard("deal:read", <Pipeline />)}
                    />
                    <Route
                      path="matching"
                      element={guard("match:read", <Matching />)}
                    />
                    <Route
                      path="projects"
                      element={guard("project:read", <Projects />)}
                    />
                    <Route
                      path="projects/:id"
                      element={guard("project:read", <ProjectPage />)}
                    />
                    <Route
                      path="masterplan"
                      element={guard("plot:read", <MasterPlan />)}
                    />
                    <Route
                      path="plots"
                      element={guard("plot:read", <Plots />)}
                    />
                    <Route
                      path="units"
                      element={guard("unit:read", <Units />)}
                    />
                    <Route
                      path="tours"
                      element={guard("tour:read", <Tours />)}
                    />
                    <Route path="catalog" element={<Catalog />} />
                    <Route
                      path="bookings"
                      element={guard("booking:read", <Bookings />)}
                    />
                    <Route
                      path="payments"
                      element={guard("invoice:read", <Payments />)}
                    />
                    <Route
                      path="partners"
                      element={guard("partner:read", <Partners />)}
                    />
                    <Route
                      path="reports"
                      element={guard("report:read", <Reports />)}
                    />
                    <Route path="team" element={ownerOnly(<Team />)} />
                    <Route path="settings" element={ownerOnly(<Settings />)} />
                    <Route path="*" element={<Navigate to="/crm" replace />} />
                  </Routes>
                </m.div>
              </Suspense>
            </main>
          </div>
        </AskProvider>
      </Toasts>
    </SessionCtx.Provider>
  );
}
