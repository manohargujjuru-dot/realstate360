// AVARA CRM shell: sign-in, permission-aware navigation, global search,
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
import { Skyline } from "./art";
import { AskProvider, ErrorBox, Spinner, Toasts, useDebounced } from "./ui";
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

const quick = Object.values(
  import.meta.glob("./demoLogins.local.ts", { eager: true }) as Record<
    string,
    { demoLogins: { role: string; email: string; password: string }[] }
  >,
).flatMap((m) => m.demoLogins);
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
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [shake, setShake] = useState(0);
  const [tag, setTag] = useState(0);
  const [picked, setPicked] = useState("");
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setInterval(() => setTag((n) => (n + 1) % taglines.length), 4200);
    return () => clearInterval(t);
  }, []);
  function move(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width - 0.5,
      y = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.setProperty("--mx", e.clientX - r.left + "px");
    e.currentTarget.style.setProperty("--my", e.clientY - r.top + "px");
    if (card.current && !matchMedia("(prefers-reduced-motion:reduce)").matches)
      card.current.style.transform = `perspective(1100px) rotateY(${x * 5}deg) rotateX(${-y * 4}deg)`;
  }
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
      setShake((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className="royalLogin"
      onPointerMove={move}
      onPointerLeave={() => {
        if (card.current) card.current.style.transform = "";
      }}
    >
      <div className="royalGlow" aria-hidden="true" />
      <div className="royalMotes" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 53) % 100) + "%",
              animationDelay: -((i * 1.7) % 14) + "s",
              animationDuration: 11 + (i % 6) * 2 + "s",
              width: 2 + (i % 3) + "px",
              height: 2 + (i % 3) + "px",
            }}
          />
        ))}
      </div>
      <svg className="royalSky" viewBox="0 0 1200 260" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
        <path d="M0 260V190h60v-50h50v60h40v-90h56v110h46v-70h60v90h50V120h64v140h44v-80h56v60h48v-110h60v130h52v-60h58v90h60v-100h52v120h46v-70h60v70h60v-130h50v130h40v-60h56v60h46V170h60v90Z" />
      </svg>
      <div
        ref={card}
        key={shake}
        className={
          "royalCard" + (shake ? " shake" : "") + (ok ? " done" : "")
        }
      >
        <div className="royalCrest">
          <svg viewBox="0 0 54 50" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M2 46 27 3 52 46H41L27 21 13 46H2M8 46 27 12 46 46M18 46 27 30 36 46Z" />
          </svg>
          <b>AVARA</b>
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
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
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
            <small>Quick access · local only</small>
            <div>
              {quick.map((q) => (
                <button
                  type="button"
                  key={q.email}
                  className={picked === q.email ? "on" : ""}
                  onClick={() => {
                    setEmail(q.email);
                    setPassword(q.password);
                    setPicked(q.email);
                    setErr("");
                  }}
                >
                  <b>{q.role}</b>
                  <span>{q.email}</span>
                </button>
              ))}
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

function Palette({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 200);
  const [res, setRes] = useState<Row[]>([]);
  const [hi, setHi] = useState(0);
  useEffect(() => {
    if (dq.trim().length < 2) return setRes([]);
    let dead = false;
    get<Row[]>("/search?q=" + encodeURIComponent(dq))
      .then((r) => !dead && (setRes(r), setHi(0)))
      .catch(() => {});
    return () => {
      dead = true;
    };
  }, [dq]);
  const go = (r: Row) => (nav(r.to), onClose());
  return (
    <div
      className="crmModalBack"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="crmModal"
        role="dialog"
        aria-label="Search"
        style={{
          width: "min(520px,100%)",
          alignSelf: "start",
          marginTop: "10svh",
        }}
      >
        <label className="crmSearch" style={{ maxWidth: "none" }}>
          <Search size={14} />
          <input
            autoFocus
            value={q}
            placeholder="Search leads, plots, units, projects, invoices…"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown")
                (e.preventDefault(),
                  setHi((h) => Math.min(res.length - 1, h + 1)));
              else if (e.key === "ArrowUp")
                (e.preventDefault(), setHi((h) => Math.max(0, h - 1)));
              else if (e.key === "Enter" && res[hi]) go(res[hi]);
            }}
          />
        </label>
        <ul className="crmList click" style={{ marginTop: 6 }}>
          {res.map((r, i) => (
            <li
              key={r.type + r.to + r.title}
              onClick={() => go(r)}
              style={i === hi ? { background: "var(--hover)" } : undefined}
            >
              <div>
                <b>{r.title}</b>
                <small>{r.sub}</small>
              </div>
              <span className="crmBadge">{r.type}</span>
            </li>
          ))}
          {dq.trim().length >= 2 && !res.length && (
            <li className="muted">No results</li>
          )}
        </ul>
      </div>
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
  const [pal, setPal] = useState(false);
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
    document.title = "CRM | Avara Builders";
    setUnauthorizedHandler(() => (setSession(null), setState("out")));
    boot();
  }, [boot]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")
        (e.preventDefault(), setPal(true));
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);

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
            <div className="crmNav">
              <Link to="/crm" className="crmBrand">
                <svg
                  viewBox="0 0 54 50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                >
                  <path d="M2 46 27 3 52 46H41L27 21 13 46H2M8 46 27 12 46 46M18 46 27 30 36 46Z" />
                </svg>
                <b>AVARA</b>
                <small>CRM</small>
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
                <button
                  className="crmGhost"
                  aria-label="Sign out"
                  onClick={out}
                >
                  <LogOut size={16} />
                </button>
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
              <button className="crmGlobal" onClick={() => setPal(true)}>
                <Search size={14} />
                <span>Search everything</span>
                <kbd>Ctrl K</kbd>
              </button>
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
                <div key={loc.pathname + loc.search}>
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
                    <Route path="team" element={guard("team:read", <Team />)} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="*" element={<Navigate to="/crm" replace />} />
                  </Routes>
                </div>
              </Suspense>
            </main>
            {pal && <Palette onClose={() => setPal(false)} />}
          </div>
        </AskProvider>
      </Toasts>
    </SessionCtx.Provider>
  );
}
