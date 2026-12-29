import { architecturalFilm } from "./architecturalFilm";
import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { ArrowDown, ArrowDownToLine } from "lucide-react";
import "./Opening.css";

// [first line, second line (italic), show at, hide at] on the film's 0 - 12.5 timeline
const titles = [
  ["It begins with", "a piece of land.", 0, 0.55],
  ["Floor by floor,", "a landmark rises.", 2.0, 5.9],
  ["Every window frames", "a view of the bay.", 7.0, 8.75],
  ["And a space", "becomes home.", 10.8, 12.03],
] as const;

export default function Opening() {
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(
      "(prefers-reduced-motion: no-preference)",
      () => {
        const el = root.current!;
        const camera = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: el,
            start: () => "top " + getComputedStyle(el.firstElementChild!).top,
            end: "bottom bottom",
            scrub: 0.55, // short eased catch-up: it follows the wheel right away, without stepping
          },
        });
        gsap.from(".filmStage", { opacity: 0, duration: 0.65 });
        gsap.from(".filmTitle:first-child span", {
          y: 35,
          x: 40,
          opacity: 0,
          stagger: 0.13,
          duration: 1.1,
          ease: "power3.out",
        });
        const progress = { value: 0 };
        const canvas = el.querySelector("canvas")!;
        const build = architecturalFilm(canvas);
        const paint = () => {
          const t = progress.value;
          build.draw(t);
        };
        const observer = new ResizeObserver(paint);
        observer.observe(el.firstElementChild!);
        camera
          .to(progress, { value: 12.5, duration: 12.5, onUpdate: paint }, 0)
          .to(".filmMeter i", { scaleX: 1, duration: 12.5 }, 0)
          .to(".filmCue", { opacity: 0, duration: 0.45 }, 0)
          .to(".filmLens", { scale: 1.04, duration: 12.5 }, 0);
        // Captions zig-zag: right-bottom, left-top, right-bottom, left-top; each drifts in from its own side.
        el.querySelectorAll(".filmTitle").forEach((caption, i) => {
          const dir = i % 2 === 0 ? 1 : -1; // right-bottom captions slide in from the right
          if (i)
            camera.fromTo(
              caption,
              { autoAlpha: 0, x: 70 * dir, y: 26 },
              { autoAlpha: 1, x: 0, y: 0, duration: 0.9, ease: "power2.out" },
              titles[i][2] - 0.35,
            );
          camera.to(
            caption,
            { autoAlpha: 0, x: -50 * dir, y: -22, duration: 0.9, ease: "power2.in" },
            titles[i][3] - 0.2,
          );
        });
        paint();
        return () => {
          observer.disconnect();
          build.dispose();
        };
      },
      root,
    );
    return () => mm.revert();
  }, []);
  // Jump straight to the "Find your ... Home" page, past the whole film, with the nav showing.
  function skip() {
    const hero = root.current?.nextElementSibling as HTMLElement;
    const html = document.documentElement;
    html.dataset.holdNav = "1";
    document.querySelector("header")?.classList.remove("navHide");
    const go = () => window.scrollTo({ top: hero.getBoundingClientRect().top + window.scrollY - 72, behavior: "instant" });
    go();
    // layout can still shift a little (late images / fonts): settle exactly on the hero
    requestAnimationFrame(() => {
      go();
      setTimeout(go, 120);
    });
    hero.tabIndex = -1;
    hero.focus({ preventScroll: true });
    setTimeout(() => delete html.dataset.holdNav, 700);
  }
  return (
    <section className="film" ref={root} aria-label="From land to home">
      <div className="filmStage">
        <div className="filmLens" aria-hidden="true">
          <canvas className="filmBuild" />
        </div>
        <div className="filmFx" aria-hidden="true" />
        <div className="filmTitles">
          {titles.map(([line, end]) => (
            <div key={line} className="filmTitle">
              <span>{line}</span>
              <span>
                <em>{end}</em>
              </span>
            </div>
          ))}
        </div>
        <div className="filmControls">
          <span className="filmCue">
            <ArrowDown size={17} /> Scroll to explore
          </span>
          <button onClick={skip}>
            Skip intro <ArrowDownToLine size={16} />
          </button>
        </div>
        <div className="filmMeter">
          <i />
        </div>
      </div>
    </section>
  );
}
