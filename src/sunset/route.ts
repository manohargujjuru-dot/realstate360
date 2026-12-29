import { Vector2 } from "three";
import type { Part } from "./geometry";

// Use the same metre coordinates as the apartment, with z stored in Vector2.y.
export const point = (x: number, z: number) => new Vector2(x, z);
export function navigation(parts: Part[], w: number, customRooms?:[string,number,number,number,number][], garden=false) {
  const s = w - 8;
  const blocks = parts
    .filter(
      ([, , , d, h, b, , kind]) =>
        b < 1.75 &&
        b + h > 0.21 &&
        d > 0 &&
        kind !== "floor" &&
        kind !== "oval" &&
        kind !== "glow",
    )
    .map(([x, z, a, d]) => [x, z, x + a, z + d]);
  // Index static obstacles once, including the largest clearance margin.
  const buckets = Array.from({length: w*11},()=>[] as number[][]);
  for(const box of blocks){
    for(let z=Math.max(0,Math.floor(box[1]-.21));z<=Math.min(10,box[3]+.21);z++)
      for(let x=Math.max(0,Math.floor(box[0]-.21));x<=Math.min(w-1,box[2]+.21);x++)
        buckets[z*w+x].push(box);
  }
  const clear = (x: number, z: number, r = 0.19) => {
    if(garden&&z<.22){
      const offset=x-(s+2)
      if(z< -8.75 || Math.abs(offset)>2.76 || (z>-.42&&Math.abs(offset)>.92-r))return false
      if(z> -1.32&&Math.abs(offset)>2)return false
      if(offset< -1.27&&offset> -2.09&&z> -1.34&&z<-.32&&!customRooms)return false
      if(z< -2.11&&z> -2.9&&offset< -2.04)return false
      return true
    }
    if (x < r || x > w - r || z < r || z > 9.95) return false;
    if (z > 8.93 && (x < s + 1.53 + r || x > s + 2.47 - r)) return false;
    return !(r>.21?blocks:buckets[Math.floor(z)*w+Math.floor(x)]).some(
      ([a, b, c, d]) => x > a - r && x < c + r && z > b - r && z < d + r,
    );
  };
  const rooms = customRooms || [
    ["Entrance", s + 2, 9.57, s + 2, 1.5],
    ["Living room", s + 1.98, 5.29, s + 1.74, 2.1],
    ["Dining", s + 2, 8.28, s + 2, 6.45],
    ["Kitchen", s + 5.15, 6.43, w - 0.2, 7.52],
    ["Bedroom 1", s + 4.88, 3.17, s + 6, 0.72],
    ["Bedroom 2", 3.3, 3.1, 1.64, 0.6],
    ...(w === 14 ? [["Bedroom 3", 3.4, 7.68, 1.44, 5.1]] : []),
    ["Bathroom 1", w===14?4.93:1.78, w===14?1.35:5.92, w===14?4.5:.6,w===14?.35:4.8],
    ["Bathroom 2", w===14?5.05:1.78, w===14?3.6:8.17,w===14?4.4:.6,w===14?2.5:7.1],
    ["Balcony", s + 2, 1.17, s + 2, -12],
  ] as [string, number, number, number, number][];
  const stops = rooms.map(([name, x, z, u, v]) => ({
    name,
    p: point(x, z),
    look: point(u, v),
  }));
  // Flood a walkable grid once per request. Smooth only corners with clearance.
  if(garden)stops.splice(stops.at(-1)?.name==="Stairs"?stops.length-1:stops.length,0,{name:"Garden",p:point(s+2,-4.6),look:point(s+2,-10)})
  const extra=garden?90:0
  const cols = w * 10 + 1,
    count = cols * (101+extra);
  const grid = new Uint8Array(count);
  for (let i = 0; i < count; i++)
    grid[i] = +clear((i % cols) / 10, (Math.floor(i / cols)-extra) / 10, 0.205);
  const xy = (i: number) => point((i % cols) / 10, (Math.floor(i / cols)-extra) / 10);
  const visible = (a: Vector2, b: Vector2) => {
    const n = Math.ceil(a.distanceTo(b) * 32);
    for (let j = 1; j <= n; j++)
      if (
        !clear(a.x + ((b.x - a.x) * j) / n, a.y + ((b.y - a.y) * j) / n, 0.179)
      )
        return false;
    return true;
  };
  function path(start: Vector2, end: Vector2) {
    const parent = new Int32Array(count).fill(-1),
      q: number[] = [];
    let first = -1,
      dist = 0.2;
    for (let i = 0; i < count; i++)
      if (grid[i]) {
        const p = xy(i),
          d = start.distanceToSquared(p);
        if (d < dist && visible(start, p)) {
          first = i;
          dist = d;
        }
      }
    if (first < 0) return [];
    parent[first] = first;
    q.push(first);
    let last = first;
    dist = Infinity;
    for (let j = 0; j < q.length; j++) {
      const i = q[j],
        d = xy(i).distanceToSquared(end);
      if (d < dist) {
        dist = d;
        last = i;
      }
      if (d < 0.00001) break;
      for (const k of [i - 1, i + 1, i - cols, i + cols])
        if (grid[k] && parent[k] === -1) {
          parent[k] = i;
          q.push(k);
        }
    }
    const raw = [xy(last)];
    while (last !== first) {
      last = parent[last];
      raw.push(xy(last));
    }
    raw.push(start.clone());
    raw.reverse();
    const corners = [start.clone()];
    for (let i = 0; i < raw.length - 1;) {
      let j = raw.length - 1;
      while (j > i + 1 && !visible(raw[i], raw[j])) j--;
      corners.push(raw[j]);
      i = j;
    }
    const pts = [corners[0]];
    for (let i = 1; i < corners.length - 1; i++) {
      const a = corners[i - 1],
        b = corners[i],
        c = corners[i + 1];
      let radius = Math.min(
        0.55,
        b.distanceTo(a) * 0.45,
        b.distanceTo(c) * 0.45,
      );
      let curve: Vector2[] = [];
      while (radius > 0.01) {
        const l = b.clone().lerp(a, radius / b.distanceTo(a)),
          r = b.clone().lerp(c, radius / b.distanceTo(c));
        curve = Array.from({ length: 13 }, (_, k) => {
          const t = k / 12;
          return l.clone().lerp(b, t).lerp(b.clone().lerp(r, t), t);
        });
        if (curve.every((p) => clear(p.x, p.y, 0.17))) break;
        curve = [];
        radius *= 0.5;
      }
      pts.push(...(curve.length ? curve : [b]));
    }
    pts.push(corners.at(-1)!);
    const lengths = [0];
    for (let i = 1; i < pts.length; i++)
      lengths.push(lengths[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const length = lengths.at(-1)!;
    return [
      {
        length,
        at(d: number) {
          const i = lengths.findIndex((v) => v > d);
          return i < 1
            ? pts.at(-1)!.clone()
            : pts[i - 1]
                .clone()
                .lerp(
                  pts[i],
                  (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1]),
                );
        },
      },
    ];
  }
  return { path, stops, clear };
}
