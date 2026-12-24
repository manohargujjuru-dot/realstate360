// Single geometry definition for the 3D cutaway and the overhead fallback.
// Plan coordinates use metres. Height is measured up from the finished floor.
export type Part = [
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  base: number,
  color: string,
  finish?: "soft" | "round" | "oval" | "glass" | "timber" | "floor" | "glow",
  yaw?: number,
  tilt?: number,
];
import { duplexLayout, type DuplexLevel } from "./DuplexLayout";
export function layout(large: boolean, duplex?:DuplexLevel) {
  if(duplex)return duplexLayout(duplex);
  const s = large ? 6 : 4,
    w = s + 8,
    parts: Part[] = [];
  const box = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    c: string,
    b = 0,
    finish?: Part[7],
    yaw = 0,
    tilt = 0,
  ) => parts.push([x, z, w, d, h, b, c, finish, yaw, tilt]);
  const wall = (x: number, z: number, a: number, b: number) => {
    box(x - 0.065, z - 0.065, a + 0.13, b + 0.13, 1.65, "#eeeae2");
    box(x - 0.068, z - 0.068, a + 0.136, b + 0.136, 0.04, "#211f20", 1.65);
  };
  const wood = "#875e42",
    ivory = "#f7f2e8",
    teal = "#405956",
    stone = "#ada697",
    dark = "#304148";
  box(0, 0, w, 9, 0.3, "#ded4c4", -0.31);
  // Floor finishes are baked into a shared surface for each plan.
  box(0, 0, w, 9, 0.018, "#e1d4c1", 0, "floor");
  const brass = "#bf9455",
    walnut = "#583927";
  function plant(x: number, z: number) {
    box(x, z, 0.39, 0.39, 0.38, "#aa8767", 0.02, "round");
    box(x + 0.02, z + 0.02, 0.35, 0.35, 0.02, "#33261e", 0.4, "round");
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4,
        r = 0.08 + (0.12 * (i % 4)) / 3;
      box(
        x + 0.13 + r * Math.sin(a),
        z + 0.15 + r * Math.cos(a),
        0.13,
        0.085,
        0.43 + 0.22 * Math.sin(i * 7),
        ["#38532b", "#769346", "#516a33", "#294629"][i % 4],
        0.41,
        "oval",
        a,
        0.28 + r * 3.6,
      );
    }
  }
  function bed(x: number, z: number) {
    const accent = x ? "#755445" : z ? "#455064" : "#395455";
    box(x + 0.81, z + 0.12, 2.38, 0.15, 1.05, "#6d5e51", 0, "soft");
    for (let i = 0; i < 9; i++)
      box(
        x + 0.83 + i * 0.26,
        z + 0.25,
        0.248,
        0.08,
        0.85,
        "#958273",
        0.19,
        "soft",
      );
    box(x + 1, z + 0.29, 2, 2.28, 0.34, walnut, 0, "soft");
    box(x + 0.99, z + 0.3, 2.02, 2.25, 0.23, ivory, 0.32, "soft");
    box(x + 0.96, z + 0.96, 2.08, 1.66, 0.19, "#e7ded2", 0.48, "soft");
    box(x + 0.96, z + 0.98, 2.08, 0.24, 0.11, ivory, 0.62, "soft");
    box(x + 0.93, z + 1.94, 2.14, 0.56, 0.1, accent, 0.61, "soft");
    for (const i of [0, 1, 2, 12, 13])
      box(x + 0.94, z + 1.99 + i * 0.033, 2.12, 0.009, 0.009, "#d3b587", 0.707);
    for (const edge of [0.945, 3.01])
      box(x + edge, z + 1.95, 0.05, 0.56, 0.35, accent, 0.32, "soft");
    for (const v of [1.1, 2.04]) {
      box(
        x + v,
        z + 0.38,
        0.86,
        0.51,
        0.21,
        "#fffdf7",
        0.53,
        "soft",
        v < 2 ? 0.04 : -0.04,
      );
      box(
        x + v + 0.19,
        z + 0.72,
        0.49,
        0.3,
        0.27,
        accent,
        0.59,
        "soft",
        v < 2 ? -0.1 : 0.1,
      );
    }
    for (const v of [0.26, 3.18]) {
      if (z > 0 && v > 3) continue;
      box(x + v, z + 0.22, 0.56, 0.58, 0.51, wood, 0.02, "timber");
      box(x + v + 0.18, z + 0.41, 0.2, 0.2, 0.06, brass, 0.53, "round");
      box(x + v + 0.25, z + 0.48, 0.06, 0.06, 0.25, brass, 0.56, "round");
      box(x + v + 0.125, z + 0.355, 0.31, 0.31, 0.24, "#ffe3aa", 0.76, "glow");
    }
    for (let i = 0; i < 4; i++) {
      box(
        x + (x ? 1.4 : large && z === 0 ? 0.1 : 0.19) + i * 0.59,
        z + 3.77,
        0.582,
        0.58,
        1.36,
        "#765642",
        0.02,
        "timber",
      );
      box(
        x +
          (x ? 1.4 : large && z === 0 ? 0.1 : 0.19) +
          i * 0.59 +
          (i % 2 ? 0.05 : 0.5),
        z + 3.74,
        0.02,
        0.04,
        0.52,
        brass,
        0.58,
      );
    }
    // Side glazing with bronze mullions and gathered curtains
    const edge = x ? x + 3.92 : x + 0.08;
    for (const v of [0.68, 2.89])
      for (let i = 0; i < 6; i++)
        box(
          edge - 0.08,
          z + v + i * 0.054,
          0.17,
          0.09,
          1.5,
          i % 2 ? "#d2bfaa" : "#f1e8db",
          0.04,
          "round",
        );
  }
  bed(0, 0);
  bed(s + 4, 0);
  if (large) bed(0, 4.5);
  // Bathrooms, basin and shower
  function bath(x: number, z: number, bw: number) {
    box(x + 0.15, z + 0.16, 0.85, 1.85, 0.05, "#dbe2df", 0.035);
    box(x + 1, z + 0.16, 0.045, 1.15, 0.8, "#83a3ac", 0.06, "glass");
    box(x + 1.24, z + 0.18, 0.51, 0.74, 0.47, ivory, 0, "soft");
    box(x + 1.22, z + 1.52, 0.54, 0.53, 0.72, wood, 0, "timber");
    box(x + 1.24, z + 1.54, 0.5, 0.48, 0.14, ivory, 0.72, "oval");
    box(x + 1.31, z + 1.61, 0.36, 0.34, 0.04, "#bab9af", 0.84, "oval");
    box(x + 1.32, z + 0.38, 0.35, 0.43, 0.04, "#a7a69e", 0.46, "oval");
    box(x + 0.48, z + 0.38, 0.14, 0.14, 0.02, dark, 0.09, "round");
  }
  const bx = large ? 4 : 0,
    bz = large ? 0 : 4.5;
  const start = parts.length;
  bath(bx, bz, large ? 2 : 2.6);
  if (large) {
    // Mirror the fittings so the first bathroom opens from the bedroom.
    for (const part of parts.slice(start))
      part[0] = 2 * bx + 2 - part[0] - part[2];
  }
  bath(bx, bz + 2.25, large ? 2 : 2.6);
  wall(bx, bz + 2.25, large ? 2 : 2.6, 0);
  if (!large) {
    wall(2.6, 4.5, 0, 1);
    wall(2.6, 6.52, 0, 1.35);
    wall(2.6, 8.86, 0, 0.14);
  }
  // Kitchen
  box(w - 3.88, 8.24, 3.8, 0.68, 0.86, wood);
  box(w - 0.76, 4.65, 0.68, 4.23, 0.86, wood);
  box(w - 3.88, 8.22, 3.8, 0.7, 0.06, ivory, 0.86);
  box(w - 0.78, 4.65, 0.7, 4.23, 0.06, ivory, 0.86);
  box(w - 0.71, 5.1, 0.56, 1, 0.04, dark, 0.93);
  box(w - 2.6, 8.32, 1, 0.46, 0.04, stone, 0.93);
  box(w - 3.85, 4.66, 0.88, 0.86, 1.05, stone);

  for (const a of [5.32, 5.77])
    for (const x of [w - 0.59, w - 0.36])
      box(x, a, 0.18, 0.18, 0.02, "#667072", 0.97, "round");
  for (let i = 0; i < 2; i++)
    box(w - 2.54 + i * 0.47, 8.36, 0.4, 0.37, 0.03, "#5d6464", 0.97, "soft");
  box(w - 2.12, 8.74, 0.05, 0.05, 0.34, brass, 0.93, "round");
  box(w - 2.12, 8.55, 0.05, 0.24, 0.04, brass, 1.25);
  for (let i = 0; i < 5; i++)
    box(w - 3.77 + i * 0.6, 8.21, 0.58, 0.04, 0.78, "#725441", 0.05, "timber");
  // Living suite and media console
  box(s + 0.34 + 0.53, 2.1, 1.05, 2.88, 0.32, "#766b60", 0.07, "soft");
  box(s + 0.34 + 0.5, 2.08, 0.27, 2.92, 0.79, "#aa9d8e", 0.07, "soft");
  for (let i = 0; i < 3; i++) {
    box(
      s + 0.34 + 0.74,
      2.26 + i * 0.86,
      0.85,
      0.835,
      0.22,
      "#ddd2be",
      0.34,
      "soft",
    );
    box(
      s + 0.34 + 0.64,
      2.26 + i * 0.86,
      0.32,
      0.835,
      0.45,
      "#c8bcaa",
      0.46,
      "soft",
    );
  }
  for (const v of [2.08, 4.82])
    box(s + 0.34 + 0.5, v, 1.1, 0.2, 0.62, "#c8bcaa", 0.07, "soft");
  for (const v of [2.37, 4.29])
    box(
      s + 0.34 + 0.86,
      v,
      0.38,
      0.42,
      0.37,
      teal,
      0.53,
      "soft",
      v < 3 ? 0.3 : -0.3,
    );
  for (const [x, z, d, h] of [
    [2.02, 2.93, 0.86, 0.4],
    [2.41, 3.77, 0.58, 0.31],
  ]) {
    box(s + x + 0.1, z + 0.1, d - 0.2, d - 0.2, h, walnut, 0, "round");
    box(s + x, z, d, d, 0.06, ivory, h, "round");
    box(
      s + x + 0.02,
      z + 0.02,
      d - 0.04,
      d - 0.04,
      0.01,
      "#b29772",
      h + 0.06,
      "round",
    );
  }
  box(s + 2.25, 3.26, 0.31, 0.22, 0.06, ivory, 0.47, "soft", 0.22);
  box(s + 3.45, 1.66, 0.42, 1.5, 0.42, wood, 0, "timber");
  box(s + 3.77, 1.7, 0.07, 1.44, 0.86, "#181b1d", 0.57);
  // Dining chairs, table, ceramic plates and a centrepiece
  for (const x of [1.19, 2.78])
    for (const z of [6.26, 6.91]) box(s + x, z, 0.075, 0.075, 0.74, walnut);
  box(s + 1.05, 6.16, 1.95, 0.93, 0.09, wood, 0.73, "timber");
  for (let i = 0; i < 3; i++)
    for (const z of [5.69, 7.11]) {
      const x = s + 1.15 + i * 0.63;
      for (const a of [0.04, 0.39])
        for (const b of [0.04, 0.36])
          box(x + a, z + b, 0.032, 0.032, 0.44, walnut);
      box(x, z, 0.45, 0.43, 0.11, teal, 0.41, "soft");
      box(x, z + (z < 6 ? 0 : 0.37), 0.45, 0.07, 0.43, teal, 0.46, "soft");
      box(
        x + 0.09,
        z < 6 ? 6.23 : 6.75,
        0.27,
        0.27,
        0.02,
        ivory,
        0.82,
        "round",
      );
    }
  box(s + 1.89, 6.52, 0.23, 0.23, 0.26, brass, 0.82, "oval");
  for (let i = 0; i < 7; i++)
    box(
      s + 1.94 + 0.085 * Math.sin(i),
      6.57 + 0.085 * Math.cos(i),
      0.14,
      0.14,
      0.14,
      ivory,
      1,
      "oval",
    );
  plant(s + 3.24, 0.12);
  plant(s + 0.27, 0.32);
  plant(s + 4.24, 0.87);
  box(s + 1.72, 0.19, 0.65, 0.55, 0.47, ivory, 0, "round");
  for (const x of [1, 2.55]) {
    box(s + x, 0.56, 0.5, 0.55, 0.36, stone, 0, "soft");
    box(s + x, 0.51, 0.5, 0.1, 0.75, wood, 0, "soft");
  }
  // Exterior and internal partitions with door and window openings
  for (const x of [0, w]) {
    const windowAt = (z: number) => {
      box(x - 0.065, z, 0.13, 2.5, 0.52, "#eeeae2");
      box(x - 0.02, z, 0.04, 2.5, 1.08, "#95c4cc", 0.52, "glass");
      for (const v of [0, 1.25, 2.46])
        box(x - 0.04, z + v, 0.08, 0.04, 1.14, dark, 0.52);
      box(x - 0.06, z, 0.12, 2.5, 0.04, dark, 1.62);
    };
    wall(x, 0, 0, 0.7);
    windowAt(0.7);
    if (large && x === 0) {
      wall(x, 3.2, 0, 2);
      windowAt(5.2);
      wall(x, 7.7, 0, 1.3);
    } else wall(x, 3.2, 0, 5.8);
  }
  wall(0, 9, s + 1.45, 0);
  wall(s + 2.55, 9, w - s - 2.55, 0);
  wall(0, 0, s, 0);
  wall(s + 4, 0, 4, 0);
  box(s, 0, 4, 0.055, 0.95, "#7fabb3", 0, "glass");
  box(s, 0, 4, 0.055, 0.05, dark, 0.95);
  wall(s, 1.5, 0.5, 0);
  wall(s + 3.5, 1.5, 0.5, 0);
  box(s + 0.5, 1.5, 1, 0.06, 1.46, "#87a8ab", 0, "glass");
  box(s + 2.5, 1.5, 1, 0.06, 1.46, "#87a8ab", 0, "glass");
  for (const x of [0.5, 1.5, 2.5, 3.5])
    box(s + x, 1.48, 0.047, 0.08, 1.5, dark);
  for (const x of [0.42, 3.23])
    for (let i = 0; i < 7; i++)
      box(
        s + x + i * 0.05,
        1.54,
        0.085,
        0.14,
        1.53,
        i % 2 ? "#dacdbb" : "#eee8db",
        0,
        "round",
      );
  wall(s + 4, 0, 0, 3.26);
  wall(s + 4, 4.29, 0, 1.48);
  wall(s + 4, 7, 0, 2);
  wall(s + 4, 4.5, 4, 0);
  if (large) {
    wall(4, 0, 0, 0.78);
    wall(4, 1.56, 0, 2.74);
    wall(4, 4.3, 0, 0.31);
    wall(4, 6.12, 0, 2.88);
    wall(0, 4.5, 2.95, 0);
    wall(3.91, 4.5, 2.09, 0);
    wall(6, 0, 0, 2.83);
    wall(6, 3.93, 0, 0.57);
  } else {
    wall(0, 4.5, 4, 0);
    wall(4, 0, 0, 3.15);
    wall(4, 4.22, 0, 0.3);
  }
  // Walnut door jambs, skirting, and partially open leaves.
  function door(
    x: number,
    z: number,
    span: number,
    horizontal: boolean,
    dir: number,
  ) {
    for (const edge of [0, span - 0.055]) {
      if (horizontal) box(x + edge, z - 0.08, 0.055, 0.16, 1.64, walnut);
      else box(x - 0.08, z + edge, 0.16, 0.055, 1.64, walnut);
    }
    const l = span - 0.11;
    if (horizontal)
      box(
        x + 0.055 - l * 0.16,
        z + dir * l * 0.36 - 0.024,
        l,
        0.048,
        1.47,
        "#694633",
        0.018,
        "timber",
        -dir * 0.81,
      );
    else
      box(
        x + dir * l * 0.36 - 0.024,
        z + 0.055 - l * 0.16,
        0.048,
        l,
        1.47,
        "#694633",
        0.018,
        "timber",
        dir * 0.81,
      );
  }
  door(s + 1.51, 9, 0.98, true, -1);
  door(s + 4, 3.32, 0.91, false, 1);
  if (large) {
    door(4, 0.84, 0.66, false, 1);
    door(6, 2.89, 0.98, false, 1);
    door(4, 4.67, 1.39, false, -1);
    door(3.01, 4.5, 0.84, true, -1);
  } else {
    door(4, 3.21, 0.95, false, -1);
    door(2.6, 5.56, 0.9, false, 1);
    door(2.6, 7.93, 0.87, false, 1);
  }
  // Floating shelves and a small framed print in the kitchen.
  box(w - 2.58, 4.58, 1.08, 0.055, 0.86, walnut, 0.52);
  box(w - 2.54, 4.63, 1, 0.015, 0.78, ivory, 0.56);
  box(w - 2.48, 4.65, 0.88, 0.014, 0.32, "#486961", 0.62);
  box(w - 2.4, 4.67, 0.23, 0.02, 0.23, "#c38751", 1, "oval");
  box(w - 2.69, 4.58, 1.3, 0.23, 0.052, wood, 0.43, "timber");

  box(w - 0.72, 7.06, 0.49, 0.75, 0.045, wood, 0.92, "timber");
  for (let i = 0; i < 3; i++)
    box(
      w - 0.65 + 0.13 * (i % 2),
      7.18 + i * 0.17,
      0.22,
      0.22,
      0.18,
      i === 1 ? "#97a15c" : "#e2bb54",
      0.96,
      "oval",
    );
  const labels: [number, number, string][] = [
    [2, 3.25, "Bedroom"],
    [s + 6, 3.25, "Bedroom"],
    [s + 2, 0.82, "Balcony"],
    [s + 2, 3.5, "Living"],
    [s + 2, 6.67, "Dining"],
    [s + 6, 6.56, "Kitchen"],
    [bx + 1, bz + 1.14, "Bath"],
    [bx + 1, bz + 3.38, "Bath"],
  ];
  if (large) labels.push([2, 7.74, "Bedroom"]);
  return { parts, labels, w };
}
