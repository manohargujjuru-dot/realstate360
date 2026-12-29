// DEMO DATA. Replace this file with surveyed project data later.
// The project coordinates, boundary, blocks and plot polygons are derived from
// the plot schedule in ../data.ts placed by ../geo.ts, which is an ILLUSTRATIVE
// alignment around the reference pin, not surveyed geometry. Plot availability
// below is sample data. Nearby places are NOT stored here: they come live from
// OpenStreetMap (see places.ts).
import { plots, blocks, byBlock, project, type Plot } from "../data";
import { geo, toLatLng } from "../geo";

export type Status = "Available" | "Booked" | "Sold";
export type LL = [number, number];

export const projectInfo = {
  name: "AG Builders – THE MEADOWS",
  location: "Anandapuram, Visakhapatnam",
  blurb:
    "A plotted residential community of 32 plots in four blocks, planned around wide internal roads and shaded avenues.",
  tourPath: "/tour/plots",
};
export const projectPoint = (): LL => [geo.center.lat, geo.center.lng];

// Sample availability: a repeatable mix so every state is visible.
const pattern: Status[] = [
  "Available",
  "Available",
  "Booked",
  "Available",
  "Sold",
  "Available",
  "Booked",
  "Sold",
];
export const statusOf = (p: Plot): Status =>
  pattern[(plots.indexOf(p) * 3 + 1) % pattern.length];

export const plotRing = (p: Plot): LL[] => p.shape.map(toLatLng);
function hull(points: LL[]): LL[] {
  const pts = [...points].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const cross = (o: LL, a: LL, b: LL) =>
    (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]);
  const build = (list: LL[]) => {
    const h: LL[] = [];
    for (const p of list) {
      while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0)
        h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  return [...build(pts), ...build(pts.reverse())];
}
export const blockBoundary = (b: string) => hull(byBlock(b).flatMap(plotRing));
export const projectBoundary = () => hull(plots.flatMap(plotRing));
export { plots, blocks, project };
