import { useLayoutEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  Maximize2,
  X,
} from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { pictures, city, projects } from "../data/inventory";
import "../styles/gallery.css";

const src = (key: string) => "./" + key + ".webp";
const notes: Record<string, string> = {
  facade: "Timber soffits catch the light above a line of planted balconies.",
  walk: "A terracotta screen casts a shifting pattern of light across the shaded benches.",
  room: "Warm timber and low lighting frame the last blue light over the water.",
  sky: "Stacked terraces open out towards the hills and the bay.",
  garden:
    "A paved path winds through flowering borders beneath the tree canopy.",
  terrace:
    "The living space continues outside, with a quiet place to sit above the coast.",
  tower: "An evening view of The Horizon, framed by palms.",
  "dining":
    "Filtered daylight falls across the dining table and woven chairs.",
};
// The Meadows plots join the building photos: its avenue, an aerial view and the master plan.
const plates = [
  ...pictures,
  ["meadows", "The Meadows tree-lined avenue", "Plots"],
  ["plots-aerial", "The Meadows aerial view", "Plots"],
  ["plots-plan", "The Meadows master plan", "Plots"],
];
const stages = [
  ["Architectural Vision", "study-0"],
  ["Design and Planning", "study-1"],
  ["Structural Form", "study-2"],
  ["Exterior Architecture", "study-3"],
  ["Landscaped Spaces", "garden"],
  ["Interior Craftsmanship", "dining"],
  ["Everyday Living", "terrace"],
];
const number = (n: number) => String(n + 1).padStart(2, "0");
type Open = (key: string, group?: string[][]) => void;
function Photograph({
  id,
  priority = false,
  eager = false,
  sizes = "100vw",
}: {
  id: string;
  priority?: boolean;
  eager?: boolean;
  sizes?: string;
}) {
  const study = id.startsWith("study-") || id.startsWith("plots-");
  return (
    <img
      src={src(id)}
      srcSet={
        study ? undefined : src(id + "-sm") + " 800w, " + src(id) + " 1600w"
      }
      sizes={sizes}
      alt={
        plates.find((row) => row[0] === id)?.[1] ||
        stages.find((row) => row[1] === id)?.[0]
      }
      loading={priority || eager ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
    />
  );
}
function GalleryHero({ open }: { open: Open }) {
  return (
    <section className="folio-hero">
      <button
        className="folio-cover"
        aria-label="Enlarge courtyard walk"
        onClick={() => open("walk")}
      >
        {["walk", "meadows", "plots-aerial"].map((id, i) => (
          <span key={id} className={"folio-slide s" + i}>
            <Photograph id={id} priority={i === 0} />
          </span>
        ))}
      </button>
      <div className="folio-intro">
        <span className="folio-label">
          AG Builders &nbsp; / &nbsp; Gallery
        </span>
        <h1>
          Spaces That
          <br />
          <i>Tell a Story</i>
        </h1>
        <p>
          Discover the architecture, craftsmanship and thoughtfully designed
          spaces behind the AG Builders experience.
        </p>
      </div>
      <div className="folio-base">
        <button
          onClick={() =>
            document.querySelector(".folio-story")?.scrollIntoView({
              behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "instant"
                : "smooth",
            })
          }
        >
          <ArrowDown /> Explore the gallery
        </button>
        <button onClick={() => open("walk")}>
          AG Builders <span>Courtyard walk</span>
          <Maximize2 size={17} />
        </button>
      </div>
    </section>
  );
}
function ArchitecturalStory({ open }: { open: Open }) {
  const touch = useRef<[number, number] | null>(null);
  const [active, set] = useState(0);
  const root = useRef<HTMLElement>(null);
  const scrollDriver = useRef<ScrollTrigger | null>(null);
  const activeStage = useRef(0);

  function selectStage(index: number) {
    const next = Math.max(0, Math.min(stages.length - 1, index));
    const trigger = scrollDriver.current;
    if (trigger) {
      // Scroll to the centre of the actual stage, so clicks and wheel input
      // always agree. The browser owns the scrolling; there is no scroll trap.
      window.scrollTo({
        top:
          trigger.start +
          (trigger.end - trigger.start) * ((next + 0.5) / stages.length),
        behavior: "smooth",
      });
    } else {
      activeStage.current = next;
      set(next);
    }
  }

  useLayoutEffect(() => {
    const section = root.current!;
    const slides = Array.from(
      section.querySelectorAll<HTMLElement>(".study-slide"),
    );
    const mm = gsap.matchMedia();
    mm.add(
      "(min-width: 900px) and (min-height: 680px) and (prefers-reduced-motion: no-preference)",
      () => {
        const playhead = { progress: 0 };
        section.dataset.scrollDriven = "true";
        // The first image stays fully opaque while the second dissolves over
        // it. Each slide has the section background so transparent models do
        // not ghost over one another or briefly reveal a white rectangle.
        function paint() {
          const phase = Math.max(
            0,
            Math.min(
              stages.length - 1,
              playhead.progress * stages.length - 0.5,
            ),
          );
          const lower = Math.floor(phase);
          const upper = Math.min(stages.length - 1, lower + 1);
          // Hold each settled view, then spend the middle of the interval
          // crossfading. Smoothstep matches the same path in both directions.
          const fraction = Math.max(
            0,
            Math.min(1, (phase - lower - 0.24) / 0.52),
          );
          const mix = fraction * fraction * (3 - 2 * fraction);
          const current = Math.round(phase);
          if (activeStage.current !== current) {
            activeStage.current = current;
            set(current);
          }
          slides.forEach((slide, i) => {
            slide.style.opacity = String(
              i === lower
                ? upper === lower || mix < 1
                  ? 1
                  : 0
                : i === upper
                  ? mix
                  : 0,
            );
          });
          section.style.setProperty(
            "--study-progress",
            String((phase + 1) / stages.length),
          );
        }
        const animation = gsap.to(playhead, {
          progress: 1,
          duration: 1,
          ease: "none",
          paused: true,
          onUpdate: paint,
        });
        const trigger = ScrollTrigger.create({
          trigger: section,
          start: "top 12%",
          end: "bottom 95%",
          animation,
          scrub: 0.3,
          onRefresh: paint,
        });
        scrollDriver.current = trigger;
        paint();
        return () => {
          scrollDriver.current = null;
          trigger.kill();
          animation.kill();
          delete section.dataset.scrollDriven;
          section.style.removeProperty("--study-progress");
          slides.forEach((slide) => slide.style.removeProperty("opacity"));
        };
      },
    );
    return () => mm.revert();
  }, []);

  const [title, key] = stages[active];
  return (
    <section
      className="folio-story"
      ref={root}
      style={
        {
          "--study-selected": (active + 1) / stages.length,
        } as React.CSSProperties
      }
    >
      <div className="folio-study">
        <div>
          <span className="folio-label">Design studies</span>
          <h2>
            From Vision to <i>Living Spaces</i>
          </h2>
          <div className="folio-steps">
            {stages.map(([name], i) => (
              <button
                key={name}
                aria-pressed={active === i}
                onClick={() => selectStage(i)}
              >
                <span>{number(i)}</span>
                {name}
              </button>
            ))}
          </div>
        </div>
        <div className="folio-drawing">
          <button
            onClick={() =>
              open(
                key,
                stages.map(([name, id]) => [id, name]),
              )
            }
            aria-label={"Enlarge " + title}
            onTouchStart={({ touches }) => {
              touch.current =
                touches.length === 1
                  ? [touches[0].clientX, touches[0].clientY]
                  : null;
            }}
            onTouchEnd={({ changedTouches }) => {
              if (!touch.current) return;
              const dx = changedTouches[0].clientX - touch.current[0];
              const dy = changedTouches[0].clientY - touch.current[1];
              touch.current = null;
              if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.6)) {
                selectStage(activeStage.current - Math.sign(dx));
              }
            }}
          >
            {stages.map(([, id], i) => (
              <span key={id} className="study-slide" aria-hidden={i !== active}>
                <Photograph
                  id={id}
                  eager
                  sizes="(min-width: 900px) 46vw, 88vw"
                />
              </span>
            ))}
          </button>
          <div aria-live="polite">
            {number(active)} / 07 &nbsp; — &nbsp; {title}
            <Maximize2 size={15} />
          </div>
          <div className="study-track" aria-hidden="true">
            <i />
          </div>
        </div>
      </div>
    </section>
  );
}
function Plate({
  id,
  open,
  group,
}: {
  id: string;
  open: Open;
  group?: string[][];
}) {
  const [key, title] = plates.find((row) => row[0] === id)!;
  return (
    <button className="folio-plate" onClick={() => open(key, group)}>
      <span className="folio-image" data-image={id}>
        <Photograph id={key} />
        <span>
          Explore <ArrowUpRight size={16} />
        </span>
      </span>
      <span className="folio-caption">
        {title}
        <ArrowUpRight size={18} />
      </span>
    </button>
  );
}
function Collection({ open }: { open: Open }) {
  const [category, set] = useState("All");
  const categories = ["Architecture", "Gardens", "Interiors", "Plots"];
  const visible = category === "All" ? categories : [category];
  const collection = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    ScrollTrigger.refresh();
  }, [category]);

  return (
    <section className="folio-collection" ref={collection}>
      <div className="folio-head">
        <h2>Selected views</h2>
        <div className="tabs" role="group" aria-label="Filter gallery">
          {["All", ...categories].map((c) => (
            <button
              key={c}
              aria-pressed={category === c}
              onClick={() => set(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <div
        className={"folio-sheets" + (category === "All" ? " is-stacked" : "")}
        key={category}
      >
        {visible.map((kind) => {
          const group = plates.filter((row) => row[2] === kind);
          return (
            <article
              className={"folio-sheet sheet-" + kind.toLowerCase()}
              key={kind}
              aria-label={kind}
            >
              <div className="sheet-heading">
                <h3>{kind}</h3>
                <span>Concept imagery</span>
              </div>
              <div className="folio-grid" aria-label={kind + " views"}>
                {group.map(([id]) => (
                  <Plate
                    key={id}
                    id={id}
                    open={open}
                    group={visible.flatMap((c) =>
                      plates.filter((row) => row[2] === c),
                    )}
                  />
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
function ProjectShowcase({ open }: { open: Open }) {
  const project = projects.find((p) => p.id === "horizon")!;
  return (
    <section className="folio-project">
      <button
        className="folio-feature"
        onClick={() => open("tower")}
        aria-label="Enlarge The Horizon"
      >
        <Photograph id="tower" />
        <Maximize2 size={20} />
      </button>
      <div>
        <span className="folio-label">
          {project.name} &nbsp; / &nbsp; {city}
        </span>
        <h2>
          Discover <i>The Horizon</i>
        </h2>
        <p>Explore the residences, floor plans and coastal views.</p>
        <Link to={"/projects/" + project.id}>
          Explore Project <ArrowUpRight size={18} />
        </Link>
      </div>
    </section>
  );
}
type Selection = { group: string[][]; index: number };
function Lightbox({
  selection,
  close,
}: {
  selection: Selection;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    start = useRef([0, 0]);
  const { group } = selection;
  const [index, set] = useState(selection.index);
  const [id, title] = group[index];
  const step = (d: number) => set((i) => (i + d + group.length) % group.length);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    // Chromium may suppress the click following a fast horizontal swipe.
    // Dispatch a stationary tap once, leaving mouse and keyboard clicks native.
    function tap(e: TouchEvent) {
      const button =
        e.target instanceof Element ? e.target.closest("button") : null;
      if (!button || !e.cancelable || e.touches.length) return;
      const t = e.changedTouches[0];
      if (
        Math.hypot(t.clientX - start.current[0], t.clientY - start.current[1]) >
        10
      )
        return;
      e.preventDefault();
      button.click();
    }
    el.addEventListener("touchend", tap, { passive: false });
    return () => {
      el.removeEventListener("touchend", tap);
      el.close();
    };
  }, []);
  return (
    <dialog
      className="folio-viewer"
      ref={dialog}
      aria-label="Gallery viewer"
      onClose={close}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") step(1);
        if (e.key === "ArrowLeft") step(-1);
      }}
      onTouchStart={(e) => {
        const t = e.touches[0];
        start.current = [t.clientX, t.clientY];
      }}
      onTouchEnd={(e) => {
        const t = e.changedTouches[0],
          dx = t.clientX - start.current[0];
        if (
          Math.abs(dx) > 50 &&
          Math.abs(dx) > Math.abs(t.clientY - start.current[1])
        )
          step(dx < 0 ? 1 : -1);
      }}
    >
      <div>
        <span>
          {number(index)} &nbsp; / &nbsp; {number(group.length - 1)}
        </span>
        <button
          aria-label="Close gallery"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
      </div>
      <img key={id} src={src(id)} alt={title} />
      <div>
        <div aria-live="polite">
          <h3>{title}</h3>
          <p>
            {notes[id] || "Architectural study · Illustrative design sequence"}
          </p>
        </div>
        <button aria-label="Previous image" onClick={() => step(-1)}>
          <ArrowLeft />
        </button>
        <button aria-label="Next image" onClick={() => step(1)}>
          <ArrowRight />
        </button>
      </div>
    </dialog>
  );
}
export default function GalleryPage() {
  const root = useRef<HTMLDivElement>(null);
  const [selection, set] = useState<Selection | null>(null);
  const open: Open = (key, group = plates) =>
    set({ group, index: group.findIndex((row) => row[0] === key) });
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(
      {
        motion: "(prefers-reduced-motion: no-preference)",
        desktop: "(min-width: 800px)",
      },
      (ctx) => {
        if (!ctx.conditions?.motion) return;
        const scope = gsap.utils.selector(root);
        gsap.from(scope(".folio-intro > *"), {
          y: 26,
          opacity: 0,
          stagger: 0.12,
          duration: 0.96,
          ease: "power3.out",
        });
        if (ctx.conditions.desktop)
          gsap.to(scope(".folio-cover img"), {
            yPercent: 8,
            ease: "none",
            scrollTrigger: {
              trigger: scope(".folio-hero")[0],
              start: "top top",
              end: "bottom top",
              scrub: 0.32,
            },
          });
        for (const el of scope("h2,.folio-feature")) {
          const mask = el.tagName !== "H2" && ctx.conditions.desktop;
          gsap.from(el, {
            ...(mask
              ? { clipPath: "inset(0 0 16% 0)" }
              : { y: 16, opacity: 0.35 }),
            ease: "power3.out",
            duration: 0.86,
            scrollTrigger: { trigger: el, start: "top 94%", once: true },
          });
        }
      },
      root,
    );
    return () => mm.revert();
  }, []);
  return (
    <div className="folio" ref={root}>
      <GalleryHero open={open} />
      <ArchitecturalStory open={open} />
      <Collection open={open} />
      <ProjectShowcase open={open} />
      <section className="folio-close">
        <h2>
          Discover Your <i>Next Chapter</i>
        </h2>

        <Link to="/contact">
          Contact Our Team <ArrowUpRight size={18} />
        </Link>
      </section>
      {selection && <Lightbox selection={selection} close={() => set(null)} />}
    </div>
  );
}
