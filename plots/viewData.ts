import { plots as inventory, mid, type Plot, type Point } from "./data";
export * from "./data";

// Centreline shared by both map plates, the 3D terrain and the panorama baker.
// Tangent arcs keep the footpaths parallel through each change of direction.
function bend(
  x: number,
  y: number,
  r: number,
  start: number,
  end: number,
): Point[] {
  return Array.from({ length: 25 }, (_, i) => {
    const a = start + ((end - start) * i) / 24;
    return [x + r * Math.cos(a), y + r * Math.sin(a)] as Point;
  });
}
const rearAngle = Math.atan2(30, 91);
const rearBends = [
  ...bend(134, 542, 25, Math.PI, Math.PI / 2),
  ...bend(290, 593, 26, -Math.PI / 2, -rearAngle),
];
// The last bend wraps the southwest corner of C107 and runs parallel to
// the southern boundaries of C107 and C108 until the main road centreline.
export const siteHeight = 800;
const southAngle = Math.atan2(58, 213);
const corner = bend(
  387,
  722,
  25.8,
  Math.PI - rearAngle,
  Math.PI / 2 - southAngle,
);
const junction: Point = [
  651,
  722 + 25.8 / Math.cos(southAngle) - (651 - 387) * Math.tan(southAngle),
];
function rearRoute(start: number): Point[] {
  return [[109, start], ...rearBends, ...corner, junction];
}
export const rearAccess = {
  feet: 24,
  width: 50,
  points: rearRoute(-12),
  aerial: rearRoute(455),
  plan: rearRoute(451),
  junction,
  main: [[500, -15], [500, 380], [530, 438], junction, [730, 832]] as Point[],
};

// The proposed road belongs to the visual tour. Keep the original survey
// attributes for Satellite and for consumers outside the tour.
export const plots: Plot[] = inventory.map((plot) => {
  if (plot.code !== "C105" && plot.code !== "C107") return plot;
  const front = 3;
  const access = rearAccess.feet + " ft road (proposed)";
  return {
    ...plot,
    front,
    edge: mid(plot.shape[front], plot.shape[(front + 1) % plot.shape.length]),
    road: rearAccess.feet,
    facing: "West-southwest",
    access,
    summary: plot.summary.replace(plot.access, access),
  };
});
export const byBlock = (block: string) => plots.filter((p) => p.block === block);
