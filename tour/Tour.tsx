import Elevation from "./Elevation";
import site from "./site.webp";
import React, {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  Suspense,
  lazy,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  X,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Check,
  Columns2,
  Compass,
  MapPin,
  Rotate3d,
  Footprints,
  Layers,
  Building2,
  Box,
  Sun,
  Share2,
  Play,
  Pause,
} from "lucide-react";
import { apartment, towers, levels, units, base, type Flat } from "./data";
import { getPlan } from "./floorPlans";
import { HoverTip, FlatDetails, RoomDetails } from "./HoverTip";
import { getPanoramaConfig } from "./panoramaConfig";
import {
  city,
  projects,
  homes,
  propertyPictures as pictures,
} from "../inventory";
import "./tour.css";
import "./journey.css";

const Visit = lazy(() => import("./Visit"));
const Plans = lazy(() => import("./Plans"));
const PanoramaTour = lazy(() => import("./PanoramaTour"));
const paths = ["Towers", "Floors", "Homes", "Plan"];
const moduleTitle = projects.find((p) => p.id === "horizon")!.name;
function resolve(path: string) {
  const [, , project, block, level, unit] = path.split("/");
  const photoKind: "" | "horizon" | "indohouse" =
    project === "indohouse"
      ? "indohouse"
      : project === "horizon" && block === "photos"
        ? "horizon"
        : "";
  const tower = !photoKind ? towers.find((t) => t.id === block) : undefined;
  const floor = tower && levels.includes(+level) ? +level : 0;
  const flat =
    tower && floor && units.includes(+unit)
      ? apartment(tower.id, floor, +unit)
      : null;
  return { photoKind, tower, floor, flat };
}
function enquiry(f: Flat) {
  return (
    "/contact?" +
    new URLSearchParams({
      property: f.home.slug,
      action: "Schedule a Visit",
      unit: f.summary + " · " + f.beds + " BHK (concept)",
    })
  );
}
function TourDialog({
  onExit,
  title,
  children,
}: {
  onExit: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const node = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = node.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="av-dialog"
      aria-label={title}
      ref={node}
      onCancel={onExit}
      onClick={(e) => {
        if (e.target === node.current) onExit();
      }}
    >
      <div>
        <div className="av-line">
          <h2>{title}</h2>
          <button aria-label="Close dialog" onClick={onExit}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function PhotographTour({
  kind,
  exit,
}: {
  kind: "horizon" | "indohouse";
  exit: () => void;
}) {
  const home = homes.find((h) => h.project === kind)!;
  const frames = home.photos.map((id) => pictures.find(([key]) => key === id)!);
  const [i, set] = useState(0),
    [play, toggle] = useState(false);
  useEffect(() => {
    set(0);
    toggle(false);
  }, [kind]);
  useEffect(() => {
    if (play) {
      const t = setInterval(() => set((x) => (x + 1) % frames.length), 4500);
      return () => clearInterval(t);
    }
  }, [play, frames.length]);
  const start = useRef(0);
  const count = frames.length;
  return (
    <div
      className="av-photos"
      onTouchStart={(e) => (start.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const d = e.changedTouches[0].clientX - start.current;
        if (Math.abs(d) > 48) set((i + (d < 0 ? 1 : count - 1)) % count);
      }}
    >
      <img
        key={kind + i}
        src={"./" + frames[i][0] + ".webp"}
        alt={frames[i][1]}
      />
      <button onClick={exit} className="av-photoExit">
        <X size={20} /> Close
      </button>
      <div className="av-caption">
        <div>
          <span className="av-label">
            {home.parent?.name} · Concept photo tour
          </span>
          <h1>{frames[i][1]}</h1>
          <Link
            to={"/contact?property=" + home.slug + "&action=Schedule+a+Visit"}
          >
            Schedule a visit <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="av-row">
          <button
            aria-label="Previous scene"
            onClick={() => set((i + count - 1) % count)}
          >
            <ArrowLeft />
          </button>
          {i + 1} / {count}
          <button aria-label="Next scene" onClick={() => set((i + 1) % count)}>
            <ArrowRight />
          </button>
          <button
            aria-label={play ? "Pause tour" : "Play tour"}
            onClick={() => toggle(!play)}
          >
            {play ? <Pause /> : <Play />}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Tour() {
  const loc = useLocation(),
    navigate = useNavigate();
  const { photoKind, tower, floor, flat } = resolve(loc.pathname);
  const [visiting, setVisiting] = useState(false);
  const [panoOpen, setPanoOpen] = useState(false);
  const panoConfig = flat ? getPanoramaConfig(flat.beds) : null;
  const stage = flat ? 3 : floor ? 2 : tower ? 1 : 0;
  const [hover, setHover] = useState(0),
    [selectedRoom, setSelectedRoom] = useState(""),
    [hoverRoom, setHoverRoom] = useState(""),
    [dialog, setDialog] = useState(""),
    [copied, copy] = useState(false);
  useEffect(() => setSelectedRoom(""), [flat?.path]);
  const [saved, save] = useState<Flat[]>(() => {
    try {
      return (
        JSON.parse(
          sessionStorage.getItem("avara-comparison") || "[]",
        ) as string[]
      )
        .slice(0, 3)
        .map((s) => resolve(s).flat)
        .filter((f): f is Flat => !!f);
    } catch {
      return [];
    }
  });
  const from = loc.state?.origin as string | undefined;
  const overview = useRef<HTMLDivElement>(null);
  const [margin, setMargin] = useState(0);
  // Reframe the coast on wide screens without stretching the tower geometry.
  useLayoutEffect(() => {
    const box = overview.current;
    if (!box || !box.parentElement) return;
    const parent = box.parentElement;
    const size = () =>
      setMargin(
        Math.max(
          0,
          Math.ceil(
            (parent.clientWidth /
              Math.max(1, box.getBoundingClientRect().width) -
              1) *
              887,
          ),
        ),
      );
    const observer = new ResizeObserver(size);
    observer.observe(parent);
    observer.observe(box);
    size();
    return () => observer.disconnect();
  }, [tower, photoKind]);
  const focusHome = useRef<
    | null
    | ((i: number) => { x: number; y: number; turn: number; scale: number })
  >(null);
  const stageView = useRef<HTMLDivElement>(null);
  const [trip, setTrip] = useState<{
    path: string;
    level: number;
    unit: number;
  } | null>(null);
  // The same floor geometry serves every level. Warm it while the visitor
  // studies the elevation and retain the canvas through the route change.
  const [warm, setWarm] = useState(false);
  const arrival = useRef<null | ((t: number) => void)>(null);
  const floorReady = useRef(false);
  useEffect(() => {
    if (!tower || floor || visiting) {
      setWarm(false);
      return;
    }
    const id = setTimeout(() => setWarm(true), 320);
    return () => clearTimeout(id);
  }, [tower, floor, visiting]);
  const travelling = !!trip;
  const animations = useRef<Animation[]>([]);
  const [ready, setReady] = useState("");
  function clearMotion() {
    animations.current.forEach((a) => a.cancel());
    animations.current = [];
  }
  function cancelTravel() {
    clearMotion();
    setTrip(null);
    setReady("");
  }
  function exit() {
    cancelTravel();
    const origin = from && /^\/(?!\/)/.test(from) ? from : "/properties";
    if (from && (loc.state?.depth || 0) + 1 < window.history.length) {
      navigate(-((loc.state?.depth || 0) + 1));
      return;
    }
    navigate(origin, {
      replace: true,
      state: { listing: loc.state?.previous, restore: true },
    });
  }
  function go(path: string) {
    if (trip && trip.path !== path) cancelTravel();
    setDialog("");
    setHover(0);
    navigate(path, {
      state: { ...loc.state, depth: (loc.state?.depth || 0) + 1 },
    });
  }
  const trail = [
    base,
    base + "/" + tower?.id,
    base + "/" + tower?.id + "/" + floor,
    flat?.path || "",
  ];
  const back = () => (stage ? go(trail[stage - 1]) : exit());
  function approach(path: string, level: number, unit = 0) {
    if (trip) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return go(path);
    const viewport = document.querySelector(".av-tour");
    if (viewport && viewport.scrollTop > 0)
      viewport.scrollTo({ top: 0, behavior: "smooth" });
    setReady(!unit && floorReady.current ? path : "");
    setHover(0);
    setTrip({ path, level, unit });
  }
  // Keep the destination mounted after the URL changes. Wait for its first
  // rendered frame, then run the entire move on compositor layers.
  useLayoutEffect(() => {
    if (!trip || ready !== trip.path) return;
    const el = stageView.current!;
    const next = el.querySelector<HTMLElement>(".av-incoming")!;
    const model = next.querySelector<HTMLElement>(".av-model")!;
    const from = el.querySelector<HTMLElement>(
      trip.unit ? ".av-present .av-model" : ".av-facade",
    )!;
    const band = el
      .querySelector('[data-level="' + trip.level + '"]')
      ?.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const aim = trip.unit ? focusHome.current?.(trip.unit) : null;
    const x = aim?.x ?? 0,
      y =
        aim?.y ??
        (band ? band.top + band.height / 2 - box.top - box.height / 2 : 0);
    const scale = aim?.scale ?? 5.2;
    const turn = aim?.turn ?? 0;
    if (!trip.unit && band) {
      // Keep the selected storey on a direct path to centre. Scale the tower
      // exponentially for steady perceived speed near the glazing.
      const duration = 4900;
      const dx = band.left + band.width * 0.705 - box.left - box.width / 2;
      const startY = band.top + band.height / 2 - box.top - box.height / 2;
      const magnification = Math.min(21, (box.height / band.height) * 0.93);
      const frames = Array.from({ length: 65 }, (_, i) => {
        const u = i / 64;
        const center = Math.min(1, u / 0.8);
        const c = center * center * (3 - 2 * center);
        const k = Math.pow(magnification, u * u * (2 - u));
        return {
          offset: u,
          transform:
            "translate3d(" +
            -dx * (k - 1 + c) +
            "px," +
            -startY * (k - 1 + c) +
            "px,0) scale(" +
            k +
            ")",
        };
      });
      const fly = from.animate(frames, {
        duration: duration * 0.545,
        fill: "both",
      });
      const reveal = next.animate(
        [
          { opacity: 0 },
          { opacity: 0, offset: 0.419 },
          { opacity: 1, offset: 0.544 },
          { opacity: 1, offset: 0.56 },
          { opacity: 1 },
        ],
        { duration, fill: "both" },
      );
      animations.current.push(fly, reveal);
      const render = arrival.current;
      if (!render) {
        animations.current.push(
          model.animate(
            [
              { transform: "scale(3.7) translate(-18%,-24%)" },
              { transform: "scale(2.5) translate(-18%,-24%)", offset: 0.58 },
              { transform: "none" },
            ],
            { duration, easing: "ease-in-out", fill: "both" },
          ),
        );
      }
      let id = 0,
        last = -1;
      function update() {
        const progress = Number(reveal.currentTime) / duration;
        if (progress > 0.32 && progress < 1 && progress !== last) {
          render?.(progress);
          last = progress;
        }
        if (progress < 1) id = requestAnimationFrame(update);
      }
      id = requestAnimationFrame(update);
      reveal.onfinish = () => {
        cancelAnimationFrame(id);
        render?.(1);
        go(trip.path);
      };
      return () => {
        reveal.onfinish = null;
        cancelAnimationFrame(id);
        clearMotion();
      };
    }
    const duration = 980;
    let frame = requestAnimationFrame(() => {
      const run = (node: Element, keys: Keyframe[]) => {
        const a = node.animate(keys, {
          duration,
          easing: "cubic-bezier(.32,0,.18,1)",
          fill: "both",
        });
        animations.current.push(a);
        return a;
      };
      // Match the outgoing crop and incoming model until their edges coincide.
      const pose = (p: number) =>
        "rotate(" +
        turn * p +
        "rad) scale(" +
        (1 + (scale - 1) * p) +
        ") translate(" +
        -x * p +
        "px," +
        -y * p +
        "px)";
      const end = run(from, [{ transform: pose(0) }, { transform: pose(1) }]);
      run(next, [
        { opacity: 0 },
        { opacity: 0, offset: trip.unit ? 0.69 : 0.42 },
        { opacity: 1, offset: 0.97 },
        { opacity: 1 },
      ]);
      if (trip.unit) {
        const align = (p: number) =>
          "rotate(" +
          turn * (p - 1) +
          "rad) scale(" +
          (1 + (scale - 1) * p) / scale +
          ") translate(" +
          x * (1 - p) * scale +
          "px," +
          y * (1 - p) * scale +
          "px)";
        run(model, [{ transform: align(0) }, { transform: align(1) }]);
      } else
        run(model, [
          { transform: "perspective(1300px) rotateX(50deg) scale(.54)" },
          { transform: "perspective(1300px) rotateX(0deg) scale(1)" },
        ]);
      end.onfinish = () => go(trip.path);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearMotion();
    };
  }, [trip, ready]);
  const changeFloor = (n: number) =>
    !floor ? approach(trail[1] + "/" + n, n) : go(trail[1] + "/" + n);
  const pick = (i: number) =>
    !flat ? approach(trail[2] + "/" + i, floor, i) : go(trail[2] + "/" + i);
  const featured = flat && saved.some((s) => s.code === flat.code);
  function toggle(f: Flat) {
    const list = saved.some((s) => s.code === f.code)
      ? saved.filter((s) => s.code !== f.code)
      : [...saved, f];
    if (list.length > 3) {
      setDialog("compare");
      return;
    }
    save(list);
    try {
      sessionStorage.setItem(
        "avara-comparison",
        JSON.stringify(list.map((s) => s.path)),
      );
    } catch {}
  }
  useLayoutEffect(() => {
    setVisiting(false);
    cancelTravel();
    document.title =
      (photoKind
        ? projects.find((p) => p.id === photoKind)?.name
        : moduleTitle) +
      " · " +
      (photoKind ? "Photo tour" : "Virtual tour") +
      " | Avara Builders";
    document.querySelector(".av-tour")?.scrollTo(0, 0);
    setHover(0);
    setDialog("");
    copy(false);
    document
      .querySelector<HTMLElement>(".av-tour")
      ?.focus({ preventScroll: true });
  }, [loc.pathname]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (visiting || dialog || document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") back();
      if (e.target instanceof HTMLSelectElement) return;
      const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (d && !photoKind && flat) pick(((flat.pos - 1 + d + 4) % 4) + 1);
      else if (d && !photoKind && tower && !floor)
        go(base + "/" + towers[(towers.indexOf(tower) + d + 3) % 3].id);
    }
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  });
  const current =
    tower && floor && units.includes(hover)
      ? apartment(tower.id, floor, hover)
      : null;
  const hoverHandlers = (n: number) => ({
    onMouseEnter: () => setHover(n),
    onMouseLeave: () => setHover(0),
    onFocus: () => setHover(n),
    onBlur: () => setHover(0),
  });
  const layers: string[] = [];
  if (floor) layers.push(loc.pathname);
  else if (warm && !trip) layers.push(trail[1] + "/1");
  if (trip && trip.path !== loc.pathname) layers.push(trip.path);
  const steps = [
    moduleTitle,
    tower ? "Tower " + tower.id : "Floor",
    floor ? "Floor " + floor : "Home",
    flat?.code || "Plan",
  ];
  return (
    <div className="av-tour" tabIndex={-1}>
      {photoKind ? (
        <PhotographTour kind={photoKind} exit={exit} />
      ) : (
        <>
          <div className="av-top">
            <button className="av-back" onClick={back} aria-label="Back">
              <ArrowLeft size={19} />
            </button>
            <div className="av-brand">
              <svg
                viewBox="0 0 54 50"
                width="39"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path d="M2 46 27 3 52 46H41L27 21 13 46H2M8 46 27 12 46 46M18 46 27 30 36 46Z" />
              </svg>
              AVARA
            </div>
            <div className="av-steps">
              {paths.map((v, i) => (
                <React.Fragment key={v}>
                  {i > 0 && <ChevronRight size={14} />}
                  <button
                    disabled={i >= stage}
                    aria-current={stage === i ? "step" : undefined}
                    onClick={() => go(trail[i])}
                  >
                    {i <= stage ? steps[i] : v}
                  </button>
                </React.Fragment>
              ))}
            </div>
            <div className="av-row">
              <button
                aria-label="Compare homes"
                className="av-compare"
                onClick={() => setDialog("compare")}
              >
                <Columns2 size={17} />
                <span>Compare</span> {saved.length || ""}
              </button>
              <button
                aria-label="Share tour"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.href);
                    copy(true);
                    setTimeout(() => copy(false), 1800);
                  } catch {
                    setDialog("share");
                  }
                }}
              >
                {copied ? <Check /> : <Share2 size={18} />}
              </button>
              <button aria-label="Close tour" onClick={exit}>
                <X size={21} />
              </button>
            </div>
          </div>
          {!tower ? (
            <div className="av-site">
              <button
                className="av-orbit-btn"
                onClick={() => setVisiting(true)}
              >
                <Rotate3d size={19} /> 360° tower view
              </button>
              <div className="av-photo" ref={overview}>
                <svg
                  viewBox="0 0 1774 980"
                  preserveAspectRatio="xMidYMid meet"
                  aria-label="Three illustrated towers"
                  role="group"
                >
                  <g id="av-coast" pointerEvents="none">
                    <svg
                      width="1774"
                      height="405"
                      viewBox="0 0 1774 405"
                      overflow="hidden"
                    >
                      <image width="1774" height="887" href={site} />
                    </svg>
                    <svg
                      width="1774"
                      height="577"
                      y="403"
                      viewBox="0 310 1774 577"
                      overflow="hidden"
                    >
                      <image width="1774" height="887" href={site} />
                    </svg>
                    <svg
                      x="0"
                      y="170"
                      width="206"
                      height="236"
                      viewBox="0 170 206 143"
                      preserveAspectRatio="none"
                      overflow="hidden"
                    >
                      <image width="1774" height="887" href={site} />
                    </svg>
                    <svg
                      x="572"
                      y="170"
                      width="148"
                      height="236"
                      viewBox="572 170 148 143"
                      preserveAspectRatio="none"
                      overflow="hidden"
                    >
                      <image width="1774" height="887" href={site} />
                    </svg>
                    <svg
                      x="1062"
                      y="170"
                      width="145"
                      height="236"
                      viewBox="1062 170 145 143"
                      preserveAspectRatio="none"
                      overflow="hidden"
                    >
                      <image width="1774" height="887" href={site} />
                    </svg>
                    <svg
                      x="1582"
                      y="170"
                      width="192"
                      height="236"
                      viewBox="1582 170 192 143"
                      preserveAspectRatio="none"
                      overflow="hidden"
                    >
                      <image width="1774" height="887" href={site} />
                    </svg>
                  </g>
                  {margin > 0 && (
                    <>
                      <svg
                        x={-margin}
                        width={200 + margin}
                        height="980"
                        viewBox="0 0 200 980"
                        preserveAspectRatio="none"
                        overflow="hidden"
                      >
                        <use href="#av-coast" />
                      </svg>
                      <svg
                        x="1587"
                        width={187 + margin}
                        height="980"
                        viewBox="1587 0 187 980"
                        preserveAspectRatio="none"
                        overflow="hidden"
                      >
                        <use href="#av-coast" />
                      </svg>
                    </>
                  )}
                  {towers.map((t, i) => (
                    <polygon
                      key={t.id}
                      points={t.shape}
                      tabIndex={0}
                      role="button"
                      aria-label={"Tower " + t.id}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          go(base + "/" + t.id);
                        }
                      }}
                      className={hover === i + 1 ? "lit" : ""}
                      onClick={() => go(base + "/" + t.id)}
                      {...hoverHandlers(i + 1)}
                    />
                  ))}
                </svg>
              </div>
              <div className="av-caption">
                <div>
                  <div className="av-label">
                    Virtual tour &nbsp; / &nbsp; Concept
                  </div>
                  <h1>{moduleTitle}</h1>
                  <div className="av-row">
                    <MapPin size={16} />
                    {city} &nbsp; · &nbsp; 3 towers &nbsp; · &nbsp; 13 floors
                  </div>
                </div>
                <div className="av-start">
                  <strong>
                    {hover
                      ? "Tower " + towers[hover - 1]?.id
                      : "Select a tower"}
                  </strong>
                  <span>
                    {hover
                      ? "2 & 3 BHK  ·  4 homes per floor"
                      : "Choose a building to see its floors"}
                  </span>
                </div>
              </div>
              <div className="av-quick">
                <span>2 & 3 BHK · 4 homes per floor</span>
                {towers.map((t) => (
                  <button key={t.id} onClick={() => go(base + "/" + t.id)}>
                    Tower {t.id}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="av-stage">
              <div
                className="av-visual"
                ref={stageView}
                data-travel={!!travelling}
              >
                {!floor && (
                  <button
                    className="av-orbit-btn"
                    onClick={() => setVisiting(true)}
                  >
                    <Rotate3d size={19} /> 360° tower view
                  </button>
                )}
                {!floor && (
                  <Elevation
                    key={tower.id}
                    id={tower.id}
                    pick={changeFloor}
                    hover={hover}
                    light={setHover}
                  />
                )}
                {layers.map((path) => {
                  const incoming = path !== loc.pathname;
                  const selected = incoming ? resolve(path).flat : flat;
                  return (
                    <div
                      key={selected ? path : "storey"}
                      inert={incoming || travelling}
                      className={
                        "av-layer " + (incoming ? "av-incoming" : "av-present")
                      }
                    >
                      <Suspense
                        fallback={
                          <div className="av-loading">
                            Preparing floor plan…
                          </div>
                        }
                      >
                        <Plans
                          arrival={arrival}
                          ready={() => {
                            if (!selected) floorReady.current = true;
                            if (incoming && trip) setReady(path);
                          }}
                          release={() => {
                            if (!selected) floorReady.current = false;
                          }}
                          focusHome={focusHome}
                          flat={selected}
                          preview={travelling || incoming ? 0 : hover}
                          hover={setHover}
                          pick={pick}
                          balcony={() => setDialog("balcony")}
                          selectedRoom={selectedRoom}
                          onSelectRoom={setSelectedRoom}
                          roomHover={setHoverRoom}
                        />
                      </Suspense>
                    </div>
                  );
                })}
                {trip && !trip.unit && (
                  <button
                    className="av-skip-flight"
                    onClick={() => {
                      arrival.current?.(1);
                      go(trip.path);
                    }}
                  >
                    Skip to floor {trip.level} <ArrowRight size={15} />
                  </button>
                )}
                {current && !flat && !travelling && (
                  <div className="av-tooltip">
                    {current.code} · {current.beds} BHK · {current.area} sq. ft.
                    · {current.facing} facing
                  </div>
                )}
              </div>
              <div className="av-panel" key={loc.pathname} inert={!!travelling}>
                <div className="av-label">
                  Concept tour &nbsp; / &nbsp; {stage + 1} of 4
                </div>
                <div className="av-line">
                  <h1>
                    {flat
                      ? flat.code
                      : floor
                        ? "Choose a home"
                        : "Choose a floor"}
                  </h1>
                  {(!floor || flat) && (
                    <div className="av-row">
                      {[-1, 1].map((d) => (
                        <button
                          key={d}
                          aria-label={
                            (d < 0 ? "Previous" : "Next") +
                            (flat ? " home" : " tower")
                          }
                          onClick={() =>
                            flat
                              ? pick(((flat.pos - 1 + d + 4) % 4) + 1)
                              : go(
                                  base +
                                    "/" +
                                    towers[(towers.indexOf(tower) + d + 3) % 3]
                                      .id,
                                )
                          }
                        >
                          {d < 0 ? <ArrowLeft /> : <ArrowRight />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="av-select">
                  <label>
                    <Building2 size={17} />
                    <select
                      aria-label="Tower"
                      value={tower.id}
                      onChange={(e) =>
                        go(
                          base +
                            "/" +
                            e.target.value +
                            (floor ? "/" + floor : "") +
                            (flat ? "/" + flat.pos : ""),
                        )
                      }
                    >
                      {towers.map((t) => (
                        <option key={t.id} value={t.id}>
                          Tower {t.id}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!!floor && (
                    <label>
                      <Layers size={17} />
                      <select
                        aria-label="Floor"
                        value={floor}
                        onChange={(e) => changeFloor(+e.target.value)}
                      >
                        {levels.map((n) => (
                          <option key={n} value={n}>
                            Floor {n}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                {!floor ? (
                  <>
                    <p>
                      Select a level on Tower {tower.id} or use the floor
                      numbers below.
                    </p>
                    <div className="av-levels">
                      {levels.map((n) => (
                        <button
                          aria-label={"Floor " + n}
                          key={n}
                          className={(trip?.level || hover) === n ? "lit" : ""}
                          onClick={() => changeFloor(n)}
                          {...hoverHandlers(n)}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <div className="av-facts">
                      <Box size={17} />2 & 3 BHK <span /> 4 homes per floor
                    </div>
                  </>
                ) : !flat ? (
                  <div className="av-options">
                    {units.map((i) => {
                      const u = apartment(tower.id, floor, i);
                      return (
                        <button
                          key={i}
                          className={(trip?.unit || hover) === i ? "lit" : ""}
                          {...hoverHandlers(i)}
                          onClick={() => pick(i)}
                        >
                          <strong>{u.code}</strong>
                          <span>
                            {u.beds} BHK · {u.facing} facing
                            <br />
                            {u.area} sq. ft.
                          </span>
                          <ChevronRight size={16} />
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    <h3>{flat.home.name}</h3>
                    <div className="av-facts">
                      {flat.beds} BHK
                      <span />
                      {flat.area} sq. ft.
                      <span />
                      {flat.facing} facing
                    </div>
                    {panoConfig && (
                      <button
                        className="av-walk-btn"
                        onClick={() => setPanoOpen(true)}
                        style={{ marginBottom: 8 }}
                      >
                        <Rotate3d size={18} /> 360° Panorama Tour{" "}
                        <ArrowUpRight size={17} />
                      </button>
                    )}
                    <button
                      className="av-walk-btn"
                      onClick={() => setVisiting(true)}
                    >
                      <Footprints size={18} /> Walk through this home{" "}
                      <ArrowUpRight size={17} />
                    </button>
                    <div className="av-rooms">
                      <b>Room dimensions</b>
                      <span>metres (conceptual)</span>
                      {getPlan(flat.beds === 3)
                        .rooms.filter((r) => r.zone !== "Service Shaft")
                        .map((r) => {
                          const active = selectedRoom === r.id;
                          return (
                            <React.Fragment key={r.id}>
                              <span
                                role="button"
                                tabIndex={0}
                                onMouseEnter={() => setHoverRoom(r.id)}
                                onMouseLeave={() => setHoverRoom("")}
                                onFocus={() => setHoverRoom(r.id)}
                                onBlur={() => setHoverRoom("")}
                                onClick={() =>
                                  setSelectedRoom(active ? "" : r.id)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ")
                                    setSelectedRoom(active ? "" : r.id);
                                }}
                                style={{
                                  cursor: "pointer",
                                  fontWeight: active ? 700 : undefined,
                                  color: active ? "#96592f" : undefined,
                                }}
                              >
                                {r.name}
                              </span>
                              <span
                                style={{
                                  fontWeight: active ? 700 : undefined,
                                  color: active ? "#96592f" : undefined,
                                }}
                              >
                                {r.areas
                                  ? `${r.bounds.area_sqm.toFixed(2)} m² total`
                                  : `${r.bounds.width_m.toFixed(2)} × ${r.bounds.depth_m.toFixed(2)} m`}
                              </span>
                            </React.Fragment>
                          );
                        })}
                    </div>
                    <div className="av-actions">
                      <button onClick={() => setDialog("balcony")}>
                        <Sun size={16} /> Balcony view
                      </button>
                      <button onClick={() => toggle(flat)}>
                        {featured ? (
                          <Check size={16} />
                        ) : (
                          <Columns2 size={16} />
                        )}
                        {featured ? "Saved" : "Compare"}
                      </button>
                    </div>
                    <Link className="av-primary" to={enquiry(flat)}>
                      Schedule a visit <ArrowUpRight size={18} />
                    </Link>
                  </>
                )}
                <p className="av-note">
                  <Compass size={16} />
                  Illustrative layouts. Availability is unconfirmed.
                </p>
              </div>
            </div>
          )}
          {panoOpen && flat && panoConfig && (
            <Suspense
              fallback={<div className="av-wait">Preparing 360° tour…</div>}
            >
              <PanoramaTour
                flat={flat}
                config={panoConfig}
                initialRoomId={selectedRoom}
                close={() => setPanoOpen(false)}
              />
            </Suspense>
          )}
          <HoverTip show={!!current && !flat && !trip && !visiting}>
            {current && <FlatDetails flat={current} />}
          </HoverTip>
          <HoverTip show={!!flat && !!hoverRoom && !visiting}>
            {flat && hoverRoom && (
              <RoomDetails flat={flat} roomId={hoverRoom} />
            )}
          </HoverTip>
          {visiting && (
            <Suspense
              fallback={<div className="av-wait">Preparing 3D view…</div>}
            >
              <Visit
                block={tower?.id}
                flat={flat}
                close={() => setVisiting(false)}
                choose={(id) => {
                  setVisiting(false);
                  if (id !== tower?.id) go(base + "/" + id);
                }}
              />
            </Suspense>
          )}
          {dialog && (
            <TourDialog
              title={
                dialog === "compare"
                  ? "Compare homes"
                  : dialog === "balcony"
                    ? "Balcony concept"
                    : "Share this view"
              }
              onExit={() => setDialog("")}
            >
              {dialog === "compare" ? (
                <>
                  <p>
                    {saved.length
                      ? "Select a home to open its plan. Save up to three."
                      : "Open a home and select Compare to save it here."}
                  </p>
                  <div className="av-comparisons">
                    {saved.map((s) => (
                      <div key={s.code}>
                        <button onClick={() => go(s.path)}>
                          <b>{s.code} ↗</b>
                          <br />
                          {s.beds} BHK
                          <br />
                          {s.area} sq. ft.
                          <br />
                          {s.facing} facing
                          <br />
                          Floor {s.level}
                        </button>
                        <button onClick={() => toggle(s)}>Remove</button>
                      </div>
                    ))}
                  </div>
                </>
              ) : dialog === "balcony" ? (
                <>
                  <img
                    src="./terrace.webp"
                    alt="Illustrative terrace overlooking the coast"
                  />
                  <p>
                    Sample terrace only. The actual view depends on the home and
                    floor.
                  </p>
                </>
              ) : (
                <input
                  aria-label="Tour link"
                  readOnly
                  onFocus={(e) => e.target.select()}
                  value={location.href}
                />
              )}
            </TourDialog>
          )}
        </>
      )}
    </div>
  );
}
