import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Columns2,
  Compass,
  Footprints,
  Heart,
  Layers,
  MapPin,
  Minus,
  Plus,
  Rotate3d,
  RotateCcw,
  SquareDashed,
  Pause,
  Play,
} from "lucide-react";
import { TourDialog, TourHeader } from "../tour/TourChrome";
import { Bearing } from "../tour/Bearing";
import { HoverTip } from "../tour/HoverTip";
import { useShortlist } from "../shortlist";
import { city } from "../inventory";
import {
  base,
  blocks,
  plots,
  byBlock,
  project,
  areaText,
  yards,
  type Plot,
  siteStops,
} from "./data";
import aerial from "./aerial.webp";
import { PhotoStrip } from "./PhotoStrip";
import MapView from "./MapView";
const SatelliteMap = lazy(() => import("./SatelliteMap"));
import "../tour/tour.css";
import "../tour/journey.css";
import "./plots.css";

const SiteModel = lazy(() => import("./SiteModel"));
export type Controls = {
  zoom: (factor: number) => void;
  reset: () => void;
  go?: (i: number) => void;
  walk?: (on: boolean) => void;
  play?: (on: boolean) => void;
};
export type Mode = "3D" | "Walk" | "Panorama";
const compareKey = "avara.plots.compare";
function readComparison(): Plot[] {
  try {
    const codes = JSON.parse(sessionStorage.getItem(compareKey) || "[]");
    return codes
      .map((code: string) =>
        plots.find((p) => p.code === code || p.legacyCode === code),
      )
      .filter(Boolean)
      .slice(0, 3);
  } catch {
    return [];
  }
}
export default function PlotTour() {
  const loc = useLocation(),
    navigate = useNavigate();
  const [, , , id, num] = loc.pathname.split("/");
  const block = blocks.find((b) => b === id?.toUpperCase()) || "";
  const items = byBlock(block);
  const plot = items.find(
    (p) =>
      Number(p.number) === Number(num) ||
      Number(num) === Number(p.number) + 100 ||
      p.code === num?.toUpperCase(),
  );
  const stage = plot ? 2 : block ? 1 : 0;
  const [hover, light] = useState<Plot>();
  const [mode, show] = useState<"Aerial" | "2D plan" | "3D" | "Satellite">(
    "Aerial",
  );
  const [visit, setVisit] = useState<Mode | null>(null);
  const [dialog, setDialog] = useState("");
  const [edge, setEdge] = useState(false);
  const [previewEdge, highlightEdge] = useState(false);
  const [saved, save] = useState(readComparison);
  const [playing, setPlaying] = useState(false);
  const [stop, setStop] = useState(0);
  const [unsupported, fail] = useState(false);
  const [satellite, setSatellite] = useState(true);
  // Set while switching block/plot from inside the 360° view, so it stays open.
  const keepVisit = useRef<Mode | null>(null);
  const viewStops = siteStops(block, plot);
  const controls = useRef<Controls | null>(null),
    dial = useRef<HTMLDivElement>(null),
    shell = useRef<HTMLDivElement>(null);
  const { has, toggle } = useShortlist();
  const starred = plots.filter((p) => has(p.slug));
  const origin = loc.state?.origin;
  const trail = [base, base + "/" + block, plot?.path || ""];
  const go = (path: string, stay = false) => {
    setDialog("");
    if (path !== loc.pathname) light(undefined);
    keepVisit.current = stay ? visit : null;
    if (!stay) setVisit(null);
    setPlaying(false);
    if (path === loc.pathname) return;
    navigate(path, {
      state: { ...loc.state, depth: (loc.state?.depth || 0) + 1 },
    });
  };
  function exit() {
    const depth = (loc.state?.depth || 0) + 1;
    if (origin && history.length > depth) navigate(-depth);
    else
      navigate(origin || "/properties", {
        replace: true,
        state: { listing: loc.state?.previous, restore: true },
      });
  }
  function back() {
    if (visit) {
      setPlaying(false);
      setVisit(null);
    } else if (stage) go(trail[stage - 1]);
    else exit();
  }
  function next(d: number) {
    if (plot) go(items[(items.indexOf(plot) + 8 + d) % 8].path);
    else if (block)
      go(base + "/" + blocks[(blocks.indexOf(block) + 4 + d) % 4]);
  }
  function pick(p: Plot) {
    if (p.block === block) go(p.path);
    else go(base + "/" + p.block);
  }
  function compare(p: Plot) {
    const next = saved.includes(p)
      ? saved.filter((x) => x !== p)
      : [...saved, p];
    if (next.length > 3) {
      setDialog("compare");
      return;
    }
    save(next);
    try {
      sessionStorage.setItem(
        compareKey,
        JSON.stringify(next.map((x) => x.code)),
      );
    } catch {}
  }
  function open(v: Mode) {
    setVisit(v);
    setStop(0);
    setPlaying(
      v !== "3D" && !matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  }
  // The assistant can open the 360° view directly (navigate with state).
  useEffect(() => {
    if ((loc.state as { assistantOpen?: string } | null)?.assistantOpen !== "360" || !block) return;
    const t = setTimeout(() => open("Panorama"), 450);
    return () => clearTimeout(t);
  }, [loc.key]);
  function play(on: boolean) {
    setPlaying(on);
    controls.current?.play?.(on);
  }
  useLayoutEffect(() => {
    document.title =
      (plot ? "Plot " + plot.code : block ? "Block " + block : project) +
      " · Plot view | Avara Builders";
    setDialog("");
    light(undefined);
    setEdge(false);
    highlightEdge(false);
    const keep = keepVisit.current;
    keepVisit.current = null;
    setVisit(keep);
    setStop(0);
    setPlaying(false);
    show((m) =>
      m === "Satellite" || (block && m === "2D plan") ? m : "Aerial",
    );
    shell.current?.scrollTo(0, 0);
    shell.current?.focus({ preventScroll: true });
  }, [loc.pathname]);
  useLayoutEffect(() => {
    if (!visit && mode !== "3D") {
      setPlaying(false);
      dial.current?.style.setProperty("--yaw", "0rad");
    }
    shell.current?.scrollTo(0, 0);
  }, [visit, mode]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (dialog || document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") {
        back();
        return;
      }
      if (visit || e.target instanceof HTMLSelectElement) return;
      if (e.key === "ArrowRight") next(1);
      if (e.key === "ArrowLeft") next(-1);
    }
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  });
  const is3D = !!visit || mode === "3D";
  const plan = mode === "2D plan";
  const actions = (
    <div className="landZoom">
      <button aria-label="Zoom out" onClick={() => controls.current?.zoom(0.8)}>
        <Minus size={18} />
      </button>
      <button
        aria-label="Reset camera"
        onClick={() => controls.current?.reset()}
      >
        <RotateCcw size={16} />
      </button>
      <button aria-label="Zoom in" onClick={() => controls.current?.zoom(1.25)}>
        <Plus size={18} />
      </button>
    </div>
  );
  const guidance =
    visit === "Walk"
      ? "Drag to look · Tap to walk or use W A S D"
      : visit === "Panorama"
        ? plot
          ? "Drag to look around · Scroll or pinch to zoom"
          : "Drag to look around · Choose a viewpoint"
        : is3D
          ? "Drag to rotate · Scroll or pinch to zoom"
          : plot
            ? "Drag to pan · Scroll or pinch to zoom"
            : block
              ? "Select a plot · Drag to pan"
              : "Select a block · Drag to pan";
  return (
    <div
      ref={shell}
      className={"av-tour landTour" + (visit ? " landImmersive" : "")}
      tabIndex={-1}
    >
      {!visit && (
        <TourHeader
          {...{ back, exit, go, stage, trail, setDialog }}
          noun="plots"
          steps={[project, "Block " + block, plot?.code || ""]}
          paths={["Master plan", "Block", "Plot"]}
          count={saved.length}
        />
      )}
      <div className="av-stage">
        <div
          style={{ "--land-bg": "url(" + aerial + ")" } as React.CSSProperties}
          className={"av-visual landScene" + (plan && !visit ? " isPlan" : "")}
        >
          {!is3D && mode === "Satellite" && satellite ? (
            <Suspense
              fallback={<div className="landLoading">Loading map…</div>}
            >
              <SatelliteMap
                {...{
                  block,
                  plot,
                  hover,
                  light,
                  pick,
                  controls,
                  edge: edge || previewEdge,
                }}
                onUnavailable={(why) => {
                  console.info("Satellite map unavailable (" + why + ")");
                  setSatellite(false);
                  show("Aerial");
                }}
              />
            </Suspense>
          ) : !is3D ? (
            <MapView
              {...{
                block,
                plot,
                plan,
                hover,
                light,
                pick,
                controls,
                edge: edge || previewEdge,
              }}
            />
          ) : unsupported && visit === "Panorama" && plot ? (
            <PhotoStrip {...{ controls, playing, setPlaying, plot }} />
          ) : (
            <Suspense
              fallback={<div className="landLoading">Preparing the site…</div>}
            >
              <SiteModel
                key={[visit, block, plot?.code].join("/")}
                {...{
                  plot,
                  block,
                  controls,
                  dial,
                  pick,
                  light,
                  hover,
                  edge: edge || previewEdge,
                  playing,
                  setPlaying,
                  setStop,
                }}
                mode={visit || "3D"}
                onFail={() => {
                  fail(true);
                  // A plot panorama has its own flat-image fallback; the block view does not.
                  if (visit !== "Panorama" || !plot) setVisit(null);
                  show("Aerial");
                }}
              />
            </Suspense>
          )}
          {!(unsupported && visit) && <Bearing dial={dial} />}
          {visit ? (
            <div className="landVisitTop">
              <button onClick={back} aria-label="Close viewer">
                <ArrowLeft size={17} /> Back
              </button>
              <b>
                {plot ? "Plot " + plot.code : block ? "Block " + block : project} ·{" "}
                {visit === "Walk" ? "Walkthrough" : "360° site view"}
              </b>
              {visit === "Panorama" && block && (
                <div className="landVisitPick">
                  <select
                    aria-label="Block in 360° view"
                    value={block}
                    onChange={(e) => go(base + "/" + e.target.value, true)}
                  >
                    {blocks.map((b) => (
                      <option key={b} value={b}>
                        Block {b}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Plot in 360° view"
                    value={plot?.path || ""}
                    onChange={(e) => go(e.target.value || base + "/" + block, true)}
                  >
                    <option value="">Whole block</option>
                    {items.map((p) => (
                      <option value={p.path} key={p.code}>
                        {p.code}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : (
            <div className="landModes">
              {(["Aerial", "2D plan", "3D", "Satellite"] as const).map((m) =>
                (m === "3D" && unsupported) ||
                (m === "Satellite" && !satellite) ? null : (
                  <button
                    key={m}
                    aria-pressed={mode === m}
                    onClick={() => {
                      if (m === mode) return;
                      show(m);
                      setPlaying(false);
                      light(undefined);
                    }}
                  >
                    {m === "3D" ? "3D orbit" : m}
                  </button>
                ),
              )}
            </div>
          )}
          {visit === "Panorama" && (
            <div className="landCaption">
              {plot
                ? "Plan-based illustration · Plot " + plot.code
                : (viewStops[stop]?.name || "") +
                  " · Rendered from the site plan, same layout as the aerial view"}
            </div>
          )}
          <div className="landBottom">
            {is3D && (
              <button className="landPlay" onClick={() => play(!playing)}>
                {playing ? <Pause size={16} /> : <Play size={16} />}{" "}
                {playing
                  ? "Pause"
                  : visit === "Walk"
                    ? "Guided walk"
                    : visit === "Panorama"
                      ? plot
                        ? "Auto rotate"
                        : "Guided visit"
                      : "Auto orbit"}
              </button>
            )}
            <span>{guidance}</span>
            {actions}
          </div>
          {viewStops.length > 0 &&
            ((visit === "Walk" && plot) || (visit === "Panorama" && !plot)) && (
            <div
              className={
                "landStops"
              }
            >
              {viewStops.map((s, i) => (
                <button
                  key={s.name}
                  aria-pressed={stop === i}
                  onClick={() => controls.current?.go?.(i)}
                >
                  {s.name}
                  {s.road && !plot ? " · " + s.road + " ft" : ""}
                </button>
              ))}
              {visit === "Walk" && (
                <button
                  className="landMove"
                  aria-label="Hold to walk"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    controls.current?.walk?.(true);
                  }}
                  onPointerUp={() => controls.current?.walk?.(false)}
                  onPointerCancel={() => controls.current?.walk?.(false)}
                >
                  <Footprints size={16} /> Hold to walk
                </button>
              )}
            </div>
          )}
        </div>
        {!visit && (
          <div key={loc.pathname} className="av-panel">
            <div className="av-label">
              {block && !plot ? "Block " + block : "Concept tour"} &nbsp; /
              &nbsp; {stage + 1} of 3
            </div>
            <div className="av-line">
              <h1>
                {plot ? "Plot " + plot.code : block ? "Choose a plot" : project}
              </h1>
              {block && (
                <div className="av-row">
                  {[-1, 1].map((d) => (
                    <button
                      key={d}
                      aria-label={
                        (d < 0 ? "Previous " : "Next ") +
                        (plot ? "plot" : "block")
                      }
                      onClick={() => next(d)}
                    >
                      {d < 0 ? <ArrowLeft /> : <ArrowRight />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {block ? (
              <div className="av-select">
                <label>
                  <Layers size={16} />
                  <select
                    aria-label="Block"
                    value={block}
                    onChange={(e) => go(base + "/" + e.target.value)}
                  >
                    {blocks.map((b) => (
                      <option key={b} value={b}>
                        Block {b}
                      </option>
                    ))}
                  </select>
                </label>
                {plot && (
                  <label>
                    <SquareDashed size={16} />
                    <select
                      aria-label="Plot"
                      value={plot.path}
                      onChange={(e) => go(e.target.value)}
                    >
                      {items.map((p) => (
                        <option value={p.path} key={p.code}>
                          {p.code}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            ) : (
              <div className="av-facts">
                <MapPin size={16} />
                {city}
                <span />
                32 plots
              </div>
            )}
            {!block ? (
              <>
                <div className="landIntro">
                  <h3>Choose a block</h3>
                  <p>
                    Choose on the aerial view or select a block below to explore
                    its eight plots.
                  </p>
                </div>
                <div className="av-options landBlocks">
                  {blocks.map((b) => {
                    const group = byBlock(b),
                      areas = group.map((p) => p.area);
                    return (
                      <button
                        key={b}
                        className={hover?.block === b ? "lit" : ""}
                        onClick={() => go(base + "/" + b)}
                        onMouseEnter={() => light(group[0])}
                        onMouseLeave={() => light(undefined)}
                        onFocus={() => light(group[0])}
                        onBlur={() => light(undefined)}
                      >
                        <strong>Block {b}</strong>
                        <span>
                          {Math.min(...areas).toLocaleString("en-IN")}–
                          {areaText(Math.max(...areas))}
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    );
                  })}
                </div>
              </>
            ) : !plot ? (
              <div className="av-options landLots">
                {items.map((p) => (
                  <button
                    key={p.code}
                    className={hover === p ? "lit" : ""}
                    onClick={() => pick(p)}
                    onMouseEnter={() => light(p)}
                    onMouseLeave={() => light(undefined)}
                    onFocus={() => light(p)}
                    onBlur={() => light(undefined)}
                  >
                    <strong>{p.code}</strong>
                    <span>
                      {areaText(p.area)}
                      <br />
                      {p.road ? p.facing + " facing" : "Access unconfirmed"}
                    </span>
                    <ChevronRight size={15} />
                  </button>
                ))}
              </div>
            ) : (
              <>
                <div className="landArea">
                  {areaText(plot.area)} <span>{yards(plot.area)}</span>
                </div>
                <button
                  className="av-walk-btn"
                  onClick={() => open("Panorama")}
                >
                  <Rotate3d size={18} />
                  360° site visit
                  <ArrowUpRight size={16} />
                </button>
                {!unsupported && (
                  <button className="av-walk-btn" onClick={() => open("Walk")}>
                    <Footprints size={18} />
                    Walk this plot in 3D
                    <ArrowUpRight size={16} />
                  </button>
                )}
                <div className="av-rooms landFacts">
                  <b>Site details</b>
                  <span>Concept</span>
                  <span>Facing</span>
                  <span>{plot.facing}</span>
                  <span>Road access</span>
                  <span>{plot.access}</span>
                  <button
                    aria-pressed={edge}
                    onClick={() => setEdge(!edge)}
                    onMouseEnter={() => highlightEdge(true)}
                    onMouseLeave={() => highlightEdge(false)}
                    title="Highlight this boundary on the plan"
                  >
                    <SquareDashed size={14} />{" "}
                    {plot.road ? "Frontage" : "Marked edge"}
                  </button>
                  <span>{plot.width} ft</span>
                </div>
                <div className="av-actions">
                  <button
                    aria-pressed={has(plot.slug)}
                    onClick={() => toggle(plot.slug)}
                  >
                    <Heart
                      size={16}
                      fill={has(plot.slug) ? "currentColor" : "none"}
                    />
                    {has(plot.slug) ? "Saved" : "Save"}
                  </button>
                  <button
                    aria-pressed={saved.includes(plot)}
                    onClick={() => compare(plot)}
                  >
                    {saved.includes(plot) ? (
                      <Check size={16} />
                    ) : (
                      <Columns2 size={16} />
                    )}
                    {saved.includes(plot) ? "Added" : "Compare"}
                  </button>
                </div>
                <Link
                  className="av-primary"
                  to={
                    "/contact?" +
                    new URLSearchParams({
                      property: plot.slug,
                      action: "Schedule a Visit",
                      unit: plot.summary,
                    })
                  }
                >
                  Schedule a visit <ArrowUpRight size={17} />
                </Link>
                <Link className="landLink" to={"/properties/" + plot.slug}>
                  View property details <ArrowUpRight size={15} />
                </Link>
              </>
            )}
            {!plot && !unsupported && (
              <button
                className="av-walk-btn"
                onClick={() => {
                  if (block) {
                    open("Panorama");
                    return;
                  }
                  show("3D");
                  setPlaying(true);
                  controls.current?.play?.(true);
                }}
              >
                <Rotate3d size={18} />
                360° {block ? "block" : "site"} view
                <ArrowUpRight size={16} />
              </button>
            )}
            {!plot && starred.length > 0 && (
              <button className="landSaved" onClick={() => setDialog("saved")}>
                <Heart size={15} fill="currentColor" /> Saved plots (
                {starred.length})<ChevronRight size={16} />
              </button>
            )}
            {unsupported && (
              <p role="status">
                3D requires WebGL 2. You can still explore the aerial view, plan
                and panoramic site visit.
              </p>
            )}
            <p className="av-note">
              <Compass size={18} />
              Illustrative site plan. Dimensions, access and availability are
              unconfirmed.
            </p>
          </div>
        )}
      </div>
      <HoverTip show={!!block && !!hover && !visit}>
        {hover && (
          <>
            <strong>Plot {hover.code}</strong>
            <p>
              {areaText(hover.area)} ·{" "}
              {hover.road ? hover.access : "Access unconfirmed"}
            </p>
            <p>
              {hover.road ? hover.facing + " facing" : "Facing unconfirmed"}
            </p>
          </>
        )}
      </HoverTip>
      {dialog && (
        <TourDialog
          title={
            dialog === "saved"
              ? "Saved plots"
              : dialog === "compare"
                ? "Compare plots"
                : "Share this view"
          }
          onExit={() => setDialog("")}
        >
          {dialog === "saved" ? (
            <div className="av-comparisons">
              {starred.length ? (
                starred.map((p) => (
                  <div key={p.code}>
                    <button onClick={() => go(p.path)}>
                      <b>{p.code} ↗</b>
                      <br />
                      {areaText(p.area)}
                    </button>
                    <button onClick={() => toggle(p.slug)}>Remove</button>
                  </div>
                ))
              ) : (
                <p>No saved plots.</p>
              )}
            </div>
          ) : dialog === "compare" ? (
            <>
              <p>
                {saved.length === 3
                  ? "Remove a plot before adding another."
                  : saved.length
                    ? "Select a plot to open it. Compare up to three."
                    : "Open a plot and select Compare to add it here."}
              </p>
              <div className="av-comparisons">
                {saved.map((p) => (
                  <div key={p.code}>
                    <button onClick={() => go(p.path)}>
                      <b>{p.code} ↗</b>
                      <br />
                      {areaText(p.area)}
                      <br />
                      {yards(p.area)}
                      <br />
                      {p.road ? p.facing + " facing" : "Facing unconfirmed"}
                      <br />
                      {p.width} ft width
                      <br />
                      {p.access}
                    </button>
                    <button onClick={() => compare(p)}>Remove</button>
                  </div>
                ))}
              </div>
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
    </div>
  );
}
