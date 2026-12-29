import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import elevationImg from "../tour/elevation.webp";
import coastalImg from "../tour/site.webp";
import "../styles/legacy.css";

gsap.registerPlugin(ScrollTrigger);

interface Chapter {
  scene: "origins" | "courtyard" | "facade" | "interiors" | "tomorrow";
  name: string;
  id: string;
  focus: string;
  alt: string;
  location: string;
  leadLines: string[];
  accent: string;
  text: string;
  credit: string;
  link?: string;
  action?: string;
}

const chapters: Chapter[] = [
  {
    scene: "origins",
    name: "Origins",
    id: "garden",
    focus: "63%",
    alt: "A garden path beneath the trees in a residential garden",
    location: "AG Builders · Visakhapatnam",
    leadLines: ["Every Legacy", "Begins"],
    accent: "With A Thought.",
    text: "Every meaningful place begins with a vision. AG Builders approaches every space with the belief that thoughtful decisions today shape the lives of tomorrow.",
    credit: "AG Builders · Concept view",
  },
  {
    scene: "courtyard",
    name: "The Meadows",
    id: "meadows",
    focus: "57%",
    alt: "A landscaped avenue at The Meadows",
    location: "The Meadows · Avenue",
    leadLines: ["Spaces That Bring"],
    accent: "People Together.",
    text: "Beyond individual homes, meaningful architecture creates shared spaces where everyday moments become lasting memories.",
    credit: "The Meadows · Avenue concept view",
    link: "/projects/plots",
    action: "Explore The Meadows",
  },
  {
    scene: "facade",
    name: "Façade",
    id: "facade",
    focus: "67%",
    alt: "Deep planted balconies with vertical fins in sunlight",
    location: "The Horizon · Architecture",
    leadLines: ["Architecture That"],
    accent: "Leaves An Impression.",
    text: "Distinctive proportions, thoughtful materials and carefully considered details shape architecture that feels relevant beyond changing trends.",
    credit: "The Horizon · Architecture concept view",
    link: "/projects/horizon",
    action: "Explore The Horizon",
  },
  {
    scene: "interiors",
    name: "Interiors",
    id: "room",
    focus: "70%",
    alt: "Timber-lined living room opening onto a terrace at dusk",
    location: "IndoHouse · Interiors",
    leadLines: ["Designed Around"],
    accent: "The Way We Live.",
    text: "Every interior should feel considered, comfortable and connected to its surroundings. The details matter because everyday life happens within these spaces.",
    credit: "IndoHouse · Interiors concept view",
    link: "/gallery",
    action: "View the gallery",
  },
  {
    scene: "tomorrow",
    name: "Tomorrow",
    id: "terrace",
    focus: "72%",
    alt: "A quiet chair facing the bay from a planted terrace at sunset",
    location: "AG Builders · Looking Ahead",
    leadLines: ["What We Build Today", "Becomes"],
    accent: "Tomorrow's Legacy.",
    text: "True value extends beyond the moment of completion. It lives in the spaces people enjoy, the communities they build and the memories they create.",
    credit: "The Horizon · Concept view",
    link: "/properties",
    action: "Find a home",
  },
];

const philosophyPillars = [
  {
    index: "01",
    title: "Thoughtful Architecture",
    text: "Design that balances proportions, functionality and timeless aesthetics—guided by daylight, shade and the rhythms of daily life.",
  },
  {
    index: "02",
    title: "Connected Living",
    text: "Spaces that encourage meaningful interactions and a sense of belonging, moving naturally from private thresholds into shared courtyards.",
  },
  {
    index: "03",
    title: "Respect For Nature",
    text: "Landscapes, greenery and natural elements integrated into the living experience so architecture grows alongside its surroundings.",
  },
];

interface ArchDetail {
  id: string;
  label: string;
  title: string;
  description: string;
  photo: string;
  focus: string;
  caption: string;
  alt: string;
}

const architecturalDetails: ArchDetail[] = [
  {
    id: "facade",
    label: "01",
    title: "Exterior Façade",
    description:
      "Calm horizontal bands, pale stone planes and rhythmic framing compose an elevation shaped to age with poise against the coastal skyline.",
    photo: "sky",
    focus: "50% 42%",
    caption: "The Horizon · Elevation study",
    alt: "Front elevation of The Horizon framed against the hills and Bay of Bengal",
  },
  {
    id: "balcony",
    label: "02",
    title: "Balcony Design",
    description:
      "Deep planted overhangs shelter interiors from afternoon glare while vertical bronze fins introduce privacy and quiet architectural rhythm.",
    photo: "facade",
    focus: "62% 48%",
    caption: "The Horizon · Planted terraces",
    alt: "Deep planted balconies shaded by vertical bronze fins and timber soffits",
  },
  {
    id: "materials",
    label: "03",
    title: "Material Combinations",
    description:
      "Terracotta screens, natural teak and honed travertine come together in honest tonal harmony—tactile surfaces that soften daylight into warmth.",
    photo: "dining",
    focus: "58% 52%",
    caption: "AG Builders · Material palette",
    alt: "Dining space combining warm timber, terracotta screen shadows and natural stone",
  },
  {
    id: "lighting",
    label: "04",
    title: "Natural Lighting",
    description:
      "Generous glazed openings welcome coastal daylight deep indoors, transforming quietly as dusk settles across the hills and bay.",
    photo: "room",
    focus: "54% 50%",
    caption: "IndoHouse · Dusk illumination",
    alt: "Timber-lined living room opening to twilight coastal views",
  },
  {
    id: "landscape",
    label: "05",
    title: "Landscaping",
    description:
      "Winding stone paths follow mature tree canopies, framing shaded arrivals and flowering garden pockets beneath the windows.",
    photo: "garden",
    focus: "56% 52%",
    caption: "AG Builders · Canopy pathway",
    alt: "Stone garden pathway curving beneath mature trees beside terracotta façades",
  },
  {
    id: "interiors",
    label: "06",
    title: "Interior Details",
    description:
      "Warm timber soffits, woven textures and seamless thresholds extend everyday living spaces effortlessly toward the sea breeze.",
    photo: "terrace",
    focus: "45% 56%",
    caption: "The Horizon · Living threshold",
    alt: "Shaded outdoor terrace with timber ceiling and coastal seating",
  },
];

const craftMaterials = [
  { name: "Travertine Stone", tone: "#d9ccb8" },
  { name: "Terracotta Screen", tone: "#b86b49" },
  { name: "Warm Teak", tone: "#7d4f2c" },
  { name: "Brushed Bronze", tone: "#5c4936" },
  { name: "Coastal Canopy", tone: "#385746" },
];

const image = (key: string) => "./" + key + ".webp";
const count = chapters.length;
const number = (n: number) => String(n + 1).padStart(2, "0");

export default function LegacyPage() {
  const page = useRef<HTMLDivElement>(null);
  const story = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const progress = useRef<HTMLSpanElement>(null);

  const [active, setActive] = useState(0);
  const index = useRef(0);
  const [detailIndex, setDetailIndex] = useState(0);

  const current = chapters[active];
  const currentDetail = architecturalDetails[detailIndex];

  // The timeline rail and scroll position share one coordinate system.
  // Direct clicks move smoothly along native scrolling without capturing the wheel.
  function go(i: number) {
    const root = story.current;
    const frame = panel.current;
    if (!root || !frame) return;
    if (getComputedStyle(frame).position !== "sticky") {
      root
        .querySelectorAll("article")
        [i]?.scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
      return;
    }
    const travel = root.offsetHeight - frame.offsetHeight;
    const distance = count > 1 ? i / (count - 1) : 0;
    const y =
      scrollY +
      root.getBoundingClientRect().top -
      (parseFloat(getComputedStyle(frame).top) || 72);
    window.scrollTo({
      top: Math.max(0, y + travel * distance),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  // Silky-smooth continuous GPU-composited scroll engine for the 5-stage hero story.
  // No competing CSS keyframes, no hard clip snaps, zero per-pixel React re-renders.
  useLayoutEffect(() => {
    const root = story.current;
    const frame = panel.current;
    if (!root || !frame) return;

    const scenes = Array.from(
      frame.querySelectorAll<HTMLElement>(".avHistoryScene"),
    );
    const images = scenes.map((s) => s.querySelector<HTMLElement>(".avHistoryMedia"));
    const copies = scenes.map((s) => s.querySelector<HTMLElement>(".avHistoryCopy"));
    const credits = scenes.map((s) => s.querySelector<HTMLElement>(".avHistoryCredit"));

    const smoothstep = (edge0: number, edge1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
      return t * t * (3 - 2 * t);
    };

    const clearInline = () => {
      scenes.forEach((scene, i) => {
        scene.style.removeProperty("opacity");
        scene.style.removeProperty("visibility");
        scene.style.removeProperty("z-index");
        scene.style.removeProperty("pointer-events");
        images[i]?.style.removeProperty("transform");
        copies[i]?.style.removeProperty("opacity");
        copies[i]?.style.removeProperty("transform");
        credits[i]?.style.removeProperty("opacity");
      });
      if (progress.current) progress.current.style.removeProperty("transform");
    };

    let raf = 0;
    let currentP = 0;
    let targetP = 0;
    let initialized = false;

    const readTarget = () => {
      const travel = root.offsetHeight - frame.offsetHeight;
      if (travel <= 0 || getComputedStyle(frame).position !== "sticky") {
        clearInline();
        return false;
      }
      const top = parseFloat(getComputedStyle(frame).top) || 72;
      targetP = Math.max(
        0,
        Math.min(1, (top - root.getBoundingClientRect().top) / travel),
      );
      if (!initialized) {
        currentP = targetP;
        initialized = true;
      }
      return true;
    };

    const render = (p: number) => {
      const u = p * (count - 1);
      const nearest = Math.round(u);

      if (nearest !== index.current) {
        index.current = nearest;
        setActive(nearest);
      }

      if (progress.current) {
        // Align the gold progress bar directly with the 5 timeline dots (0%, 20%, 40%, 60%, 80%).
        const railScale = p * ((count - 1) / count);
        progress.current.style.transform = `scaleX(${railScale.toFixed(4)})`;
      }

      scenes.forEach((scene, i) => {
        const d = u - i; // 0 when centered; negative before entering; positive after leaving
        const absD = Math.abs(d);

        // Layer ordering: incoming/active chapter crossfades smoothly over the outgoing base.
        if (absD >= 1.02) {
          scene.style.opacity = "0";
          scene.style.visibility = "hidden";
          scene.style.zIndex = "0";
          scene.style.pointerEvents = "none";
          return;
        }

        // Smooth crossfade opacity:
        // Outgoing chapter stays fully opaque beneath while incoming fades cleanly in from 0 -> 1.
        const isIncoming = d < 0; // approaching i from i - 1
        const sceneOpacity = isIncoming
          ? 1 - smoothstep(0.24, 0.76, absD)
          : absD <= 0.76
            ? 1
            : 1 - smoothstep(0.76, 1.0, absD);

        scene.style.visibility = "visible";
        scene.style.zIndex = String(i + 1);
        scene.style.opacity = sceneOpacity.toFixed(4);
        scene.style.pointerEvents = i === nearest ? "auto" : "none";

        // Subtle continuous camera parallax & calm zoom (pure GPU transform).
        const media = images[i];
        if (media) {
          const shiftY = Math.max(-1, Math.min(1, d)) * -22;
          const scale = 1.06 - (1 - Math.min(1, absD)) * 0.035;
          media.style.transform = `translate3d(0, ${shiftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        }

        // Silky typography dissolve & gentle vertical glide.
        const copy = copies[i];
        const copyOpacity = 1 - smoothstep(0.18, 0.44, absD);
        if (copy) {
          const copyShift = Math.max(-1, Math.min(1, d)) * -26;
          copy.style.opacity = copyOpacity.toFixed(4);
          copy.style.transform = `translate3d(0, ${copyShift.toFixed(2)}px, 0)`;
        }

        const credit = credits[i];
        if (credit) {
          credit.style.opacity = copyOpacity.toFixed(4);
        }
      });
    };

    const tick = () => {
      raf = 0;
      if (!readTarget()) return;
      const delta = targetP - currentP;
      if (Math.abs(delta) < 0.0004) {
        currentP = targetP;
        render(currentP);
        return;
      }
      // Responsive damping: silky smooth without sluggishness.
      currentP += delta * 0.22;
      render(currentP);
      raf = requestAnimationFrame(tick);
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const onResize = () => {
      initialized = false;
      schedule();
    };

    const observer = new ResizeObserver(onResize);
    observer.observe(root);
    observer.observe(frame);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize);
    tick();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(raf);
      clearInline();
    };
  }, []);

  // Scoped GSAP editorial choreography for sections below the scroll-driven story.
  useLayoutEffect(() => {
    const root = page.current;
    if (!root) return;

    const mm = gsap.matchMedia();
    mm.add(
      {
        motion: "(prefers-reduced-motion: no-preference)",
        desktop: "(min-width: 860px)",
      },
      (ctx) => {
        if (!ctx.conditions?.motion) return;
        const desktop = Boolean(ctx.conditions.desktop);
        const q = gsap.utils.selector(root);

        // Architectural clip-path plate reveals
        q("[data-reveal='plate']").forEach((el) => {
          gsap.from(el, {
            clipPath: "inset(8% 0% 0% 0%)",
            duration: 1.05,
            ease: "power3.out",
            scrollTrigger: {
              trigger: el,
              start: "top 88%",
              once: true,
            },
          });
          const media = el.querySelector("img");
          if (media && el.dataset.parallax !== "pan") {
            gsap.from(media, {
              scale: 1.07,
              duration: 1.25,
              ease: "power3.out",
              scrollTrigger: {
                trigger: el,
                start: "top 88%",
                once: true,
              },
            });
          }
        });

        // Subtle horizontal drafting rule draw
        q("[data-reveal='line']").forEach((el) => {
          gsap.from(el, {
            scaleX: 0,
            transformOrigin: "left center",
            duration: 0.9,
            ease: "power3.inOut",
            scrollTrigger: {
              trigger: el,
              start: "top 92%",
              once: true,
            },
          });
        });

        // Masked text / heading entrances
        q("[data-reveal='text']").forEach((el) => {
          gsap.from(el, {
            y: 26,
            opacity: 0,
            duration: 0.85,
            ease: "power3.out",
            scrollTrigger: {
              trigger: el,
              start: "top 90%",
              once: true,
            },
          });
        });

        // Staggered editorial groups
        q("[data-reveal='group']").forEach((group) => {
          const items = group.children;
          gsap.from(items, {
            y: 22,
            opacity: 0,
            duration: 0.78,
            stagger: 0.1,
            ease: "power3.out",
            scrollTrigger: {
              trigger: group,
              start: "top 88%",
              once: true,
            },
          });
        });

        // Controlled parallax for panoramic and supporting architectural plates
        if (desktop) {
          q("[data-parallax='pan']").forEach((wrap) => {
            const media = wrap.querySelector("img");
            if (!media) return;
            gsap.fromTo(
              media,
              { yPercent: -3, scale: 1.07 },
              {
                yPercent: 3,
                scale: 1.02,
                ease: "none",
                scrollTrigger: {
                  trigger: wrap,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.4,
                },
              },
            );
          });

          q("[data-parallax='float']").forEach((el) => {
            gsap.fromTo(
              el,
              { y: 24 },
              {
                y: -24,
                ease: "none",
                scrollTrigger: {
                  trigger: el,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.45,
                },
              },
            );
          });
        }
      },
      root,
    );

    return () => mm.revert();
  }, []);

  return (
    <div ref={page} className="avLegacy">
      {/* ============================================================
          CHAPTER I — HERO & 5-STAGE SCROLL-DRIVEN STORYTELLING
          ============================================================ */}
      <section
        ref={story}
        className="avHistory"
        aria-label="Our legacy chapters"
      >
        <div
          className="avHistoryFrame"
          ref={panel}
          data-active-scene={current.scene}
        >
          <div className="avHistoryScenes">
            {chapters.map((chapter, i) => {
              const Heading = i === 0 ? "h1" : "h2";
              return (
                <article
                  key={chapter.id}
                  className="avHistoryScene"
                  data-scene={chapter.scene}
                  data-current={i === active}
                >
                  <div className="avHistoryMedia">
                    <img
                      src={image(chapter.id)}
                      srcSet={
                        image(chapter.id + "-sm") +
                        " 800w, " +
                        image(chapter.id) +
                        " 1536w"
                      }
                      sizes="100vw"
                      alt={chapter.alt}
                      style={{ objectPosition: chapter.focus + " center" }}
                      fetchPriority={i === 0 ? "high" : "auto"}
                      decoding="async"
                    />
                  </div>

                  <div className="avHistoryCopy">
                    <div className="avHistoryLabel">
                      <span className="avHistoryNum">{number(i)}</span>
                      <span className="avHistoryRule" aria-hidden="true" />
                      <span>{chapter.location}</span>
                    </div>

                    <Heading>
                      {chapter.leadLines.map((line, lineIdx) => (
                        <span
                          className="avLineMask"
                          key={line}
                          style={
                            { "--line-index": lineIdx } as React.CSSProperties
                          }
                        >
                          <span className="avLineInner">{line}</span>
                        </span>
                      ))}
                      <span
                        className="avLineMask"
                        style={
                          {
                            "--line-index": chapter.leadLines.length,
                          } as React.CSSProperties
                        }
                      >
                        <i className="avLineInner">{chapter.accent}</i>
                      </span>
                    </Heading>

                    <p>{chapter.text}</p>

                    {chapter.link ? (
                      <Link className="avHistoryAction" to={chapter.link}>
                        {chapter.action}
                        <ArrowUpRight size={18} />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="avHistoryBegin"
                        onClick={() => go(1)}
                      >
                        <ArrowDown size={17} />
                        Scroll to explore
                      </button>
                    )}
                  </div>

                  <div className="avHistoryCredit">{chapter.credit}</div>
                </article>
              );
            })}
          </div>

          {/* Minimal chapter indicator in upper-right frame edge */}
          <div className="avHistoryCounter" aria-hidden="true">
            <span className="avCounterNow">{number(active)}</span>
            <span className="avCounterSep" />
            <span className="avCounterTotal">{number(count - 1)}</span>
          </div>

          {/* Clean full-width timeline bar (no arrow buttons) */}
          <div
            className="avHistoryBar"
            role="group"
            aria-label="Legacy chapters"
          >
            <div className="avHistoryRail">
              <span ref={progress} className="avHistoryProgress" />
              {chapters.map((chapter, i) => (
                <button
                  type="button"
                  key={chapter.id}
                  aria-current={active === i ? "step" : undefined}
                  aria-label={"Chapter " + (i + 1) + ", " + chapter.name}
                  onClick={() => go(i)}
                >
                  <span>{number(i)}</span>
                  <b>{chapter.name}</b>
                </button>
              ))}
            </div>
            <span className="avHistoryAnnounce" aria-live="polite">
              {current.name}, {active + 1} of {count}
            </span>
          </div>
        </div>
      </section>

      {/* ============================================================
          CHAPTER II — THE AG Builders PHILOSOPHY (Ivory Editorial Spread)
          ============================================================ */}
      <section
        className="avPhil"
        aria-labelledby="legacy-philosophy-heading"
      >
        <div className="avPhilHead" data-reveal="text">
          <div className="avEyebrow">
            <span>The AG Builders Philosophy</span>
          </div>
          <h2 id="legacy-philosophy-heading">
            Beyond Buildings. <i>A Way Of Thinking.</i>
          </h2>
          <p className="avPhilLead">
            Great places are shaped by more than architecture. They emerge from
            the relationship between people, nature, materials and the spaces we
            share.
          </p>
        </div>

        <div className="avPhilGrid">
          {/* Primary tall architectural portrait */}
          <figure className="avPhilHero">
            <div className="avPhilHeroFrame" data-reveal="plate">
              <img
                src={image("tower")}
                srcSet={
                  image("tower-sm") + " 820w, " + image("tower") + " 1254w"
                }
                sizes="(max-width: 900px) 100vw, 52vw"
                alt="Evening view of The Horizon framed by coastal palms overlooking Visakhapatnam"
                loading="lazy"
                decoding="async"
              />
            </div>
            <figcaption>
              <span>The Horizon</span>
              <span>Coastal dusk · Concept view</span>
            </figcaption>
          </figure>

          {/* Right editorial column: supporting visuals + numbered philosophy pillars */}
          <div className="avPhilSide">
            <div className="avPhilPair" data-parallax="float">
              <figure className="avPhilSupport">
                <div className="avPhilSupportFrame" data-reveal="plate">
                  <img
                    src={image("study-0")}
                    alt="Wireframe architectural study illustrating structural proportions"
                    loading="lazy"
                    decoding="async"
                    className="avStudyInk"
                  />
                </div>
                <figcaption>Structural proportion study</figcaption>
              </figure>
              <figure className="avPhilSupport">
                <div className="avPhilSupportFrame" data-reveal="plate">
                  <img
                    src={image("sky")}
                    srcSet={
                      image("sky-sm") + " 800w, " + image("sky") + " 1536w"
                    }
                    sizes="(max-width: 900px) 46vw, 24vw"
                    alt="The Horizon overlooking the coastline and hills"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <figcaption>Context &amp; horizon</figcaption>
              </figure>
            </div>

            <div className="avPhilPillars" data-reveal="group">
              {philosophyPillars.map((pillar) => (
                <article className="avPillar" key={pillar.index}>
                  <span className="avPillarLine" data-reveal="line" />
                  <div className="avPillarInner">
                    <span className="avPillarNum">{pillar.index}</span>
                    <div>
                      <h3>{pillar.title}</h3>
                      <p>{pillar.text}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          CHAPTER III — ARCHITECTURAL EXPERIENCE (Deep Navy Interactive Plate)
          ============================================================ */}
      <section
        className="avDetails"
        aria-labelledby="legacy-details-heading"
      >
        <div className="avDetailsHeader" data-reveal="text">
          <div className="avEyebrow avEyebrowLight">
            <span>Architectural Experience</span>
          </div>
          <div className="avDetailsIntro">
            <h2 id="legacy-details-heading">
              Architecture Is In <i>The Details.</i>
            </h2>
            <p>
              Select or hover any study to inspect how proportion, shadow,
              planting and material craft shape the experience of each home.
            </p>
          </div>
        </div>

        <div className="avDetailsStage">
          {/* Interactive index list */}
          <div
            className="avDetailsList"
            role="tablist"
            aria-label="Architectural details"
          >
            {architecturalDetails.map((item, i) => {
              const selected = i === detailIndex;
              return (
                <button
                  type="button"
                  key={item.id}
                  role="tab"
                  aria-selected={selected}
                  aria-controls={"detail-plate-" + item.id}
                  className={"avDetailRow" + (selected ? " is-active" : "")}
                  onMouseEnter={() => setDetailIndex(i)}
                  onFocus={() => setDetailIndex(i)}
                  onClick={() => setDetailIndex(i)}
                >
                  <span className="avDetailNum">{item.label}</span>
                  <span className="avDetailTitle">{item.title}</span>
                  <span className="avDetailArrow" aria-hidden="true">
                    <ArrowUpRight size={17} />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Crossfading high-resolution architectural plate */}
          <div className="avDetailsViewer">
            <div className="avPlateFrame">
              <span className="avRegCorner avRC1" aria-hidden="true" />
              <span className="avRegCorner avRC2" aria-hidden="true" />
              <span className="avRegCorner avRC3" aria-hidden="true" />
              <span className="avRegCorner avRC4" aria-hidden="true" />

              {architecturalDetails.map((item, i) => (
                <div
                  key={item.id}
                  id={"detail-plate-" + item.id}
                  role="tabpanel"
                  aria-hidden={i !== detailIndex}
                  className={
                    "avPlateSlide" + (i === detailIndex ? " is-visible" : "")
                  }
                >
                  <img
                    src={image(item.photo)}
                    srcSet={
                      image(item.photo + "-sm") +
                      " 800w, " +
                      image(item.photo) +
                      " 1536w"
                    }
                    sizes="(max-width: 960px) 100vw, 56vw"
                    alt={item.alt}
                    style={{ objectPosition: item.focus }}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
              ))}
            </div>

            <div className="avPlateMeta" aria-live="polite">
              <div key={currentDetail.id} className="avPlateMetaInner">
                <div className="avPlateCap">
                  <span>{currentDetail.label} / 06</span>
                  <span>{currentDetail.caption}</span>
                </div>
                <h3>{currentDetail.title}</h3>
                <p>{currentDetail.description}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          CHAPTER IV — NATURE & COMMUNITY (Linen Panoramic Story)
          ============================================================ */}
      <section className="avNature" aria-labelledby="legacy-nature-heading">
        <div className="avNatureTop" data-reveal="text">
          <div className="avEyebrow">
            <span>Nature &amp; Community</span>
          </div>
          <div className="avNatureLeadRow">
            <h2 id="legacy-nature-heading">
              Where Architecture <i>Meets Nature.</i>
            </h2>
            <p>
              Courtyards, sheltered walkways and layered planting are not
              afterthoughts placed beside a building—they define the climate,
              quietness and everyday rhythm of the community living within.
            </p>
          </div>
        </div>

        {/* Immersive wide panoramic landscape reveal */}
        <figure className="avNaturePanorama">
          <div className="avNaturePanWrap" data-reveal="plate" data-parallax="pan">
            <img
              src={elevationImg}
              alt="Residential towers set behind landscaped gardens and courtyard pool with hills and coastline beyond"
              loading="lazy"
              decoding="async"
            />
          </div>
          <figcaption>
            <span>Hills, canopy and coastline</span>
            <span>Architectural concept view</span>
          </figcaption>
        </figure>

        {/* Supporting asymmetric garden & shared-space diptych */}
        <div className="avNatureDiptych">
          <figure className="avNatureCard avNatureCardTall">
            <div className="avNatureImgBox" data-reveal="plate">
              <img
                src={image("garden")}
                srcSet={
                  image("garden-sm") + " 800w, " + image("garden") + " 1536w"
                }
                sizes="(max-width: 860px) 100vw, 48vw"
                alt="Curving stone pathway passing through lush flowering borders beneath mature trees"
                style={{ objectPosition: "48% 62%" }}
                loading="lazy"
                decoding="async"
              />
            </div>
            <figcaption data-reveal="text">
              <span className="avNatureIndex">I · Shade &amp; Arrival</span>
              <h3>Guided by the canopy</h3>
              <p>
                Walkways wind naturally around trees and flowering edges,
                turning the everyday return home into an unhurried transition
                from street to stillness.
              </p>
            </figcaption>
          </figure>

          <figure
            className="avNatureCard avNatureCardOffset"
            data-parallax="float"
          >
            <div className="avNatureImgBox" data-reveal="plate">
              <img
                src={image("walk")}
                srcSet={
                  image("walk-sm") + " 800w, " + image("walk") + " 1672w"
                }
                sizes="(max-width: 860px) 100vw, 40vw"
                alt="Shaded terracotta screen colonnade with bench looking out onto courtyard greenery"
                style={{ objectPosition: "28% 58%" }}
                loading="lazy"
                decoding="async"
              />
            </div>
            <figcaption data-reveal="text">
              <span className="avNatureIndex">II · Shared Ground</span>
              <h3>Places built for pause</h3>
              <p>
                A shaded bench beside a screened colonnade gives neighbours room
                to linger, read in filtered morning light and watch the garden
                change through the seasons.
              </p>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ============================================================
          CHAPTER V — CRAFTSMANSHIP (Warm Ivory Material & Texture Essay)
          ============================================================ */}
      <section className="avCraft" aria-labelledby="legacy-craft-heading">
        <div className="avCraftRuleTop" data-reveal="line" />

        <div className="avCraftHeader" data-reveal="text">
          <div className="avEyebrow">
            <span>Craftsmanship</span>
          </div>
          <div className="avCraftHeadRow">
            <h2 id="legacy-craft-heading">
              The Difference Is In <i>The Details.</i>
            </h2>
            <p>
              Quiet permanence comes from honest textures, disciplined joinery
              and the way natural light moves across stone, timber and carved
              terracotta through the day.
            </p>
          </div>
        </div>

        <div className="avCraftMosaic">
          {/* Anchor material plate */}
          <figure className="avCraftAnchor">
            <div className="avCraftImg" data-reveal="plate">
              <img
                src={image("dining")}
                srcSet={
                  image("dining-sm") +
                  " 800w, " +
                  image("dining") +
                  " 1536w"
                }
                sizes="(max-width: 900px) 100vw, 50vw"
                alt="Woven timber dining chairs and brass pendant lit by dappled daylight through a terracotta lattice screen"
                loading="lazy"
                decoding="async"
              />
            </div>
            <figcaption>
              <div>
                <span>Filtered Light &amp; Joinery</span>
                <p>
                  Hand-crafted screen geometry softens noon sun across solid
                  timber dining surfaces and pale travertine underfoot.
                </p>
              </div>
              <span className="avCraftTag">AG Builders</span>
            </figcaption>
          </figure>

          {/* Detail-cropped tactile study column */}
          <div className="avCraftStudies" data-reveal="group">
            <figure className="avCraftStudy">
              <div className="avCraftImg">
                <img
                  src={image("facade")}
                  srcSet={
                    image("facade-sm") + " 800w, " + image("facade") + " 1536w"
                  }
                  sizes="(max-width: 900px) 100vw, 40vw"
                  alt="Detail of warm timber ceiling soffit and vertical bronze façade fins"
                  className="avCropFacade"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <figcaption>
                <span>Timber &amp; Bronze</span>
                <p>
                  Slatted wood soffits paired with deep bronze fins catch low
                  late-afternoon light.
                </p>
              </figcaption>
            </figure>

            <div className="avCraftSubPair">
              <figure className="avCraftStudy">
                <div className="avCraftImg">
                  <img
                    src={image("walk")}
                    srcSet={
                      image("walk-sm") + " 800w, " + image("walk") + " 1672w"
                    }
                    sizes="(max-width: 900px) 48vw, 20vw"
                    alt="Close texture of perforated terracotta brick screen casting geometric shadows"
                    className="avCropTerracotta"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <figcaption>
                  <span>Perforated Terracotta</span>
                  <p>Airflow and shifting shadow patterns along the walkway.</p>
                </figcaption>
              </figure>

              <figure className="avCraftStudy">
                <div className="avCraftImg">
                  <img
                    src={image("room")}
                    srcSet={
                      image("room-sm") + " 800w, " + image("room") + " 1672w"
                    }
                    sizes="(max-width: 900px) 48vw, 20vw"
                    alt="Warm walnut wall panelling and recessed stone niche lit softly at dusk"
                    className="avCropWalnut"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <figcaption>
                  <span>Walnut &amp; Soft Brass</span>
                  <p>Quiet evening lighting nestled into timber and stone.</p>
                </figcaption>
              </figure>
            </div>
          </div>
        </div>

        {/* Understated architectural tone register */}
        <div className="avPalette" data-reveal="group" aria-label="Material palette">
          <div className="avPaletteLabel">Material Register</div>
          <div className="avPaletteSwatches">
            {craftMaterials.map((mat) => (
              <div className="avSwatch" key={mat.name}>
                <span
                  className="avSwatchChip"
                  style={{ background: mat.tone }}
                  aria-hidden="true"
                />
                <span>{mat.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================
          CHAPTER VI — LOOKING TOWARDS TOMORROW & CLOSING STATEMENT
          ============================================================ */}
      <section className="avClosing" aria-labelledby="legacy-closing-heading">
        <div className="avClosingMedia" data-parallax="pan">
          <img
            src={coastalImg}
            alt="Three coastal residential towers overlooking the Bay of Bengal at dusk"
            loading="lazy"
            decoding="async"
          />
        </div>
        <div className="avClosingScrim" aria-hidden="true" />

        <div className="avClosingContent" data-reveal="text">
          <div className="avEyebrow avEyebrowLight">
            <span>Looking Towards Tomorrow</span>
          </div>
          <h2 id="legacy-closing-heading">
            Building Places.
            <br />
            <i>Creating A Legacy.</i>
          </h2>
          <p>
            The true measure of architecture is not only how it looks today, but
            how meaningfully it becomes part of people&apos;s lives tomorrow.
          </p>

          <div className="avClosingActions">
            <Link className="avClosingBtn" to="/projects">
              Explore Our Projects
              <ArrowUpRight size={18} />
            </Link>
            <Link className="avClosingGhost" to="/gallery">
              View the gallery
              <ArrowUpRight size={17} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
