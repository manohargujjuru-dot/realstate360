// Survey replacements belong here. Vertices follow the two 1344 × 756 reference
// plates clockwise. Areas and annotated widths are independent of pixel scale.
export type Point = [number, number];
export const blocks = ["A", "B", "C", "D"];
export const base = "/tour/plots";
export const project = "The Meadows";
export const areaText = (area: number) =>
  area.toLocaleString("en-IN") + " sq. ft.";
export const yards = (area: number) =>
  (area / 9).toLocaleString("en-IN", { maximumFractionDigits: 1 }) + " sq. yd.";
export const mid = (a: Point, b: Point, t = 0.5): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
export const distance = (a: Point, b: Point) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]);

type Row = [
  area: number,
  width: number,
  front: number,
  road: number,
  shape: Point[],
];
// Front is the edge index. An internal parcel uses a viewing edge only.
// The duplicated A-02 in the source is interpreted as A-03 in sequence.
const schedule: Record<string, Row[]> = {
  A: [
    [
      3250,
      50,
      0,
      20,
      [
        [134, 166],
        [227, 166],
        [227, 272],
        [134, 272],
      ],
    ],
    [
      2400,
      40,
      0,
      20,
      [
        [227, 166],
        [303, 166],
        [303, 272],
        [227, 272],
      ],
    ],
    [
      2400,
      40,
      0,
      20,
      [
        [303, 166],
        [379, 166],
        [379, 272],
        [303, 272],
      ],
    ],
    [
      2700,
      45,
      0,
      20,
      [
        [379, 166],
        [468, 166],
        [468, 272],
        [379, 272],
      ],
    ],
    [
      2925,
      45,
      2,
      30,
      [
        [134, 272],
        [227, 272],
        [227, 378],
        [134, 378],
      ],
    ],
    [
      2600,
      40,
      2,
      30,
      [
        [227, 272],
        [303, 272],
        [303, 378],
        [227, 378],
      ],
    ],
    [
      2600,
      40,
      2,
      30,
      [
        [303, 272],
        [379, 272],
        [379, 378],
        [303, 378],
      ],
    ],
    [
      3250,
      50,
      2,
      30,
      [
        [379, 272],
        [468, 272],
        [468, 378],
        [379, 378],
      ],
    ],
  ],
  B: [
    [
      3850,
      45,
      2,
      40,
      [
        [532, 281],
        [613, 261],
        [641, 376],
        [532, 376],
      ],
    ],
    [
      2940,
      42,
      2,
      40,
      [
        [613, 261],
        [681, 245],
        [710, 359],
        [641, 376],
      ],
    ],
    [
      3150,
      45,
      2,
      40,
      [
        [681, 245],
        [751, 227],
        [780, 341],
        [710, 359],
      ],
    ],
    [
      2880,
      40,
      2,
      40,
      [
        [751, 227],
        [820, 209],
        [850, 324],
        [780, 341],
      ],
    ],
    [
      3375,
      45,
      2,
      40,
      [
        [820, 209],
        [893, 190],
        [922, 306],
        [850, 324],
      ],
    ],
    [
      3600,
      46,
      2,
      40,
      [
        [893, 190],
        [967, 172],
        [996, 288],
        [922, 306],
      ],
    ],
    [
      3510,
      45,
      2,
      40,
      [
        [967, 172],
        [1041, 153],
        [1070, 269],
        [996, 288],
      ],
    ],
    [
      4450,
      50,
      2,
      40,
      [
        [1041, 153],
        [1131, 130],
        [1166, 244],
        [1070, 269],
      ],
    ],
  ],
  C: [
    [
      3380,
      52,
      0,
      30,
      [
        [134, 433],
        [227, 433],
        [227, 542],
        [134, 542],
      ],
    ],
    [
      2600,
      40,
      0,
      30,
      [
        [227, 433],
        [303, 433],
        [303, 542],
        [227, 542],
      ],
    ],
    [
      2925,
      40,
      0,
      30,
      [
        [303, 433],
        [379, 433],
        [379, 525],
        [327, 542],
        [303, 542],
      ],
    ],
    [
      3000,
      50,
      0,
      30,
      [
        [379, 433],
        [474, 433],
        [509, 497],
        [413, 537],
        [406, 516],
        [379, 525],
      ],
    ],
    [
      2520,
      42,
      0,
      0,
      [
        [327, 542],
        [406, 516],
        [437, 604],
        [357, 631],
      ],
    ],
    [
      2700,
      45.9,
      1,
      30,
      [
        [413, 537],
        [509, 497],
        [547, 569],
        [441, 615],
      ],
    ],
    [
      2800,
      40,
      2,
      0,
      [
        [357, 631],
        [437, 604],
        [470, 699],
        [387, 722],
      ],
    ],
    [
      4550,
      78.2,
      1,
      30,
      [
        [441, 615],
        [547, 569],
        [600, 664],
        [470, 699],
      ],
    ],
  ],
  D: [
    [
      3960,
      40,
      3,
      30,
      [
        [584, 449],
        [657, 449],
        [689, 441],
        [726, 570],
        [640, 570],
      ],
    ],
    [
      3000,
      40,
      2,
      30,
      [
        [689, 441],
        [757, 424],
        [800, 570],
        [726, 570],
      ],
    ],
    [
      3276,
      42,
      2,
      30,
      [
        [757, 424],
        [827, 407],
        [869, 550],
        [814, 570],
        [800, 570],
      ],
    ],
    [
      3520,
      44,
      2,
      30,
      [
        [827, 407],
        [897, 389],
        [939, 526],
        [869, 550],
      ],
    ],
    [
      3600,
      45,
      2,
      30,
      [
        [897, 389],
        [969, 371],
        [1009, 502],
        [939, 526],
      ],
    ],
    [
      3276,
      42,
      2,
      30,
      [
        [969, 371],
        [1039, 354],
        [1078, 478],
        [1009, 502],
      ],
    ],
    [
      3000,
      40,
      2,
      30,
      [
        [1039, 354],
        [1107, 337],
        [1145, 456],
        [1078, 478],
      ],
    ],
    [
      3850,
      56,
      2,
      30,
      [
        [1107, 337],
        [1196, 316],
        [1231, 427],
        [1145, 456],
      ],
    ],
  ],
};
export const plots = blocks.flatMap((block) =>
  schedule[block].map(([area, width, front, road, shape], i) => {
    const number = String(i + 1).padStart(2, "0"),
      legacyCode = block + "-" + number,
      code = block + "1" + number;
    const center = shape.reduce<Point>(
      (s, p) => [s[0] + p[0] / shape.length, s[1] + p[1] / shape.length],
      [0, 0],
    );
    const edge = mid(shape[front], shape[(front + 1) % shape.length]);
    const facing = !road
      ? "Unconfirmed"
      : front === 0
        ? "North"
        : front === 1
          ? "South-east"
          : block === "D" && i > 1
            ? "South-east"
            : "South";
    const access = !road ? "To be confirmed" : road + " ft road";
    return {
      block,
      area,
      width,
      front,
      road,
      shape,
      center,
      edge,
      code,
      number,
      facing,
      access,
      legacyCode,
      path: base + "/" + block + "/1" + number,
      slug: "plot-" + legacyCode.toLowerCase(),
      summary:
        "Block " +
        block +
        " · Plot " +
        code +
        " · " +
        areaText(area) +
        " · " +
        access +
        " (concept)",
    };
  }),
);
export type Plot = (typeof plots)[number];
export const byBlock = (block: string) =>
  plots.filter((p) => p.block === block);
export function frame(items: Plot[]) {
  const vertices = items.flatMap((p) => p.shape);
  const x = vertices.map((v) => v[0]),
    y = vertices.map((v) => v[1]);
  const w = Math.max(...x) - Math.min(...x),
    h = Math.max(...y) - Math.min(...y);
  return { x: Math.min(...x) + w / 2, y: Math.min(...y) + h / 2, w, h };
}

export function inside([x, z]: Point, p: Plot) {
  let hit = false;
  for (let i = 0, j = p.shape.length - 1; i < p.shape.length; j = i++) {
    const [ax, az] = p.shape[i],
      [bx, bz] = p.shape[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax)
      hit = !hit;
  }
  return hit;
}

// Find the rear boundary along the entry sightline, including tapered lots.
// Pull the viewpoint back inside the walls rather than mirroring the entry.
export function viewpoints(p: Plot) {
  const gate = mid(p.edge, p.center, p.road ? 0.08 : 0.22);
  let low = 1,
    high = 4;
  for (let i = 0; i < 15; i++) {
    const t = (low + high) / 2;
    if (inside(mid(p.edge, p.center, t), p)) low = t;
    else high = t;
  }
  return [
    gate,
    p.center,
    mid(p.edge, p.center, 1 + (low - 1) * 0.72),
    mid(p.edge, p.center, 0.34),
  ];
}

// ---------------------------------------------------------------------------
// 360° viewpoints, derived from the same plot geometry the aerial view draws.
// Everything here is in plate coordinates (x right, y down = south), so the
// aerial view, the mini-map and the eye-level 360° view all agree.
export const pxPerFt = 93 / 50; // a 50 ft frontage spans ~93 px on the plate
const directions = ["North", "North-east", "East", "South-east", "South", "South-west", "West", "North-west"];
// Plate up is north (see geo.ts rotationDeg = 0).
export const compass = (dx: number, dy: number) =>
  directions[Math.round((((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360) / 45) % 8];
const sides4 = ["North", "East", "South", "West"];
const side4 = (dx: number, dy: number) =>
  sides4[Math.round((((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360) / 90) % 4];
export type Stop = { name: string; at: Point; look: Point; road?: number };
const away = (from: Point, to: Point, by: number): Point => {
  const d = Math.max(0.001, distance(from, to));
  return [to[0] + ((to[0] - from[0]) / d) * by, to[1] + ((to[1] - from[1]) / d) * by];
};
export const blockCentre = (block: string): Point => {
  const group = byBlock(block);
  return group.reduce<Point>(
    (s, p) => [s[0] + p.center[0] / group.length, s[1] + p.center[1] / group.length],
    [0, 0],
  );
};
// Plot: the four existing viewpoints. The first two face into the plot, the
// last two face back out towards the road it opens onto.
function plotStops(p: Plot): Stop[] {
  const names = p.road
    ? ["Entrance", "Centre", "Rear", "Road view"]
    : ["Front", "Centre", "Rear", "Outlook"];
  const inward = away(p.edge, p.center, 400),
    outward = away(p.center, p.edge, 400);
  return viewpoints(p).map((at, i) => ({
    name: names[i],
    at,
    look: i < 2 ? inward : outward,
    road: p.road || undefined,
  }));
}
// Block: stand on the centre line of each road the block's plots front onto
// (grouped by the side they face), then inside the block itself.
function blockStops(block: string): Stop[] {
  const group = byBlock(block),
    centre = blockCentre(block);
  const sides = new Map<string, Plot[]>();
  for (const p of group) {
    if (!p.road) continue;
    const side = side4(p.edge[0] - p.center[0], p.edge[1] - p.center[1]);
    sides.set(side, [...(sides.get(side) || []), p]);
  }
  const stops: Stop[] = [...sides]
    .filter(([, ps]) => ps.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)
    .map(([side, ps]) => {
      const road = ps[0].road;
      const onRoad = ps.map((p) => away(p.center, p.edge, (road * pxPerFt) / 2));
      const at = onRoad.reduce<Point>(
        (s, q) => [s[0] + q[0] / onRoad.length, s[1] + q[1] / onRoad.length],
        [0, 0],
      );
      return { name: side + " road", at, look: centre, road };
    });
  stops.push({
    name: "Inside the block",
    at: centre,
    look: stops[0]?.at ?? [centre[0], centre[1] - 100],
  });
  return stops;
}
export function siteStops(block: string, plot?: Plot): Stop[] {
  return plot ? plotStops(plot) : block ? blockStops(block) : [];
}
// Camera yaw that looks from a stop towards its target (three.js: forward is -z).
export const stopYaw = (s: Stop) =>
  Math.atan2(s.at[0] - s.look[0], s.at[1] - s.look[1]);
