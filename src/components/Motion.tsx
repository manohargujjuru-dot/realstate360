import React, {
  useRef,
  useState,
  useLayoutEffect,
  lazy,
  Suspense,
  useCallback,
} from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
const Scene = lazy(() => import("./Scene"));
export type Driver = {
  progress: number;
  x: number;
  y: number;
  active: boolean;
  draw?: () => void;
};
const makeDriver = (): Driver => ({ progress: 0, x: 0, y: 0, active: false });
class Boundary extends React.Component<
  React.PropsWithChildren,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
function Model({ driver, url }: { driver: Driver; url?: string }) {
  const node = useRef<HTMLDivElement>(null);
  const [mount, set] = useState(false),
    [visible, show] = useState(false);
  const fail = useCallback(() => {
    show(false);
    set(false);
  }, []);
  const ready = useCallback(() => show(true), []);
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(
      "(min-width:961px) and (prefers-reduced-motion:no-preference)",
      () => {
        if (
          !window.WebGL2RenderingContext ||
          (navigator as Navigator & { connection?: { saveData: boolean } })
            .connection?.saveData
        )
          return;
        const observer = new IntersectionObserver(
          ([entry]) => {
            driver.active = entry.isIntersecting;
            if (driver.active) {
              set(true);
              driver.draw?.();
            }
          },
          { rootMargin: "160px" },
        );
        observer.observe(node.current!);
        return () => {
          observer.disconnect();
          driver.active = false;
          fail();
        };
      },
    );
    return () => mm.revert();
  }, [driver, fail]);
  return (
    <div
      ref={node}
      aria-hidden
      className={"model " + (visible ? "rendered" : "")}
    >
      {mount && (
        <Boundary>
          <Suspense fallback={null}>
            <Scene driver={driver} ready={ready} fail={fail} url={url} />
          </Suspense>
        </Boundary>
      )}
    </div>
  );
}
const stages = ["Outline", "Structure", "Materials", "Finished form"];
const stageNotes = [
  "Sun path, sea breeze and the shape of the block are drawn first.",
  "Cores, slabs and columns rise, one floor at a time.",
  "Stone, timber and terracotta screens are fitted to the frame.",
  "Balconies, glazing and the landscaped podium complete the building.",
];
// scroll position (0-1 of the build) each stage button jumps to
const stageAt = [0.04, 0.3, 0.66, 1];
export function Vision({ children }: { children: React.ReactNode }) {
  const node = useRef<HTMLElement>(null),
    sequence = useRef<HTMLDivElement>(null),
    driver = useRef(makeDriver()).current;
  const [phase, change] = useState(3);
  const lastPhase = useRef(3);
  const trig = useRef<ScrollTrigger | null>(null);
  const jump = (i: number) => {
    const st = trig.current;
    if (!st) return;
    scrollTo({ top: st.start + (st.end - st.start) * stageAt[i], behavior: "smooth" });
  };
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(
      {
        motion: "(prefers-reduced-motion:no-preference)",
        pinned: "(min-height:650px)",
      },
      ({ conditions }) => {
        if (!conditions?.motion) return;
        const el = node.current!;
        const track = sequence.current!;
        const pinned = conditions.pinned;
        const finishScrub = (trigger: ScrollTrigger, progress: number) => {
          // A fast wheel gesture must never carry unfinished construction
          // into the following section: settle the same animation to its endpoint.
          trigger.getTween()?.progress(1);
          trigger.animation?.progress(progress);
        };
        const t = gsap.fromTo(
          driver,
          { progress: 0 },
          {
            progress: 1,
            ease: "none",
            scrollTrigger: {
              trigger: pinned ? track : el.querySelector(".study"),
              start: pinned
                ? () => "top top+=" + parseFloat(getComputedStyle(el).top)
                : "top 82%",
              end: pinned
                ? // The last 15% of the sticky travel holds the completed model
                  // so visitors see the final façade before the panel releases.
                  () =>
                    "+=" +
                    Math.max(
                      1,
                      Math.round((track.offsetHeight - el.offsetHeight) * 0.85),
                    )
                : () =>
                    Math.max(
                      window.scrollY +
                        el.getBoundingClientRect().bottom -
                        window.innerHeight,
                      window.scrollY +
                        el.querySelector(".study")!.getBoundingClientRect()
                          .top -
                        window.innerHeight * 0.82 +
                        1,
                    ),
              scrub: 0.28,
              invalidateOnRefresh: true,
              onLeave: (self) => finishScrub(self, 1),
              onLeaveBack: (self) => finishScrub(self, 0),
            },
            onUpdate() {
              const p = driver.progress;
              if (driver.active) driver.draw?.();
              const next = p < 0.16 ? 0 : p < 0.45 ? 1 : p < 0.86 ? 2 : 3;
              if (lastPhase.current !== next) {
                lastPhase.current = next;
                change(next);
              }
              el.style.setProperty("--built", p * 100 + "%");
              el.style.setProperty("--built-n", String(p));
              const pc = el.querySelector<HTMLElement>(".buildPct");
              if (pc) pc.textContent = Math.round(p * 100) + "%";
              const fl = el.querySelector<HTMLElement>(".buildFloor");
              if (fl) fl.textContent = String(Math.max(1, Math.round(p * 14)));
            },
          },
        );
        trig.current = t.scrollTrigger ?? null;
        return () => {
          trig.current = null;
          t.scrollTrigger?.kill();
          t.kill();
          lastPhase.current = 3;
          change(3);
          el.style.removeProperty("--built");
          el.style.removeProperty("--built-n");
        };
      },
    );
    return () => mm.revert();
  }, [driver]);
  return (
    <div ref={sequence} className="visionSequence">
      <section ref={node} className="vision">
        <div
          className="study"
          role="img"
          aria-label="Concept model of two apartment buildings with screened balconies and a garden podium"
        >
          <img
            className="studyPoster"
            key={phase}
            loading="lazy"
            src={"./study-" + phase + ".webp"}
            alt=""
          />
          <Model driver={driver} />
          <div className="studyRuler" aria-hidden="true">
            <span>14</span>
            <span>1</span>
          </div>
        </div>
        <div className="visionCopy">
          <small>Architectural study · Concept</small>
          <h2>
            From vision <br />
            to reality.
          </h2>
          <p>
            Follow the design from the first outline to the finished façade,
            floor by floor.
          </p>
          <div className="progressLine" />
          <div className="buildStats" aria-hidden="true">
            <span><b className="buildPct">100%</b> complete</span>
            <span>Floor <b className="buildFloor">14</b> / 14</span>
          </div>
          <ol className="buildSteps" aria-label="Construction stages">
            {stages.map((n, i) => (
              <li key={n} className={i < phase ? "done" : i === phase ? "now" : ""}>
                <button type="button" onClick={() => jump(i)} aria-label={"Show stage: " + n}>
                  <i />
                  {n}
                </button>
              </li>
            ))}
          </ol>
          <div className="phase">
            <span>0{phase + 1} / 04</span>
            {stages[phase]}
          </div>
          <p className="stageNote" key={"n" + phase} aria-live="polite">
            {stageNotes[phase]}
          </p>
          {children}
        </div>
      </section>
    </div>
  );
}
export function editorialMotion() {
  const reveal = (selector: string, from: gsap.TweenVars) => {
    gsap.utils.toArray<HTMLElement>(selector).forEach((el) => {
      gsap.from(el, {
        duration: 0.86,
        ease: "power3.out",
        ...from,
        scrollTrigger: { trigger: el, start: "top 94%", once: true },
      });
    });
  };
  reveal(".story .mask", { clipPath: "inset(0 8% 0 0)" });
  reveal(".story h2,.contact h2", { y: 20, opacity: 0.45 });
  reveal(".portfolio .choices", { x: -14, opacity: 0.6 });
  reveal(".legacy .mask", { clipPath: "inset(6% 0 0 0)" });
  reveal("form,.foot", { y: 14, opacity: 0.65 });
  gsap.utils.toArray<HTMLElement>(".life>div+div").forEach((el) =>
    gsap.fromTo(
      el,
      { y: 16 },
      {
        y: -12,
        ease: "none",
        scrollTrigger: {
          trigger: el,
          start: "top bottom",
          end: "bottom top",
          scrub: true,
        },
      },
    ),
  );
}
