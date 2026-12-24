import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Footprints,
  Rotate3d,
  X,
  ChevronRight,
  Sun,
  Columns2,
  Check,
  ArrowUp,
  ArrowDown,
  Home,
  TreePine,
} from "lucide-react";
import { community, communityPath } from "./community";
import Arrival from "./Arrival";
import { HouseWalker } from "./HouseWalk";
const VillaOrbit = lazy(() => import("./VillaOrbit"));
const GardenVisit = lazy(() => import("./GardenVisit"));
import "../tour/tour.css";
import "../tour/journey.css";
import "./community.css";
const Plans = lazy(() => import("./Plans"));
const Visit = lazy(() => import("./Visit"));
export default function Community() {
  const loc = useLocation(),
    navigate = useNavigate();
  useEffect(() => {
    document.title =
      "The Sunset Home | IndoHouse Virtual Tour | Avara Builders";
  }, []);
  const routeHouse = community.find((h) => h.flat.path === loc.pathname);
  const [pending, setPending] = useState(0);
  const selected = pending ? undefined : routeHouse;
  const houseStage = loc.state?.houseStage || "entrance";
  const setHouseStage = (stage: string) =>
    navigate(loc.pathname, { state: { ...loc.state, houseStage: stage } });
  const [arrival, setArrival] = useState(
    selected || loc.state?.arrivalDone ? 3 : 0,
  );
  const showArrival = !selected && arrival < 3;
  useEffect(() => {
    for (const asset of ["sunset-community-aerial.png"]) {
      const img = new Image();
      img.src = import.meta.env.BASE_URL + asset;
    }
  }, []);
  const finishArrival = () => {
    setArrival(3);
    navigate(communityPath, {
      replace: true,
      state: { ...loc.state, arrivalDone: true },
    });
  };
  const [saved, setSaved] = useState<number[]>([]),
    [compare, setCompare] = useState(false);

  const [model, setModel] = useState(false);
  const [floor, setFloor] = useState(0);
  const activeFloor = selected?.floors[floor] || selected?.floors[0];
  useEffect(() => {
    setFloor(0);
  }, [selected?.id]);
  const [last, setLast] = useState(0),
    [view, setView] = useState(""),
    [balcony, setBalcony] = useState(false);
  const focusHome = useRef<
    | null
    | ((i: number) => { x: number; y: number; turn: number; scale: number })
  >(null);
  const select = (id: number) => {
    setPending(0);
    setArrival(3);
    setFloor(0);
    if (id) setLast(id);
    setView("");
    setBalcony(false);
    navigate(id ? community[id - 1].flat.path : communityPath, {
      state: { ...loc.state, arrivalDone: true, houseStage: "entrance" },
    });
  };
  const animatedSelect = (id: number) => {
    if (!id) {
      select(0);
      return;
    }
    if (pending) return;
    setArrival(3);
    setLast(id);
    setView("");
    setBalcony(false);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      select(id);
      return;
    }
    const preload = new Image();
    preload.src = community[id - 1].entrance;
    setPending(id);
  };
  const back = () =>
    pending
      ? (setPending(0), setArrival(3))
      : selected
        ? houseStage === "entrance"
          ? select(0)
          : setHouseStage("entrance")
        : showArrival && arrival > 0
          ? setArrival(arrival - 1)
          : exit();

  const exit = () =>
    navigate(loc.state?.origin || "/properties/sunset-home", {
      state: { listing: loc.state?.previous, restore: true },
    });
  return (
    <div className="av-tour community-tour">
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
          </svg>{" "}
          AVARA
        </div>
        <div className="av-steps">
          <button onClick={exit}>Sunset Home</button>
          <ChevronRight size={14} />
          <button
            disabled={!selected && !showArrival && !pending}
            onClick={() => (selected || pending ? select(0) : finishArrival())}
            aria-current={!selected && !showArrival ? "step" : undefined}
          >
            Community
          </button>
          <ChevronRight size={14} />
          <button
            disabled
            aria-current={selected || showArrival ? "step" : undefined}
          >
            {showArrival ? "Entrance" : selected?.flat.code || "House"}
          </button>
        </div>
        {!showArrival && (
          <button onClick={() => setCompare(true)} aria-label="Compare homes">
            <Columns2 size={17} /> {saved.length || ""}
          </button>
        )}
        <button onClick={exit} aria-label="Close community">
          <X size={20} />
        </button>
      </div>
      {selected && houseStage === "exterior" ? (
        <Suspense fallback={<div className="av-wait">Preparing villa…</div>}>
          <VillaOrbit key={selected.id} house={selected}
            close={() => setHouseStage("entrance")}
            inside={() => setHouseStage("house")}
            change={id => navigate(community[id-1].flat.path, {state: {...loc.state, houseStage:"exterior"}})}
          />
        </Suspense>
      ) : selected && houseStage === "garden" ? (
        <Suspense fallback={<p>Preparing garden…</p>}>
          <GardenVisit
            key={selected.id}
            code={selected.flat.code}
            twoStorey={selected.twoStorey}
            onExit={() => setHouseStage("entrance")}
            onHouse={() => setHouseStage("house")}
          />
        </Suspense>
      ) : selected && houseStage === "entrance" ? (
        <section
          className="house-entrance arrival-stage"
          aria-label={selected.flat.code + " entrance"}
        >
          <img
            key={selected.id}
            className="house-entrance-photo"
            fetchPriority="high"
            src={selected.entrance}
            alt={
              selected.flat.code +
              (selected.twoStorey
                ? " · Two-storey duplex exterior"
                : " · Single-storey villa exterior")
            }
          />
          <div className="arrival-photo-shade" />
          <div className="house-number">
            <Home size={18} />
            {selected.flat.code}
            <small>
              {selected.twoStorey ? "G + 1 · Two storeys" : "Single storey"}
            </small>
          </div>
          <div className="arrival-copy house-entrance-copy">
            <div className="av-label">SUNSET HOME / PRIVATE RESIDENCE</div>
            <h1>Welcome to {selected.flat.code}</h1>
            <p>
              Explore the villa in 360°, step inside or visit the garden.
            </p>
            <div className="house-choices">
              <button className="arrival-primary villa-start" onClick={() => setHouseStage("exterior")}>
                <Rotate3d size={20} /> 360° villa view
              </button>
              <button
                className="arrival-primary"
                onClick={() => setHouseStage("house")}
              >
                <Home size={20} /> Go to House <ArrowRight size={18} />
              </button>
              <button
                className="arrival-primary garden-choice"
                onClick={() => setHouseStage("garden")}
              >
                <TreePine size={20} /> Go to Garden <ArrowRight size={18} />
              </button>
            </div>
            <span className="arrival-disclosure">
              AI-generated architectural concept for {selected.flat.code}.
            </span>
          </div>
          <div className="arrival-controls">
            <button onClick={() => select(0)}>
              <ArrowLeft size={17} /> Master plan
            </button>
            <div className="arrival-nav">
              <button
                onClick={() => animatedSelect(((selected.id + 8) % 10) + 1)}
                aria-label="Previous house"
              >
                <ArrowLeft size={17} />
              </button>
              <span>{selected.id} / 10</span>
              <button
                onClick={() => animatedSelect((selected.id % 10) + 1)}
                aria-label="Next house"
              >
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </section>
      ) : showArrival ? (
        <Arrival
          step={arrival}
          onStep={setArrival}
          onComplete={finishArrival}
          onHouse={animatedSelect}
          pending={pending}
        />
      ) : (
        <div className="av-stage community-body">
          <section
            className={
              "av-visual community-visual " +
              (selected ? "community-house" : "")
            }
            key={selected?.id || 0}
          >
            {selected && activeFloor ? (
              <Suspense fallback={<p>Preparing floor plan…</p>}>
                <Plans
                  key={selected.id + "-" + floor}
                  flat={activeFloor.flat}
                  realistic={activeFloor.realistic}
                  onModel={setModel}
                  onTour={(mode) => {
                    if (mode.startsWith("guided")) setFloor(0);
                    setView(mode);
                  }}
                  stairFloor={selected.twoStorey ? floor : undefined}
                  onStairs={() => setFloor(floor === 0 ? 1 : 0)}
                  initial2D
                  focusHome={focusHome}
                  ready={() => {}}
                  release={() => {}}
                  pick={() => {}}
                  preview={0}
                  hover={() => {}}
                  balcony={() => setBalcony(true)}
                />
              </Suspense>
            ) : (
              <svg
                className={
                  "community-map " + (pending ? "community-map-walking" : "")
                }
                aria-busy={!!pending}
                viewBox="0 0 1000 620"
                role="group"
                aria-label="Interactive gated community master plan"
              >
                <defs>
                  <filter
                    id="house-label-shadow"
                    x="-30%"
                    y="-30%"
                    width="160%"
                    height="160%"
                  >
                    <feDropShadow
                      dx="0"
                      dy="2"
                      stdDeviation="2"
                      floodOpacity=".45"
                    />
                  </filter>
                </defs>
                <image
                  href={`${import.meta.env.BASE_URL}sunset-community-aerial.png`}
                  x="0"
                  y="0"
                  width="1000"
                  height="620"
                  preserveAspectRatio="none"
                  aria-label="Photorealistic concept aerial of ten houses"
                />
                {community.map((h) => (
                  <g
                    key={h.id}
                    style={
                      {
                        "--plot-delay": `${(h.id - 1) * 60}ms`,
                      } as React.CSSProperties
                    }
                    className={
                      "community-plot aerial-plot " +
                      (last === h.id ? "selected" : "")
                    }
                    role="button"
                    tabIndex={0}
                    aria-label={`Select ${h.flat.code}`}
                    aria-pressed={last === h.id}
                    onClick={() => animatedSelect(h.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        animatedSelect(h.id);
                      }
                    }}
                    transform={`translate(${36 + ((h.id - 1) % 5) * 181} ${h.id <= 5 ? 24 : 358})`}
                  >
                    <rect
                      className="plot-outline"
                      width="178"
                      height="238"
                      rx="6"
                      fill="transparent"
                      stroke="transparent"
                    />
                    <g
                      className="aerial-label"
                      filter="url(#house-label-shadow)"
                    >
                      <rect
                        x="39"
                        y={h.id <= 5 ? 96 : 98}
                        width="100"
                        height="29"
                        rx="4"
                        fill="#102e3c"
                        stroke="#ebce9c"
                        strokeWidth=".8"
                      />
                      <text
                        x="89"
                        y={h.id <= 5 ? 115 : 117}
                        textAnchor="middle"
                        fontSize="14"
                        fontWeight="650"
                        fill="#fff4de"
                      >
                        {h.flat.code}
                      </text>
                      {h.twoStorey && (
                        <g transform="translate(129 91)">
                          <rect width="37" height="19" rx="3" fill="#eac58e" />
                          <text
                            x="18.5"
                            y="13"
                            fontSize="10"
                            fontWeight="700"
                            fill="#102e3c"
                            textAnchor="middle"
                          >
                            G+1
                          </text>
                        </g>
                      )}
                    </g>
                  </g>
                ))}
                <path
                  className="community-arrival-trace"
                  d="M38 310 H951"
                  stroke="#f1cf98"
                  strokeWidth="2"
                  strokeDasharray="6 15"
                  strokeLinecap="round"
                  fill="none"
                  pointerEvents="none"
                />
                <g
                  role="button"
                  tabIndex={0}
                  aria-label="Replay entrance"
                  className="community-gate-hotspot"
                  onClick={() => {
                    setPending(0);
                    setArrival(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setPending(0);
                      setArrival(0);
                    }
                  }}
                >
                  <rect
                    x="36"
                    y="299"
                    width="94"
                    height="22"
                    rx="3"
                    fill="#142d31dd"
                  />
                  <text
                    x="83"
                    y="314"
                    fill="#fff3da"
                    textAnchor="middle"
                    fontSize="12"
                  >
                    ENTRY GATE
                  </text>
                </g>
                <g pointerEvents="none">
                  <rect
                    x="409"
                    y="299"
                    width="182"
                    height="22"
                    rx="3"
                    fill="#142d31dd"
                  />
                  <text
                    x="500"
                    y="314"
                    fill="#fff3da"
                    textAnchor="middle"
                    fontSize="12"
                  >
                    COMMUNITY DRIVE
                  </text>
                </g>
                {pending > 0 && (
                  <HouseWalker
                    key={pending}
                    id={pending}
                    onArrive={() => select(pending)}
                  />
                )}
              </svg>
            )}
          </section>
          <div
            key={"panel-" + (selected?.id || 0)}
            className="av-panel community-panel"
          >
            <div className="av-label">SUNSET HOME / CONCEPT COLLECTION</div>
            <div className="av-line">
              <h1>
                {pending
                  ? "Walking to " + community[pending - 1].flat.code
                  : selected
                    ? selected.flat.code
                    : "Gated community"}
              </h1>
              {selected && (
                <div className="av-row">
                  <button
                    aria-label="Previous house"
                    onClick={() => animatedSelect(((selected.id + 8) % 10) + 1)}
                  >
                    <ArrowLeft />
                  </button>
                  <button
                    aria-label="Next house"
                    onClick={() => animatedSelect((selected.id % 10) + 1)}
                  >
                    <ArrowRight />
                  </button>
                </div>
              )}
            </div>
            {!selected && (
              <p>
                Ten private residences: six single-storey homes and four
                two-storey homes. Select a house to explore.
              </p>
            )}
            <label className="community-select">
              Choose a house
              <select
                value={pending || selected?.id || 0}
                disabled={!!pending}
                onChange={(e) => animatedSelect(+e.target.value)}
              >
                <option value={0}>Community master plan</option>
                {community.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.flat.code}
                    {h.twoStorey ? " · Two storeys" : ""}
                  </option>
                ))}
              </select>
            </label>
            {selected && activeFloor ? (
              <>
                <button
                  className="villa-reference"
                  onClick={() => setHouseStage("entrance")}
                  aria-label={"Show entrance for " + selected.flat.code}
                >
                  <img
                    key={selected.id}
                    src={selected.entrance}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.hidden = true;
                    }}
                  />
                  <span>
                    {selected.twoStorey ? "Duplex" : "Single storey"} · Entrance
                  </span>
                </button>
                <div className="av-facts">
                  {selected.twoStorey
                    ? "3 bedrooms total"
                    : activeFloor.flat.beds + " BHK"}{" "}
                  <span /> {activeFloor.flat.area} sq. ft.
                  {selected.twoStorey ? " / floor" : ""} <span />{" "}
                  {selected.flat.facing}
                </div>
                <p>
                  {selected.plot} ·{" "}
                  {selected.twoStorey
                    ? "Two-storey concept (G+1)"
                    : "Single-storey concept"}{" "}
                  · Illustrative layout
                </p>
                {selected.twoStorey && (
                  <div className="community-floor-select">
                    <strong>
                      3 bedrooms · 3 bathrooms · 2 balconies · 2 living areas ·
                      1 dining · 1 kitchen
                    </strong>
                    <span>
                      {floor === 0
                        ? "1 bedroom · 1 bathroom · living · dining · kitchen · balcony · stairs"
                        : "2 bedrooms · 2 bathrooms · family living · balcony · stairs"}
                    </span>
                    <strong>Choose a floor</strong>
                    <div>
                      {selected.floors.map((f, i) => (
                        <button
                          key={f.label}
                          aria-pressed={floor === i}
                          onClick={() => setFloor(i)}
                        >
                          {i === 0 ? (
                            <ArrowDown size={14} />
                          ) : (
                            <ArrowUp size={14} />
                          )}{" "}
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <button className="av-walk-btn" onClick={() => setView("360")}>
                  <Rotate3d size={18} /> 360° view <ArrowUpRight size={16} />
                </button>
                <button
                  className="av-walk-btn"
                  onClick={() => setView(model ? "walk" : "walk-photo")}
                >
                  <Footprints size={18} /> Manual walk{" "}
                  <ArrowUpRight size={16} />
                </button>
                <details className="house-measurements">
                  <summary>Room dimensions (m)</summary>
                  <div className="av-rooms">
                    {(selected.twoStorey
                      ? floor === 0
                        ? [
                            "Living room",
                            "Dining",
                            "Kitchen",
                            "Balcony 1",
                            "Bedroom 1",
                            "Bathroom 1",
                            "Stairs",
                          ]
                        : [
                            "Family living",
                            "Bedroom 2",
                            "Bedroom 3",
                            "Balcony 2",
                            "Bathroom 2",
                            "Bathroom 3",
                            "Stairs",
                          ]
                      : [
                          "Living room",
                          "Dining",
                          "Kitchen",
                          "Balcony",
                          "Bedroom 1",
                          "Bedroom 2",
                          "Bedroom 3",
                        ].slice(0, activeFloor.flat.beds + 4)
                    ).map((room, i) => (
                      <div key={room} style={{ display: "contents" }}>
                        <span>{room}</span>
                        <span>
                          {
                            (selected.twoStorey
                              ? floor === 0
                                ? [
                                    "4 × 4",
                                    "4 × 4.5",
                                    "4 × 4.5",
                                    "4 × 1.5",
                                    "4 × 4.5",
                                    "2.6 × 2.25",
                                    "2.2 × 2",
                                  ]
                                : [
                                    "4 × 4",
                                    "4 × 4.5",
                                    "4 × 4.5",
                                    "4 × 1.5",
                                    "2.6 × 2.25",
                                    "2.6 × 2.25",
                                    "2.2 × 2",
                                  ]
                              : [
                                  "4 × 4",
                                  "4 × 3.5",
                                  "4 × 4.5",
                                  "4 × 1.5",
                                  "4 × 4.5",
                                  "4 × 4.5",
                                  "4 × 4.5",
                                ])[i]
                          }{" "}
                          m
                        </span>
                      </div>
                    ))}
                  </div>
                </details>
                <div className="av-actions">
                  <button onClick={() => setBalcony(true)}>
                    <Sun size={16} /> Balcony view
                  </button>
                  <button
                    onClick={() =>
                      saved.includes(selected.id)
                        ? setSaved(saved.filter((id) => id !== selected.id))
                        : saved.length < 3
                          ? setSaved([...saved, selected.id])
                          : setCompare(true)
                    }
                  >
                    {saved.includes(selected.id) ? (
                      <Check size={16} />
                    ) : (
                      <Columns2 size={16} />
                    )}{" "}
                    {saved.includes(selected.id) ? "Saved" : "Compare"}
                  </button>
                </div>
                <button
                  className="community-secondary"
                  onClick={() => setHouseStage("garden")}
                >
                  <TreePine size={16} /> Go to Garden
                </button>
                <button
                  className="community-secondary"
                  onClick={() => setHouseStage("entrance")}
                >
                  Back to house entrance
                </button>
                <button
                  className="community-secondary"
                  onClick={() => select(0)}
                >
                  Return to master plan
                </button>
                <Link
                  className="av-primary"
                  to={
                    "/contact?" +
                    new URLSearchParams({
                      property: "sunset-home",
                      action: "Schedule a Visit",
                      unit: selected.flat.code,
                    })
                  }
                >
                  Schedule a visit <ArrowUpRight size={18} />
                </Link>
                <p className="av-note">
                  {selected.assetStatus}. Furnished renders, 2D plans and models
                  are illustrative concepts; duplex plans share the revised
                  floor geometry. Not surveyed plans or photographs.
                </p>
              </>
            ) : (
              <>
                {pending > 0 && (
                  <div className="walk-status" role="status">
                    <Footprints size={18} /> Follow the walking guide to{" "}
                    {community[pending - 1].flat.code}
                    <button
                      className="community-secondary"
                      onClick={() => select(pending)}
                    >
                      Skip walk · Go to entrance <ArrowRight size={14} />
                    </button>
                  </div>
                )}
                <div className="community-legend">
                  10 residences · 4 two-storey homes · Landscaped gardens ·
                  Private parking
                </div>
                <button
                  className="community-secondary"
                  onClick={() => {
                    setPending(0);
                    setArrival(0);
                  }}
                >
                  Replay entrance <ArrowRight size={15} />
                </button>
                <p className="av-note">
                  AI-generated architectural concept, not an actual site
                  photograph. Availability and dimensions are unconfirmed.
                </p>
              </>
            )}
          </div>
        </div>
      )}
      {compare && (
        <div
          className="community-overlay"
          role="dialog"
          aria-label="Compare homes"
        >
          <button onClick={() => setCompare(false)}>
            Close <X size={16} />
          </button>
          <h2>Compare homes</h2>
          {saved.length === 0 && (
            <p>Save up to three houses from their plans.</p>
          )}
          {saved.map((id) => (
            <div key={id}>
              <button
                onClick={() => {
                  setCompare(false);
                  animatedSelect(id);
                }}
              >
                {community[id - 1].flat.code} · {community[id - 1].flat.beds}{" "}
                BHK · {community[id - 1].flat.area} sq. ft.
              </button>{" "}
              <button onClick={() => setSaved(saved.filter((n) => n !== id))}>
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
      {view && selected && activeFloor && (
        <Suspense fallback={<p>Preparing immersive view…</p>}>
          <Visit
            key={`${selected.id}-${view}`}
            planImage={activeFloor.realistic}
            flat={activeFloor.flat}
            close={() => setView("")}
            choose={() => {}}
            initialGuided={view.startsWith("guided")}
            communityMode={
              view.startsWith("guided") ? "walk" : view.replace("-photo", "")
            }
            initialPhoto={view.endsWith("-photo") || view === "360"}
            floor={floor}
            floorCount={selected.floors.length}
            onFloorChange={setFloor}
          />
        </Suspense>
      )}
      {balcony && (
        <div
          className="community-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Balcony concept"
        >
          <button onClick={() => setBalcony(false)}>
            Close <X size={16} />
          </button>
          <img
            src={`${import.meta.env.BASE_URL}terrace.webp`}
            alt="Shared illustrative balcony view"
          />
          <p>Shared balcony concept image — placeholder.</p>
        </div>
      )}
    </div>
  );
}
