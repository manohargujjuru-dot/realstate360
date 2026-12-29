import { PlotImage } from "./plots/Plate";
import CinemaHero from "./components/HeroCinema";
import Opening from "./intro/Opening";
import Skyline from "./components/Skyline";
import { Launch } from "./tour/Launch";
import { Vision, editorialMotion } from "./components/Motion";
import React, { useState, useRef, useLayoutEffect, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  createHashRouter,
  Outlet,
  RouterProvider,
  ScrollRestoration,
  Link as RouterLink,
  Routes,
  Route,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowUpRight,
  Check,
  ArrowRight,
  ArrowLeft,
  X,
  Menu,
  Plus,
  Minus,
  ArrowUp,
  LayoutDashboard,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Search,
} from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import "@fontsource-variable/outfit";
import "@fontsource-variable/manrope";
import "./styles/style.css";
import "./styles/effects.css";
gsap.registerPlugin(ScrollTrigger);
// phones: the address bar showing / hiding must not re-measure every pinned section
ScrollTrigger.config({ ignoreMobileResize: true });
import {
  brand,
  city,
  projects,
  propertyPictures as pictures,
  contact,
  homes,
  catalogue,
} from "./data/inventory";
import {
  Properties,
  PropertyDetail,
  Collection,
  SavedStrip,
} from "./pages/Properties";
import { Dropdown } from "./components/Dropdown";
import ContactPanel, { useSiteContact } from "./components/ContactPanel";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-500.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "./styles/premium.css";
import "./styles/ux.css";
import "./styles/fx.css";
import "./styles/reel.css";
import GalleryPage from "./pages/GalleryPage";
import AboutPage from "./pages/AboutPage";
import LegacyPage from "./pages/LegacyPage";
const links = [
  ["/", "Home"],
  ["/properties", "Properties"],
  ["/about", "About Us"],
  ["/projects", "Projects"],

  ["/legacy", "Our Legacy"],
  ["/gallery", "Gallery"],
  ["/contact", "Contact Us"],
];
const stats: { value: number; suffix: string; label: string }[] = [];
function Numbers() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>(".count").forEach((el) =>
        gsap.from(el, {
          textContent: 0,
          duration: 1.5,
          snap: { textContent: 1 },
          scrollTrigger: { trigger: el, once: true },
        }),
      );
    }, ref);
    return () => ctx.revert();
  }, []);
  return (
    <div ref={ref} className="numbers">
      {stats.map((s) => (
        <div key={s.label}>
          <span className="count">{s.value}</span>
          <em>{s.suffix}</em>
          <br />
          <small>{s.label}</small>
        </div>
      ))}
    </div>
  );
}
const milestones: { year: string; title: string; photo: string }[] = [];
const src = (key: string) => "./" + key + ".webp";
function Logo() {
  return (
    <Link className="logo" to="/" aria-label="AG Builders home">
      <span className="logoMarkWrap">
        <img className="logoImg" src="./logo-mark.png" alt="" />
      </span>
      <span className="logoWord">
        <b>AG</b>
        <small>BUILDERS</small>
      </span>
    </Link>
  );
}

const reduced = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
function Link(props: React.ComponentProps<typeof RouterLink>) {
  return <RouterLink viewTransition={!reduced()} {...props} />;
}
function Btn({
  to,
  children,
  plain = false,
}: {
  to: string;
  children: React.ReactNode;
  plain?: boolean;
}) {
  return (
    <Link className={plain ? "textlink" : "btn"} to={to}>
      {children}
      <ArrowUpRight size={18} />
    </Link>
  );
}
function Photo({ id, priority = false }: { id: string; priority?: boolean }) {
  if (id.startsWith("plots-"))
    return <PlotImage full plan={id === "plots-plan"} />;
  return (
    <img
      className={"picture " + id}
      alt={pictures.find((a) => a[0] === id)?.[1] || id}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      src={src(id)}
      srcSet={
        id.startsWith("sunset-")
          ? undefined
          : (id === "tower" ? "" : src(id + "-card") + " 600w, ") +
            src(id + "-sm") +
            " 820w, " +
            src(id) +
            " 1536w"
      }
      sizes="(max-width:960px) 94vw, 56vw"
    />
  );
}
const categories = ["All", ...new Set(projects.map((p) => p.status))];
function Header() {
  const { pathname } = useLocation(),
    modal = useRef<HTMLDialogElement>(null),
    head = useRef<HTMLElement>(null),
    nav = useRef<HTMLElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const [open, set] = useState(false);
  useLayoutEffect(() => {
    function close(e: Event) {
      if (!head.current?.contains(e.target as Node)) set(false);
    }
    function scroll() {
      head.current?.classList.toggle("compact", scrollY > 32);
    }
    scroll();
    document.addEventListener("pointerdown", close);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", scroll);
    };
  }, []);
  let options = (
    <>
      {projects.map((p) => (
        <Link key={p.id} to={"/projects/" + p.id}>
          {p.name}
        </Link>
      ))}
      {categories.slice(1).map((c) => (
        <Link key={c} to={"/projects?status=" + c}>
          {c} developments
        </Link>
      ))}
    </>
  );
  return (
    <>
      <header
        ref={head}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) set(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            set(false);
            trigger.current?.focus();
          }
        }}
        onClick={(e) => {
          if ((e.target as Element).closest("a")) set(false);
        }}
      >
        <Logo />
        <nav ref={nav}>
          <NavInk nav={nav} pathname={pathname} />
          {links.filter(([to]) => to !== "/contact").map(([to, title]) => (
            <div
              key={to}
              onPointerEnter={() => to === "/projects" && set(true)}
              onPointerLeave={() => to === "/projects" && set(false)}
              onFocus={() => to === "/projects" && set(true)}
            >
              <Link
                aria-current={
                  pathname === to ||
                  ((to === "/projects" || to === "/properties") &&
                    pathname.startsWith(to + "/"))
                    ? "page"
                    : undefined
                }
                to={to}
              >
                {title}
              </Link>
              {to === "/projects" && (
                <>
                  {open && (
                    <aside className="mega">
                      <Link className="megaFeature" to="/projects/horizon">
                        <Photo id="sky" />
                        <span>
                          <small>Featured</small>
                          <b>The Horizon</b>
                          <em>High-rise apartments</em>
                        </span>
                      </Link>
                      <div className="megaList">
                        <small className="megaEyebrow">Our developments</small>
                        {projects.map((p) => (
                          <Link key={p.id} className="megaItem" to={"/projects/" + p.id}>
                            <img src={src(p.photo.startsWith("sunset-") ? p.photo : p.photo + "-sm")} alt="" loading="lazy" />
                            <span>
                              <b>{p.name}</b>
                              <em>
                                {p.type} · {p.status}
                              </em>
                            </span>
                            <ArrowUpRight size={16} aria-hidden="true" />
                          </Link>
                        ))}
                        <div className="megaChips">
                          {categories.slice(1).map((c) => (
                            <Link key={c} to={"/projects?status=" + c}>
                              {c}
                            </Link>
                          ))}
                        </div>
                        <Link className="megaAll" to="/projects">
                          Explore all developments <ArrowUpRight size={15} aria-hidden="true" />
                        </Link>
                      </div>
                    </aside>
                  )}
                </>
              )}
            </div>
          ))}
        </nav>
        <button
          className="navSearch"
          aria-label="Search the site"
          title="Search the site"
          onClick={() => window.dispatchEvent(new Event("avara:palette"))}
        >
          <Search size={17} aria-hidden="true" />
        </button>
        <Btn to="/contact">Enquire Now</Btn>
        <button
          className="mobile"
          aria-label="Open menu"
          onClick={() => modal.current?.showModal()}
        >
          <Menu />
        </button>
      </header>
      <dialog
        ref={modal}
        className="mobileMenu"
        onClick={(e) => {
          if ((e.target as Element).closest("a,button")) modal.current?.close();
        }}
      >
        <div className="between">
          <Logo />
          <button aria-label="Close menu">
            <X />
          </button>
        </div>
        {links.map(([to, title]) => (
          <div key={to}>
            <Link to={to}>{title}</Link>
            {to === "/projects" && <div>{options}</div>}
          </div>
        ))}
      </dialog>
    </>
  );
}
function useSwipe(next: (n: number) => void) {
  const start = useRef([0, 0]);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      start.current = [e.touches[0].clientX, e.touches[0].clientY];
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const t = e.changedTouches[0],
        x = start.current[0] - t.clientX;
      if (
        Math.abs(x) > 50 &&
        Math.abs(x) > Math.abs(start.current[1] - t.clientY)
      )
        next(x > 0 ? 1 : -1);
    },
  };
}
const SLIDE_MS = 6000;
// Advances on its own. Pauses while the pointer or keyboard focus is inside the
// slider, and while the browser tab is hidden. Not used for reduced motion.
function useAutoplay(count: number, step: (n: number) => void, tick: unknown) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (count < 2 || paused) return;
    const id = setTimeout(() => {
      if (!document.hidden) step(1);
    }, SLIDE_MS);
    return () => clearTimeout(id);
    // `tick` restarts the timer whenever the slide changes.
  }, [count, paused, tick]);
  return {
    handlers: {
      onMouseEnter: () => setPaused(true),
      onMouseLeave: () => setPaused(false),
      onFocus: () => setPaused(true),
      onBlur: () => setPaused(false),
    },
  };
}
function Arrows({ step }: { step: (n: number) => void }) {
  return (
    <div className="arrows">
      <button aria-label="Previous" onClick={() => step(-1)}>
        <ArrowLeft />
      </button>
      <button aria-label="Next" onClick={() => step(1)}>
        <ArrowRight />
      </button>
    </div>
  );
}
function Hero() {
  return <CinemaHero Btn={Btn} />;
}
function Story() {
  const about = useLocation().pathname === "/about";
  return (
    <>
      <section className="pad pair story">
        <div className="mask">
          {about ? (
            <Photo id="walk" priority />
          ) : (
            <div className="storyFade">
              <Photo id="walk" />
              <Photo id="meadows" />
            </div>
          )}
        </div>
        <div>
          <small>About {brand}</small>
          <h2>Home begins on the walk in.</h2>
          <p>
            In {city}, shade can change the way you spend your day. We plan the
            walk home around covered paths and planted courtyards where
            neighbours can meet. Upstairs, deep balconies keep the afternoon sun
            off the living room and leave space for a quiet seat outside.
          </p>
          <Btn plain to={about ? "/legacy" : "/about"}>
            {about ? "Explore our legacy" : "Discover our story"}
          </Btn>
        </div>
      </section>
      {!!stats.length && <Numbers />}
    </>
  );
}
function Life() {
  return (
    <section className="pad life">
      <div>
        <small>Living spaces</small>
        <h2>
          Between indoors <br />
          and out.
        </h2>
        <div className="mask">
          <Photo id="room" />
        </div>
      </div>
      <div>
        <div className="mask">
          <Photo id="terrace" />
        </div>
        <p>
          Open the sliding doors for breakfast on the terrace or a quiet view of
          the hills from the living room.
        </p>
        <Btn plain to="/gallery">
          View gallery
        </Btn>
      </div>
    </section>
  );
}
function Approach() {
  const list = [
    [
      "Balcony shade",
      "facade",
      "Deep slabs shelter seating and reduce direct afternoon glare. Vertical fins screen views from neighbouring balconies.",
    ],
    [
      "Garden routes",
      "garden",
      "Paths follow the trees into a shared garden, keeping the walk from the entrance to the courtyard in shade.",
    ],
    [
      "Planned plots",
      "plots-aerial",
      "The Meadows lays out 32 plots in four blocks along tree-lined roads, so every plot has road access and green around it.",
    ],
    [
      "Daylight indoors",
      "room",
      "Wide openings carry light from the terrace to the dining table, further inside the home.",
    ],
  ];
  const [i, set] = useState(0),
    [expanded, expand] = useState(true);
  return (
    <section className="pad pair strengths">
      <div className="mask">
        <div className="reveal" key={i}>
          <Photo id={list[i][1]} />
        </div>
      </div>
      <div>
        <small>Our approach</small>
        <h2>Details that shape a day.</h2>
        {list.map(([title, , description], j) => (
          <div className="fold" key={title}>
            <button
              aria-expanded={expanded && i === j}
              aria-controls={"fold" + j}
              onClick={() => {
                expand(i !== j || !expanded);
                set(j);
              }}
            >
              {title}
              {expanded && i === j ? <Minus /> : <Plus />}
            </button>
            <div id={"fold" + j} aria-hidden={!expanded || i !== j}>
              <div>
                <p>{description}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
function Legacy() {
  const [i, set] = useState(0);
  return (
    <section className="pad pair legacy">
      <div>
        <small>Our legacy</small>
        <h2>What grows with a home?</h2>
        <p>
          We plan courtyards around mature trees. Their future height guides
          where we place windows, seating and paths for shade and privacy.
        </p>
        {milestones.map((m, j) => (
          <button key={m.year} aria-pressed={i === j} onClick={() => set(j)}>
            {m.year}
          </button>
        ))}
        {milestones[i] && <h3>{milestones[i].title}</h3>}
        <Btn plain to="/projects">
          Explore developments
        </Btn>
      </div>
      <div className="mask">
        <div key={i} className="reveal">
          <Photo id={milestones[i]?.photo || "garden"} priority />
        </div>
      </div>
    </section>
  );
}
const enquiry = (name: string, action: string) =>
  "/contact?" + new URLSearchParams({ name, action });
const selections = new Map<string, string>();
function Portfolio({ home = false }) {
  const [q] = useSearchParams(),
    filter = home ? "All" : q.get("status") || "All";
  const items = projects.filter((p) => filter === "All" || p.status === filter);
  const key = useLocation().key;
  const [i, select] = useState(() =>
    Math.max(
      0,
      items.findIndex((item) => item.id === selections.get(key)),
    ),
  );
  function set(n: number) {
    selections.set(key, items[n].id);
    select(n);
  }
  const p = items[i],
    step = (n: number) => set((i + n + items.length) % items.length);
  const swipe = useSwipe(step);
  const { handlers: auto } = useAutoplay(home ? items.length : 0, step, i);
  return (
    <section className="pad portfolio">
      <div className="between">
        <h2>{home ? "Selected developments" : "Developments"}</h2>
        {home ? (
          <Btn plain to="/projects">
            All developments
          </Btn>
        ) : (
          <div className="tabs">
            {categories.map((c) => (
              <Link
                key={c}
                aria-current={filter === c ? "page" : undefined}
                to={"/projects?status=" + c}
              >
                {c}
              </Link>
            ))}
          </div>
        )}
      </div>
      {p ? (
        <div className="display">
          <div>
            <div className="choices">
              {items.map((a, j) => (
                <button
                  key={a.id}
                  aria-pressed={j === i}
                  onClick={() => set(j)}
                >
                  {a.name}
                </button>
              ))}
            </div>
            <div key={p.id} aria-live="polite" className="swap">
              <small>
                {city} · {p.status}
              </small>
              <h3>{p.name}</h3>
              <p>{p.type}</p>
              <p>{p.detail}</p>
              <div className="row">
                <Btn to={"/projects/" + p.id}>Explore Project</Btn>
                <Btn plain to={enquiry(p.name, "Schedule a Visit")}>
                  Schedule a Visit
                </Btn>
              </div>
            </div>
          </div>
          <div {...swipe} {...(home ? auto : {})}>
            <Link
              className="projectPhoto"
              to={"/projects/" + p.id}
              style={{ viewTransitionName: "project-" + p.id }}
            >
              <div key={i} className="reveal">
                <Photo id={p.photo} priority={!home} />
              </div>
            </Link>
            {!home && (
              <div className="between">
                <span>
                  0{i + 1} / 0{items.length}
                </span>
                {items.length > 1 && <Arrows step={step} />}
              </div>
            )}
          </div>
        </div>
      ) : (
        <p>
          No matching developments. <Link to="/projects">View all</Link>
        </p>
      )}
    </section>
  );
}
type Supplement = {
  specifications?: Record<string, string>;
  plans?: Record<string, string>;
  progress?: string;
  location?: string;
  disclosure?: string;
};
const supplements: Record<string, Supplement> = {};
function Plans({ plans }: { plans: Record<string, string> }) {
  const [selected, set] = useState(Object.keys(plans)[0]);
  return (
    <section id="plans" className="pad">
      <h2>Plans</h2>
      <div className="tabs">
        {Object.keys(plans).map((k) => (
          <button key={k} aria-pressed={selected === k} onClick={() => set(k)}>
            {k}
          </button>
        ))}
      </div>
      <img key={selected} src={plans[selected]} alt={selected} />
    </section>
  );
}
function Detail() {
  const { id } = useParams(),
    p = projects.find((a) => a.id === id);
  if (!p) return <Missing />;
  const { plans, progress, location, disclosure, specifications } =
    supplements[p.id] || {};
  const hasPlans = plans && Object.keys(plans).length > 0;
  const sections = ["Overview", ...(hasPlans ? ["Plans"] : []), "Gallery"];
  return (
    <>
      <section className="detail">
        <div className="between">
          <h1>{p.name}</h1>
          <div>
            <small>{city}</small>
            <p>
              {p.type} · {p.status}
            </p>
          </div>
        </div>
        <div
          className="detailFill"
          style={{ viewTransitionName: "project-" + p.id, ["--fill" as string]: "url(" + src(p.photo) + ")" }}
        >
          <Photo id={p.photo} priority />
        </div>
      </section>
      <div className="subnav">
        {sections.map((s) => (
          <button
            key={s}
            onClick={() =>
              document
                .getElementById(s.toLowerCase())
                ?.scrollIntoView({ behavior: reduced() ? "instant" : "smooth" })
            }
          >
            {s}
          </button>
        ))}
        <Launch project={p.id} />
        <Btn to={enquiry(p.name, "Enquire Now")}>Enquire Now</Btn>
      </div>
      <section id="overview" className="pad pair">
        <div>
          <small>Overview</small>
          <h2>{p.type}</h2>
          <p>{p.detail}</p>
          <div className="row">
            <Btn to={enquiry(p.name, "Schedule a Visit")}>Schedule a Visit</Btn>
            {p.brochure ? (
              <a download href={p.brochure}>
                Download Brochure
              </a>
            ) : (
              <Btn plain to={enquiry(p.name, "Request Brochure")}>
                Request Brochure
              </Btn>
            )}
          </div>
        </div>
        <div>
          <dl>
            {Object.entries({
              Location: city,
              Status: p.status,
              Features: p.features,
              ...specifications,
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {location && <p>{location}</p>}
          {progress && <p>{progress}</p>}
          {disclosure && <p>{disclosure}</p>}
        </div>
      </section>
      {hasPlans && <Plans plans={plans} />}
      <Collection project={p.id} />
      <Gallery project={p.id} />
    </>
  );
}
function Gallery({ project = "" }) {
  const [category, filter] = useState("All"),
    [i, set] = useState(0),
    modal = useRef<HTMLDialogElement>(null);
  const photos = project
    ? catalogue
        .filter((home) => home.project === project)
        .flatMap((home) =>
          home.photos.map((id) => pictures.find(([key]) => key === id)!),
        )
    : pictures.filter(([, , type]) => category === "All" || type === category);
  const step = (n: number) =>
      set((v) => (v + n + photos.length) % photos.length),
    swipe = useSwipe(step);
  return (
    <section className="pad gallery" id="gallery">
      <small>Concept imagery</small>
      <div className="between">
        <h2>Gallery</h2>
        {!project && (
          <div className="tabs">
            {["All", "Architecture", "Gardens", "Interiors"].map((c) => (
              <button
                key={c}
                aria-pressed={c === category}
                onClick={() => {
                  set(0);
                  filter(c);
                }}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>
      <div key={category} className="galleryGrid">
        {photos.map(([key, label], j) => (
          <button
            key={key}
            onClick={() => {
              set(j);
              modal.current?.showModal();
            }}
          >
            <div className="mask">
              <Photo id={key} />
            </div>
            {label}
          </button>
        ))}
      </div>
      <dialog
        className="viewer"
        ref={modal}
        aria-label="Photography"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
        {...swipe}
      >
        <button
          aria-label="Close gallery"
          onClick={() => modal.current?.close()}
        >
          <X />
        </button>
        {photos[i][0].startsWith("plots-") ? (
          <PlotImage full plan={photos[i][0] === "plots-plan"} />
        ) : (
          <img
            key={i}
            className="swap"
            src={src(photos[i][0])}
            alt={photos[i][1]}
          />
        )}
        <div className="between">
          <span aria-live="polite">{photos[i][1]}</span>
          {photos.length > 1 && <Arrows step={step} />}
        </div>
      </dialog>
    </section>
  );
}
function Address() {
  const c = useSiteContact();
  const dial = (p: string) => (p.length === 10 ? "+91 " + p.slice(0, 5) + " " + p.slice(5) : p);
  return (
    <div className="address">
      <p className="addrRow">
        <i aria-hidden="true">
          <MapPin size={16} />
        </i>
        <span>{c.address || contact.address || city + ", India"}</span>
      </p>
      {(c.phone || contact.phone) && (
        <a className="addrRow" href={"tel:" + (c.phone ? "+91" + c.phone : contact.phone)}>
          <i aria-hidden="true">
            <Phone size={16} />
          </i>
          <span>Call {c.phone ? dial(c.phone) : contact.phone}</span>
        </a>
      )}
      {(c.email || contact.email) && (
        <a className="addrRow" href={"mailto:" + (c.email || contact.email)}>
          <i aria-hidden="true">
            <Mail size={16} />
          </i>
          <span>{c.email || contact.email}</span>
        </a>
      )}
      {(c.whatsapp || contact.whatsapp) && (
        <a className="addrRow" href={"https://wa.me/" + (c.whatsapp ? "91" + c.whatsapp : contact.whatsapp)}>
          <i aria-hidden="true">
            <MessageCircle size={16} />
          </i>
          <span>WhatsApp</span>
        </a>
      )}
      {contact.map && (
        <a className="addrRow" href={contact.map}>
          <i aria-hidden="true">
            <Navigation size={16} />
          </i>
          <span>Get Directions ↗</span>
        </a>
      )}
    </div>
  );
}

function Contact() {
  const [q] = useSearchParams(),
    [draft, set] = useState("");
  const [sent, setSent] = useState<null | { ref: string; name: string; phone: string; interest: string; about: string }>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [project, setProject] = useState(q.get("name") || ""),
    [interest, setInterest] = useState(q.get("action") || "Enquire Now");
  const home = homes.find((h) => h.slug === q.get("property"));
  return (
    <section className="pad pair contact">
      <div>
        <small>Contact our team</small>
        <h2>{home ? home.name : "Which property caught your eye?"}</h2>
        <p>
          {home
            ? home.parent?.name
            : "Tell us which development interests you and how we can help."}
        </p>
        <Address />
        {contact.embed ? (
          <iframe title="Office location" src={contact.embed} />
        ) : home?.plot ? (
          <PlotImage plot={home.plot} />
        ) : (
          <Photo id={home?.photos[0] || "terrace"} />
        )}
      </div>
      {sent ? (
        <div className="enqDone" role="status" aria-live="polite">
          <i aria-hidden="true">
            <Check size={30} strokeWidth={2.4} />
          </i>
          <h3>Thank you, {sent.name.split(" ")[0]}!</h3>
          <p>
            Your enquiry has been sent to the AG Builders team. We will call you on <b>+91 {sent.phone}</b> shortly.
          </p>
          <dl>
            <div>
              <dt>Reference</dt>
              <dd>#{sent.ref.toUpperCase()}</dd>
            </div>
            <div>
              <dt>You asked about</dt>
              <dd>{sent.about}</dd>
            </div>
            <div>
              <dt>Interest</dt>
              <dd>{sent.interest}</dd>
            </div>
          </dl>
          <ol>
            <li>We have received your details.</li>
            <li>A sales advisor will contact you, usually within one working day.</li>
            <li>Together we plan your site visit or 360° tour.</li>
          </ol>
          <div className="enqActions">
            <Btn to="/properties">Browse properties</Btn>
            <button className="enqAgain" type="button" onClick={() => setSent(null)}>
              Send another enquiry
            </button>
          </div>
        </div>
      ) : (
      <form
        onChange={() => (set(""), setProblem(""))}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = e.currentTarget;
          const data = new FormData(form);
          const field = (k: string) => String(data.get(k) ?? "").trim();
          const about = field("Property") || field("Project") || "General enquiry";
          const message = Array.from(data, ([key, v]) => key + ": " + v)
            .filter((l) => !l.startsWith("company:"))
            .join("\n");
          setBusy(true);
          setProblem("");
          try {
            const res = await fetch("/api/public/enquiries", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: field("Name"), phone: field("Phone"), message, company: field("company") }),
            });
            const out = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(out?.error || out?.message || "We could not send your enquiry. Please try again.");
            setSent({
              ref: String(out.reference || Date.now().toString(36)),
              name: field("Name"),
              phone: field("Phone"),
              interest: field("Interest") || "Enquire Now",
              about,
            });
            window.scrollTo({ top: 0, behavior: reduced() ? "instant" : "smooth" });
          } catch (err) {
            set(message);
            setProblem(err instanceof Error ? err.message : "We could not send your enquiry. Please try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="formMark" aria-hidden="true">
          <img src="./logo-full.png" alt="" />
        </div>
        <div className="formHead">
          <small>Get in touch</small>
          <h3>Let’s find your home</h3>
          <p>Share your details and our team will call you, usually within one working day.</p>
        </div>
        <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} />
        <label>
          Full name
          <input
            name="Name"
            autoComplete="name"
            maxLength={80}
            pattern="\p{L}[\p{L} .'\-]+"
            title="Letters only, at least 2 characters (no numbers)"
            placeholder="Your full name"
            onInput={(e) => {
              e.currentTarget.value = e.currentTarget.value.replace(
                /[^\p{L} .'\-]/gu,
                "",
              );
            }}
            required
          />
        </label>
        <label>
          Phone number
          <input
            type="tel"
            name="Phone"
            autoComplete="tel"
            inputMode="numeric"
            maxLength={10}
            pattern="[6-9][0-9]{9}"
            title="10-digit mobile number starting with 6, 7, 8 or 9"
            placeholder="10-digit mobile number"
            onInput={(e) => {
              e.currentTarget.value = e.currentTarget.value
                .replace(/\D/g, "")
                .slice(0, 10);
            }}
            required
          />
        </label>
        {home ? (
          <>
            <label>
              Property
              <input readOnly name="Property" value={home.name} />
            </label>
            {home.parent && (
              <input type="hidden" name="Project" value={home.parent.name} />
            )}
          </>
        ) : (
          <div className="field">
            <span className="fieldLabel">Project</span>
            <Dropdown
              label="Project"
              name="Project"
              value={project}
              onChange={(v) => {
                setProject(v);
                set("");
              }}
              options={[
                { value: "", label: "General enquiry" },
                ...projects.map((p) => ({ value: p.name, label: p.name })),
              ]}
            />
          </div>
        )}
        {home && q.get("unit") && (
          <label>
            Tour selection
            <input
              name="Tour selection"
              readOnly
              value={q.get("unit")!.slice(0, 90)}
            />
          </label>
        )}
        <div className="field">
          <span className="fieldLabel">Interest</span>
          <Dropdown
            label="Interest"
            name="Interest"
            value={interest}
            onChange={(v) => {
              setInterest(v);
              set("");
            }}
            options={[
              "Enquire Now",
              "Schedule a Visit",
              "Request Brochure",
            ].map((a) => ({ value: a, label: a }))}
          />
        </div>
        <button className="btn" disabled={busy}>
          {busy ? "Sending…" : "Send enquiry"}
          <ArrowUpRight />
        </button>
        {problem && (
          <p className="enqError" role="alert">
            {problem}
          </p>
        )}
        <p>
          We use your details only to reply to this enquiry. <Link to="/privacy">Privacy policy</Link>
        </p>
        {draft && problem && (
          <div role="status">
            Your enquiry was not sent
            <pre>{draft}</pre>
            <a download="enquiry.txt" href={"data:text/plain;charset=utf-8," + encodeURIComponent(draft)}>
              Save a copy
            </a>
          </div>
        )}
      </form>
      )}
    </section>
  );
}
function Missing() {
  return (
    <section className="pad">
      <small>Error 404</small>
      <h2>We can’t find that page.</h2>
      <Btn to="/">Return home</Btn>
    </section>
  );
}
function Footer() {
  return (
    <footer>
      <Skyline />
      <div className="between footTop">
        <h2>Planning a visit?</h2>
        <button className="btn" type="button" onClick={() => window.dispatchEvent(new Event("avara:contact"))}>
          Contact Our Team
          <ArrowUpRight />
        </button>
      </div>
      <div className="foot">
        <div>
          <Logo />
          <p>
            High-rise homes, residential plots and independent villas in {city}.
          </p>
        </div>
        <div>
          <h4>Quick links</h4>
          {links.map(([to, label]) => (
            <Link key={to} to={to}>
              {label}
            </Link>
          ))}
        </div>
        <div>
          <h4>Developments</h4>
          {projects.map((p) => (
            <Link key={p.id} to={"/projects/" + p.id}>
              {p.name}
            </Link>
          ))}
          {Object.entries(contact.socials).map(([label, url]) => (
            <a key={url} href={url}>
              {label}
            </a>
          ))}
        </div>
        <div>
          <h4>Contact us</h4>
          <Address />
        </div>
      </div>
      <div className="between footBase">
        <span>
          © {new Date().getFullYear()} AG Builders · Concept projects and illustrative imagery
        </span>
        <div className="footEnd">
          <Link to="/privacy">Privacy policy</Link>
          <button
            type="button"
            onClick={() =>
              window.scrollTo({
                top: 0,
                behavior: reduced() ? "instant" : "smooth",
              })
            }
          >
            Back to top <ArrowUp size={16} />
          </button>
          <Link to="/crm" className="crmDoor" aria-label="Staff sign-in (CRM)" title="Staff sign-in (CRM)">
            <LayoutDashboard size={16} />
          </Link>
        </div>
      </div>
    </footer>
  );
}
function App() {
  const loc = useLocation();
  const pageKey = loc.pathname === "/properties" ? loc.pathname : loc.key;
  useLayoutEffect(() => {
    document.title =
      (links.find(([path]) => path === loc.pathname)?.[1] ||
        homes.find((h) => loc.pathname === "/properties/" + h.slug)?.name ||
        projects.find((p) => loc.pathname === "/projects/" + p.id)?.name ||
        (loc.pathname === "/privacy" ? "Privacy policy" : "Page unavailable")) +
      " | AG Builders · " +
      city;
    document.querySelector("main")?.focus({ preventScroll: true });
    {
      try {
        const key = "avara-return:" + loc.pathname + loc.search,
          saved = sessionStorage.getItem(key);
        if (saved !== null) {
          sessionStorage.removeItem(key);
          requestAnimationFrame(() =>
            window.scrollTo({ top: Number(saved), behavior: "instant" }),
          );
        }
      } catch {}
    }
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion:no-preference)", () => {
      editorialMotion();
      gsap.utils
        .toArray<HTMLElement>(".collection .homeGrid")
        .forEach((grid) => {
          gsap.from(grid.children, {
            y: 12,
            opacity: 0.74,
            duration: 0.52,
            stagger: 0.075,
            ease: "power2.out",
            scrollTrigger: { trigger: grid, start: "top 94%", once: true },
          });
        });

      gsap.utils.toArray<HTMLElement>(".mask img").forEach((el) =>
        gsap.fromTo(
          el,
          { scale: 1.065 },
          {
            scale: 1,
            scrollTrigger: {
              trigger: el.parentNode as Element,
              start: "top bottom",
              end: "bottom 45%",
              scrub: true,
            },
          },
        ),
      );
    });
    return () => mm.revert();
  }, [pageKey]);
  return (
    <>
      <Header />
      <main tabIndex={-1} key={pageKey}>
        <Routes>
          <Route
            path="/"
            element={
              <>
                <Opening />
                <Hero />
                <Story />
                <Ribbon items={[...projects.map((p) => p.name), city, "Concept homes", "360° virtual tours", "Plot-by-plot site views", "Walk every room before you visit"]} />
                <SavedStrip />
                <Portfolio home />
                <WhyTour />
                <Vision>
                  <Btn to="/projects">Explore Our Developments</Btn>
                </Vision>
                <Collection />
                <EmiCalculator />
                <Life />
                <Approach />
                <Legacy />
                <BigCta />
                <Contact />
              </>
            }
          />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/legacy" element={<LegacyPage />} />
          <Route path="/projects" element={<Portfolio />} />
          <Route path="/projects/:id" element={<Detail />} />
          <Route path="/properties" element={<Properties />} />
          <Route
            path="/properties/:propertySlug"
            element={<PropertyDetail missing={<Missing />} />}
          />
          <Route path="/gallery" element={<GalleryPage />} />
          <Route path="/contact" element={<Contact />} />
          <Route
            path="/privacy"
            element={
              <section className="pad policy">
                <small>AG Builders</small>
                <h2>Privacy policy</h2>
                <h3>Enquiry details</h3>
                <p>
                  Your browser prepares the enquiry. This site has no enquiry
                  database or analytics. Saving a draft creates a text file on
                  your device.
                </p>
                <h3>External services</h3>
                <p>
                  When available, email and WhatsApp links share your details
                  with the chosen app to prepare a message. Review the draft
                  before sending. The hosting provider may log page requests.
                </p>
              </section>
            }
          />
          <Route path="*" element={<Missing />} />
        </Routes>
      </main>
      <Footer />
      <ScrollRestoration />
    </>
  );
}
const SunsetTour = React.lazy(() => import("./sunset/CommunityPage"));
const PlotTour = React.lazy(() => import("./plots/PlotTour"));
const Tour = React.lazy(() => import("./tour/Tour"));
const CrmApp = React.lazy(() => import("./crm/CrmApp"));
import { MotionRoot } from "./crm/motion";
import SiteFx, { NavInk, Ribbon } from "./components/SiteEffects";
import { BigCta, EmiCalculator, WhyTour } from "./components/HomeSections";
// One shell around every route.
const ChatbotWidget = React.lazy(() => import("../chatbot/frontend/ChatbotWidget"));
function Shell() {
  const loc = useLocation();
  const navigate = useNavigate();
  return (
    <MotionRoot>
      <Outlet />
      <SiteFx />
      {!loc.pathname.startsWith("/crm") && !loc.pathname.startsWith("/tour") && <ContactPanel />}
      {/* the AI property guide: every public page and tour, never inside the CRM */}
      {!loc.pathname.startsWith("/crm") && (
        <React.Suspense fallback={null}>
          <ChatbotWidget routePath={loc.pathname} onNavigate={(to: string) => navigate(to)} />
        </React.Suspense>
      )}
    </MotionRoot>
  );
}
const router = createHashRouter([{ element: <Shell />, children: [
  {
    path: "/tour/horizon/*",
    element: (
      <React.Suspense fallback={<div role="status">Opening virtual tour…</div>}>
        <Tour />
      </React.Suspense>
    ),
  },
  {
    path: "/tour/plots/*",
    element: (
      <React.Suspense fallback={<div role="status">Opening plot view...</div>}>
        <PlotTour />
      </React.Suspense>
    ),
  },
  {
    path: "/crm/*",
    element: (
      <React.Suspense fallback={<div role="status">Opening CRM…</div>}>
        <CrmApp />
      </React.Suspense>
    ),
  },
  {
    path: "/tour/sunset-community/*",
    element: (
      <React.Suspense
        fallback={<div role="status">Opening The Sunset Home...</div>}
      >
        <SunsetTour />
      </React.Suspense>
    ),
  },
  {
    path: "/tour/indohouse",
    element: (
      <React.Suspense fallback={<div role="status">Opening photos…</div>}>
        <Tour />
      </React.Suspense>
    ),
  },
  { path: "*", element: <App /> },
] }]);
createRoot(document.getElementById("root")!).render(
  <RouterProvider router={router} />,
);
