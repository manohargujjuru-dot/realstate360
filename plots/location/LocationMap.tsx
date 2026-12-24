// Full-screen location map for AVARA – The Meadows (React Leaflet, no API key).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Link, useNavigate } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MarkerClusterGroup } from "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import {
  Circle,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";
import {
  ArrowLeft,
  Bus,
  Eye,
  EyeOff,
  GraduationCap,
  Hospital,
  Landmark,
  Layers,
  LocateFixed,
  MapPin,
  Maximize2,
  Route,
  School,
  ShoppingBag,
  TrainFront,
  Trees,
  Utensils,
  X,
} from "lucide-react";
import { areaText, type Plot } from "../data";
import { geo, minZoomFor } from "../geo";
import { categories, byId, type CategoryId } from "./categories";
import { defaultBase, radiiKm, tileProviders, type Base } from "./config";
import {
  blockBoundary,
  blocks,
  plotRing,
  plots,
  projectBoundary,
  projectInfo,
  projectPoint,
  statusOf,
  type LL,
  type Status,
} from "./demoLocation";
import { fetchPlaces, type Place } from "./places";
import "./location.css";

const ICONS: Record<CategoryId, React.ComponentType<{ size?: number }>> = {
  hospital: Hospital,
  school: School,
  college: GraduationCap,
  bus: Bus,
  train: TrainFront,
  shopping: ShoppingBag,
  restaurant: Utensils,
  park: Trees,
  temple: Landmark,
  road: Route,
  landmark: MapPin,
};
const MAJOR = new Set<CategoryId>([
  "hospital",
  "train",
  "college",
  "landmark",
  "road",
  "shopping",
]);
const STATUS_COLOR: Record<Status, string> = {
  Available: "#4ade80",
  Booked: "#fb923c",
  Sold: "#ef4444",
};
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const km = (n: number) =>
  (n < 10 ? n.toFixed(1) : Math.round(n).toString()) + " km";

function placeIcon(p: Place, selected: boolean) {
  const c = byId[p.category],
    Icon = ICONS[p.category];
  return L.divIcon({
    className: "lmPlaceWrap",
    iconSize: [0, 0],
    html: `<div class="lmPlace ${MAJOR.has(p.category) ? "major" : "minor"} ${selected ? "sel" : ""}" style="--c:${c.color}"><span class="lmDot">${renderToStaticMarkup(<Icon size={14} />)}</span><span class="lmName">${esc(p.name)}</span></div>`,
  });
}
function popupHtml(p: Place) {
  const c = byId[p.category];
  const kind = p.id[0] === "n" ? "node" : p.id[0] === "w" ? "way" : "relation";
  return `<div class="lmPop"><small style="color:${c.color}">${esc(c.label.replace(/s$/, ""))}</small><b>${esc(p.name)}</b><div class="lmKm">${km(p.km)} from AVARA – The Meadows</div>${p.info
    .map((i) => `<div><span>${esc(i.label)}</span> ${esc(i.value)}</div>`)
    .join(
      "",
    )}<a href="https://www.openstreetmap.org/${kind}/${p.id.slice(1)}" target="_blank" rel="noopener">View on OpenStreetMap</a></div>`;
}
const projectIcon = L.divIcon({
  className: "lmPlaceWrap",
  iconSize: [0, 0],
  html: '<div class="lmProject"><span class="lmBadge"><svg viewBox="0 0 54 50" fill="none" stroke="currentColor" stroke-width="3.2"><path d="M2 46 27 3 52 46H41L27 21 13 46H2M8 46 27 12 46 46M18 46 27 30 36 46Z"/></svg></span><span class="lmProjName"><b>AVARA – THE MEADOWS</b><small>Anandapuram, Visakhapatnam</small></span></div>',
});
const codeIcon = (code: string) =>
  L.divIcon({
    className: "lmPlaceWrap",
    iconSize: [0, 0],
    html: `<div class="lmCode">${code}</div>`,
  });

type PlaceApi = { focus: (id: string) => void };
function PlaceLayer({
  places,
  selectedId,
  onSelect,
  api,
}: {
  places: Place[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  api: React.RefObject<PlaceApi | null>;
}) {
  const map = useMap();
  const markers = useRef(new Map<string, L.Marker>());
  const group = useRef<MarkerClusterGroup | null>(null);
  const by = useRef(new Map<string, Place>());
  const sel = useRef<string | null>(null);
  const pick = useRef(onSelect);
  pick.current = onSelect;

  useEffect(() => {
    const g = new MarkerClusterGroup({
      maxClusterRadius: 46,
      showCoverageOnHover: false,
      disableClusteringAtZoom: 17,
      spiderfyOnMaxZoom: false,
      chunkedLoading: true,
    });
    markers.current.clear();
    by.current.clear();
    for (const p of places) {
      const m = L.marker([p.lat, p.lng], {
        icon: placeIcon(p, false),
        title: p.name,
        riseOnHover: true,
      });
      m.bindPopup(popupHtml(p), { className: "lmPopup", offset: [0, -4] });
      m.on("click", () => pick.current(p.id));
      markers.current.set(p.id, m);
      by.current.set(p.id, p);
      g.addLayer(m);
    }
    map.addLayer(g as unknown as L.Layer);
    group.current = g;
    return () => {
      map.removeLayer(g as unknown as L.Layer);
    };
  }, [map, places]);

  useEffect(() => {
    for (const id of [sel.current, selectedId]) {
      const m = id && markers.current.get(id);
      if (m) m.setIcon(placeIcon(by.current.get(id!)!, id === selectedId));
    }
    sel.current = selectedId;
  }, [selectedId, places]);

  useEffect(() => {
    api.current = {
      focus: (id) => {
        const m = markers.current.get(id),
          g = group.current;
        if (!m || !g) return;
        map.flyTo(m.getLatLng(), Math.max(map.getZoom(), 16), {
          duration: 0.8,
        });
        map.once("moveend", () => g.zoomToShowLayer(m, () => m.openPopup()));
      },
    };
    return () => {
      api.current = null;
    };
  }, [map, api]);
  return null;
}

function Bridge({
  mapRef,
  setZoom,
}: {
  mapRef: React.RefObject<L.Map | null>;
  setZoom: (z: number) => void;
}) {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
    const apply = () => map.setMinZoom(minZoomFor(map.getSize().x));
    apply();
    map.on("resize", apply);
    setZoom(map.getZoom());
    return () => {
      map.off("resize", apply);
      mapRef.current = null;
    };
  }, [map, mapRef, setZoom]);
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  return null;
}

export default function LocationMap() {
  const navigate = useNavigate();
  const mapRef = useRef<L.Map | null>(null);
  const placeApi = useRef<PlaceApi | null>(null);
  const [zoom, setZoom] = useState(16);
  const [base, setBase] = useState<Base>(defaultBase);
  const [radius, setRadius] = useState<(typeof radiiKm)[number]>(5);
  const [places, setPlaces] = useState<Place[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [cats, setCats] = useState<Set<CategoryId>>(
    () => new Set(categories.map((c) => c.id)),
  );
  const [show, setShow] = useState(true);
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [plot, setPlot] = useState<Plot | null>(null);
  const [sheet, setSheet] = useState(false);
  const origin = projectPoint();
  const boundary = useMemo(projectBoundary, []);
  const blockShapes = useMemo(
    () => blocks.map((b) => [b, blockBoundary(b)] as const),
    [],
  );
  const d = geo.maxRadiusKm * 1.15 * 1000;
  const dLng = d / (111320 * Math.cos((origin[0] * Math.PI) / 180));
  const bounds: L.LatLngBoundsExpression = [
    [origin[0] - d / 111320, origin[1] - dLng],
    [origin[0] + d / 111320, origin[1] + dLng],
  ];

  useEffect(() => {
    document.title = "Location · " + projectInfo.name + " | Avara Builders";
  }, []);
  useEffect(() => {
    const ctl = { dead: false };
    setState("loading");
    fetchPlaces(origin, radius)
      .then((p) => {
        if (ctl.dead) return;
        setPlaces(p);
        setState("ready");
      })
      .catch(() => !ctl.dead && setState("error"));
    return () => {
      ctl.dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radius]);

  const fitProject = useCallback(() => {
    mapRef.current?.flyToBounds(L.latLngBounds(boundary), {
      padding: [60, 60],
      maxZoom: 18,
      duration: 0.8,
    });
  }, [boundary]);
  const resetView = () => mapRef.current?.flyTo(origin, 16, { duration: 0.8 });
  useEffect(() => {
    const t = setTimeout(fitProject, 150);
    return () => clearTimeout(t);
  }, [fitProject]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    mapRef.current?.flyToBounds(L.latLng(origin).toBounds(radius * 2000), {
      padding: [30, 30],
      duration: 0.8,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radius]);

  const shown = useMemo(
    () => places.filter((p) => p.km <= radius && cats.has(p.category)),
    [places, cats, radius],
  );
  const counts = useMemo(() => {
    const c: Partial<Record<CategoryId, number>> = {};
    for (const p of places)
      if (p.km <= radius) c[p.category] = (c[p.category] || 0) + 1;
    return c;
  }, [places, radius]);
  const chosen = places.find((p) => p.id === placeId) || null;
  const zoomClass =
    zoom < 11 ? "z0" : zoom < 13 ? "z1" : zoom < 14 ? "z2" : "z3";
  const prov = tileProviders[base];
  const listRef = useRef<HTMLUListElement>(null);

  function selectPlace(id: string, fromList: boolean) {
    setPlaceId(id);
    setPlot(null);
    if (fromList) placeApi.current?.focus(id);
    else
      requestAnimationFrame(() =>
        listRef.current
          ?.querySelector(`[data-id="${id}"]`)
          ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      );
  }
  function selectPlot(p: Plot) {
    setPlot(p);
    setPlaceId(null);
    setSheet(true);
  }
  const depth = plot ? Math.round(plot.area / plot.width) : 0;
  const plotStatus = plot ? statusOf(plot) : null;
  const allOn = cats.size === categories.length;

  return (
    <div className={"lm " + zoomClass + (sheet ? " sheetOpen" : "")}>
      <div className="lmMapWrap">
        <MapContainer
          center={origin}
          zoom={16}
          minZoom={minZoomFor(900)}
          maxZoom={geo.maxZoom}
          zoomSnap={0.25}
          zoomDelta={1}
          wheelPxPerZoomLevel={90}
          zoomControl={false}
          keyboard={false}
          maxBounds={bounds}
          maxBoundsViscosity={0.7}
          className="lmMap"
        >
          <Bridge mapRef={mapRef} setZoom={setZoom} />
          <TileLayer
            key={base}
            url={prov.url}
            attribution={prov.attribution}
            maxNativeZoom={prov.maxNativeZoom}
            maxZoom={geo.maxZoom}
          />
          <ZoomControl position="topleft" />
          <Circle
            center={origin}
            radius={radius * 1000}
            pathOptions={{
              color: "#f1d39e",
              weight: 1.5,
              dashArray: "6 8",
              fillOpacity: 0.025,
              interactive: false,
            }}
          />
          {chosen && (
            <Polyline
              positions={[origin, [chosen.lat, chosen.lng]]}
              pathOptions={{
                color: "#f1d39e",
                weight: 2,
                dashArray: "4 6",
                interactive: false,
              }}
            />
          )}
          <Polygon
            positions={boundary}
            pathOptions={{
              color: "#c9e265",
              weight: 3.5,
              fillColor: "#c9e265",
              fillOpacity: 0.06,
              interactive: false,
            }}
          />
          {zoom >= 15 &&
            blockShapes.map(([b, ring]) => (
              <Polygon
                key={b}
                positions={ring as LL[]}
                pathOptions={{
                  color: "#ffd36a",
                  weight: 2,
                  dashArray: "8 5",
                  fillOpacity: 0,
                  interactive: false,
                }}
              />
            ))}
          {zoom >= 16 &&
            plots.map((p) => {
              const st = statusOf(p),
                on = plot === p;
              return (
                <Polygon
                  key={p.code}
                  positions={plotRing(p)}
                  pathOptions={{
                    color: on ? "#ffdf9f" : "#ffffff",
                    weight: on ? 3.5 : 1,
                    opacity: on ? 1 : 0.85,
                    fillColor: on ? "#ffdf9f" : STATUS_COLOR[st],
                    fillOpacity: on ? 0.55 : 0.38,
                  }}
                  eventHandlers={{ click: () => selectPlot(p) }}
                />
              );
            })}
          {zoom >= 19.5 &&
            plots.map((p) => (
              <Marker
                key={p.code}
                position={plotRing(p).reduce<LL>(
                  (a, v, _, r) => [
                    a[0] + v[0] / r.length,
                    a[1] + v[1] / r.length,
                  ],
                  [0, 0],
                )}
                icon={codeIcon(p.code)}
                interactive={false}
              />
            ))}
          {show && (
            <PlaceLayer
              places={shown}
              selectedId={placeId}
              onSelect={(id) => selectPlace(id, false)}
              api={placeApi}
            />
          )}
          <Marker position={origin} icon={projectIcon} zIndexOffset={1000}>
            <Popup className="lmPopup" minWidth={240}>
              <div className="lmPop lmProjPop">
                <small>Residential plots</small>
                <b>{projectInfo.name}</b>
                <div className="lmKm">{projectInfo.location}</div>
                <p>{projectInfo.blurb}</p>
                <button onClick={() => navigate(projectInfo.tourPath)}>
                  View Project
                </button>
              </div>
            </Popup>
          </Marker>
        </MapContainer>

        <div className="lmTop">
          <Link
            to={projectInfo.tourPath}
            className="lmBack"
            aria-label="Back to plot view"
          >
            <ArrowLeft size={17} />
          </Link>
          <Link to="/" className="lmLogo" aria-label="Avara home">
            <svg
              viewBox="0 0 54 50"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M2 46 27 3 52 46H41L27 21 13 46H2M8 46 27 12 46 46M18 46 27 30 36 46Z" />
            </svg>
            <span>
              AVARA<small>THE MEADOWS · LOCATION</small>
            </span>
          </Link>
        </div>
        <div className="lmTools">
          {tileProviders.satellite.enabled && (
            <div className="lmSeg" role="group" aria-label="Map type">
              {(["map", "satellite"] as Base[]).map((b) => (
                <button
                  key={b}
                  aria-pressed={base === b}
                  onClick={() => setBase(b)}
                >
                  {b === "map" ? "Map" : "Satellite"}
                </button>
              ))}
            </div>
          )}
          <button
            className="lmIcon"
            onClick={() => setShow(!show)}
            aria-pressed={show}
            title="Show or hide nearby places"
          >
            {show ? <Eye size={17} /> : <EyeOff size={17} />}
            <span>Places</span>
          </button>
          <button
            className="lmIcon"
            onClick={fitProject}
            title="Fit project boundary"
          >
            <Maximize2 size={17} />
            <span>Boundary</span>
          </button>
          <button
            className="lmIcon"
            onClick={resetView}
            title="Reset to project location"
          >
            <LocateFixed size={17} />
            <span>Reset</span>
          </button>
          <button
            className="lmIcon lmOnlyMobile"
            onClick={() => setSheet(!sheet)}
          >
            <Layers size={17} />
            <span>List</span>
          </button>
        </div>
        <div className="lmLegend">
          {(Object.keys(STATUS_COLOR) as Status[]).map((s) => (
            <span key={s}>
              <i style={{ background: STATUS_COLOR[s] }} />
              {s}
            </span>
          ))}
          <em>
            Plot layout position is illustrative; availability is sample data.
          </em>
        </div>
      </div>

      <div
        className="lmPanel"
        role="complementary"
        aria-label="Places of interest"
      >
        <button
          className="lmGrab lmOnlyMobile"
          onClick={() => setSheet(!sheet)}
          aria-label="Toggle panel"
        />
        {plot && (
          <section className="lmPlot" aria-live="polite">
            <header>
              <div>
                <small>Block {plot.block}</small>
                <h2>Plot {plot.code}</h2>
              </div>
              <em style={{ background: STATUS_COLOR[plotStatus!] }}>
                {plotStatus}
              </em>
              <button
                onClick={() => setPlot(null)}
                aria-label="Close plot details"
              >
                <X size={16} />
              </button>
            </header>
            <dl>
              <div>
                <dt>Area</dt>
                <dd>{areaText(plot.area)}</dd>
              </div>
              <div>
                <dt>Dimensions</dt>
                <dd>
                  {plot.width} × {depth} ft
                </dd>
              </div>
              <div>
                <dt>Facing</dt>
                <dd>{plot.facing}</dd>
              </div>
              <div>
                <dt>Access</dt>
                <dd>{plot.access}</dd>
              </div>
            </dl>
            <Link to={plot.path}>Open this plot in the plot view</Link>
          </section>
        )}
        <h1>PLACES OF INTEREST</h1>
        <div className="lmRow">
          <label>
            Radius
            <select
              value={radius}
              onChange={(e) => setRadius(+e.target.value as typeof radius)}
            >
              {radiiKm.map((r) => (
                <option key={r} value={r}>
                  {r} KM
                </option>
              ))}
            </select>
          </label>
          <span className="lmCount">
            {state === "loading"
              ? "Loading…"
              : state === "error"
                ? "Unavailable"
                : shown.length + " places"}
          </span>
        </div>
        <div className="lmChips" role="group" aria-label="Categories">
          <button
            aria-pressed={allOn}
            onClick={() => setCats(new Set(categories.map((c) => c.id)))}
          >
            All
          </button>
          {categories
            .filter((c) => radius <= c.maxKm)
            .map((c) => {
              const Icon = ICONS[c.id];
              return (
                <button
                  key={c.id}
                  aria-pressed={!allOn && cats.has(c.id)}
                  onClick={() => setCats(new Set([c.id]))}
                >
                  <Icon size={13} /> {c.label}{" "}
                  <small>{counts[c.id] || 0}</small>
                </button>
              );
            })}
        </div>
        <ul ref={listRef} className="lmList">
          {state === "error" && (
            <li className="lmNote">
              Nearby places could not be loaded from OpenStreetMap right now.
              The map still works; try again later.
            </li>
          )}
          {state === "ready" && shown.length === 0 && (
            <li className="lmNote">
              No named places found for this selection in the chosen radius.
            </li>
          )}
          {shown.slice(0, 300).map((p) => {
            const Icon = ICONS[p.category];
            return (
              <li key={p.id}>
                <button
                  data-id={p.id}
                  className={placeId === p.id ? "on" : ""}
                  onClick={() => selectPlace(p.id, true)}
                  style={
                    { "--c": byId[p.category].color } as React.CSSProperties
                  }
                >
                  <span className="lmDot">
                    <Icon size={14} />
                  </span>
                  <span className="lmLn">
                    <b>{p.name}</b>
                    <small>{byId[p.category].label.replace(/s$/, "")}</small>
                  </span>
                  <span className="lmDist">{km(p.km)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="lmCredit">
          Places: © OpenStreetMap contributors (ODbL), via Overpass. Distances
          are straight-line from the project.
        </p>
      </div>
    </div>
  );
}
