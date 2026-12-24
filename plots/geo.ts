// Georeferencing for the plot layout (free OpenStreetMap / Esri imagery tiles). Edit this file to move or rescale the
// layout. The plot shapes in ./data.ts are pixel coordinates on a 1344 × 756
// plate; `anchor` is the plate point that sits on `center`.
//
// IMPORTANT: until a licensed survey is supplied, the placement below is an
// ILLUSTRATIVE alignment around the reference pin, not surveyed geometry.
import type { Point } from "./data";

const defaults = {
  // Reference location supplied for The Meadows (decimal degrees).
  center: { lat: 17.904391, lng: 83.35989 },
  // Plate pixel that maps onto `center`.
  anchor: [672, 378] as Point,
  // Ground scale of the plate. Plot 3,250 sq ft ≈ 50 ft wide over ~93 px.
  metersPerPixel: 0.17,
  // Clockwise rotation of the plate against true north, in degrees.
  rotationDeg: 0,
  // Wide-view limit: roughly this radius around the project.
  maxRadiusKm: 100,
  // Closest zoom. Tiles are native to ~19 and are enlarged beyond that.
  maxZoom: 21,
  illustrative: true,
};
export const geo = { ...defaults, center: { ...defaults.center } };
const KEY = "avara.plots.geo";
// Calibration saved in this browser by the "Align layout" tool overrides the
// defaults above. Copy the printed values into `defaults` to make it permanent.
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || "null");
  if (saved) {
    geo.center = { lat: +saved.lat, lng: +saved.lng };
    geo.rotationDeg = +saved.rotationDeg;
    geo.metersPerPixel = +saved.metersPerPixel;
    geo.illustrative = false;
  }
} catch {}
export const calibration = () => ({
  lat: +geo.center.lat.toFixed(6),
  lng: +geo.center.lng.toFixed(6),
  rotationDeg: +geo.rotationDeg.toFixed(2),
  metersPerPixel: +geo.metersPerPixel.toFixed(4),
});
export function saveCalibration() {
  try {
    localStorage.setItem(KEY, JSON.stringify(calibration()));
  } catch {}
  geo.illustrative = false;
}
export function resetCalibration() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
  geo.center = { ...defaults.center };
  geo.rotationDeg = defaults.rotationDeg;
  geo.metersPerPixel = defaults.metersPerPixel;
  geo.illustrative = defaults.illustrative;
}

const M_PER_DEG = 111320;
export function toLatLng([x, y]: Point): [number, number] {
  const t = (geo.rotationDeg * Math.PI) / 180;
  const dx = (x - geo.anchor[0]) * geo.metersPerPixel,
    dy = (y - geo.anchor[1]) * geo.metersPerPixel;
  const east = dx * Math.cos(t) - dy * Math.sin(t),
    south = dx * Math.sin(t) + dy * Math.cos(t);
  const lat = geo.center.lat - south / M_PER_DEG;
  return [
    lat,
    geo.center.lng +
      east / (M_PER_DEG * Math.cos((geo.center.lat * Math.PI) / 180)),
  ];
}

// Zoom (quarter steps) whose viewport width spans about 2 × maxRadiusKm.
export function minZoomFor(widthPx: number) {
  const lat = (geo.center.lat * Math.PI) / 180;
  const z = Math.log2(
    (156543.03392 * Math.cos(lat) * Math.max(320, widthPx)) /
      (geo.maxRadiusKm * 2000),
  );
  return Math.max(3, Math.round(z * 4) / 4);
}
