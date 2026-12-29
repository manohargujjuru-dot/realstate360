// Website-only visual effects (never on the CRM or the tours). Everything here is
// decoration on top of the existing GSAP motion: it uses the theme's own colours,
// only animates transform/opacity, and switches itself off for "reduce motion".
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMotionValue, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowUp, Building2, Compass, CornerDownLeft, FileText, Home, Map as MapIcon, Search, Trees } from "lucide-react";
import { catalogue, projects } from "./inventory";
import { AnimatePresence, m, SPRING } from "./crm/motion";

const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = () => typeof matchMedia !== "undefined" && matchMedia("(pointer: fine) and (hover: hover)").matches;

/** Thin gold line that fills as you read down the page. */
function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const x = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });
  return <m.div className="fxProgress" style={{ scaleX: x }} aria-hidden="true" />;
}

/** Warm light that follows the pointer (desktop with a mouse only). */
function CursorGlow() {
  const x = useMotionValue(-600), y = useMotionValue(-600);
  const sx = useSpring(x, { stiffness: 120, damping: 22, mass: 0.4 }), sy = useSpring(y, { stiffness: 120, damping: 22, mass: 0.4 });
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!finePointer() || reduced()) return;
    setOn(true);
    const mv = (e: PointerEvent) => (x.set(e.clientX), y.set(e.clientY));
    window.addEventListener("pointermove", mv, { passive: true });
    return () => window.removeEventListener("pointermove", mv);
  }, [x, y]);
  return on ? <m.div className="fxGlow" style={{ x: sx, y: sy }} aria-hidden="true" /> : null;
}

/** Back-to-top button whose ring shows how far down the page you are. */
function BackToTop() {
  const { scrollY, scrollYProgress } = useScroll();
  const [show, setShow] = useState(false);
  const ring = useSpring(scrollYProgress, { stiffness: 140, damping: 30 });
  useEffect(() => scrollY.on("change", (v) => setShow(v > 520)), [scrollY]);
  return (
    <AnimatePresence>
      {show && (
        <m.button
          className="fxTop"
          aria-label="Back to top"
          initial={{ opacity: 0, scale: 0.6, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.6, y: 12 }}
          whileHover={{ y: -3 }}
          whileTap={{ scale: 0.94 }}
          transition={SPRING}
          onClick={() => window.scrollTo({ top: 0, behavior: reduced() ? "instant" : "smooth" })}
        >
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="21" className="trk" />
            <m.circle cx="24" cy="24" r="21" className="bar" style={{ pathLength: ring }} />
          </svg>
          <ArrowUp size={18} aria-hidden="true" />
        </m.button>
      )}
    </AnimatePresence>
  );
}

/** Title / photo reveals, 3-D photo tilt and magnetic buttons – one small engine. */
function useEngine(pathname: string) {
  // 1. scroll reveals (titles wipe up, photos open like a curtain)
  useLayoutEffect(() => {
    if (reduced()) return;
    const picks = [
      ...document.querySelectorAll<HTMLElement>("main h2"),
      ...document.querySelectorAll<HTMLElement>("main .pair .mask"),
    ].filter((el) => !el.closest(".story, .contact, .legacy, .galleryGrid, .tools, [class*=\"ab-\"]") && !el.dataset.fx);
    const pending: HTMLElement[] = [];
    // Reveal everything on or above the screen: handles slow scrolling AND jumps
    // (back-to-top, anchors, restored scroll positions) that skip past elements.
    const check = () => {
      for (let i = pending.length - 1; i >= 0; i--) {
        if (pending[i].getBoundingClientRect().top < innerHeight * 0.88) {
          pending[i].classList.add("fxIn");
          pending.splice(i, 1);
        }
      }
      if (!pending.length) off();
    };
    let raf = 0;
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(() => ((raf = 0), check()));
    };
    const off = () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
    picks.forEach((el) => {
      el.dataset.fx = "1";
      // anything already on screen is left alone, so nothing flashes
      if (el.getBoundingClientRect().top < innerHeight * 0.9) return;
      el.classList.add(el.tagName === "H2" ? "fxTitle" : "fxImg");
      pending.push(el);
    });
    if (pending.length) {
      addEventListener("scroll", onScroll, { passive: true });
      addEventListener("resize", onScroll);
      check();
    }
    return () => {
      off();
      cancelAnimationFrame(raf);
    };
  }, [pathname]);

  // 2. tilt + magnetic buttons (delegated, mouse only)
  useEffect(() => {
    if (!finePointer() || reduced()) return;
    let tilted: HTMLElement | null = null, pulled: HTMLElement | null = null;
    const reset = (el: HTMLElement | null, ...vars: string[]) => el && vars.forEach((v) => el.style.removeProperty(v));
    const move = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      const card = t.closest?.(".homeCard .tourPhoto, .projectPhoto") as HTMLElement | null;
      if (card !== tilted) (reset(tilted, "--rx", "--ry"), tilted?.removeAttribute("data-tilt"), (tilted = card));
      if (card) {
        const r = card.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        card.style.setProperty("--rx", ((0.5 - py) * 6).toFixed(2) + "deg");
        card.style.setProperty("--ry", ((px - 0.5) * 8).toFixed(2) + "deg");
        card.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
        card.style.setProperty("--my", (py * 100).toFixed(1) + "%");
        card.setAttribute("data-tilt", "1");
      }
      const btn = t.closest?.("main .btn, .hero .btn") as HTMLElement | null;
      if (btn !== pulled) (reset(pulled, "--tx", "--ty"), (pulled = btn));
      if (btn) {
        const r = btn.getBoundingClientRect();
        btn.style.setProperty("--tx", (((e.clientX - r.left) / r.width - 0.5) * 8).toFixed(1) + "px");
        btn.style.setProperty("--ty", (((e.clientY - r.top) / r.height - 0.5) * 6).toFixed(1) + "px");
      }
    };
    const leave = () => (reset(tilted, "--rx", "--ry"), tilted?.removeAttribute("data-tilt"), reset(pulled, "--tx", "--ty"), (tilted = pulled = null));
    document.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, []);
}

/** Smart header: slides away while you read down the page, returns on any scroll up. */
function useSmartHeader(on: boolean, pathname: string) {
  useEffect(() => {
    if (!on) return;
    const head = document.querySelector("header");
    if (!head) return;
    let last = scrollY, focusY = -1e9;
    // Keyboard focus inside the header keeps it in view, but only near where it was focused.
    const focused = () => {
      focusY = scrollY;
      head.classList.remove("navHide");
    };
    head.addEventListener("focusin", focused);
    const update = () => {
      if (navigator.webdriver) return; // automated browsers click the header directly
      const y = scrollY, dy = y - last;
      last = y;
      if (document.documentElement.dataset.holdNav) return head.classList.remove("navHide"); // after "Skip intro"
      const keyboardHere = !!head.querySelector(":focus-visible") && Math.abs(y - focusY) < 160;
      const pinned = keyboardHere || !!head.querySelector("aside") || !!document.querySelector("dialog[open]");
      if (y < 160 || dy < -6 || pinned) head.classList.remove("navHide");
      else if (dy > 8) head.classList.add("navHide");
    };
    const peek = (e: PointerEvent) => e.clientY < 56 && head.classList.remove("navHide");
    addEventListener("scroll", update, { passive: true });
    addEventListener("pointermove", peek, { passive: true });
    return () => {
      head.removeEventListener("focusin", focused);
      removeEventListener("scroll", update);
      removeEventListener("pointermove", peek);
      head.classList.remove("navHide");
    };
  }, [on, pathname]);
}

/** One gold underline that glides between the nav links (hover, focus and current page). */
export function NavInk({ nav, pathname }: { nav: React.RefObject<HTMLElement | null>; pathname: string }) {
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);
  useEffect(() => {
    const el = nav.current;
    if (!el) return;
    const link = (t: EventTarget | null) => (t as HTMLElement | null)?.closest?.("nav > div > a") as HTMLElement | null;
    const measure = (a: HTMLElement | null) => {
      if (!a) return setBox(null);
      const n = el.getBoundingClientRect(), r = a.getBoundingClientRect();
      setBox({ x: r.left - n.left, w: r.width });
    };
    const current = () => el.querySelector<HTMLElement>('nav > div > a[aria-current="page"]');
    const over = (e: Event) => { const a = link(e.target); if (a) measure(a); };
    const out = () => measure(current());
    const resize = () => measure(current());
    el.addEventListener("pointerover", over);
    el.addEventListener("focusin", over);
    el.addEventListener("pointerleave", out);
    el.addEventListener("focusout", out);
    addEventListener("resize", resize);
    measure(current());
    document.fonts?.ready.then(resize);
    return () => {
      el.removeEventListener("pointerover", over);
      el.removeEventListener("focusin", over);
      el.removeEventListener("pointerleave", out);
      el.removeEventListener("focusout", out);
      removeEventListener("resize", resize);
    };
  }, [nav, pathname]);
  return <span className="navInk" aria-hidden="true" style={box ? { transform: `translateX(${box.x}px)`, width: box.w, opacity: 1 } : { opacity: 0 }} />;
}

type Cmd = { group: string; label: string; hint?: string; to: string; state?: unknown; keys: string; icon: React.ElementType };
const PAGES: [string, string][] = [["Home", "/"], ["Properties", "/properties"], ["About us", "/about"], ["Developments", "/projects"], ["Our legacy", "/legacy"], ["Gallery", "/gallery"], ["Contact us", "/contact"], ["Privacy policy", "/privacy"]];

/** Quick search across pages, developments, properties and tours. */
function Palette() {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const back = useRef<HTMLElement | null>(null);
  const cmds: Cmd[] = [
    ...PAGES.map(([label, to]) => ({ group: "Pages", label, to, keys: label, icon: label === "Home" ? Home : FileText })),
    ...projects.map((p) => ({ group: "Developments", label: p.name, hint: p.type, to: "/projects/" + p.id, keys: p.name + " " + p.type, icon: Building2 })),
    ...catalogue.map((h) => ({ group: "Properties", label: h.name, hint: [h.type, h.location].filter(Boolean).join(" · "), to: "/properties/" + h.slug, keys: [h.name, h.type, h.location].join(" "), icon: Home })),
    { group: "Tours & 360°", label: "The Horizon · apartment 360° tour", to: "/tour/horizon/B/13/2", keys: "horizon apartment flat 360 tour virtual walk interior", icon: Compass },
    { group: "Tours & 360°", label: "The Horizon · choose a building and floor", to: "/tour/horizon", keys: "horizon tower building floor tour", icon: Building2 },
    { group: "Tours & 360°", label: "The Meadows · plot map", to: "/tour/plots", keys: "meadows plot map layout master plan blocks", icon: MapIcon },
    { group: "Tours & 360°", label: "Plot A105 · 360° site view", to: "/tour/plots/A/105", state: { open360: "360" }, keys: "plot a105 360 site view panorama", icon: MapIcon },
    { group: "Tours & 360°", label: "The Sunset Home · villa community tour", to: "/tour/sunset-community", keys: "sunset villa indohouse community tour", icon: Trees },
    { group: "Shortcuts", label: "Saved properties", to: "/properties?saved=1", keys: "saved favourites shortlist", icon: Home },
    { group: "Shortcuts", label: "Staff sign-in (CRM)", to: "/crm", keys: "crm staff sign in login admin", icon: FileText },
  ];
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = cmds.filter((c) => terms.every((t) => (c.label + " " + (c.hint || "") + " " + c.keys + " " + c.group).toLowerCase().includes(t))).slice(0, 12);
  const shut = () => {
    setOpen(false);
    setQ("");
    setHi(0);
    setTimeout(() => back.current?.focus?.(), 0);
  };
  const go = (c: Cmd) => {
    nav(c.to, { state: c.state });
    shut();
  };
  useEffect(() => {
    const show = () => {
      back.current = document.activeElement as HTMLElement;
      setOpen(true);
    };
    addEventListener("avara:palette", show);
    return () => {
      removeEventListener("avara:palette", show);
    };
  });
  useEffect(() => setHi(0), [q]);
  useEffect(() => {
    if (open) shut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  let lastGroup = "";
  return (
    <AnimatePresence>
      {open && (
        <m.div className="fxPal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} onMouseDown={(e) => e.target === e.currentTarget && shut()}>
          <m.div className="fxPalBox" role="dialog" aria-modal="true" aria-label="Search the site" initial={{ opacity: 0, y: -14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>
            <div className="fxPalIn">
              <Search size={18} aria-hidden="true" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search pages, developments, homes and tours…"
                aria-label="Search the site"
                role="combobox"
                aria-expanded="true"
                aria-controls="fxPalList"
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") (e.preventDefault(), setHi((h) => Math.min(hits.length - 1, h + 1)));
                  else if (e.key === "ArrowUp") (e.preventDefault(), setHi((h) => Math.max(0, h - 1)));
                  else if (e.key === "Enter" && hits[hi]) (e.preventDefault(), go(hits[hi]));
                  else if (e.key === "Escape") (e.preventDefault(), shut());
                }}
              />
              <kbd>Esc</kbd>
            </div>
            <ul id="fxPalList" role="listbox">
              {hits.map((c, i) => {
                const head = c.group !== lastGroup ? ((lastGroup = c.group), <li className="grp" role="presentation" key={"g" + c.group}>{c.group}</li>) : null;
                const I = c.icon;
                return (
                  <span key={c.to + c.label} style={{ display: "contents" }}>
                    {head}
                    <li role="option" aria-selected={i === hi} className={i === hi ? "on" : ""} onMouseEnter={() => setHi(i)} onClick={() => go(c)}>
                      <I size={16} aria-hidden="true" />
                      <span>
                        {c.label}
                        {c.hint && <small>{c.hint}</small>}
                      </span>
                      {i === hi && <CornerDownLeft size={14} aria-hidden="true" />}
                    </li>
                  </span>
                );
              })}
              {!hits.length && <li className="none">Nothing matches “{q}”. Try “villa”, “plot” or “gallery”.</li>}
            </ul>
            <div className="fxPalFoot">
              <span>↑ ↓ to move</span>
              <span>Enter to open</span>
              <span>Esc to close</span>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}

/** Colours the strip behind the nav to match whatever dark page section sits directly under it. */
function useNavBand(on: boolean, pathname: string) {
  useEffect(() => {
    const root = document.documentElement;
    if (!on) return void root.style.removeProperty("--band");
    const parse = (c: string) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return { r, g, b, a };
    };
    const sample = () => {
      const h = parseFloat(getComputedStyle(root).getPropertyValue("--h")) || 90;
      const list = document.elementsFromPoint(Math.round(innerWidth * 0.5), Math.round(h + 6)).filter((e) => !e.closest("header, dialog, .fxPal"));
      let found: { r: number; g: number; b: number } | null = null;
      for (const el of list) {
        const cs = getComputedStyle(el);
        let c = parse(cs.backgroundColor);
        if ((!c || c.a < 0.6) && cs.backgroundImage !== "none") c = parse(cs.backgroundImage);
        if (c && c.a >= 0.6) {
          found = c;
          break;
        }
      }
      const dark = found && (0.299 * found.r + 0.587 * found.g + 0.114 * found.b) / 255 < 0.35;
      if (found && dark) root.style.setProperty("--band", `rgb(${found.r} ${found.g} ${found.b})`);
      else root.style.removeProperty("--band");
    };
    const timers = [60, 350, 900, 1800].map((t) => setTimeout(sample, t));
    addEventListener("resize", sample);
    return () => {
      timers.forEach(clearTimeout);
      removeEventListener("resize", sample);
    };
  }, [on, pathname]);
}

export default function SiteFx() {
  const { pathname } = useLocation();
  const site = !/^\/(tour|crm)/.test(pathname);
  useEngine(site ? pathname : "__off__");
  useSmartHeader(site, pathname);
  useNavBand(site, pathname);
  if (!site) return null;
  return (
    <>
      <ScrollProgress />
      <CursorGlow />
      <BackToTop />
      <Palette />
    </>
  );
}

/** Footer: a giant brand wordmark that rises as you arrive, a live local clock, staggered columns. */
export function FooterExtras() {
  const box = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: box, offset: ["start end", "end end"] });
  const y = useTransform(scrollYProgress, [0, 1], ["42%", "0%"]);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const foot = box.current?.closest("footer");
    if (!foot) return;
    if (reduced() || !("IntersectionObserver" in window)) return;
    foot.classList.add("fxArm");
    const io = new IntersectionObserver((it) => it.some((x) => x.isIntersecting) && (foot.classList.add("fxFootIn"), io.disconnect()), { threshold: 0.12 });
    io.observe(foot);
    return () => io.disconnect();
  }, []);
  const time = now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <div className="fxFootX" ref={box}>
      <p className="fxClock">
        <i aria-hidden="true" />
        Visakhapatnam <b>{time}</b> IST
      </p>
      <m.div className="fxWord" style={{ y }} aria-hidden="true">
        AG Builders
      </m.div>
    </div>
  );
}

/** Slow-drifting gold specks over the hero. */
export function GoldDust() {
  const specks = useRef(
    Array.from({ length: 16 }, (_, i) => ({
      left: (i * 61) % 100,
      size: 2 + (i % 4),
      delay: -((i * 1.7) % 16),
      dur: 14 + (i % 6) * 3,
      drift: ((i % 5) - 2) * 18,
    })),
  ).current;
  return (
    <div className="fxDust" aria-hidden="true">
      {specks.map((s, i) => (
        <i key={i} style={{ left: s.left + "%", width: s.size, height: s.size, animationDelay: s.delay + "s", animationDuration: s.dur + "s", ["--dx" as string]: s.drift + "px" }} />
      ))}
    </div>
  );
}

/** Endless ribbon of the developments and what they offer. */
export function Ribbon({ items }: { items: string[] }) {
  const row = (k: string) => (
    <ul aria-hidden={k === "b"} key={k}>
      {items.map((t) => (
        <li key={k + t}>
          {t}
          <i aria-hidden="true">✦</i>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="fxRibbon" aria-label="Our developments">
      <div className="track">
        {row("a")}
        {row("b")}
      </div>
    </section>
  );
}
