// Flat 2D map for the plot view built on Leaflet with free tiles: Esri World
// Imagery (satellite) and OpenStreetMap (streets). No API key is needed. The
// plot polygons from ./data.ts are georeferenced through ./geo.ts, so one map
// zooms continuously from a single plot out to roughly a 100 km radius.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { plots, blocks, byBlock, project, type Plot } from "./data";
import type { Controls } from "./PlotTour";
import {
  geo,
  minZoomFor,
  toLatLng,
  calibration,
  saveCalibration,
  resetCalibration,
} from "./geo";
import "./satelliteMap.css";

type Props = {
  block: string;
  plot?: Plot;
  hover?: Plot;
  light: (p?: Plot) => void;
  pick: (p: Plot) => void;
  controls: React.RefObject<Controls | null>;
  edge: boolean;
  onUnavailable: (reason: string) => void;
};
type Base = "satellite" | "streets";

const TILES = {
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution:
      "Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxNativeZoom: 19,
  },
  streets: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxNativeZoom: 19,
  },
  places: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    attribution: "",
    maxNativeZoom: 17,
  },
};
const ring = (p: Plot) => p.shape.map(toLatLng);
const bounds = (items: Plot[], padM = 0) => {
  const b = L.latLngBounds(items.flatMap(ring));
  if (!padM) return b;
  const d = padM / 111320;
  return L.latLngBounds(
    [b.getSouth() - d, b.getWest() - d],
    [b.getNorth() + d, b.getEast() + d],
  );
};
const label = (cls: string, text: string) =>
  L.divIcon({
    className: "lfLabelWrap",
    iconSize: [0, 0],
    html: `<div class="${cls}">${text}</div>`,
  });

export default function SatelliteMap(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  live.current = props;
  const g = useRef<{
    map: L.Map;
    polys: Map<Plot, L.Polygon>;
    edge: L.Polyline;
    base: Record<Base, L.TileLayer>;
    places: L.TileLayer;
    refresh: () => void;
  } | null>(null);
  const aligning = useRef(false);
  const [ready, setReady] = useState(false);
  const [base, setBase] = useState<Base>("satellite");
  // Alignment tool: only offered in development or with "align" in the URL.
  const canAlign = import.meta.env.DEV || location.href.includes("align");
  const [align, setAlign] = useState(false);
  const [cal, setCal] = useState(calibration);

  // Create the map once.
  useEffect(() => {
    const el = host.current!.querySelector<HTMLElement>(".lfCanvas")!;
    let map: L.Map;
    try {
      const d = geo.maxRadiusKm * 1.15 * 1000;
      const dLat = d / 111320,
        dLng = d / (111320 * Math.cos((geo.center.lat * Math.PI) / 180));
      map = L.map(el, {
        center: [geo.center.lat, geo.center.lng],
        zoom: 17,
        minZoom: minZoomFor(el.clientWidth),
        maxZoom: geo.maxZoom,
        zoomSnap: 0.25,
        zoomDelta: 1,
        wheelPxPerZoomLevel: 90,
        zoomControl: false,
        keyboard: false,
        preferCanvas: true,
        maxBounds: [
          [geo.center.lat - dLat, geo.center.lng - dLng],
          [geo.center.lat + dLat, geo.center.lng + dLng],
        ],
        maxBoundsViscosity: 0.7,
      });
    } catch (e) {
      live.current.onUnavailable((e as Error).message);
      return;
    }
    map.attributionControl.setPrefix(false);
    map.createPane("places").style.zIndex = "250";
    const mk = (t: (typeof TILES)[keyof typeof TILES], pane?: string) =>
      L.tileLayer(t.url, {
        attribution: t.attribution,
        maxNativeZoom: t.maxNativeZoom,
        maxZoom: geo.maxZoom,
        ...(pane ? { pane } : {}),
      });
    const baseLayers = {
      satellite: mk(TILES.satellite),
      streets: mk(TILES.streets),
    };
    const places = mk(TILES.places, "places");
    baseLayers.satellite.addTo(map);
    places.addTo(map);

    const polys = new Map<Plot, L.Polygon>();
    for (const p of plots) {
      const poly = L.polygon(ring(p), {
        color: "#ffffff",
        weight: 1,
        opacity: 0.7,
        fillColor: "#ffffff",
        fillOpacity: 0.06,
      }).addTo(map);
      poly.on("click", () => {
        if (!aligning.current) live.current.pick(p);
      });
      poly.on("mouseover", () => {
        if (!aligning.current) live.current.light(p);
      });
      poly.on("mouseout", () => live.current.light());
      polys.set(p, poly);
    }
    const edge = L.polyline([], {
      color: "#ff9d2e",
      weight: 4,
      interactive: false,
    });

    // Labels shown by zoom: project pin, block letters, plot numbers.
    const pin = L.marker([geo.center.lat, geo.center.lng], {
      icon: label("lfPin", project),
      keyboard: false,
    });
    pin.on("click", () =>
      map.fitBounds(bounds(plots, 40), { maxZoom: geo.maxZoom }),
    );
    const blockMarkers = blocks.map((b) =>
      L.marker(bounds(byBlock(b)).getCenter(), {
        icon: label("lfBlock", b),
        interactive: false,
      }),
    );
    const codeMarkers = plots.map((p) =>
      L.marker(toLatLng(p.center), {
        icon: label("lfCode", p.code),
        interactive: false,
      }),
    );
    const blockLayer = L.layerGroup(blockMarkers);
    const codeLayer = L.layerGroup(codeMarkers);
    // Re-project everything after the layout is re-aligned.
    const refresh = () => {
      plots.forEach((p, i) => {
        polys.get(p)!.setLatLngs(ring(p));
        codeMarkers[i].setLatLng(toLatLng(p.center));
      });
      blocks.forEach((b, i) =>
        blockMarkers[i].setLatLng(bounds(byBlock(b)).getCenter()),
      );
      pin.setLatLng([geo.center.lat, geo.center.lng]);
    };
    map.on("click", (e: L.LeafletMouseEvent) => {
      if (!aligning.current) return;
      geo.center = { lat: e.latlng.lat, lng: e.latlng.lng };
      saveCalibration();
      refresh();
      setCal(calibration());
    });
    const sync = () => {
      const z = map.getZoom();
      for (const [layer, on] of [
        [pin, z <= 15.5],
        [blockLayer, z > 15.5 && z <= 19.5],
        [codeLayer, z > 19.5],
      ] as const)
        on ? layer.addTo(map) : map.removeLayer(layer);
    };
    map.on("zoomend", sync);
    sync();

    if (import.meta.env.DEV)
      (window as unknown as { __plotMap?: L.Map }).__plotMap = map;
    g.current = { map, polys, edge, base: baseLayers, places, refresh };
    const ro = new ResizeObserver(() => {
      map.invalidateSize();
      map.setMinZoom(minZoomFor(el.clientWidth));
    });
    ro.observe(el);
    // Tiles that never load (offline, blocked) should not leave a blank map.
    let loaded = false,
      errors = 0;
    baseLayers.satellite.on("load", () => (loaded = true));
    baseLayers.satellite.on("tileerror", () => {
      if (++errors > 12 && !loaded) live.current.onUnavailable("tiles");
    });
    setReady(true);
    return () => {
      ro.disconnect();
      map.remove();
      g.current = null;
      live.current.controls.current = null;
    };
  }, []);

  // Alignment tool: nudge, rotate and scale the layout, or click the map to
  // place its centre. Values persist in this browser and are printed for geo.ts.
  const adjust = (f: () => void) => {
    f();
    saveCalibration();
    g.current?.refresh();
    setCal(calibration());
  };
  const nudge = (dn: number, de: number, m = 1) =>
    adjust(() => {
      geo.center = {
        lat: geo.center.lat + (dn * m) / 111320,
        lng:
          geo.center.lng +
          (de * m) / (111320 * Math.cos((geo.center.lat * Math.PI) / 180)),
      };
    });
  useEffect(() => {
    aligning.current = align;
    const c = g.current?.map.getContainer();
    if (c) c.style.cursor = align ? "crosshair" : "";
  }, [align]);

  // Basemap switch.
  useEffect(() => {
    const s = g.current;
    if (!ready || !s) return;
    const other: Base = base === "satellite" ? "streets" : "satellite";
    s.map.removeLayer(s.base[other]);
    s.base[base].addTo(s.map).bringToBack();
    if (base === "satellite") s.places.addTo(s.map);
    else s.map.removeLayer(s.places);
  }, [ready, base]);

  // Camera: fit the overview, block or plot whenever the route changes.
  useEffect(() => {
    const s = g.current;
    if (!ready || !s) return;
    const target = () => {
      const b = props.plot
        ? bounds([props.plot], 14)
        : props.block
          ? bounds(byBlock(props.block), 12)
          : bounds(plots, 34);
      s.map.fitBounds(b, {
        paddingTopLeft: [14, 64],
        paddingBottomRight: [14, 14],
        maxZoom: geo.maxZoom,
      });
    };
    target();
    props.controls.current = {
      zoom: (f) => (f > 1 ? s.map.zoomIn() : s.map.zoomOut()),
      reset: target,
    };
  }, [ready, props.block, props.plot, props.controls]);

  // Polygon styling follows block / plot / hover state.
  useEffect(() => {
    const s = g.current;
    if (!ready || !s) return;
    const active = props.hover || props.plot;
    const lit = active
      ? props.block
        ? [active]
        : byBlock(active.block)
      : props.block
        ? byBlock(props.block)
        : [];
    for (const [p, poly] of s.polys) {
      const on = lit.includes(p),
        chosen = props.plot === p,
        dim = !!props.block && p.block !== props.block;
      poly.setStyle({
        color: chosen ? "#ffdf9f" : on ? "#ffe2a6" : "#ffffff",
        weight: chosen ? 3 : on ? 2 : 1,
        opacity: dim ? 0.25 : on ? 1 : 0.7,
        fillColor: on ? "#ffdc81" : "#ffffff",
        fillOpacity: chosen ? 0.28 : on ? 0.16 : dim ? 0 : 0.06,
      });
      if (chosen) poly.bringToFront();
    }
    if (props.plot && props.edge) {
      const v = props.plot.shape,
        a = v[props.plot.front],
        b = v[(props.plot.front + 1) % v.length];
      s.edge.setLatLngs([toLatLng(a), toLatLng(b)]).addTo(s.map);
    } else s.map.removeLayer(s.edge);
  }, [ready, props.block, props.plot, props.hover, props.edge]);

  return (
    <div ref={host} className="lfRoot">
      <div
        className="lfCanvas"
        role="application"
        aria-label="Satellite map of The Meadows"
      />
      <div className="lfBase" role="group" aria-label="Map type">
        {(["satellite", "streets"] as Base[]).map((b) => (
          <button key={b} aria-pressed={base === b} onClick={() => setBase(b)}>
            {b === "satellite" ? "Satellite" : "Streets"}
          </button>
        ))}
      </div>
      <Link className="lfLoc" to="/location">
        Location &amp; nearby places
      </Link>
      {canAlign && (
        <div className="lfAlign">
          <button aria-pressed={align} onClick={() => setAlign(!align)}>
            Align layout
          </button>
          {align && (
            <div className="lfAlignBody">
              <p>Click the map to place the layout centre, or nudge it.</p>
              <div className="lfPad">
                <button onClick={() => nudge(1, 0)} aria-label="North 1 m">
                  ↑
                </button>
                <button onClick={() => nudge(0, -1)} aria-label="West 1 m">
                  ←
                </button>
                <button onClick={() => nudge(-1, 0)} aria-label="South 1 m">
                  ↓
                </button>
                <button onClick={() => nudge(0, 1)} aria-label="East 1 m">
                  →
                </button>
              </div>
              <label>
                Rotation {cal.rotationDeg}°
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={0.5}
                  value={cal.rotationDeg}
                  onChange={(e) =>
                    adjust(() => (geo.rotationDeg = +e.target.value))
                  }
                />
              </label>
              <label>
                Scale {cal.metersPerPixel} m/px
                <input
                  type="range"
                  min={0.1}
                  max={0.26}
                  step={0.001}
                  value={cal.metersPerPixel}
                  onChange={(e) =>
                    adjust(() => (geo.metersPerPixel = +e.target.value))
                  }
                />
              </label>
              <code>{JSON.stringify(cal)}</code>
              <button
                onClick={() => {
                  resetCalibration();
                  g.current?.refresh();
                  setCal(calibration());
                }}
              >
                Reset
              </button>
            </div>
          )}
        </div>
      )}
      {geo.illustrative && (
        <div className="lfNote">
          Plot layout position is illustrative, not surveyed
        </div>
      )}
    </div>
  );
}
