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

function BuildScene() {
  const tower = (x: number, w: number, h: number, fill: string, id: string) => (
    <g key={id}>
      <rect x={x} y={600 - h} width={w} height={h} fill={fill} />
      <rect x={x} y={600 - h} width={w} height={h} fill="url(#win)" />
      <rect x={x - 4} y={600 - h - 8} width={w + 8} height={8} fill="#1d3a57" />
    </g>
  );
  return (
    <svg className="royalScene" viewBox="0 0 1600 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <pattern id="win" width="22" height="30" patternUnits="userSpaceOnUse">
          <rect x="5" y="7" width="11" height="15" rx="1.5" fill="#efd19c" opacity=".78" />
        </pattern>
        <pattern id="winDim" width="22" height="30" patternUnits="userSpaceOnUse">
          <rect x="5" y="7" width="11" height="15" rx="1.5" fill="#6f8fb0" opacity=".35" />
        </pattern>
        <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#10263b" />
          <stop offset="1" stopColor="#081522" />
        </linearGradient>
      </defs>
      <g opacity=".5">{tower(620, 70, 240, "#12293f", "b1")}{tower(940, 64, 200, "#12293f", "b2")}</g>
      {/* completed towers (right) */}
      <g>
        {tower(1010, 96, 330, "#17324d", "c1")}
        <rect x="1054" y="244" width="8" height="26" fill="#1d3a57" />
        {tower(1130, 120, 430, "#1a3956", "c2")}
        <path d="M1130 170 1190 130 1250 170Z" fill="#1d3a57" />
        {tower(1270, 84, 270, "#17324d", "c3")}
        {tower(1370, 110, 360, "#1a3956", "c4")}
        <rect x="1421" y="226" width="8" height="34" fill="#1d3a57" />
        {tower(1490, 90, 220, "#17324d", "c5")}
      </g>
      {/* finished villas */}
      <g>
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${760 + i * 80} 0)`}>
            <rect x="0" y="520" width="62" height="80" fill="#1a3956" />
            <path d="M-6 520 31 486 68 520Z" fill="#244764" />
            <rect x="10" y="540" width="14" height="18" fill="#efd19c" opacity=".8" />
            <rect x="38" y="540" width="14" height="18" fill="#efd19c" opacity=".8" />
            <rect x="26" y="566" width="12" height="34" fill="#0f2236" />
          </g>
        ))}
      </g>
      {/* under construction (left) */}
      <g>
        {/* tower crane */}
        <g stroke="#e6b85c" strokeWidth="3" fill="none">
          <path d="M210 600V90M226 600V90M210 120 226 100M210 170 226 150M210 220 226 200M210 270 226 250M210 320 226 300M210 370 226 350M210 420 226 400M210 470 226 450M210 520 226 500M210 570 226 550" />
          <path d="M100 90H430M218 40 100 90M218 40 430 90M218 40V90" />
          <path d="M100 90V110H150V90" fill="#e6b85c" opacity=".7" />
          <path d="M380 90V230" strokeWidth="1.5" />
          <path d="M370 230H390V246H370Z" fill="#e6b85c" />
        </g>
        <rect x="203" y="22" width="30" height="18" fill="#e6b85c" opacity=".85" />
        {/* building frame */}
        <g>
          <rect x="270" y="360" width="190" height="240" fill="#102740" />
          <rect x="270" y="360" width="190" height="240" fill="url(#winDim)" opacity=".7" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <rect key={i} x="262" y={590 - i * 30} width="206" height="6" fill="#2a4a6b" />
          ))}
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x={266 + i * 49} y="268" width="7" height="332" fill="#2a4a6b" />
          ))}
          <path d="M262 268H468" stroke="#e6b85c" strokeWidth="3" />
          {/* scaffolding cross-bracing */}
          <g stroke="#e6b85c" strokeOpacity=".55" strokeWidth="1.5">
            <path d="M270 360 466 600M466 360 270 600M270 300 466 360M270 360 466 420" />
          </g>
        </g>
        {/* second frame, earlier stage */}
        <g>
          {[0, 1, 2].map((i) => (
            <rect key={i} x="510" y={560 - i * 40} width="120" height="6" fill="#2a4a6b" />
          ))}
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={510 + i * 38} y="440" width="7" height="160" fill="#2a4a6b" />
          ))}
        </g>
        {/* materials & barrier */}
        <g>
          <rect x="30" y="566" width="90" height="34" fill="#e6b85c" opacity=".85" />
          <path d="M30 566h90M30 578h90" stroke="#0b1a2a" strokeWidth="2" />
          <path d="M140 600 160 548 180 600Z" fill="#c9893a" opacity=".9" />
          <path d="M150 600h20" stroke="#fff" strokeWidth="3" />
        </g>
      </g>
      <rect x="0" y="596" width="1600" height="4" fill="#1d3a57" />
      <rect x="0" y="600" width="1600" height="0" fill="url(#ground)" />
    </svg>
  );
}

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
      <BuildScene />
      <div className={"royalCard" + (ok ? " done" : "")}>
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
