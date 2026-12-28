// Website-only visual effects (never on the CRM or the tours). Everything here is
// decoration on top of the existing GSAP motion: it uses the theme's own colours,
// only animates transform/opacity, and switches itself off for "reduce motion".
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useMotionValue, useScroll, useSpring } from "framer-motion";
import { ArrowUp } from "lucide-react";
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
    ].filter((el) => !el.closest(".story, .contact, .legacy, .galleryGrid, .tools") && !el.dataset.fx);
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

export default function SiteFx() {
  const { pathname } = useLocation();
  const site = !/^\/(tour|crm)/.test(pathname);
  useEngine(site ? pathname : "__off__");
  if (!site) return null;
  return (
    <>
      <ScrollProgress />
      <CursorGlow />
      <BackToTop />
    </>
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
