import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Part } from "./geometry";

// Every part in geometry.ts carries only a colour. That colour tells us what the
// object is, so each one is built from a believable material instead of a flat box.
type Kind =
  | "plaster"
  | "cap"
  | "slab"
  | "oak"
  | "walnut"
  | "tile"
  | "stone"
  | "granite"
  | "fabric"
  | "ceramic"
  | "glass"
  | "lamp"
  | "foliage";

const kinds: Record<string, Kind> = {
  "#e9dfcd": "plaster",
  "#cdb07a": "cap",
  "#e2d6c2": "tile",
  "#c8c0ad": "slab",
  "#be9672": "oak",
  "#b38962": "oak",
  "#836143": "oak",
  "#664433": "walnut",
  "#866449": "walnut",
  "#b7b4aa": "tile",
  "#bab7ad": "tile",
  "#dcdad2": "tile",
  "#e9e1d1": "tile",
  "#ada697": "stone",
  "#9aa6a3": "stone",
  "#304148": "granite",
  "#566365": "granite",
  "#d6c8b0": "fabric",
  "#c2ac90": "fabric",
  "#f7f2e8": "fabric",
  "#cdc2ad": "fabric",
  "#2c3e55": "fabric",
  "#d8cab5": "fabric",
  "#bbb09f": "fabric",
  "#f6ead9": "ceramic",
  "#fbfaf6": "ceramic",
  "#6d949a": "glass",
  "#87a8ab": "glass",
  "#83a3ac": "glass",
  "#fff4d6": "lamp",
  "#799053": "foliage",
  "#486a49": "foliage",
};

// Deterministic pseudo-random so every build of the same flat looks identical.
function rand(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function canvasTexture(
  size: number,
  draw: (g: CanvasRenderingContext2D, n: number) => void,
) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
function noise(
  g: CanvasRenderingContext2D,
  n: number,
  amount: number,
  base: number,
) {
  const img = g.getImageData(0, 0, n, n);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = base + (rand(i * 0.37) - 0.5) * amount;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
const textures = {
  // 512px covers 2 m. Oak planks 0.2 m wide with staggered joints and grain.
  oak: () =>
    canvasTexture(1024, (g, n) => {
      g.fillStyle = "#f2f2f2";
      g.fillRect(0, 0, n, n);
      const rows = 10,
        h = n / rows;
      for (let r = 0; r < rows; r++) {
        const offset = rand(r + 3) * n;
        for (let k = 0; k < 2; k++) {
          const x0 = ((offset + k * n * 0.5) % n) - n * 0.5;
          const shade = 226 + rand(r * 7 + k) * 28;
          g.fillStyle = `rgb(${shade},${shade * 0.985},${shade * 0.96})`;
          g.fillRect(x0, r * h, n * 0.5, h);
          g.strokeStyle = "rgba(60,40,20,.5)";
          g.lineWidth = 2;
          g.strokeRect(x0, r * h, n * 0.5, h);
          for (let i = 0; i < 26; i++) {
            const y = r * h + 3 + rand(r * 91 + i + k * 17) * (h - 6);
            g.strokeStyle = `rgba(90,60,30,${0.05 + rand(i + r) * 0.1})`;
            g.lineWidth = 0.6 + rand(i * 3 + r) * 1.2;
            g.beginPath();
            g.moveTo(x0, y);
            g.bezierCurveTo(
              x0 + n * 0.15,
              y + (rand(i + 1) - 0.5) * 6,
              x0 + n * 0.3,
              y + (rand(i + 5) - 0.5) * 6,
              x0 + n * 0.5,
              y,
            );
            g.stroke();
          }
        }
      }
    }),
  walnut: () =>
    canvasTexture(512, (g, n) => {
      g.fillStyle = "#eee";
      g.fillRect(0, 0, n, n);
      for (let i = 0; i < 160; i++) {
        const y = rand(i * 2.1) * n;
        g.strokeStyle = `rgba(30,15,5,${0.06 + rand(i) * 0.16})`;
        g.lineWidth = 0.7 + rand(i + 9) * 2.2;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(
          n * 0.3,
          y + (rand(i + 2) - 0.5) * 18,
          n * 0.6,
          y + (rand(i + 7) - 0.5) * 18,
          n,
          y,
        );
        g.stroke();
      }
    }),
  // 1.2 m texture holding 2x2 porcelain tiles with grout and soft veining.
  tile: () =>
    canvasTexture(1024, (g, n) => {
      g.fillStyle = "#f4f2ee";
      g.fillRect(0, 0, n, n);
      for (let i = 0; i < 40; i++) {
        g.strokeStyle = `rgba(120,115,105,${0.04 + rand(i) * 0.08})`;
        g.lineWidth = 1 + rand(i + 3) * 3;
        g.beginPath();
        let x = rand(i * 5) * n,
          y = rand(i * 9) * n;
        g.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          x += (rand(i * 13 + k) - 0.3) * 260;
          y += (rand(i * 17 + k) - 0.3) * 260;
          g.quadraticCurveTo(x - 70, y + 50, x, y);
        }
        g.stroke();
      }
      g.strokeStyle = "rgba(95,92,84,.75)";
      g.lineWidth = 5;
      for (let i = 0; i <= 2; i++) {
        g.beginPath();
        g.moveTo((i * n) / 2, 0);
        g.lineTo((i * n) / 2, n);
        g.moveTo(0, (i * n) / 2);
        g.lineTo(n, (i * n) / 2);
        g.stroke();
      }
    }),
  fabric: () =>
    canvasTexture(256, (g, n) => {
      noise(g, n, 36, 232);
      g.strokeStyle = "rgba(0,0,0,.07)";
      g.lineWidth = 1;
      for (let i = 0; i < n; i += 3) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, n);
        g.moveTo(0, i);
        g.lineTo(n, i);
        g.stroke();
      }
    }),
  plaster: () => canvasTexture(256, (g, n) => noise(g, n, 22, 240)),
  stone: () =>
    canvasTexture(512, (g, n) => {
      noise(g, n, 30, 228);
      for (let i = 0; i < 14; i++) {
        g.strokeStyle = `rgba(80,75,68,${0.05 + rand(i) * 0.1})`;
        g.lineWidth = 1 + rand(i + 2) * 2;
        g.beginPath();
        g.moveTo(rand(i) * n, 0);
        g.bezierCurveTo(
          rand(i + 4) * n,
          n * 0.3,
          rand(i + 8) * n,
          n * 0.6,
          rand(i + 12) * n,
          n,
        );
        g.stroke();
      }
    }),
};

type Spec = {
  mat: T.Material;
  scale: number; // metres covered by one texture repeat
};
let library: Record<Kind, Spec> | null = null;
function materials() {
  if (library) return library;
  const tex = {
    oak: textures.oak(),
    walnut: textures.walnut(),
    tile: textures.tile(),
    fabric: textures.fabric(),
    plaster: textures.plaster(),
    stone: textures.stone(),
  };
  const std = (o: T.MeshStandardMaterialParameters) =>
    new T.MeshStandardMaterial({ vertexColors: true, ...o });
  const phys = (o: T.MeshPhysicalMaterialParameters) =>
    new T.MeshPhysicalMaterial({ vertexColors: true, ...o });
  library = {
    plaster: { mat: std({ map: tex.plaster, roughness: 0.93 }), scale: 1 },
    cap: { mat: std({ roughness: 0.3, metalness: 0.9 }), scale: 1 },
    slab: { mat: std({ map: tex.stone, roughness: 0.9 }), scale: 2 },
    oak: {
      mat: phys({
        map: tex.oak,
        bumpMap: tex.oak,
        bumpScale: 0.35,
        roughness: 0.5,
        clearcoat: 0.08,
        clearcoatRoughness: 0.5,
        envMapIntensity: 0.5,
      }),
      scale: 2,
    },
    walnut: {
      mat: phys({
        map: tex.walnut,
        roughness: 0.42,
        clearcoat: 0.15,
        clearcoatRoughness: 0.4,
        envMapIntensity: 0.5,
      }),
      scale: 1.2,
    },
    tile: {
      mat: phys({
        map: tex.tile,
        roughness: 0.34,
        clearcoat: 0.12,
        clearcoatRoughness: 0.3,
        envMapIntensity: 0.4,
      }),
      scale: 1.2,
    },
    stone: {
      mat: std({ map: tex.stone, roughness: 0.55, envMapIntensity: 0.5 }),
      scale: 1.4,
    },
    granite: {
      mat: phys({ roughness: 0.22, metalness: 0.1, clearcoat: 0.5 }),
      scale: 1,
    },
    fabric: {
      mat: std({
        map: tex.fabric,
        bumpMap: tex.fabric,
        bumpScale: 0.6,
        roughness: 1,
      }),
      scale: 0.5,
    },
    ceramic: {
      mat: phys({ roughness: 0.12, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
      scale: 1,
    },
    glass: {
      mat: phys({
        roughness: 0.03,
        metalness: 0,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        side: T.DoubleSide,
        envMapIntensity: 2,
      }),
      scale: 1,
    },
    lamp: {
      mat: std({
        emissive: new T.Color("#ffd49a"),
        emissiveIntensity: 1.6,
        roughness: 0.6,
      }),
      scale: 1,
    },
    foliage: { mat: std({ roughness: 0.78 }), scale: 1 },
  };
  return library;
}

function kindOf(color: string): Kind {
  return kinds[color.toLowerCase()] || "plaster";
}
const soft = new Set<Kind>([
  "fabric",
  "walnut",
  "oak",
  "ceramic",
  "stone",
  "granite",
  "lamp",
]);

function partGeometry(part: Part, index: number): T.BufferGeometry {
  const [x, z, w, d, h, base, color] = part;
  const kind = kindOf(color);
  const cx = x + w / 2,
    cy = base + h / 2,
    cz = z + d / 2;
  let g: T.BufferGeometry;
  if (kind === "foliage") {
    g = new T.IcosahedronGeometry(1, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k =
        1 +
        (rand(index * 31 + p.getX(i) * 9 + p.getY(i) * 5 + p.getZ(i) * 3) -
          0.5) *
          0.34;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    // Leaves read better as soft clumps than as the original thin slabs.
    g.scale(
      Math.max(w, 0.2) * 0.95,
      Math.max(h, 0.2) * 0.8,
      Math.max(d, 0.2) * 0.95,
    );
    g.translate(cx, cy, cz);
  } else {
    const min = Math.min(w, h, d);
    const round = soft.has(kind) && min >= 0.1 && !(w > 3 && d > 3);
    g = round
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(0.045, min * 0.3))
      : new T.BoxGeometry(w, h, d);
    g.translate(cx, cy, cz);
  }
  if (g.index) g = g.toNonIndexed();
  // World-scale UVs so wood, tile and fabric keep a true size on every face.
  const scale = materials()[kind].scale;
  const pos = g.attributes.position,
    nor = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)),
      ay = Math.abs(nor.getY(i)),
      az = Math.abs(nor.getZ(i));
    const X = pos.getX(i),
      Y = pos.getY(i),
      Z = pos.getZ(i);
    const [u, v] = ay >= ax && ay >= az ? [X, Z] : ax >= az ? [Z, Y] : [X, Y];
    uv[i * 2] = u / scale;
    uv[i * 2 + 1] = v / scale;
  }
  g.setAttribute("uv", new T.BufferAttribute(uv, 2));
  // Slight tonal variation per object so repeated pieces do not look stamped.
  const c = new T.Color(color);
  c.offsetHSL(
    0,
    0,
    (rand(index * 3.7) - 0.5) * (kind === "foliage" ? 0.12 : 0.03),
  );
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let shade = 1;
    if (kind === "foliage")
      shade = 0.78 + 0.35 * ((pos.getY(i) - (cy - h / 2)) / Math.max(h, 0.2));
    colors[i * 3] = c.r * shade;
    colors[i * 3 + 1] = c.g * shade;
    colors[i * 3 + 2] = c.b * shade;
  }
  g.setAttribute("color", new T.BufferAttribute(colors, 3));
  return g;
}

// Builds one merged mesh per material, so a whole floor costs a dozen draw calls.
export function buildModel(parts: Part[], id: number, offset = 0) {
  const lib = materials();
  const buckets = new Map<Kind, T.BufferGeometry[]>();
  parts.forEach((part, i) => {
    const kind = kindOf(part[6]);
    const list = buckets.get(kind) || [];
    list.push(partGeometry(part, i + offset));
    buckets.set(kind, list);
  });
  const group = new T.Group();
  buckets.forEach((list, kind) => {
    const geometry = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    if (!geometry) return;
    const mesh = new T.Mesh(geometry, lib[kind].mat);
    mesh.castShadow = kind !== "glass";
    mesh.receiveShadow = kind !== "glass";
    mesh.renderOrder = kind === "glass" ? 2 : 0;
    mesh.userData.id = id;
    group.add(mesh);
  });
  return group;
}

// Soft golden pool of light under the model, so it sits on the dark stage.
export function glowTexture() {
  return canvasTexture(256, (g, n) => {
    const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, "rgba(214,178,110,.34)");
    r.addColorStop(0.55, "rgba(214,178,110,.1)");
    r.addColorStop(1, "rgba(214,178,110,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, n, n);
  });
}
