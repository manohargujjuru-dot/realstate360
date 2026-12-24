import type { Part } from "./geometry";
import type { Face } from "./SoftwareVisit";
import { rise } from "./DuplexWalk";

// Door widths and jambs follow the openings in the two plans.
type Opening = [string, number, number, number, boolean?, number?];
export function openings(w: number, duplex: boolean, upper: boolean) {
  const s = w - 8;
  const list: Opening[] = [["Balcony", s + 2, 1.52, duplex ? 0.92 : 1, true]];
  if (!upper) list.push(["Entrance", s + 2, 9, 0.98, true]);
  if (duplex) {
    list.push(
      [upper ? "Bedroom 2" : "Bedroom 1", 4, 3.7, 0.96],
      [upper ? "Bathroom 2" : "Bathroom 1", 2.6, 5.52, 0.96, false, 1],
    );
    if (upper)
      list.push(
        ["Bedroom 3", 8, 3.7, 0.96],
        ["Bathroom 3", 9.4, 5.52, 0.96, false, 1],
      );
  } else {
    list.push(
      ["Bedroom 1", s + 4, 3.775, 0.91],
      ["Kitchen", s + 4, 6.385, 1.11, false, 1],
    );
    if (w === 14)
      list.push(
        ["Bathroom 1", 4, 1.17, 0.66, false, 1],
        ["Bathroom 2", 6, 3.38, 0.98],
        ["Bedroom 3", 4, 5.365, 1.39, false, 1],
        ["Bedroom 2", 3.43, 4.5, 0.84, true],
      );
    else
      list.push(
        ["Bedroom 2", 4, 3.685, 0.95],
        ["Bathroom 1", 2.6, 6.01, 0.9, false, 1],
        ["Bathroom 2", 2.6, 8.365, 0.87],
      );
  }
  return list;
}
export function installDoors(
  w: number,
  duplex: boolean,
  mirror: boolean,
  build: (parts: Part[]) => Face[],
  faces: Face[],
) {
  const doors = [0, ...(duplex ? [1] : [])].flatMap((level) =>
    openings(w, duplex, !!level).map(
      ([name, x, z, width, horizontal = false, dir = -1]) => {
        const patio = name === "Balcony",
          top = patio ? 2.56 : 2.28;
        const fixed: Part[] = [],
          leaf: Part[] = [];
        function box(
          parts: Part[],
          u: number,
          v: number,
          b: number,
          a: number,
          d: number,
          h: number,
          c: string,
          wood = false,
        ) {
          parts.push([
            x + (horizontal ? u : v),
            z + (horizontal ? v : u),
            horizontal ? a : d,
            horizontal ? d : a,
            h,
            b + level * rise,
            c,
            wood ? "timber" : undefined,
          ]);
        }
        const half = width / 2,
          dark = "#473124",
          brass = "#cfab71";
        if (!patio && (duplex || name === "Kitchen")) {
          box(
            fixed,
            -half - 0.05,
            -0.06,
            top,
            width + 0.1,
            0.12,
            3 - top,
            "#eee8dc",
          );
          for (const u of [-half, half - 0.04])
            box(fixed, u, -0.078, 0, 0.04, 0.156, top, dark, true);
        }
        box(fixed, -half, -0.083, top - 0.046, width, 0.166, 0.046, dark, true);
        if (patio) {
          for (const u of [-half, half - 0.045])
            box(leaf, u, -0.026, 0.02, 0.045, 0.052, top - 0.07, "#354546");
          for (const b of [0.02, 1.01, top - 0.12])
            box(leaf, -half, -0.026, b, width, 0.052, 0.065, "#354546");
          for (const u of [-1.46, -half - 0.035, half, 1.42])
            box(fixed, u, -0.043, 0, 0.04, 0.086, top, "#394545");
        } else {
          box(
            leaf,
            -half,
            -0.022,
            0.022,
            width,
            0.044,
            top - 0.07,
            "#956345",
            true,
          );
          for (const side of [-1, 1]) {
            for (let j = 1; j < 4; j++)
              box(
                leaf,
                -half + (j * width) / 4,
                side * 0.0235 - 0.001,
                0.025,
                0.009,
                0.002,
                top - 0.08,
                "#68432c",
              );
            box(
              leaf,
              dir * (half - 0.21),
              side * 0.026 - 0.002,
              0.03,
              0.009,
              0.004,
              top - 0.09,
              brass,
            );
          }
        }
        for (const side of [-1, 1]) {
          const u = -dir * (half - (patio ? 0.065 : 0.12));
          box(
            leaf,
            u - 0.028,
            side * 0.031 - 0.005,
            0.88,
            0.056,
            0.01,
            0.34,
            dark,
          );
          box(
            leaf,
            u - 0.011,
            side * 0.039 - 0.004,
            0.9,
            0.022,
            0.008,
            0.3,
            brass,
          );
        }
        faces.push(...build(fixed));
        const panels = build(leaf);
        const axis = horizontal ? 0 : 2;
        const vertices = panels.flatMap((f) => {
          f.movable = true;
          return f.vertices.map((p) => ({ p, origin: p[axis] }));
        });
        faces.push(...panels);
        return {
          name,
          level,
          x,
          z,
          width,
          horizontal,
          hold: 0,
          open: name === "Entrance",
          t: name === "Entrance" ? 1 : 0,
          update(t: number) {
            const delta =
              dir *
              width *
              (horizontal && mirror ? -1 : 1) *
              t *
              t *
              (3 - 2 * t);
            for (const { p, origin } of vertices) p[axis] = origin + delta;
          },
          near(a: number, b: number, r: number) {
            return (
              Math.abs(horizontal ? b - z : a - x) < r &&
              Math.abs(horizontal ? a - x : b - z) < half + r
            );
          },
        };
      },
    ),
  );
  for (const door of doors) door.update(door.t);
  return doors;
}
