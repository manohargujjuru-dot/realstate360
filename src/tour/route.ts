import { Vector2 } from "three";
import type { Part } from "./geometry";
import { getPlan, type RoomSpec } from "./floorPlans";

// Navigation, furniture clearance and room targets all use the plan's metre coordinates.
export const point = (x: number, z: number) => new Vector2(x, z);

const ROOM_ORDER = [
  "entrance-foyer",
  "living-room",
  "dining-area",
  "kitchen",
  "master-bedroom",
  "master-bathroom",
  "second-bedroom",
  "third-bedroom",
  "common-bathroom",
  "balcony",
];

const roomName: Record<string, string> = {
  "entrance-foyer": "Entrance",
  "living-room": "Living Room",
  "dining-area": "Dining Area",
  kitchen: "Kitchen",
  "master-bedroom": "Master Bedroom",
  "master-bathroom": "Master Bathroom",
  "second-bedroom": "Second Bedroom",
  "third-bedroom": "Third Bedroom",
  "common-bathroom": "Common Bathroom",
  balcony: "Balcony",
};

export type NavigationStop = {
  id: string;
  name: string;
  p: Vector2;
  look: Vector2;
};

export function navigation(parts: Part[], w: number) {
  const plan = getPlan(w === 14);
  // Use the same low architectural and furnishing geometry that is rendered.
  // The player's clearance radius expands each rectangle to body width.
  const blocks = parts
    .filter(
      ([, , , d, h, b, , kind]) =>
        b < 1.75 &&
        b + h > 0.21 &&
        d > 0 &&
        kind !== "floor" &&
        kind !== "oval" &&
        kind !== "glow" &&
        kind !== "marble" &&
        kind !== "mirror",
    )
    .map(([x, z, a, d]) => [x, z, x + a, z + d]);

  const clear = (x: number, z: number, r = 0.19) => {
    if (x < r || x > w - r || z < r || z > plan.depth + 0.95) return false;
    if (
      z > plan.depth - 0.23 &&
      (x < plan.entryX - 0.52 + r || x > plan.entryX + 0.52 - r)
    )
      return false;
    return !blocks.some(
      ([a, b, c, d]) => x > a - r && x < c + r && z > b - r && z < d + r,
    );
  };

  const cols = Math.round(w * 10) + 1;
  const rows = Math.round((plan.depth + 1) * 10) + 1;
  const count = cols * rows;
  const grid = new Uint8Array(count);
  for (let i = 0; i < count; i++)
    grid[i] = +clear((i % cols) / 10, Math.floor(i / cols) / 10, 0.205);
  const xy = (i: number) => point((i % cols) / 10, Math.floor(i / cols) / 10);
  const visible = (a: Vector2, b: Vector2) => {
    const n = Math.max(1, Math.ceil(a.distanceTo(b) * 100));
    for (let j = 1; j <= n; j++)
      if (
        !clear(a.x + ((b.x - a.x) * j) / n, a.y + ((b.y - a.y) * j) / n, 0.2)
      )
        return false;
    return true;
  };

  function roomAnchor(room: RoomSpec) {
    let best: Vector2 | undefined;
    let bestDist = Infinity;
    for (const b of room.areas ?? [room.bounds]) {
      const center = point((b.x1 + b.x2) / 2, (b.z1 + b.z2) / 2);
      const x1 = Math.ceil((b.x1 + 0.22) * 10);
      const x2 = Math.floor((b.x2 - 0.22) * 10);
      const z1 = Math.ceil((b.z1 + 0.22) * 10);
      const z2 = Math.floor((b.z2 - 0.22) * 10);
      for (let iz = z1; iz <= z2; iz++)
        for (let ix = x1; ix <= x2; ix++) {
          const i = iz * cols + ix;
          if (!grid[i]) continue;
          const candidate = point(ix / 10, iz / 10);
          const d = candidate.distanceToSquared(center);
          if (d < bestDist) {
            best = candidate;
            bestDist = d;
          }
        }
    }
    if (!best) throw new Error(`No collision-clear navigation point in ${room.id}`);
    return best;
  }

  const rooms = plan.rooms
    .filter((room) => room.zone !== "Service Shaft")
    .map((room) => ({ room, p: roomAnchor(room) }))
    .sort(
      (a, b) =>
        ROOM_ORDER.indexOf(a.room.id) - ROOM_ORDER.indexOf(b.room.id),
    );
  const stops: NavigationStop[] = rooms.map(({ room, p }) => ({
    id: room.id,
    name: roomName[room.id] ?? room.name,
    p,
    look: point(room.bounds.x1 + room.bounds.width_m / 2, room.bounds.z1 + room.bounds.depth_m / 2),
  }));

  function path(start: Vector2, end: Vector2) {
    const parent = new Int32Array(count).fill(-1);
    let first = -1;
    let startDist = 0.2;
    for (let i = 0; i < count; i++)
      if (grid[i]) {
        const p = xy(i);
        const d = start.distanceToSquared(p);
        if (d < startDist && visible(start, p)) {
          first = i;
          startDist = d;
        }
      }
    if (first < 0) return [];

    parent[first] = first;
    const q = [first];
    let last = -1;
    let endDist = 0.2 * 0.2;
    for (let j = 0; j < q.length; j++) {
      const i = q[j];
      const p = xy(i);
      const d = p.distanceToSquared(end);
      if (d < endDist && visible(p, end)) {
        endDist = d;
        last = i;
        if (d < 0.000001) break;
      }
      const x = i % cols;
      const neighbors = [
        x > 0 ? i - 1 : -1,
        x + 1 < cols ? i + 1 : -1,
        i - cols,
        i + cols,
      ];
      for (const k of neighbors)
        if (k >= 0 && k < count && grid[k] && parent[k] === -1) {
          parent[k] = i;
          q.push(k);
        }
    }
    // A nearest reachable point is not a successful route to a blocked or disconnected target.
    if (last < 0) return [];

    const raw = [xy(last)];
    while (last !== first) {
      last = parent[last];
      raw.push(xy(last));
    }
    raw.push(start.clone());
    raw.reverse();

    const target = raw.at(-1)!;
    if (target.distanceTo(end) > 0.001) {
      if (!visible(target, end)) return [];
      raw.push(end.clone());
    }
    const pts = [raw[0]];
    for (let i = 0; i < raw.length - 1; ) {
      let j = raw.length - 1;
      while (j > i + 1 && !visible(raw[i], raw[j])) j--;
      if (!visible(raw[i], raw[j])) return [];
      pts.push(raw[j]);
      i = j;
    }

    const lengths = [0];
    for (let i = 1; i < pts.length; i++)
      lengths.push(lengths[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const length = lengths.at(-1)!;
    return [
      {
        length,
        at(d: number) {
          if (d <= 0) return pts[0].clone();
          if (d >= length) return pts.at(-1)!.clone();
          const i = lengths.findIndex((v) => v >= d);
          return pts[i - 1]
            .clone()
            .lerp(pts[i], (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1]));
        },
      },
    ];
  }

  return { path, stops, clear };
}
