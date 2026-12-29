// Opening animation: the AG Builders skyline draws itself, the logo rises out of the dark, the name and
// tagline settle in, then the screen opens like a curtain on the site. One slow GSAP timeline, transform
// and opacity only, so it stays smooth. Plays once per visit.
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import gsap from "gsap";
import "../styles/splash.css";

const NAME = "AG BUILDERS".split("");
const KEY = "agSplashSeen";
const SPEED = 1.55; // 1 = slow cinematic, higher = faster; about 3.3 s in total at 1.55

// skyline outline: x, width, height (all in a 1000 x 220 box)
const towers: [number, number, number][] = [
  [40, 70, 90], [130, 60, 140], [210, 80, 110], [320, 70, 170], [410, 90, 130], [520, 60, 190],
  [600, 80, 120], [700, 70, 160], [790, 60, 100], [870, 80, 140],
];

function allowed() {
  try {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (navigator.webdriver && !sessionStorage.getItem("forceSplash")) return false;
    if (sessionStorage.getItem(KEY)) return false;
    if (/^#\/(crm|tour)/.test(location.hash)) return false;
  } catch {
    return false;
  }
  return true;
}

export default function Splash() {
  const loc = useLocation();
  const root = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(allowed);
  const exit = useRef<() => void>(() => {});

  useEffect(() => {
    if (!on) return;
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      /* private mode: just play */
    }
    const el = root.current!;
    const q = gsap.utils.selector(el);
    const html = document.documentElement;
    html.classList.add("splashOn");
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      html.classList.remove("splashOn");
      setOn(false);
      setTimeout(() => dispatchEvent(new Event("resize")), 50);
    };
    const ctx = gsap.context(() => {
      const lines = q(".splashCity rect, .splashCity line");
      gsap.set(lines, { strokeDasharray: 1, strokeDashoffset: 1 });
      gsap.set(q(".splashMark"), { opacity: 0, y: 36, scale: 0.94 });
      gsap.set(q(".splashName span"), { opacity: 0, y: 22 });
      gsap.set(q(".splashTag"), { opacity: 0, y: 10 });
      gsap.set(q(".splashRule"), { scaleX: 0 });
      gsap.set(q(".splashGlow"), { opacity: 0, scale: 0.85 });
      gsap.set(q(".splashSweep"), { backgroundPosition: "-160% 0" });

      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.timeScale(SPEED);
      tl.to(q(".splashGlow"), { opacity: 1, scale: 1, duration: 3, ease: "sine.out" }, 0)
        .to(lines, { strokeDashoffset: 0, duration: 2.8, stagger: 0.13, ease: "power2.inOut" }, 0.1)
        .to(q(".splashMark"), { opacity: 1, y: 0, scale: 1, duration: 2.4, ease: "expo.out" }, 0.6)
        .to(q(".splashSweep"), { backgroundPosition: "160% 0", duration: 1.8, ease: "power2.inOut" }, 2)
        .to(q(".splashName span"), { opacity: 1, y: 0, duration: 1.6, stagger: 0.08, ease: "expo.out" }, 1.7)
        .to(q(".splashRule"), { scaleX: 1, duration: 1.8, ease: "expo.out" }, 2.5)
        .to(q(".splashTag"), { opacity: 1, y: 0, duration: 1.6, ease: "expo.out" }, 2.8)
        // a slow push-in on the whole lockup for the entire sequence
        .fromTo(q(".splashCore"), { scale: 1 }, { scale: 1.06, duration: 5.6, ease: "none" }, 0);

      const out = () => {
        tl.kill();
        gsap
          .timeline({ onComplete: finish })
          .timeScale(SPEED)
          .to(q(".splashCore"), { opacity: 0, scale: "+=0.07", duration: 1.1, ease: "power2.in" }, 0)
          .to(q(".splashCity, .splashSkip"), { opacity: 0, duration: 0.7, ease: "power1.out" }, 0)
          .to(q(".splashHalf.top"), { yPercent: -101, duration: 1.6, ease: "expo.inOut" }, 0.45)
          .to(q(".splashHalf.bot"), { yPercent: 101, duration: 1.6, ease: "expo.inOut" }, 0.45);
      };
      exit.current = out;
      tl.add(out, 4.9); // hold on the finished lockup, then open
    }, el);
    const onKey = () => exit.current();
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("keydown", onKey);
      ctx.revert();
      html.classList.remove("splashOn");
    };
  }, []);

  if (!on || /^\/(crm|tour)/.test(loc.pathname)) return null;
  return (
    <div ref={root} className="splash" role="presentation" onClick={() => exit.current()}>
      <div className="splashHalf top" />
      <div className="splashHalf bot" />
      <svg className="splashCity" viewBox="0 0 1000 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        {towers.map(([x, w, h], i) => (
          <rect key={i} x={x} y={220 - h} width={w} height={h} pathLength={1} />
        ))}
        <line x1="0" y1="219" x2="1000" y2="219" pathLength={1} />
      </svg>
      <div className="splashCore">
        <span className="splashGlow" aria-hidden="true" />
        <span className="splashMark">
          <img src="./logo-mark.png" alt="" draggable={false} />
          <i className="splashSweep" aria-hidden="true" />
        </span>
        <h1 className="splashName" aria-label="AG Builders">
          {NAME.map((c, i) => (
            <span key={i} aria-hidden="true">{c === " " ? "\u00a0" : c}</span>
          ))}
        </h1>
        <span className="splashRule" aria-hidden="true" />
        <p className="splashTag">
          <span>Build</span>
          <i />
          <span>Develop</span>
          <i />
          <span>Deliver</span>
        </p>
      </div>
      <button className="splashSkip" onClick={(e) => { e.stopPropagation(); exit.current(); }}>Skip</button>
    </div>
  );
}
