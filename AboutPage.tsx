import React, { useLayoutEffect, useRef, useState, useEffect } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  ArrowDown,
  ArrowUpRight,
  Compass,
  Sun,
  Trees,
  Wind,
  Plus,
  Minus,
} from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Skyline from "./Skyline";
import { brand, city, projects, propertyPictures as pictures } from "./inventory";
import { Launch } from "./tour/Launch";
import "./about.css";

gsap.registerPlugin(ScrollTrigger);

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const src = (key: string) => `./${key}.webp`;

function Link(props: React.ComponentProps<typeof RouterLink>) {
  return <RouterLink viewTransition={!reduced()} {...props} />;
}

function AboutPhoto({
  id,
  priority = false,
  sizes = "(max-width:960px) 94vw, 52vw",
}: {
  id: string;
  priority?: boolean;
  sizes?: string;
}) {
  const alt = pictures.find((p) => p[0] === id)?.[1] || id;
  return (
    <img
      className={"ab-img ab-img-" + id}
      src={src(id)}
      srcSet={id.startsWith("sunset-") ? undefined : `${src(id + "-card")} 600w, ${src(id + "-sm")} 820w, ${src(id)} 1536w`}
      sizes={sizes}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "sync" : "async"}
      fetchPriority={priority ? "high" : "auto"}
    />
  );
}

const marqueeItems = [
  "Coastal Light",
  "Deep Balconies",
  "Shaded Courtyards",
  "Sea Breeze",
  "Landscaped Podiums",
  "Bronze Fins",
  "Terracotta Screens",
  "Visakhapatnam",
];

const EM_WORDS = new Set(["morning", "breeze", "afternoon", "glare", "quiet", "pause"]);
const manifestoWords = "In Visakhapatnam, a home should do more than shelter you from the weather. It should welcome the morning breeze, soften the afternoon glare, and turn every walk to your door into a quiet pause."
  .split(" ")
  .map((raw) => {
    const m = raw.match(/^(.*?)([,.]*)$/)!;
    return { word: m[1], tail: m[2], em: EM_WORDS.has(m[1].toLowerCase()) };
  });
const manifestoPoints: [string, string, string][] = [
  ["01", "Morning Breeze", "Cross-ventilated plans shaped for coastal airflow and open terraces."],
  ["02", "Softened Glare", "Deep balcony overhangs, bronze fins, and terracotta screens filter harsh sun."],
  ["03", "Quiet Pause", "Shaded courtyard walks and planted thresholds frame every arrival home."],
];

const pillars = [
  {
    icon: Compass,
    label: "Orientation",
    value: "Hills & Bay",
    note: "Massing shaped to catch cross-ventilation and coastal horizons.",
  },
  {
    icon: Trees,
    label: "Threshold",
    value: "Garden Paths",
    note: "Covered walkways weave between planted courtyards and shade trees.",
  },
  {
    icon: Sun,
    label: "Envelope",
    value: "Screened Depth",
    note: "Deep balcony slabs, terracotta jalis, and bronze fins temper harsh sun.",
  },
];

const principles = [
  {
    id: "shade",
    title: "Balcony shade",
    photo: "facade",
    tag: "01 · Facade craft",
    icon: Sun,
    description:
      "Deep slabs shelter outdoor seating and cut direct afternoon glare. Vertical bronze fins gently screen views from neighbouring balconies while letting breezes pass through.",
    note: "Deep overhangs · Bronze fins",
  },
  {
    id: "garden",
    title: "Garden routes",
    photo: "garden",
    tag: "02 · Arrival sequence",
    icon: Trees,
    description:
      "Paths follow mature trees into a shared courtyard, keeping the daily walk from the gate to the lift lobby cool, green, and calm.",
    note: "Shaded walks · Courtyards",
  },
  {
    id: "daylight",
    title: "Daylight indoors",
    photo: "room",
    tag: "03 · Spatial clarity",
    icon: Compass,
    description:
      "Wide openings pull balanced natural light past the terrace deep into living and dining rooms, reducing daytime reliance on artificial lighting.",
    note: "Wide spans · Soft glare",
  },
  {
    id: "breeze",
    title: "Coastal airflow",
    photo: "terrace",
    tag: "04 · Natural cooling",
    icon: Wind,
    description:
      "Aligned sliding doors and deep open terraces invite Visakhapatnam's sea breeze straight through the heart of every residence.",
    note: "Cross-flow · Open terraces",
  },
];

const processSteps = [
  {
    num: "01",
    title: "Site & Climate Reading",
    body: "Every concept begins by studying coastal sun arcs, prevailing sea breezes, and sightlines toward the hills and bay.",
  },
  {
    num: "02",
    title: "Courtyard & Massing",
    body: "Towers and low-rise wings are composed around shared green pockets so homes gain privacy without feeling enclosed.",
  },
  {
    num: "03",
    title: "Material Craft",
    body: "Pale stone, warm timber soffits, terracotta screens, and bronze shading fins are paired to age gracefully by the coast.",
  },
  {
    num: "04",
    title: "Threshold to Terrace",
    body: "Arrival is choreographed as one gentle transition—from a shaded garden path to a sunlit living room and open balcony.",
  },
];

const AUTO_MS = 5600;

const arcStages = [
  { label: "Wireframe Outline", img: "./study-0.webp" },
  { label: "Structural Massing", img: "./study-1.webp" },
  { label: "Material Craft", img: "./study-2.webp" },
  { label: "Finished Concept", img: "./study-3.webp" },
];

// Single smooth bezier arc spanning 1440 x 520 viewBox; milestone dots sit precisely on the curve.
const ARC_PATH =
  "M -20 455 C 185 450, 310 365, 430 235 C 575 78, 865 78, 1020 225 C 1150 348, 1275 415, 1460 442";

const arcNodes = [
  {
    num: "01",
    title: "Coastal reading",
    detail: "Sun arcs, hills & sea breeze",
    t: 0.145,
    threshold: 0.08,
    align: "leftSlope" as const,
  },
  {
    num: "02",
    title: "Shaded arrival",
    detail: "Courtyard paths & canopy",
    t: 0.31,
    threshold: 0.32,
    align: "leftSlope" as const,
  },
  {
    num: "03",
    title: "Three concepts",
    detail: "The Horizon, The Meadows & IndoHouse",
    t: 0.725,
    threshold: 0.6,
    align: "rightSlope" as const,
  },
  {
    num: "04",
    title: "Indoor–outdoor",
    detail: "Deep terraces & daylight",
    t: 0.845,
    threshold: 0.8,
    align: "rightSlope" as const,
  },
];

function ArcStory() {
  const trackRef = useRef<HTMLElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const drawRef = useRef<SVGPathElement>(null);
  const beadRef = useRef<SVGGElement>(null);
  const scanRef = useRef<HTMLDivElement>(null);
  const layerRefs = useRef<(HTMLImageElement | null)[]>([]);
  const nodeRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [stageIdx, setStageIdx] = useState(0);
  const [pts, setPts] = useState<{ x: number; y: number }[]>([
    { x: 180, y: 405 },
    { x: 385, y: 278 },
    { x: 1085, y: 288 },
    { x: 1320, y: 410 },
  ]);

  // Compute exact SVG coordinates along the bezier curve so dots sit dead-center on the path
  useLayoutEffect(() => {
    const path = pathRef.current;
    if (!path) return;
    const len = path.getTotalLength();
    setPts(
      arcNodes.map((n) => {
        const pt = path.getPointAtLength(len * n.t);
        return { x: pt.x, y: pt.y };
      }),
    );
  }, []);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const path = pathRef.current;
    const draw = drawRef.current;
    if (!track || !path || !draw) return;

    const totalLen = path.getTotalLength();
    const mm = gsap.matchMedia();

    const applyProgress = (p: number) => {
      const clamped = Math.max(0, Math.min(1, p));

      // 1. Draw the golden arc left -> right
      draw.style.strokeDasharray = `${totalLen}`;
      draw.style.strokeDashoffset = `${totalLen * (1 - clamped)}`;

      // 2. Move glowing bead along exact tip of drawn curve
      if (beadRef.current) {
        const pt = path.getPointAtLength(totalLen * clamped);
        beadRef.current.setAttribute(
          "transform",
          `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`,
        );
        beadRef.current.style.opacity = clamped > 0.01 && clamped < 0.995 ? "1" : "0";
      }

      // 3. Transform central building floor-by-floor: study-0 -> study-1 -> study-2 -> study-3
      //    Each layer wipes upward cleanly over the previous pixel-aligned layer.
      const s1 = Math.max(0, Math.min(1, (clamped - 0.14) / 0.28));
      const s2 = Math.max(0, Math.min(1, (clamped - 0.42) / 0.28));
      const s3 = Math.max(0, Math.min(1, (clamped - 0.70) / 0.24));

      const l0 = layerRefs.current[0];
      const l1 = layerRefs.current[1];
      const l2 = layerRefs.current[2];
      const l3 = layerRefs.current[3];

      if (l0) {
        l0.style.opacity = String(Math.max(0.18, 1 - s2 * 0.82));
      }
      if (l1) {
        l1.style.clipPath = `inset(${(1 - s1) * 100}% 0% 0% 0%)`;
        l1.style.opacity = s1 > 0 ? "1" : "0";
      }
      if (l2) {
        l2.style.clipPath = `inset(${(1 - s2) * 100}% 0% 0% 0%)`;
        l2.style.opacity = s2 > 0 ? "1" : "0";
      }
      if (l3) {
        l3.style.clipPath = `inset(${(1 - s3) * 100}% 0% 0% 0%)`;
        l3.style.opacity = s3 > 0 ? "1" : "0";
      }

      // 4. Subtle horizontal architectural scan hairline rising as building transforms
      if (scanRef.current) {
        const activeSweep = clamped < 0.14 ? 0 : clamped < 0.42 ? s1 : clamped < 0.7 ? s2 : s3;
        const visible = clamped > 0.15 && clamped < 0.93;
        scanRef.current.style.opacity = visible ? "0.9" : "0";
        scanRef.current.style.top = `${((1 - activeSweep) * 86 + 6).toFixed(1)}%`;
      }

      // 5. Reveal milestone nodes as tracer reaches each anchor
      arcNodes.forEach((n, idx) => {
        const el = nodeRefs.current[idx];
        if (!el) return;
        const on = clamped >= n.threshold;
        el.classList.toggle("is-lit", on);
      });

      const nextStage = clamped < 0.24 ? 0 : clamped < 0.52 ? 1 : clamped < 0.78 ? 2 : 3;
      setStageIdx((prev) => (prev === nextStage ? prev : nextStage));
    };

    mm.add(
      {
        motion: "(prefers-reduced-motion: no-preference)",
        desktop: "(min-width: 901px)",
      },
      ({ conditions }) => {
        if (!conditions?.motion) {
          applyProgress(1);
          return;
        }
        const proxy = { p: 0 };
        applyProgress(0);

        const tween = gsap.to(proxy, {
          p: 1,
          ease: "none",
          onUpdate: () => applyProgress(proxy.p),
          scrollTrigger: {
            trigger: track,
            start: conditions.desktop ? "top 72px" : "top 78%",
            end: conditions.desktop ? "bottom bottom" : "bottom 42%",
            scrub: 0.35,
            invalidateOnRefresh: true,
          },
        });

        // Subtle entrance for header row
        gsap.from(track.querySelectorAll(".ab-arcHead > *"), {
          y: 22,
          opacity: 0,
          duration: 0.75,
          stagger: 0.1,
          ease: "power3.out",
          scrollTrigger: {
            trigger: track,
            start: "top 86%",
            once: true,
          },
        });

        return () => {
          tween.scrollTrigger?.kill();
          tween.kill();
        };
      },
    );

    return () => mm.revert();
  }, []);

  return (
    <section
      ref={trackRef}
      className="ab-arcSection"
      aria-label="Who we are — Architectural transformation"
    >
      <div className="ab-arcSticky">
        {/* Vertical rotated left rail */}
        <div className="ab-arcRail" aria-hidden="true">
          <span>Our story</span>
          <i />
        </div>

        {/* Top split editorial header */}
        <div className="ab-arcHead">
          <div className="ab-arcTitleWrap">
            <small>
              {brand} · {city}
            </small>
            <h2>Who we are</h2>
          </div>
          <div className="ab-arcCopyWrap">
            <p>
              We imagine residential architecture in {city} from the inside out—
              starting with sun paths, prevailing sea breezes, and shaded
              courtyards before shaping a single elevation. Follow the concept
              below from raw structural linework to finished coastal form.
            </p>
            <Link className="ab-arcBtn" to="/projects">
              Explore developments <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>

        {/* Sweeping golden horizon arc + central sketch-to-building reveal */}
        <div className="ab-arcStage">
          <svg
            className="ab-arcSvg"
            viewBox="0 0 1440 520"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="abGoldArc" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#c79b5b" stopOpacity="0.45" />
                <stop offset="50%" stopColor="#9f6d31" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#c79b5b" stopOpacity="0.55" />
              </linearGradient>
              <filter id="abBeadGlow" x="-120%" y="-120%" width="340%" height="340%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Ghost architectural arc guide */}
            <path
              ref={pathRef}
              d={ARC_PATH}
              fill="none"
              stroke="rgba(138, 92, 47, 0.16)"
              strokeWidth="1.4"
            />
            {/* Drawn golden scroll-scrubbed arc */}
            <path
              ref={drawRef}
              d={ARC_PATH}
              fill="none"
              stroke="url(#abGoldArc)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Glowing leading tracer bead */}
            <g ref={beadRef} className="ab-arcBead" opacity="0">
              <circle r="10" fill="rgba(199, 155, 91, 0.25)" filter="url(#abBeadGlow)" />
              <circle r="4.5" fill="#9e6d32" />
            </g>
          </svg>

          {/* Desktop curve-anchored milestone nodes */}
          <div className="ab-arcNodes" aria-hidden="true">
            {arcNodes.map((node, idx) => {
              const pt = pts[idx];
              return (
                <div
                  key={node.num}
                  ref={(el) => {
                    nodeRefs.current[idx] = el;
                  }}
                  className={"ab-arcNode ab-align-" + node.align}
                  style={{
                    left: `${(pt.x / 1440) * 100}%`,
                    top: `${(pt.y / 520) * 100}%`,
                  }}
                >
                  <div className="ab-arcNodeLabel">
                    <strong>{node.num}</strong>
                    <span>{node.title}</span>
                    <em>{node.detail}</em>
                  </div>
                  <i className="ab-arcDot" />
                </div>
              );
            })}
          </div>

          {/* Pixel-aligned architectural sketch -> finished render stack */}
          <div
            className="ab-arcBuilding"
            role="img"
            aria-label="Illustrative architectural massing study transforming from wireframe outline to finished residence"
          >
            <div className="ab-arcFloorShadow" aria-hidden="true" />
            {arcStages.map((s, idx) => (
              <img
                key={s.label}
                ref={(el) => {
                  layerRefs.current[idx] = el;
                }}
                src={s.img}
                alt=""
                loading="eager"
                decoding="sync"
                className={"ab-arcLayer ab-arcLayer-" + idx}
              />
            ))}
            <div ref={scanRef} className="ab-arcScanLine" aria-hidden="true" />
          </div>

          {/* Discreet live stage indicator */}
          <div className="ab-arcReadout" aria-live="polite">
            <span className="ab-arcStepNum">0{stageIdx + 1} / 04</span>
            <span className="ab-arcStepName">{arcStages[stageIdx].label}</span>
          </div>
        </div>

        {/* Mobile/tablet stacked milestone list */}
        <div className="ab-arcMobileList">
          {arcNodes.map((node) => (
            <div className="ab-arcMobileItem" key={node.num}>
              <strong>{node.num}</strong>
              <div>
                <span>{node.title}</span>
                <em>{node.detail}</em>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function DevelopmentCard({
  project,
  index,
}: {
  project: (typeof projects)[number];
  index: number;
}) {
  const cardRef = useRef<HTMLElement>(null);

  function handleMove(e: React.PointerEvent<HTMLElement>) {
    if (reduced() || e.pointerType !== "mouse") return;
    const el = cardRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    gsap.to(el, {
      rotateY: (px - 0.5) * 4.5,
      rotateX: (0.5 - py) * 3.8,
      transformPerspective: 1000,
      duration: 0.42,
      ease: "power2.out",
      overwrite: "auto",
    });
  }

  function handleLeave() {
    const el = cardRef.current;
    if (!el) return;
    gsap.to(el, {
      rotateX: 0,
      rotateY: 0,
      duration: 0.65,
      ease: "power3.out",
      overwrite: "auto",
    });
  }

  return (
    <article
      ref={cardRef}
      className="ab-devCard"
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
    >
      <div className="ab-devSpotlight" aria-hidden="true" />
      <Link to={"/projects/" + project.id} className="ab-devMedia">
        <AboutPhoto id={project.photo} sizes="(max-width:960px) 92vw, 44vw" />
        <span className="ab-devIndex">0{index + 1}</span>
        <span className="ab-devBadge">
          {city} · {project.status}
        </span>
      </Link>
      <div className="ab-devBody">
        <div className="ab-devType">{project.type}</div>
        <h3>{project.name}</h3>
        <p>{project.detail}</p>
        <div className="ab-devFeatures">{project.features}</div>
        <div className="ab-devActions">
          <Link className="btn ab-btnGold" to={"/projects/" + project.id}>
            Explore Project <ArrowUpRight size={17} />
          </Link>
          <Launch project={project.id} className="ab-devTour" />
        </div>
      </div>
    </article>
  );
}

export default function AboutPage() {
  const root = useRef<HTMLDivElement>(null);
  const heroVisualRef = useRef<HTMLDivElement>(null);
  const principleImgRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [prevIdx, setPrevIdx] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [cycleKey, setCycleKey] = useState(0);
  const prevActive = useRef(0);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);

  const selectPrinciple = (next: number) => {
    setActive((curr) => {
      if (curr === next) return curr;
      setPrevIdx(curr);
      return next;
    });
    setCycleKey((k) => k + 1);
  };

  // Subtle auto-cycle for Design Principles (disabled under reduced motion or when hovered/focused)
  useEffect(() => {
    if (paused || reduced()) return;
    const id = window.setInterval(() => {
      setActive((curr) => {
        const next = (curr + 1) % principles.length;
        setPrevIdx(curr);
        return next;
      });
      setCycleKey((k) => k + 1);
    }, AUTO_MS);
    return () => window.clearInterval(id);
  }, [paused, cycleKey]);

  // Smooth directional wipe + settle on persistently mounted eager images (zero blank flash)
  useLayoutEffect(() => {
    if (prevActive.current === active) return;
    const direction = active > prevActive.current ? 1 : -1;
    prevActive.current = active;
    if (reduced()) return;
    const slide = slideRefs.current[active];
    if (!slide) return;
    const img = slide.querySelector("img");
    gsap.killTweensOf(slide);
    if (img) gsap.killTweensOf(img);
    gsap.fromTo(
      slide,
      {
        clipPath:
          direction > 0 ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)",
      },
      {
        clipPath: "inset(0 0% 0 0%)",
        duration: 0.72,
        ease: "power3.inOut",
      },
    );
    if (img) {
      gsap.fromTo(
        img,
        { scale: 1.09 },
        { scale: 1, duration: 1.0, ease: "power3.out" },
      );
    }
  }, [active]);

  // Master GSAP choreography
  useLayoutEffect(() => {
    const container = root.current;
    if (!container) return;

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const q = gsap.utils.selector(container);

      // 1. Scroll progress bar at very top of page
      gsap.to(q(".ab-progressFill"), {
        scaleX: 1,
        ease: "none",
        scrollTrigger: {
          trigger: container,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.2,
        },
      });

      // 2. Hero entrance choreography
      const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });
      heroTl
        .from(q(".ab-heroGridLine"), {
          scaleX: 0,
          duration: 1.0,
          stagger: 0.09,
          ease: "power2.inOut",
        }, 0)
        .from(
          q(".ab-eyebrow"),
          { x: -16, opacity: 0, duration: 0.65 },
          0.1,
        )
        .from(
          q(".ab-heroTitle span"),
          {
            yPercent: 112,
            rotateZ: 1.1,
            duration: 0.85,
            stagger: 0.085,
            transformOrigin: "left bottom",
          },
          0.18,
        )
        .from(
          q(".ab-heroLead"),
          { y: 18, opacity: 0, duration: 0.68 },
          0.52,
        )
        .from(
          q(".ab-heroActions > *"),
          { y: 14, opacity: 0, duration: 0.56, stagger: 0.08 },
          0.66,
        )
        .fromTo(
          q(".ab-heroMainFrame"),
          { clipPath: "inset(100% 0% 0% 0%)" },
          { clipPath: "inset(0% 0% 0% 0%)", duration: 1.05, ease: "power4.inOut" },
          0.12,
        )
        .from(
          q(".ab-heroMainFrame img"),
          { scale: 1.16, duration: 1.55, ease: "power2.out" },
          0.12,
        )
        .fromTo(
          q(".ab-heroInset"),
          { y: 46, opacity: 0, scale: 0.94 },
          { y: 0, opacity: 1, scale: 1, duration: 0.9, ease: "power3.out" },
          0.5,
        )
        .from(
          q(".ab-bracket"),
          { scale: 0, opacity: 0, duration: 0.5, stagger: 0.06, ease: "back.out(1.7)" },
          0.65,
        )
        .from(
          q(".ab-scrollCue"),
          { opacity: 0, y: -8, duration: 0.5 },
          0.9,
        );

      // Continuous subtle Ken Burns drift on hero primary photo
      gsap.to(q(".ab-heroMainFrame img"), {
        scale: 1.06,
        duration: 14,
        ease: "sine.inOut",
        repeat: -1,
        yoyo: true,
        delay: 1.7,
      });

      // Hero scroll-out parallax
      gsap
        .timeline({
          scrollTrigger: {
            trigger: q(".ab-hero")[0],
            start: "top top",
            end: "bottom top",
            scrub: 0.35,
          },
        })
        .to(q(".ab-heroCopy"), { y: -44, opacity: 0.32, ease: "none" }, 0)
        .to(q(".ab-heroMainFrame"), { yPercent: 9, ease: "none" }, 0)
        .to(q(".ab-heroInset"), { yPercent: -24, rotate: -2, ease: "none" }, 0)
        .to(q(".ab-hero .engraving"), { yPercent: 18, xPercent: 4, ease: "none" }, 0);

      // 3. Word-by-word scrubbed manifesto reveal
      gsap.fromTo(
        q(".ab-word"),
        { opacity: 0.16, y: 6 },
        {
          opacity: 1,
          y: 0,
          stagger: 0.045,
          ease: "power2.out",
          scrollTrigger: {
            trigger: q(".ab-manifestoQuote")[0],
            start: "top 82%",
            end: "bottom 48%",
            scrub: 0.45,
          },
        },
      );


      // 4. Story split reveal + parallax plaque
      gsap.fromTo(
        q(".ab-storyFrame"),
        { clipPath: "inset(0 100% 0 0)" },
        {
          clipPath: "inset(0 0% 0 0)",
          duration: 1.0,
          ease: "power3.inOut",
          scrollTrigger: {
            trigger: q(".ab-story")[0],
            start: "top 78%",
            once: true,
          },
        },
      );
      gsap.fromTo(
        q(".ab-storyFrame img"),
        { scale: 1.14, yPercent: -5 },
        {
          scale: 1,
          yPercent: 5,
          ease: "none",
          scrollTrigger: {
            trigger: q(".ab-storyFrame")[0],
            start: "top bottom",
            end: "bottom top",
            scrub: 0.4,
          },
        },
      );
      gsap.fromTo(
        q(".ab-storyPlaque"),
        { y: 28 },
        {
          y: -18,
          ease: "none",
          scrollTrigger: {
            trigger: q(".ab-story")[0],
            start: "top bottom",
            end: "bottom top",
            scrub: 0.4,
          },
        },
      );
      gsap.from(q(".ab-storyText > *"), {
        y: 22,
        opacity: 0,
        duration: 0.72,
        stagger: 0.1,
        ease: "power3.out",
        scrollTrigger: {
          trigger: q(".ab-storyText")[0],
          start: "top 82%",
          once: true,
        },
      });
      gsap.from(q(".ab-pillar"), {
        y: 24,
        opacity: 0,
        duration: 0.7,
        stagger: 0.12,
        ease: "power3.out",
        scrollTrigger: {
          trigger: q(".ab-pillars")[0],
          start: "top 86%",
          once: true,
        },
      });

      // 5. Principles section entrance
      gsap.from(q(".ab-principlesHeader > *"), {
        y: 20,
        opacity: 0,
        duration: 0.7,
        stagger: 0.1,
        ease: "power3.out",
        scrollTrigger: {
          trigger: q(".ab-principles")[0],
          start: "top 82%",
          once: true,
        },
      });
      gsap.from(q(".ab-principleItem"), {
        x: -18,
        opacity: 0,
        duration: 0.65,
        stagger: 0.08,
        ease: "power3.out",
        scrollTrigger: {
          trigger: q(".ab-principlesList")[0],
          start: "top 84%",
          once: true,
        },
      });

      // 6. Developments cards staggered lift
      gsap.from(q(".ab-devHeader > *"), {
        y: 22,
        opacity: 0,
        duration: 0.72,
        stagger: 0.1,
        ease: "power3.out",
        scrollTrigger: {
          trigger: q(".ab-developments")[0],
          start: "top 82%",
          once: true,
        },
      });
      gsap.from(q(".ab-devCard"), {
        y: 44,
        opacity: 0,
        scale: 0.97,
        duration: 0.85,
        stagger: 0.16,
        ease: "power3.out",
        scrollTrigger: {
          trigger: q(".ab-devGrid")[0],
          start: "top 82%",
          once: true,
        },
      });

      // 7. Process architectural line draw + step stagger
      gsap.fromTo(
        q(".ab-processLineFill"),
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: "none",
          scrollTrigger: {
            trigger: q(".ab-processGrid")[0],
            start: "top 78%",
            end: "bottom 55%",
            scrub: 0.4,
          },
        },
      );
      gsap.from(q(".ab-step"), {
        y: 26,
        opacity: 0,
        duration: 0.72,
        stagger: 0.13,
        ease: "power3.out",
        scrollTrigger: {
          trigger: q(".ab-processGrid")[0],
          start: "top 82%",
          once: true,
        },
      });

      // 8. Living spaces counter-parallax diptych
      gsap.fromTo(
        q(".ab-lifeLeft"),
        { y: 26 },
        {
          y: -26,
          ease: "none",
          scrollTrigger: {
            trigger: q(".ab-life")[0],
            start: "top bottom",
            end: "bottom top",
            scrub: 0.4,
          },
        },
      );
      gsap.fromTo(
        q(".ab-lifeRight"),
        { y: -22 },
        {
          y: 28,
          ease: "none",
          scrollTrigger: {
            trigger: q(".ab-life")[0],
            start: "top bottom",
            end: "bottom top",
            scrub: 0.4,
          },
        },
      );
      gsap.from(q(".ab-life .ab-lifeMask"), {
        clipPath: "inset(12% 0 0 0)",
        opacity: 0.4,
        duration: 0.9,
        stagger: 0.16,
        ease: "power3.out",
        scrollTrigger: {
          trigger: q(".ab-life")[0],
          start: "top 82%",
          once: true,
        },
      });

      // 9. Closing CTA reveal
      gsap.from(q(".ab-ctaInner > *"), {
        y: 22,
        opacity: 0,
        duration: 0.72,
        stagger: 0.1,
        ease: "power3.out",
        scrollTrigger: {
          trigger: q(".ab-cta")[0],
          start: "top 84%",
          once: true,
        },
      });
    }, container);

    // Subtle pointer magnetic parallax inside hero showcase (desktop fine pointer)
    mm.add(
      "(min-width: 961px) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
      () => {
        const hero = container.querySelector<HTMLElement>(".ab-hero");
        const mainFrame = container.querySelector<HTMLElement>(".ab-heroMainFrame");
        const inset = container.querySelector<HTMLElement>(".ab-heroInset");
        if (!hero || !mainFrame || !inset) return;

        const onMove = (e: PointerEvent) => {
          const r = hero.getBoundingClientRect();
          const nx = (e.clientX - r.left) / r.width - 0.5;
          const ny = (e.clientY - r.top) / r.height - 0.5;
          gsap.to(mainFrame, {
            x: nx * -14,
            y: ny * -10,
            duration: 0.9,
            ease: "power3.out",
            overwrite: "auto",
          });
          gsap.to(inset, {
            x: nx * 22,
            y: ny * 18,
            duration: 0.85,
            ease: "power3.out",
            overwrite: "auto",
          });
        };
        const onLeave = () => {
          gsap.to([mainFrame, inset], {
            x: 0,
            y: 0,
            duration: 0.9,
            ease: "power3.out",
            overwrite: "auto",
          });
        };
        hero.addEventListener("pointermove", onMove);
        hero.addEventListener("pointerleave", onLeave);
        return () => {
          hero.removeEventListener("pointermove", onMove);
          hero.removeEventListener("pointerleave", onLeave);
        };
      },
    );

    return () => mm.revert();
  }, []);

  const currentPrinciple = principles[active];

  return (
    <div className="ab-page" ref={root}>
      {/* Live hairline scroll progress */}
      <div className="ab-progressTrack" aria-hidden="true">
        <div className="ab-progressFill" />
      </div>

      {/* 1. CINEMATIC HERO */}
      <section className="ab-hero" aria-label="About Avara Builders">
        <div className="ab-heroGrid" aria-hidden="true">
          <i className="ab-heroGridLine" />
          <i className="ab-heroGridLine" />
          <i className="ab-heroGridLine" />
        </div>
        <Skyline />

        <div className="ab-heroCopy">
          <div className="ab-eyebrow">
            <span /> About {brand} Builders · {city}
          </div>
          <h1 className="ab-heroTitle">
            <span>
              <em>Built for the</em>
            </span>
            <span>
              <em>light, breeze</em>
            </span>
            <span>
              <em>and rhythm of</em>
            </span>
            <span className="ab-accent">
              <em>coastal living.</em>
            </span>
          </h1>
          <p className="ab-heroLead">
            We design residential concepts around how a day actually unfolds by
            the Bay of Bengal—deep shade in the afternoon, quiet courtyards at
            arrival, and living rooms that open cleanly to the sky.
          </p>
          <div className="ab-heroActions">
            <Link className="btn ab-btnGold" to="/projects">
              Explore Developments <ArrowUpRight size={18} />
            </Link>
            <button
              type="button"
              className="ab-ghostLink"
              onClick={() =>
                root.current?.querySelector(".ab-manifesto")?.scrollIntoView({
                  behavior: reduced() ? "instant" : "smooth",
                })
              }
            >
              Our philosophy <ArrowDown size={16} />
            </button>
          </div>
        </div>

        <div className="ab-heroVisual" ref={heroVisualRef}>
          <div className="ab-heroMainFrame">
            <AboutPhoto
              id="meadows"
              priority
              sizes="(max-width:960px) 92vw, 42vw"
            />
            <span className="ab-frameTag">The Meadows · Landscaped Avenue</span>
          </div>
          <div className="ab-heroInset">
            <AboutPhoto id="facade" sizes="(max-width:960px) 44vw, 18vw" />
            <span>Bronze Fins &amp; Shade</span>
          </div>
          <i className="ab-bracket ab-b1" aria-hidden="true" />
          <i className="ab-bracket ab-b2" aria-hidden="true" />
          <i className="ab-bracket ab-b3" aria-hidden="true" />
          <i className="ab-bracket ab-b4" aria-hidden="true" />
        </div>

        <button
          type="button"
          className="ab-scrollCue"
          aria-label="Scroll to philosophy"
          onClick={() =>
            root.current?.querySelector(".ab-manifesto")?.scrollIntoView({
              behavior: reduced() ? "instant" : "smooth",
            })
          }
        >
          <span>Scroll</span>
          <i aria-hidden="true" />
        </button>
      </section>

      {/* 2. SCROLL-SCRUBBED HORIZON ARC & SKETCH-TO-FORM REVEAL */}
      <ArcStory />

      {/* 3. KINETIC MARQUEE + SCRUBBED WORD MANIFESTO */}
      <section className="ab-manifesto" aria-label="Design manifesto">
        <div className="ab-marquee" aria-hidden="true">
          <div className="ab-marqueeTrack">
            {[...marqueeItems, ...marqueeItems].map((item, i) => (
              <span key={i} className="ab-marqueeItem">
                {item}
                <i />
              </span>
            ))}
          </div>
        </div>

        <div className="ab-manifestoInner">
          <div className="ab-manLeft">
            <small>Design Philosophy · Visakhapatnam</small>
            <blockquote className="ab-manQuote">
              <p className="ab-manifestoQuote">
                {manifestoWords.map(({ word, tail, em }, idx) => (
                  <span key={idx} className="ab-word">
                    {em ? <em>{word}</em> : word}
                    {tail}{" "}
                  </span>
                ))}
              </p>
            </blockquote>
            <cite>Coastal climate response · Bay of Bengal, Andhra Pradesh</cite>
          </div>
          <ol className="ab-manList">
            {manifestoPoints.map(([n, t, d]) => (
              <li key={n}>
                <span>{n}</span>
                <div>
                  <h3>{t}</h3>
                  <p>{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 3. STORY SPLIT + ARCHITECTURAL PILLARS */}
      <section className="ab-story">
        <div className="ab-storyGrid">
          <div className="ab-storyMedia">
            <div className="ab-storyFrame">
              <AboutPhoto id="dining" sizes="(max-width:960px) 92vw, 46vw" />
            </div>
            <div className="ab-storyPlaque">
              <span>Concept Study</span>
              <strong>Filtered daylight, quiet rooms</strong>
            </div>
          </div>

          <div className="ab-storyText">
            <small>Our Story</small>
            <h2>Home begins on the walk in.</h2>
            <p>
              In {city}, shade can change the way you spend your entire day. We
              plan the walk home around covered paths and planted courtyards
              where neighbours pause naturally. Upstairs, deep balconies hold the
              afternoon sun off the living room and leave calm space for an
              evening seat outside.
            </p>
            <p>
              Across our high-rise vision at <strong>The Horizon</strong>, our
              residential plots at <strong>The Meadows</strong>, and our independent
              villas at <strong>IndoHouse</strong>, every decision begins with
              lived comfort—how light moves across a floor, how air travels
              through a room, and how shared greenery softens the boundary
              between city and home.
            </p>
            <div className="ab-storyLinks">
              <Link className="textlink" to="/legacy">
                Explore our legacy <ArrowUpRight size={17} />
              </Link>
              <Link className="textlink" to="/gallery">
                View concept gallery <ArrowUpRight size={17} />
              </Link>
            </div>
          </div>
        </div>

        <div className="ab-pillars">
          {pillars.map(({ icon: Icon, label, value, note }) => (
            <div className="ab-pillar" key={label}>
              <div className="ab-pillarTop">
                <Icon size={20} strokeWidth={1.6} />
                <span>{label}</span>
              </div>
              <h3>{value}</h3>
              <p>{note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. INTERACTIVE DESIGN PRINCIPLES */}
      <section
        className="ab-principles"
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        <div className="ab-principlesHeader">
          <small>Our Approach</small>
          <h2>Details that shape a day.</h2>
        </div>

        <div className="ab-principlesGrid">
          <div className="ab-principleVisual" ref={principleImgRef}>
            {principles.map((item, idx) => {
              const isActive = idx === active;
              const isPrev = idx === prevIdx;
              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    slideRefs.current[idx] = el;
                  }}
                  className={
                    "ab-principleSlide" +
                    (isActive ? " is-active" : isPrev ? " is-prev" : "")
                  }
                  aria-hidden={!isActive}
                >
                  <AboutPhoto
                    id={item.photo}
                    priority
                    sizes="(max-width:960px) 92vw, 48vw"
                  />
                </div>
              );
            })}
            <div className="ab-principleCaption" aria-live="polite">
              <span>{currentPrinciple.tag}</span>
              <strong>{currentPrinciple.note}</strong>
            </div>
          </div>

          <div className="ab-principlesList" role="tablist" aria-label="Design principles">
            {principles.map((item, i) => {
              const isOpen = i === active;
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className={"ab-principleItem" + (isOpen ? " is-active" : "")}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isOpen}
                    aria-expanded={isOpen}
                    aria-controls={"ab-panel-" + item.id}
                    onClick={() => selectPrinciple(i)}
                  >
                    <span className="ab-pTitle">
                      <Icon size={19} strokeWidth={1.6} />
                      <span>{item.title}</span>
                    </span>
                    <span className="ab-pIcon">
                      {isOpen ? <Minus size={18} /> : <Plus size={18} />}
                    </span>
                  </button>
                  <div
                    id={"ab-panel-" + item.id}
                    className="ab-pPanel"
                    aria-hidden={!isOpen}
                  >
                    <div>
                      <p>{item.description}</p>
                    </div>
                  </div>
                  <div className="ab-pTimer" aria-hidden="true">
                    {isOpen && !paused && (
                      <i
                        key={cycleKey}
                        style={{ animationDuration: `${AUTO_MS}ms` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. THREE PROJECTS, ONE ETHOS */}
      <section className="ab-developments">
        <Skyline />
        <div className="ab-devHeader">
          <div>
            <small>Our Concept Portfolio</small>
            <h2>
              Three projects,
              <br />
              <i>one coastal ethos.</i>
            </h2>
          </div>
          <p>
            High-rise panoramic terraces, residential plots, or independent
            villas—each concept explores a different way to experience light,
            shade, and neighbourly calm in {city}.
          </p>
        </div>

        <div className="ab-devGrid">
          {projects.map((p, idx) => (
            <DevelopmentCard key={p.id} project={p} index={idx} />
          ))}
        </div>
      </section>

      {/* 6. DESIGN PROCESS TIMELINE */}
      <section className="ab-process">
        <div className="ab-processHeader">
          <small>How We Plan</small>
          <h2>From climate study to front door.</h2>
        </div>

        <div className="ab-processGrid">
          <div className="ab-processLine" aria-hidden="true">
            <div className="ab-processLineFill" />
          </div>
          {processSteps.map((step) => (
            <article className="ab-step" key={step.num}>
              <div className="ab-stepNode">
                <span>{step.num}</span>
              </div>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 7. LIVING SPACES COUNTER-PARALLAX DIPTYCH */}
      <section className="ab-life">
        <div className="ab-lifeLeft">
          <small>Living Spaces</small>
          <h2>
            Between indoors
            <br />
            and out.
          </h2>
          <div className="ab-lifeMask">
            <AboutPhoto id="room" sizes="(max-width:960px) 92vw, 46vw" />
          </div>
        </div>
        <div className="ab-lifeRight">
          <div className="ab-lifeMask">
            <AboutPhoto id="terrace" sizes="(max-width:960px) 92vw, 40vw" />
          </div>
          <p>
            Open the sliding doors for breakfast on the terrace, filtered
            morning light across warm timber, or a quiet view of the hills from
            the living room.
          </p>
          <Link className="textlink" to="/properties">
            Browse residences <ArrowUpRight size={17} />
          </Link>
        </div>
      </section>

      {/* 8. CLOSING CALL TO ACTION */}
      <section className="ab-cta">
        <Skyline />
        <div className="ab-ctaInner">
          <small>Visit {brand} Builders</small>
          <h2>
            See how the spaces
            <br />
            <i>feel in person.</i>
          </h2>
          <p>
            Explore concept floor plans, walk through our interactive 3D tour
            of The Horizon, or prepare an enquiry with our team in {city}.
          </p>
          <div className="ab-ctaActions">
            <Link className="btn ab-btnGold" to="/contact">
              Contact Our Team <ArrowUpRight size={18} />
            </Link>
            <Link className="ab-ghostLink" to="/properties">
              Find a home <ArrowUpRight size={17} />
            </Link>
          </div>
          <span className="ab-disclaimer">
            Concept developments and illustrative architectural imagery · {city}
          </span>
        </div>
      </section>
    </div>
  );
}
