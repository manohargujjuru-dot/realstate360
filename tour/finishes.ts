import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Part } from "./geometry";
import { getPlan } from "./floorPlans";

// Draw the plan in metres, including a soft contact shadow under each fitting.
function surface(w: number, parts: Part[], timber = false) {
  const canvas = document.createElement("canvas"),
    k = 80;
  canvas.width = w * k;
  canvas.height = (timber ? 3 : 9) * k;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  let seed = 83;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.scale(k, k);
  function fill(x: number, z: number, a: number, d: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, z, a, d);
  }
  function parquet(x: number, z: number, a: number, d: number) {
    c.save();
    c.beginPath();
    c.rect(x, z, a, d);
    c.clip();
    fill(x, z, a, d, "#664a36");
    for (let i = 0; i < d; i += 0.18) {
      for (let j = -rand() * 1.9; j < a; j += 2) {
        const v = 40 + rand() * 14;
        fill(
          x + j,
          z + i,
          1.993,
          0.172,
          timber ? "#f6f4ee" : `hsl(27,29%,${v}%)`,
        );
        for (let n = 0; n < 30; n++)
          fill(
            x + j + rand() * 0.64,
            z + i + rand() * 0.164,
            1.35,
            0.008,
            rand() > 0.4 ? "#3e1e100e" : "#f3c88d20",
          );
      }
    }
    c.restore();
  }
  if (timber) parquet(0, 0, w, 3);
  else {
    const plan = getPlan(w === 14);
    function tiles(
      x: number,
      z: number,
      a: number,
      d: number,
      step: number,
      base: string,
    ) {
      fill(x, z, a, d, "#988e80");
      for (let i = 0; i < a; i += step)
        for (let j = 0; j < d; j += step) {
          const u = Math.min(a - i, step) - 0.012,
            v = Math.min(d - j, step) - 0.012;
          fill(x + i, z + j, u, v, base);
          fill(x + i, z + j, u, v, `rgba(98,73,60,${rand() * 0.08})`);
          if (base === "#d5cbbc") {
            c.beginPath();
            c.moveTo(x + i + 0.04, z + j + v * (0.22 + rand() * 0.5));
            c.bezierCurveTo(
              x + i + u * 0.3,
              z + j + v * (0.1 + rand() * 0.7),
              x + i + u * 0.68,
              z + j + v * (0.2 + rand() * 0.55),
              x + i + u - 0.03,
              z + j + v * (0.18 + rand() * 0.62),
            );
            c.strokeStyle = "rgba(143,132,117,0.28)";
            c.lineWidth = 0.009;
            c.stroke();
          }
        }
    }
    tiles(0, 0, w, 9, 1, "#e7ddcc");
    for (const room of plan.rooms)
      for (const b of room.areas ?? [room.bounds]) {
        if (room.floorFinish === "parquet" || room.floorFinish === "balcony") {
          parquet(b.x1 - 0.06, b.z1 - 0.06, b.width_m + 0.12, b.depth_m + 0.12);
        } else if (room.floorFinish === "wet") {
          tiles(b.x1 - 0.06, b.z1 - 0.06, b.width_m + 0.12, b.depth_m + 0.12, 0.5, "#d5cbbc");
        } else if (room.floorFinish === "shaft") {
          fill(b.x1 - 0.06, b.z1 - 0.06, b.width_m + 0.12, b.depth_m + 0.12, "#7b8084");
        }
      }
    function rug(x: number, z: number, a: number, d: number, base: string) {
      fill(x, z, a, d, base);
      for (const v of [0.04, 0.11, 0.14]) {
        c.lineWidth = 0.017;
        c.strokeStyle = "#f8e5bb9c";
        c.strokeRect(x + v, z + v, a - 2 * v, d - 2 * v);
      }
      for (let i = 0.24; i < a - 0.2; i += 0.24)
        for (let j = 0.23; j < d - 0.2; j += 0.24) {
          c.save();
          c.translate(x + i, z + j);
          c.rotate(Math.PI / 4);
          c.strokeStyle = "#ffedd640";
          c.strokeRect(-0.068, -0.068, 0.136, 0.136);
          c.restore();
        }
    }
    for (const [rx, rz, rw, rd, rcolor] of plan.rugs) {
      rug(rx, rz, rw, rd, rcolor);
    }
    // Layered penumbra is baked once, so rotating the camera stays inexpensive.
    for (const [x, z, a, d, h, b, , kind] of parts) {
      if (
        b < 0 ||
        h < 0.11 ||
        b > 0.4 ||
        kind === "glass" ||
        kind === "oval" ||
        a < 0.06 ||
        d < 0.06
      )
        continue;
      for (let i = 1; i <= 12; i++) {
        const r = i * (h > 1 ? 0.033 : 0.019);
        fill(
          x - r,
          z - r,
          a + 2 * r,
          d + 2 * r,
          `rgba(32,20,14,${0.07 * (1 - i / 13)})`,
        );
      }
    }
  }
  const px = c.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < px.data.length; i += 4) {
    const v = (rand() - 0.5) * 15;
    for (let n = 0; n < 3; n++) px.data[i + n] += v;
  }
  c.putImageData(px, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
export function interiors(
  scene: T.Scene,
  shapes: { w: number; parts: Part[] }[],
) {
  const box = new T.BoxGeometry(),
    cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 24),
    oval = new T.SphereGeometry(0.5, 10, 8),
    soft = new RoundedBoxGeometry(1, 1, 1, 1, 0.18);
  const matte = new T.MeshStandardMaterial({ roughness: 0.86 }),
    marble = new T.MeshStandardMaterial({ color: "#f4eee4", roughness: 0.34 }),
    metal = new T.MeshStandardMaterial({ color: "#c3a16a", metalness: 0.82, roughness: 0.24 }),
    mirror = new T.MeshPhysicalMaterial({ color: "#dce3e0", metalness: 0.62, roughness: 0.12, clearcoat: 1 }),
    glass = new T.MeshStandardMaterial({
      transparent: true,
      opacity: 0.37,
      depthWrite: false,
      roughness: 0.18,
    }),
    lamp = new T.MeshStandardMaterial({
      emissive: "#ffcd7a",
      emissiveIntensity: 0.65,
    }),
    timber = new T.MeshStandardMaterial({
      map: surface(3, [], true),
      roughness: 0.6,
    });
  // Woven upholstery with darkened seams on the rounded edges.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fffdf9";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 3) {
    ctx.fillStyle = i % 2 ? "#7c6f601b" : "#68513313";
    ctx.fillRect(i, 0, 1, 256);
    ctx.fillRect(0, i, 256, 1);
  }
  for (let i = 0; i < 16; i++) {
    ctx.strokeStyle = "#39200e09";
    ctx.strokeRect(i, i, 256 - 2 * i, 256 - 2 * i);
  }
  const linen = new T.CanvasTexture(canvas);
  linen.colorSpace = T.SRGBColorSpace;
  const fabric = new T.MeshStandardMaterial({ map: linen, roughness: 0.97 });
  const floors = shapes.map(
    ({ w, parts }) =>
      new T.MeshStandardMaterial({ map: surface(w, parts), roughness: 0.74 }),
  );
  const groups = new Map<string, Part[]>();
  function add(parts: Part[], id: number) {
    for (const part of parts) {
      const key = part[7] === "floor" ? "floor" + id : part[7] || "box";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(part);
    }
  }
  function build() {
    for (const [key, list] of groups) {
      const floor = key.startsWith("floor"),
        id = Number(key.slice(5));
      const geo =
        key === "soft"
          ? soft
          : key === "oval"
            ? oval
            : key === "round" || key === "glow"
              ? cylinder
              : box;
      const mat =
        key === "soft"
          ? fabric
          : floor
            ? floors[id % 2 ? 0 : 1]
            : key === "marble"
              ? marble
              : key === "metal"
                ? metal
                : key === "mirror"
                  ? mirror
            : key === "glass"
              ? glass
              : key === "glow"
                ? lamp
                : key === "timber"
                  ? timber
                  : matte;
      const mesh = new T.InstancedMesh(geo, mat, list.length);
      mesh.receiveShadow = true;
      mesh.castShadow = mat !== glass && !floor;
      list.forEach(([x, z, a, d, h, b, c, , yaw = 0, tilt = 0], i) => {
        const m = new T.Matrix4().makeRotationFromEuler(
          new T.Euler(tilt, yaw, 0, "YXZ"),
        );
        m.scale(new T.Vector3(a, h, d));
        m.setPosition(x + a / 2, b + h / 2, z + d / 2);
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, new T.Color(floor ? "white" : c));
      });
      if (floor && mat.map) {
        mat.map.repeat.set(id % 2 ? 1 : -1, id <= 2 ? 1 : -1);
        mat.map.offset.set(id % 2 ? 0 : 1, id <= 2 ? 0 : 1);
        // Each mirrored home needs independent texture transforms.
        const copy = mat.clone();
        copy.map = mat.map.clone();
        copy.map.needsUpdate = true;
        mesh.material = copy;
      }
      scene.add(mesh);
    }
  }
  function dispose() {
    scene.traverse((o) => {
      if (o instanceof T.InstancedMesh) {
        o.dispose();
        if (o.material.map && o.material !== timber && o.material !== fabric) {
          o.material.map.dispose();
          o.material.dispose();
        }
      }
    });
    for (const geo of [box, soft, cylinder, oval]) geo.dispose();
    for (const mat of [matte, marble, metal, mirror, glass, lamp, timber, fabric, ...floors]) {
      mat.map?.dispose();
      mat.dispose();
    }
  }
  return { add, build, dispose };
}
