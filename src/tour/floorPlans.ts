// Central single source of truth for 2BHK and 3BHK conceptual apartment layouts.
// All coordinates are in metres, origin (0, 0) at North-West outer corner.
// North = -Z (top of 2D plan), South = +Z (corridor), West = -X, East = +X.

export const EXT_WALL = 0.23;
export const INT_WALL = 0.115;

export interface RoomBounds {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width_m: number;
  depth_m: number;
  area_sqm: number;
}

export interface RoomSpec {
  id: string;
  name: string;
  zone:
    | "Private"
    | "Social"
    | "Service"
    | "Wet / Private"
    | "Wet / Shared"
    | "Outdoor"
    | "Entry"
    | "Service Shaft";
  bounds: RoomBounds;
  /** Disconnected rectangles belonging to an irregular merged room footprint. */
  areas?: RoomBounds[];
  labelPos: [number, number];
  floorFinish: "parquet" | "tile" | "wet" | "balcony" | "shaft";
  ventilation: string;
  connections: string[];
}

export interface WindowSpec {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  orient: "H" | "V";
  type?: "window" | "vent" | "louver" | "sliding";
  label: string;
  innerLabel?: boolean;
}

export interface DoorSpec {
  id: string;
  label: string;
  hx: number;
  hz: number;
  w: number;
  dir: "up-right" | "left-down" | "right-down" | "down-right";
  thick: number;
  /** Center of opening for 3D animated door placement in RoomDoors.ts */
  anim?: { x: number; z: number; span: number; dir: number; horizontal?: boolean };
}

export interface FurnitureSpec {
  type:
    | "bed"
    | "table"
    | "wardrobe"
    | "shower"
    | "wc"
    | "basin"
    | "desk"
    | "chair"
    | "round-table"
    | "plant"
    | "sofa"
    | "coffee-table"
    | "armchair"
    | "tv-unit"
    | "dining-table"
    | "dining-chair"
    | "console"
    | "bench"
    | "counter"
    | "hob"
    | "sink"
    | "fridge"
    | "washer";
  x: number;
  z: number;
  w: number;
  d: number;
  head?: "left" | "right";
  orient?: "right" | "left" | "up" | "down";
  style?: "master-bath" | "common-bath";
}

export interface ApartmentPlan {
  type: "2BHK" | "3BHK";
  title: string;
  width: number;
  depth: number;
  approxSqft: number;
  entryX: number;
  rooms: RoomSpec[];
  extWalls: [number, number, number, number][];
  intWalls: [number, number, number, number][];
  windows: WindowSpec[];
  doors: DoorSpec[];
  furniture: FurnitureSpec[];
  balconyRail: [number, number, number, number];
  otsHatch: [number, number, number, number];
  rugs: [number, number, number, number, string][];
  ceilingLights: [number, number][];
}

function clearBounds(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  wallL: "ext" | "int" | "none",
  wallT: "ext" | "int" | "none",
  wallR: "ext" | "int" | "none",
  wallB: "ext" | "int" | "none",
) {
  const cx1 = +(
    x1 + (wallL === "ext" ? EXT_WALL : wallL === "int" ? INT_WALL / 2 : 0)
  ).toFixed(3);
  const cz1 = +(
    z1 + (wallT === "ext" ? EXT_WALL : wallT === "int" ? INT_WALL / 2 : 0)
  ).toFixed(3);
  const cx2 = +(
    x2 - (wallR === "ext" ? EXT_WALL : wallR === "int" ? INT_WALL / 2 : 0)
  ).toFixed(3);
  const cz2 = +(
    z2 - (wallB === "ext" ? EXT_WALL : wallB === "int" ? INT_WALL / 2 : 0)
  ).toFixed(3);
  const w = +(cx2 - cx1).toFixed(3);
  const d = +(cz2 - cz1).toFixed(3);
  return {
    x1: cx1,
    z1: cz1,
    x2: cx2,
    z2: cz2,
    width_m: w,
    depth_m: d,
    area_sqm: +(w * d).toFixed(2),
  };
}

function combinedBounds(areas: RoomBounds[]): RoomBounds {
  const x1 = Math.min(...areas.map((area) => area.x1));
  const z1 = Math.min(...areas.map((area) => area.z1));
  const x2 = Math.max(...areas.map((area) => area.x2));
  const z2 = Math.max(...areas.map((area) => area.z2));
  return {
    x1,
    z1,
    x2,
    z2,
    width_m: +(x2 - x1).toFixed(3),
    depth_m: +(z2 - z1).toFixed(3),
    area_sqm: +areas.reduce((sum, area) => sum + area.area_sqm, 0).toFixed(2),
  };
}

export const PLAN_2BHK: ApartmentPlan = (() => {
  const W = 12.0;
  const D = 9.0;
  const xW = 4.0;
  const xE = 8.6;
  const zMB = 4.0;
  const zSB = 5.6;
  const zBal = 1.65;
  const zKit = 5.05;
  const zDin = 5.6;
  const zCB = 6.85;
  const masterAreas = [
    clearBounds(0, 0, xW, zMB, "ext", "ext", "int", "int"),
    clearBounds(2.45, zMB, xW, zSB, "int", "int", "int", "int"),
  ];

  return {
    type: "2BHK",
    title: "2BHK Apartment — Conceptual Layout",
    width: W,
    depth: D,
    approxSqft: 1163,
    entryX: 10.15,
    rooms: [
      {
        id: "master-bedroom",
        name: "Master Bedroom",
        zone: "Private",
        bounds: combinedBounds(masterAreas),
        areas: masterAreas,
        labelPos: [2.1, 2.05],
        floorFinish: "parquet",
        ventilation: "Natural windows on North & West exterior walls",
        connections: ["master-bathroom", "living-room"],
      },
      {
        id: "master-bathroom",
        name: "Master Bathroom",
        zone: "Wet / Private",
        bounds: clearBounds(0, zMB, 2.45, zSB, "ext", "int", "int", "int"),
        labelPos: [1.35, 4.8],
        floorFinish: "wet",
        ventilation: "High-level ventilator on West exterior wall",
        connections: ["master-bedroom"],
      },
      {
        id: "second-bedroom",
        name: "Second Bedroom",
        zone: "Private",
        bounds: clearBounds(0, zSB, xW, D, "ext", "int", "int", "ext"),
        labelPos: [2.1, 7.15],
        floorFinish: "parquet",
        ventilation: "Natural window on West exterior wall",
        connections: ["dining-area"],
      },
      {
        id: "balcony",
        name: "Balcony",
        zone: "Outdoor",
        bounds: clearBounds(xW, 0, xE, zBal, "int", "ext", "int", "int"),
        labelPos: [6.85, 0.92],
        floorFinish: "balcony",
        ventilation: "Open-air North-facing facade with glass balustrade",
        connections: ["living-room"],
      },
      {
        id: "living-room",
        name: "Living Room",
        zone: "Social",
        bounds: clearBounds(xW, zBal, xE, zDin, "int", "int", "int", "none"),
        labelPos: [6.3, 4.65],
        floorFinish: "tile",
        ventilation: "Full-height sliding glass door to North Balcony",
        connections: ["balcony", "dining-area", "master-bedroom", "kitchen"],
      },
      {
        id: "dining-area",
        name: "Dining Area",
        zone: "Social",
        bounds: clearBounds(xW, zDin, xE, D, "int", "none", "int", "ext"),
        labelPos: [6.3, 5.95],
        floorFinish: "tile",
        ventilation: "Cross-ventilation from Balcony & Foyer/Kitchen",
        connections: [
          "living-room",
          "entrance-foyer",
          "second-bedroom",
          "common-bathroom",
        ],
      },
      {
        id: "entrance-foyer",
        name: "Entrance Foyer",
        zone: "Entry",
        bounds: clearBounds(xE, zCB, W, D, "int", "int", "ext", "ext"),
        labelPos: [10.2, 7.55],
        floorFinish: "tile",
        ventilation: "Main entrance from South corridor",
        connections: ["dining-area"],
      },
      {
        id: "common-bathroom",
        name: "Common Bathroom",
        zone: "Wet / Shared",
        bounds: clearBounds(xE, zKit, 10.85, zCB, "int", "int", "int", "int"),
        labelPos: [9.55, 5.92],
        floorFinish: "wet",
        ventilation: "Ventilator opening into dedicated OTS Shaft (East)",
        connections: ["dining-area"],
      },
      {
        id: "ots-shaft",
        name: "OTS",
        zone: "Service Shaft",
        bounds: clearBounds(10.85, zKit, W, zCB, "int", "int", "ext", "int"),
        labelPos: [11.31, 5.95],
        floorFinish: "shaft",
        ventilation: "Open-to-sky vertical ventilation & plumbing shaft",
        connections: [],
      },
      {
        id: "kitchen",
        name: "Kitchen",
        zone: "Service",
        bounds: clearBounds(xE, 0, W, zKit, "int", "ext", "ext", "int"),
        labelPos: [10.1, 3.2],
        floorFinish: "tile",
        ventilation: "Kitchen ventilation and washing facilities at the north facade",
        connections: ["living-room"],
      },
    ],
    extWalls: [
      [0, 0, 1.1, EXT_WALL],
      [2.7, 0, xW + INT_WALL / 2, EXT_WALL],
      [xE - INT_WALL / 2, 0, 9.2, EXT_WALL],
      [11.2, 0, W, EXT_WALL],
      [0, 0, EXT_WALL, 1.1],
      [0, 2.9, EXT_WALL, 4.45],
      [0, 5.15, EXT_WALL, 6.4],
      [0, 8.2, EXT_WALL, D],
      [0, D - EXT_WALL, 9.65, D],
      [10.65, D - EXT_WALL, W, D],
      [W - EXT_WALL, 0, W, D],
    ],
    intWalls: [
      [xW - INT_WALL / 2, 0, xW + INT_WALL / 2, 2.75],
      [xW - INT_WALL / 2, 3.65, xW + INT_WALL / 2, 6.1],
      [xW - INT_WALL / 2, 7.0, xW + INT_WALL / 2, D - EXT_WALL],
      [EXT_WALL, zMB - INT_WALL / 2, 2.8, zMB + INT_WALL / 2],
      [2.45 - INT_WALL / 2, zMB, 2.45 + INT_WALL / 2, 4.45],
      [2.45 - INT_WALL / 2, 5.2, 2.45 + INT_WALL / 2, zSB],
      [EXT_WALL, zSB - INT_WALL / 2, xW, zSB + INT_WALL / 2],
      [xW, zBal - INT_WALL / 2, 4.4, zBal + INT_WALL / 2],
      [8.2, zBal - INT_WALL / 2, xE, zBal + INT_WALL / 2],
      [xE - INT_WALL / 2, 0, xE + INT_WALL / 2, 3.65],
      [xE - INT_WALL / 2, 4.85, xE + INT_WALL / 2, 5.55],
      [xE - INT_WALL / 2, 6.3, xE + INT_WALL / 2, 7.25],
      [xE - INT_WALL / 2, 8.45, xE + INT_WALL / 2, D - EXT_WALL],
      [xE, zKit - INT_WALL / 2, W - EXT_WALL, zKit + INT_WALL / 2],
      [10.85 - INT_WALL / 2, zKit, 10.85 + INT_WALL / 2, zCB],
      [xE, zCB - INT_WALL / 2, W - EXT_WALL, zCB + INT_WALL / 2],
    ],
    windows: [
      { id: "W1", x1: 1.1, z1: 0, x2: 2.7, z2: EXT_WALL, orient: "H", label: "W1 (1.6m)" },
      { id: "W2", x1: 0, z1: 1.1, x2: EXT_WALL, z2: 2.9, orient: "V", label: "W2 (1.8m)" },
      { id: "V1", x1: 0, z1: 4.45, x2: EXT_WALL, z2: 5.15, orient: "V", type: "vent", label: "V1" },
      { id: "W3", x1: 0, z1: 6.4, x2: EXT_WALL, z2: 8.2, orient: "V", label: "W3 (1.8m)" },
      { id: "LV1", x1: 9.2, z1: 0, x2: 11.2, z2: EXT_WALL, orient: "H", type: "louver", label: "Louver (2.0m)" },
      { id: "SD1", x1: 4.4, z1: zBal - INT_WALL / 2, x2: 8.2, z2: zBal + INT_WALL / 2, orient: "H", type: "sliding", label: "Sliding Glass (3.8m)" },
      { id: "V2", x1: 10.85 - INT_WALL / 2, z1: 5.55, x2: 10.85 + INT_WALL / 2, z2: 6.3, orient: "V", type: "vent", label: "V2", innerLabel: true },
    ],
    doors: [
      { id: "D", label: "1.0m", hx: 9.65, hz: D - EXT_WALL, w: 1.0, dir: "up-right", thick: EXT_WALL },
      { id: "D2", label: "0.9m", hx: xW, hz: 2.75, w: 0.9, dir: "left-down", thick: INT_WALL, anim: { x: xW, z: 3.65, span: 0.9, dir: -1 } },
      { id: "D3", label: "0.9m", hx: xW, hz: 6.1, w: 0.9, dir: "left-down", thick: INT_WALL, anim: { x: xW, z: 7.0, span: 0.9, dir: -1 } },
      { id: "D4", label: "0.75m", hx: 2.45, hz: 4.45, w: 0.75, dir: "left-down", thick: INT_WALL, anim: { x: 2.45, z: 5.2, span: 0.75, dir: -1 } },
      { id: "D6", label: "0.75m", hx: xE, hz: 5.55, w: 0.75, dir: "right-down", thick: INT_WALL, anim: { x: xE, z: 6.3, span: 0.75, dir: 1 } },
    ],
    furniture: [
      { type: "bed", x: 0.3, z: 0.95, w: 2.05, d: 1.85, head: "left" },
      { type: "table", x: 0.3, z: 0.4, w: 0.45, d: 0.45 },
      { type: "table", x: 0.3, z: 2.9, w: 0.45, d: 0.45 },
      { type: "wardrobe", x: 2.55, z: 5.02, w: 0.75, d: 0.5 },
      { type: "wardrobe", x: 3.38, z: 4.08, w: 0.55, d: 1.35 },
      { type: "wardrobe", x: 3.36, z: 0.28, w: 0.56, d: 2.3 },
      { type: "shower", x: 0.26, z: 4.09, w: 0.88, d: 0.85, style: "master-bath" },
      { type: "wc", x: 0.28, z: 5.05, w: 0.65, d: 0.42, orient: "right", style: "master-bath" },
      { type: "basin", x: 1.05, z: 5.08, w: 0.62, d: 0.44, style: "master-bath" },
      { type: "bed", x: 0.3, z: 6.2, w: 1.95, d: 1.6, head: "left" },
      { type: "table", x: 0.3, z: 5.7, w: 0.45, d: 0.42 },
      { type: "table", x: 0.3, z: 7.9, w: 0.45, d: 0.42 },
      { type: "wardrobe", x: 2.1, z: 8.18, w: 1.82, d: 0.55 },
      { type: "wardrobe", x: 3.36, z: 7.35, w: 0.56, d: 0.83 },
      { type: "chair", x: 4.25, z: 0.45, w: 0.58, d: 0.58 },
      { type: "round-table", x: 4.95, z: 0.5, w: 0.52, d: 0.52 },
      { type: "chair", x: 5.6, z: 0.45, w: 0.58, d: 0.58 },
      { type: "plant", x: 7.95, z: 0.45, w: 0.45, d: 0.45 },
      { type: "sofa", x: 7.05, z: 2.3, w: 0.85, d: 2.4, orient: "left" },
      { type: "sofa", x: 5.5, z: 2.3, w: 1.55, d: 0.88, orient: "down" },
      { type: "armchair", x: 4.3, z: 2.05, w: 0.68, d: 0.68 },
      { type: "coffee-table", x: 5.55, z: 3.55, w: 0.9, d: 0.95 },
      { type: "tv-unit", x: 4.12, z: 3.55, w: 0.44, d: 1.75 },
      { type: "dining-table", x: 5.25, z: 6.55, w: 1.85, d: 0.92 },
      { type: "dining-chair", x: 5.4, z: 6.1, w: 0.42, d: 0.4 },
      { type: "dining-chair", x: 5.95, z: 6.1, w: 0.42, d: 0.4 },
      { type: "dining-chair", x: 6.5, z: 6.1, w: 0.42, d: 0.4 },
      { type: "dining-chair", x: 5.4, z: 7.52, w: 0.42, d: 0.4 },
      { type: "dining-chair", x: 5.95, z: 7.52, w: 0.42, d: 0.4 },
      { type: "dining-chair", x: 6.5, z: 7.52, w: 0.42, d: 0.4 },
      { type: "dining-chair", x: 4.78, z: 6.8, w: 0.4, d: 0.42 },
      { type: "dining-chair", x: 7.16, z: 6.8, w: 0.4, d: 0.42 },
      { type: "console", x: 5.25, z: 8.32, w: 1.8, d: 0.42 },
      { type: "console", x: 11.25, z: 6.95, w: 0.48, d: 1.75 },
      { type: "bench", x: 8.8, z: 6.95, w: 1.1, d: 0.42 },
      { type: "shower", x: 9.85, z: 5.14, w: 0.9, d: 0.85, style: "common-bath" },
      { type: "wc", x: 9.95, z: 6.1, w: 0.42, d: 0.65, orient: "up", style: "common-bath" },
      { type: "basin", x: 8.75, z: 6.32, w: 0.62, d: 0.44, style: "common-bath" },
      { type: "counter", x: 11.12, z: 1.75, w: 0.62, d: 3.2 },
      { type: "counter", x: 8.7, z: 1.75, w: 0.62, d: 1.75 },
      { type: "counter", x: 9.32, z: 4.35, w: 1.8, d: 0.62 },
      { type: "hob", x: 11.18, z: 2.75, w: 0.5, d: 0.75 },
      { type: "sink", x: 9.8, z: 4.41, w: 0.75, d: 0.48 },
      { type: "fridge", x: 8.7, z: 1.75, w: 0.68, d: 0.7 },
      { type: "washer", x: 11.05, z: 0.3, w: 0.65, d: 0.65 },
      { type: "sink", x: 10.25, z: 0.26, w: 0.65, d: 0.45 },
    ],
    balconyRail: [xW, 0, xE, 0.08],
    otsHatch: [10.85 + INT_WALL / 2, zKit + INT_WALL / 2, W - EXT_WALL, zCB - INT_WALL / 2],
    rugs: [
      [0.85, 0.8, 2.3, 2.2, "#c8b69c"],
      [0.85, 6.0, 2.2, 1.9, "#ae9a89"],
      [5.55, 2.25, 2.7, 2.8, "#7e8582"],
    ],
    ceilingLights: [
      [2.1, 2.0],
      [2.1, 7.2],
      [6.3, 3.6],
      [6.3, 7.0],
      [10.2, 3.4],
      [10.2, 7.8],
      [1.35, 4.8],
      [9.7, 5.9],
    ],
  };
})();

export const PLAN_3BHK: ApartmentPlan = (() => {
  const W = 14.0;
  const D = 9.0;
  const xW = 4.2;
  const xF = 6.5;
  const xE = 10.2;
  const zMB = 4.05;
  const zSB = 5.7;
  const zBal = 1.7;
  const zLiv = 5.4;
  const zFoy = 7.45;
  const zB3 = 3.9;
  const zCB = 5.7;
  const masterAreas = [
    clearBounds(0, 0, xW, zMB, "ext", "ext", "int", "int"),
    clearBounds(2.55, zMB, xW, zSB, "int", "int", "int", "int"),
  ];

  return {
    type: "3BHK",
    title: "3BHK Apartment — Conceptual Layout",
    width: W,
    depth: D,
    approxSqft: 1356,
    entryX: 5.35,
    rooms: [
      {
        id: "master-bedroom",
        name: "Master Bedroom",
        zone: "Private",
        bounds: combinedBounds(masterAreas),
        areas: masterAreas,
        labelPos: [2.2, 2.05],
        floorFinish: "parquet",
        ventilation: "Natural windows on North & West exterior walls",
        connections: ["master-bathroom", "living-room"],
      },
      {
        id: "master-bathroom",
        name: "Master Bathroom",
        zone: "Wet / Private",
        bounds: clearBounds(0, zMB, 2.55, zSB, "ext", "int", "int", "int"),
        labelPos: [1.4, 4.82],
        floorFinish: "wet",
        ventilation: "High-level ventilator on West exterior wall",
        connections: ["master-bedroom"],
      },
      {
        id: "second-bedroom",
        name: "Second Bedroom",
        zone: "Private",
        bounds: clearBounds(0, zSB, xW, D, "ext", "int", "int", "ext"),
        labelPos: [2.2, 7.15],
        floorFinish: "parquet",
        ventilation: "Natural window on West exterior wall",
        connections: ["dining-area"],
      },
      {
        id: "balcony",
        name: "Balcony",
        zone: "Outdoor",
        bounds: clearBounds(xW, 0, xE, zBal, "int", "ext", "int", "int"),
        labelPos: [7.2, 1.15],
        floorFinish: "balcony",
        ventilation: "Open-air North-facing wide terrace with glass balustrade",
        connections: ["living-room"],
      },
      {
        id: "living-room",
        name: "Spacious Living Room",
        zone: "Social",
        bounds: clearBounds(xW, zBal, xE, zLiv, "int", "int", "int", "none"),
        labelPos: [7.2, 4.95],
        floorFinish: "tile",
        ventilation: "Wide sliding glass doors to North Balcony",
        connections: [
          "balcony",
          "dining-area",
          "master-bedroom",
          "third-bedroom",
          "common-bathroom",
        ],
      },
      {
        id: "entrance-foyer",
        name: "Entrance Foyer",
        zone: "Entry",
        bounds: clearBounds(xW, zFoy, xF, D, "int", "none", "int", "ext"),
        labelPos: [5.45, 7.65],
        floorFinish: "tile",
        ventilation: "Main entrance from South corridor",
        connections: ["dining-area"],
      },
      {
        id: "dining-area",
        name: "Separate Dining Area",
        zone: "Social",
        bounds: clearBounds(xF, zLiv, xE, D, "none", "none", "int", "ext"),
        labelPos: [8.35, 5.7],
        floorFinish: "tile",
        ventilation: "Cross-ventilation from Balcony & Kitchen",
        connections: ["living-room", "entrance-foyer", "second-bedroom", "kitchen"],
      },
      {
        id: "third-bedroom",
        name: "Third Bedroom",
        zone: "Private",
        bounds: clearBounds(xE, 0, W, zB3, "int", "ext", "ext", "int"),
        labelPos: [11.9, 2.05],
        floorFinish: "parquet",
        ventilation: "Natural window on North exterior wall",
        connections: ["living-room"],
      },
      {
        id: "common-bathroom",
        name: "Common Bathroom",
        zone: "Wet / Shared",
        bounds: clearBounds(xE, zB3, 12.65, zCB, "int", "int", "int", "int"),
        labelPos: [11.35, 4.78],
        floorFinish: "wet",
        ventilation: "Ventilator opening into dedicated OTS Shaft (East)",
        connections: ["living-room"],
      },
      {
        id: "ots-shaft",
        name: "OTS",
        zone: "Service Shaft",
        bounds: clearBounds(12.65, zB3, W, zCB, "int", "int", "ext", "int"),
        labelPos: [13.21, 4.82],
        floorFinish: "shaft",
        ventilation: "Open-to-sky vertical ventilation & plumbing shaft",
        connections: [],
      },
      {
        id: "kitchen",
        name: "Kitchen",
        zone: "Service",
        bounds: clearBounds(xE, zCB, W, D, "int", "int", "ext", "ext"),
        labelPos: [11.2, 7.25],
        floorFinish: "tile",
        ventilation: "Kitchen ventilation and washing facilities at the east facade",
        connections: ["dining-area"],
      },
    ],
    extWalls: [
      [0, 0, 1.1, EXT_WALL],
      [2.9, 0, xW + INT_WALL / 2, EXT_WALL],
      [xE - INT_WALL / 2, 0, 11.2, EXT_WALL],
      [13.0, 0, W, EXT_WALL],
      [0, 0, EXT_WALL, 1.1],
      [0, 2.9, EXT_WALL, 4.5],
      [0, 5.2, EXT_WALL, 6.45],
      [0, 8.25, EXT_WALL, D],
      [0, D - EXT_WALL, 4.8, D],
      [5.9, D - EXT_WALL, W, D],
      [W - EXT_WALL, 0, W, D],
    ],
    intWalls: [
      [xW - INT_WALL / 2, 0, xW + INT_WALL / 2, 2.75],
      [xW - INT_WALL / 2, 3.65, xW + INT_WALL / 2, 6.0],
      [xW - INT_WALL / 2, 6.9, xW + INT_WALL / 2, D - EXT_WALL],
      [EXT_WALL, zMB - INT_WALL / 2, 2.95, zMB + INT_WALL / 2],
      [2.55 - INT_WALL / 2, zMB, 2.55 + INT_WALL / 2, 4.5],
      [2.55 - INT_WALL / 2, 5.25, 2.55 + INT_WALL / 2, zSB],
      [EXT_WALL, zSB - INT_WALL / 2, xW, zSB + INT_WALL / 2],
      [xW, zBal - INT_WALL / 2, 4.8, zBal + INT_WALL / 2],
      [9.6, zBal - INT_WALL / 2, xE, zBal + INT_WALL / 2],
      [xF - INT_WALL / 2, zFoy, xF + INT_WALL / 2, D - EXT_WALL],
      [xE - INT_WALL / 2, 0, xE + INT_WALL / 2, 2.65],
      [xE - INT_WALL / 2, 3.55, xE + INT_WALL / 2, 4.4],
      [xE - INT_WALL / 2, 5.15, xE + INT_WALL / 2, 6.1],
      [xE - INT_WALL / 2, 7.35, xE + INT_WALL / 2, D - EXT_WALL],
      [xE, zB3 - INT_WALL / 2, W - EXT_WALL, zB3 + INT_WALL / 2],
      [12.65 - INT_WALL / 2, zB3, 12.65 + INT_WALL / 2, zCB],
      [xE, zCB - INT_WALL / 2, W - EXT_WALL, zCB + INT_WALL / 2],
    ],
    windows: [
      { id: "W1", x1: 1.1, z1: 0, x2: 2.9, z2: EXT_WALL, orient: "H", label: "W1 (1.8m)" },
      { id: "W2", x1: 0, z1: 1.1, x2: EXT_WALL, z2: 2.9, orient: "V", label: "W2 (1.8m)" },
      { id: "V1", x1: 0, z1: 4.5, x2: EXT_WALL, z2: 5.2, orient: "V", type: "vent", label: "V1" },
      { id: "W3", x1: 0, z1: 6.45, x2: EXT_WALL, z2: 8.25, orient: "V", label: "W3 (1.8m)" },
      { id: "W4", x1: 11.2, z1: 0, x2: 13.0, z2: EXT_WALL, orient: "H", label: "W4 (1.8m)" },
      { id: "SD1", x1: 4.8, z1: zBal - INT_WALL / 2, x2: 9.6, z2: zBal + INT_WALL / 2, orient: "H", type: "sliding", label: "Sliding Glass (4.8m)" },
      { id: "V2", x1: 12.65 - INT_WALL / 2, z1: 4.4, x2: 12.65 + INT_WALL / 2, z2: 5.15, orient: "V", type: "vent", label: "V2", innerLabel: true },
      { id: "LV1", x1: 12.9, z1: zCB - INT_WALL / 2, x2: 13.6, z2: zCB + INT_WALL / 2, orient: "H", type: "louver", label: "Louver" },
    ],
    doors: [
      { id: "D1", label: "1.1m", hx: 4.8, hz: D - EXT_WALL, w: 1.1, dir: "up-right", thick: EXT_WALL },
      { id: "D2", label: "0.9m", hx: xW, hz: 2.75, w: 0.9, dir: "left-down", thick: INT_WALL, anim: { x: xW, z: 3.65, span: 0.9, dir: -1 } },
      { id: "D3", label: "0.9m", hx: xW, hz: 6.0, w: 0.9, dir: "left-down", thick: INT_WALL, anim: { x: xW, z: 6.9, span: 0.9, dir: -1 } },
      { id: "D4", label: "0.75m", hx: 2.55, hz: 4.5, w: 0.75, dir: "left-down", thick: INT_WALL, anim: { x: 2.55, z: 5.25, span: 0.75, dir: -1 } },
      { id: "D5", label: "0.9m", hx: xE, hz: 2.65, w: 0.9, dir: "right-down", thick: INT_WALL, anim: { x: xE, z: 3.55, span: 0.9, dir: 1 } },
      { id: "D6", label: "0.75m", hx: xE, hz: 4.4, w: 0.75, dir: "right-down", thick: INT_WALL, anim: { x: xE, z: 5.15, span: 0.75, dir: 1 } },
    ],
    furniture: [
      { type: "bed", x: 0.3, z: 0.95, w: 2.05, d: 1.85, head: "left" },
      { type: "table", x: 0.3, z: 0.4, w: 0.45, d: 0.45 },
      { type: "table", x: 0.3, z: 2.9, w: 0.45, d: 0.45 },
      { type: "wardrobe", x: 1.8, z: 0.26, w: 2.0, d: 0.56 },
      { type: "wardrobe", x: 3.55, z: 4.13, w: 0.55, d: 1.35 },
      { type: "shower", x: 0.26, z: 4.14, w: 0.9, d: 0.85, style: "master-bath" },
      { type: "wc", x: 0.28, z: 5.12, w: 0.65, d: 0.42, orient: "right", style: "master-bath" },
      { type: "basin", x: 1.05, z: 5.18, w: 0.62, d: 0.44, style: "master-bath" },
      { type: "bed", x: 0.3, z: 6.2, w: 1.95, d: 1.6, head: "left" },
      { type: "table", x: 0.3, z: 5.75, w: 0.45, d: 0.4 },
      { type: "wardrobe", x: 0.3, z: 8.15, w: 1.95, d: 0.58 },
      { type: "desk", x: 2.55, z: 8.15, w: 1.4, d: 0.55 },
      { type: "chair", x: 4.6, z: 0.45, w: 0.58, d: 0.58 },
      { type: "round-table", x: 5.4, z: 0.5, w: 0.52, d: 0.52 },
      { type: "chair", x: 6.1, z: 0.45, w: 0.58, d: 0.58 },
      { type: "bench", x: 7.9, z: 0.4, w: 1.4, d: 0.48 },
      { type: "plant", x: 9.55, z: 0.42, w: 0.45, d: 0.45 },
      { type: "sofa", x: 8.35, z: 2.35, w: 0.92, d: 2.45, orient: "left" },
      { type: "sofa", x: 6.8, z: 2.35, w: 1.55, d: 0.88, orient: "down" },
      { type: "coffee-table", x: 6.65, z: 3.5, w: 1.2, d: 0.82 },
      { type: "tv-unit", x: 4.3, z: 3.85, w: 0.44, d: 1.85 },
      { type: "console", x: 4.3, z: 7.45, w: 0.38, d: 1.1 },
      { type: "dining-table", x: 7.25, z: 6.55, w: 2.0, d: 1.0 },
      { type: "dining-chair", x: 7.45, z: 6.1, w: 0.42, d: 0.4 },
      { type: "dining-chair", x: 8.05, z: 6.1, w: 0.42, d: 0.4 },
      { type: "dining-chair", x: 8.65, z: 6.1, w: 0.42, d: 0.4 },
      { type: "dining-chair", x: 7.45, z: 7.6, w: 0.42, d: 0.4 },
      { type: "dining-chair", x: 8.05, z: 7.6, w: 0.42, d: 0.4 },
      { type: "dining-chair", x: 8.65, z: 7.6, w: 0.42, d: 0.4 },
      { type: "console", x: 7.3, z: 8.32, w: 1.9, d: 0.42 },
      { type: "bed", x: 11.75, z: 0.85, w: 1.95, d: 1.6, head: "right" },
      { type: "table", x: 13.25, z: 0.35, w: 0.45, d: 0.45 },
      { type: "wardrobe", x: 10.4, z: 0.26, w: 1.75, d: 0.56 },
      { type: "desk", x: 11.8, z: 3.22, w: 1.2, d: 0.55 },
      { type: "shower", x: 11.65, z: 3.99, w: 0.9, d: 0.85, style: "common-bath" },
      { type: "wc", x: 11.75, z: 5.05, w: 0.65, d: 0.42, orient: "left", style: "common-bath" },
      { type: "basin", x: 10.45, z: 5.18, w: 0.62, d: 0.44, style: "common-bath" },
      { type: "counter", x: 10.3, z: 8.12, w: 2.25, d: 0.62 },
      { type: "counter", x: 11.35, z: 5.8, w: 0.62, d: 1.25 },
      { type: "hob", x: 11.0, z: 8.18, w: 0.75, d: 0.5 },
      { type: "sink", x: 12.0, z: 6.3, w: 0.48, d: 0.75 },
      { type: "fridge", x: 10.3, z: 5.8, w: 0.68, d: 0.7 },
      { type: "washer", x: 13.05, z: 5.82, w: 0.65, d: 0.65 },
      { type: "sink", x: 13.1, z: 8.3, w: 0.6, d: 0.42 },
    ],
    balconyRail: [xW, 0, xE, 0.08],
    otsHatch: [12.65 + INT_WALL / 2, zB3 + INT_WALL / 2, W - EXT_WALL, zCB - INT_WALL / 2],
    rugs: [
      [0.9, 0.8, 2.3, 2.2, "#c8b69c"],
      [0.9, 6.0, 2.2, 1.9, "#ae9a89"],
      [11.0, 0.8, 2.1, 2.0, "#ad9e91"],
      [5.85, 2.15, 2.9, 2.9, "#7e8582"],
    ],
    ceilingLights: [
      [2.2, 2.0],
      [2.2, 7.2],
      [7.2, 3.6],
      [8.3, 7.0],
      [11.9, 2.0],
      [11.3, 7.2],
      [1.4, 4.85],
      [11.35, 4.8],
    ],
  };
})();

export const getPlan = (large: boolean): ApartmentPlan =>
  large ? PLAN_3BHK : PLAN_2BHK;
