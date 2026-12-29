import { homes } from "../data/inventory";
// Demonstration geometry. SVG coordinates are in intrinsic image pixels.
export const towers = [
  {
    id: "A",
    shape: "206,77 247,77 247,55 501,55 542,77 572,121 572,833 531,857 206,857",
  },
  {
    id: "B",
    shape: "720,76 757,76 757,55 1021,55 1021,76 1062,76 1062,857 720,857",
  },
  {
    id: "C",
    shape:
      "1207,120 1237,76 1270,55 1534,55 1534,76 1582,76 1582,857 1241,857 1207,833",
  },
];
export const slabs = [
  90, 160, 225, 286, 350, 412, 474, 536, 598, 660, 721, 783, 845, 907,
];
export const levels = slabs.slice(1).map((_, i) => slabs.length - 1 - i);
export const units = [1, 2, 3, 4];
export const base = "/tour/horizon";
export const unitPath = (tower: string, level: number, pos: number) =>
  [base, tower, level, pos].join("/");
export function apartment(tower: string, level: number, pos: number) {
  const large = pos % 2 === 0;
  const home = homes.find((h) => h.slug === "terrace-home")!;
  const code = tower + "–" + level + String(pos).padStart(2, "0");
  return {
    home,
    code,
    tower,
    level,
    pos,
    beds: large ? 3 : 2,
    area: large ? "1,356" : "1,163",
    facing: pos < 3 ? "South" : "North",
    path: unitPath(tower, level, pos),
    summary: "Tower " + tower + " · Floor " + level + " · " + code,
  };
}
export type Flat = ReturnType<typeof apartment>;
