import { homes } from "../data/inventory";
export const units = [1, 2, 3, 4];
export function apartment(tower: string, level: number, pos: number) {
  const large = pos % 2 === 0;
  const home = homes.find((h) => h.slug === "sunset-home")!;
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
    path: "/tour/sunset-community",
    summary: "Tower " + tower + " · Floor " + level + " · " + code,
  };
}
export type Flat = ReturnType<typeof apartment> & {
  duplex?: "ground" | "upper";
};
