import * as T from "three";
import { plots, mid, distance, type Plot, type Point } from "./data";
import grass from "./grass.webp";
import sky from "./sky.webp";

// One shared coordinate system for the plates, lot geometry, labels and cameras.
// This is a visualisation. The source is not a survey or a uniform metric grid.
export const at = ([x, z]: Point, y = 0) => new T.Vector3(x, y, z);
function texture(
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  paint(el.getContext("2d")!);
  const map = new T.CanvasTexture(el);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function terrain(rand: () => number, k = 2) {
  return texture(1344 * k, 756 * k, (c) => {
    c.scale(k, k);
    c.fillStyle = "#889353";
    c.fillRect(0, 0, 1344, 756);
    const roads: [number, number[][]][] = [
      [
        52,
        [
          [108, -12],
          [108, 580],
        ],
      ],
      [
        62,
        [
          [500, -15],
          [500, 380],
          [530, 439],
          [700, 774],
        ],
      ],
      [
        50,
        [
          [107, 141],
          [500, 141],
        ],
      ],
      [
        54,
        [
          [-15, 405],
          [543, 405],
        ],
      ],
      [
        73,
        [
          [500, 412],
          [650, 412],
          [1185, 277],
        ],
      ],
      [
        68,
        [
          [1118, -20],
          [1360, 715],
        ],
      ],
      [
        50,
        [
          [610, 593],
          [820, 593],
          [1262, 444],
        ],
      ],
    ];
    c.lineJoin = "round";
    for (const [pad, color] of [
      [0, "#d0b9a0"],
      [10, "#ede5cd"],
      [14, "#55575a"],
      [22, "#f2ecdc"],
      [24, "#56585a"],
      [-1, "#f9f3db"],
    ] as const) {
      for (const [w, path] of roads) {
        c.beginPath();
        path.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.lineWidth = pad < 0 ? 1 : w - pad;
        c.strokeStyle = color;
        c.setLineDash(pad < 0 ? [12, 11] : []);
        c.stroke();
      }
    }
    c.setLineDash([]);
    for (const p of plots) {
      c.fillStyle = ["#96a957", "#94a654", "#889f50", "#8fa453"][
        Math.floor(rand() * 4)
      ];
      c.beginPath();
      p.shape.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
      c.closePath();
      c.fill();
      c.save();
      c.clip();
      c.lineWidth = 3.8;
      c.strokeStyle = "#3338185c";
      c.stroke();
      c.restore();
    }
    for (let i = 0; i < 18000; i++) {
      c.fillStyle = i % 2 ? "#fffcb507" : "#21271308";
      c.beginPath();
      c.arc(rand() * 1344, rand() * 756, rand() * 10, 0, Math.PI * 2);
      c.fill();
    }
    const img = c.getImageData(0, 0, 1344 * k, 756 * k),
      data = img.data;
    for (let n = 0; n < data.length; n += 4) {
      const noise = (rand() - 0.5) * (data[n + 1] > data[n] ? 42 : 18);
      for (let i = 0; i < 3; i++) data[n + i] += noise;
    }
    c.putImageData(img, 0, 0);
  });
}
// A curved frond with separate, tapered leaflets down either side.
function frond() {
  const verts: number[] = [];
  for (let i = 0; i < 27; i++) {
    const t = i / 27,
      u = (i + 1) / 27;
    const y = (v: number) => v * (1.36 - 1.67 * v);
    const w = 0.12 * Math.sin(Math.PI * t) ** 0.65;
    for (const side of [-1, 1]) {
      verts.push(
        t,
        y(t),
        0,
        u,
        y(u),
        0,
        t + 0.075,
        y(t) - w * 0.68,
        w * side,
        t,
        y(t),
        0,
        u,
        y(u),
        0,
        u,
        y(u) - 0.009,
        0.008 * side,
      );
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}
export function buildWorld(
  selected: Plot | undefined,
  closeup: boolean,
  invalidate: () => void,
  eye?: Point,
) {
  // Eye-level views use physically based materials, image-based sky light,
  // soft sun shadows and finer ground detail so they read like photographs.
  const real = closeup;
  const small = typeof matchMedia !== "undefined" && matchMedia("(max-width: 760px)").matches;
  const Mat = (o: T.MeshStandardMaterialParameters) =>
    real
      ? new T.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o })
      : new T.MeshLambertMaterial(o as T.MeshLambertMaterialParameters);
  const scene = new T.Scene();
  let seed = 4523;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const skyMap = new T.TextureLoader().load(sky, invalidate);
  skyMap.colorSpace = T.SRGBColorSpace;
  const globe = new T.Mesh(
    new T.SphereGeometry(2450, 64, 36),
    new T.MeshBasicMaterial({
      map: skyMap,
      side: T.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  globe.scale.x = -1;
  globe.material.side = T.DoubleSide;
  globe.rotation.y = 0.78;
  if (closeup) globe.scale.y = 1.55;
  scene.add(globe);
  const displayModel = !closeup && !selected;
  if (displayModel) {
    globe.visible = false;
    scene.background = new T.Color(0x192f3d);
    const plinth = new T.Mesh(
      new T.BoxGeometry(1344, 24, 756),
      new T.MeshLambertMaterial({ color: 0xc6af8d }),
    );
    plinth.position.set(672, -12.1, 378);
    scene.add(plinth);
  } else scene.fog = new T.FogExp2(real ? 0xd6dde0 : 0xe1e5cf, closeup ? 0.0011 : 0.00025);
  const hemi = new T.HemisphereLight(0xeaf3ff, 0xb59e7c, real ? 0.32 : 1.75);
  const sun = new T.DirectionalLight(0xffe9c7, real ? 3.6 : 2.1);
  const focus = eye || selected?.center || ([672, 378] as Point);
  // A low morning sun from the east: shadows fall sideways across roads and
  // plots, so they read in every viewing direction.
  sun.position
    .copy(at(focus))
    .add(real ? new T.Vector3(560, 330, 170) : new T.Vector3(-540, 620, 260));
  sun.target.position.copy(at(focus));
  sun.castShadow = true;
  const r = real ? (selected ? 240 : 330) : selected ? 220 : 830;
  Object.assign(sun.shadow.camera, {
    left: -r,
    right: r,
    top: r,
    bottom: -r,
    near: 1,
    far: 2100,
  });
  sun.shadow.mapSize.set(real && !small ? 4096 : 2048, real && !small ? 4096 : 2048);
  if (real) sun.shadow.radius = 3;
  // Image-based light from the same sky photo the viewer sees.
  if (real) {
    new T.TextureLoader().load(sky, (t) => {
      t.mapping = T.EquirectangularReflectionMapping;
      t.colorSpace = T.SRGBColorSpace;
      scene.environment = t;
      scene.environmentIntensity = 0.38;
      invalidate();
    });
  }
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.24;
  scene.add(hemi, sun, sun.target);
  const carpet = new T.Mesh(
    new T.PlaneGeometry(4000, 4000),
    Mat({ color: 0x7f8f4a }),
  );
  carpet.position.set(672, -0.6, 378);
  carpet.rotation.x = -Math.PI / 2;
  carpet.visible = !displayModel;
  scene.add(carpet);
  const ground = new T.Mesh(
    new T.PlaneGeometry(1344, 756),
    Mat({ map: terrain(rand, real && !small ? 3 : 2) }),
  );
  // Layer a much finer grass texture over the colour plan for eye-level views.
  if (closeup) {
    const detail = new T.TextureLoader().load(grass, invalidate);
    detail.colorSpace = T.SRGBColorSpace;
    detail.anisotropy = 8;
    detail.wrapS = detail.wrapT = T.RepeatWrapping;

    ground.material.onBeforeCompile = (shader) => {
      shader.uniforms.grain = { value: detail };
      shader.fragmentShader =
        "uniform sampler2D grain;\n" +
        shader.fragmentShader.replace(
          "#include <map_fragment>",
          `#include <map_fragment>
      vec3 detailColor=texture2D(grain,vMapUv*vec2(48.,27.)).rgb;
      float isGrass=smoothstep(0.0,.07,diffuseColor.g-diffuseColor.r);
      diffuseColor.rgb *= mix(vec3(1.),vec3(0.22)+detailColor*vec3(3.2,1.75,6.0),isGrass);
      // Large, soft patches of drier and lusher grass break up the flat colour.
      vec2 cell=vMapUv*vec2(160.,90.);
      float patchN=sin(cell.x*1.7+sin(cell.y*1.3))*sin(cell.y*1.9+cos(cell.x*.8));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.12,1.05,.82),isGrass*smoothstep(.2,.9,patchN)*.55);
      diffuseColor.rgb*=mix(1.,.86,isGrass*smoothstep(.3,1.,-patchN));
      // Asphalt: fine aggregate grain and gentle wear on low-saturation dark surfaces.
      float lum=dot(diffuseColor.rgb,vec3(.299,.587,.114));
      float sat=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
      float isRoad=(1.-smoothstep(.04,.09,sat))*(1.-smoothstep(.38,.5,lum));
      vec2 g=floor(vMapUv*vec2(1344.,756.)*7.);
      float h=fract(sin(dot(g,vec2(12.9898,78.233)))*43758.5453);
      float wear=sin(vMapUv.x*900.+sin(vMapUv.y*700.)*2.)*.5+.5;
      vec2 g2=floor(vMapUv*vec2(1344.,756.)*26.);
      float h2=fract(sin(dot(g2,vec2(39.346,11.135)))*24634.6345);
      diffuseColor.rgb*=mix(1.,(.84+h*.26-wear*.05)*(.9+h2*.2),isRoad);`,
        );
    };
    ground.material.addEventListener("dispose", () => detail.dispose());
  }
  ground.position.set(672, 0, 378);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const cube = new T.BoxGeometry(),
    leaf = new T.IcosahedronGeometry(0.5, 1),
    trunk = new T.CylinderGeometry(0.32, 0.56, 1, 9),
    palm = frond(),
    // Eye-level only: barked trunks/branches and ringed palm trunks.
    bark = new T.CylinderGeometry(0.34, 0.6, 1, 10, 3),
    palmTrunk = new T.CylinderGeometry(0.4, 0.56, 1, 10, 10);
  const batches = new Map<
    T.BufferGeometry,
    { matrix: T.Matrix4; color: T.Color }[]
  >();
  const object = new T.Object3D();
  function part(
    geo: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    tilt = 0,
  ) {
    object.position.set(x, y, z);
    object.scale.set(w, h, d);
    object.rotation.set(0, yaw, tilt, "YXZ");
    object.updateMatrix();
    if (!batches.has(geo)) batches.set(geo, []);
    batches
      .get(geo)!
      .push({ matrix: object.matrix.clone(), color: new T.Color(color) });
  }
  // Photographic trees for eye-level views: a tapered, slightly leaning trunk,
  // branches into the crown, and a layered canopy that is darker underneath.
  function realTree(x: number, z: number, size: number, isPalm: boolean) {
    const barkTone = [0x6b5540, 0x5d4a38, 0x75604a][Math.floor(rand() * 3)];
    if (isPalm) {
      const h = size * (1.05 + rand() * 0.25),
        lean = (rand() - 0.5) * 0.16,
        dir = rand() * Math.PI * 2;
      const topX = x - Math.sin(lean) * h * Math.cos(dir),
        topZ = z + Math.sin(lean) * h * Math.sin(dir);
      part(palmTrunk, 0x8a7458, (x + topX) / 2, h / 2, (z + topZ) / 2, size * 0.05, h, size * 0.05, dir, lean);
      const fronds = 20 + Math.floor(rand() * 6);
      for (let j = 0; j < fronds; j++) {
        const l = size * (0.4 + rand() * 0.24),
          old = j % 7 === 0;
        part(
          palm,
          old ? 0x8c7a3f : [0x4f6e22, 0x5b7b2a, 0x6c8536, 0x3c5c22][j % 4],
          topX, h, topZ, l, l, l,
          j * 2.399 + rand() * 0.3,
          old ? -0.55 - rand() * 0.3 : (j / fronds - 0.46) * 1.35,
        );
      }
      for (let k = 0; k < 5; k++) {
        const a = k * 1.3 + rand();
        part(leaf, 0x6b5a2a, topX + Math.cos(a) * size * 0.035, h - size * 0.03, topZ + Math.sin(a) * size * 0.035, size * 0.05, size * 0.06, size * 0.05);
      }
      return;
    }
    const h = size * (0.42 + rand() * 0.12);
    const lean = (rand() - 0.5) * 0.08,
      dir = rand() * Math.PI * 2;
    part(bark, barkTone, x, h / 2, z, size * 0.05, h, size * 0.05, dir, lean);
    const crown = h + size * 0.22;
    const branches = 4 + Math.floor(rand() * 2);
    for (let k = 0; k < branches; k++) {
      const yaw = (k / branches) * Math.PI * 2 + rand() * 0.6,
        tilt = 0.45 + rand() * 0.4,
        len = size * (0.26 + rand() * 0.12),
        by = h * (0.72 + rand() * 0.2);
      const dx = -Math.sin(tilt) * Math.cos(yaw),
        dz = Math.sin(tilt) * Math.sin(yaw);
      part(bark, barkTone, x + (dx * len) / 2, by + (Math.cos(tilt) * len) / 2, z + (dz * len) / 2, size * 0.022, len, size * 0.022, yaw, tilt);
    }
    const R = size * (0.4 + rand() * 0.08),
      Ry = size * (0.3 + rand() * 0.06),
      clumps = 30;
    for (let j = 0; j < clumps; j++) {
      const a = j * 2.399 + rand() * 0.4,
        v = rand() * 2 - 1,
        ring = Math.sqrt(1 - v * v),
        r = 0.55 + rand() * 0.45;
      const cy = crown + v * Ry * r;
      // Lower and inner clumps are in the canopy's own shade.
      const shade = (v + 1) / 2;
      const color = new T.Color(0x34501f).lerp(new T.Color(0x86a64c), shade * 0.85 + rand() * 0.15);
      const l = size * (0.16 + rand() * 0.15);
      part(leaf, color.getHex(), x + Math.cos(a) * ring * R * r, cy, z + Math.sin(a) * ring * R * r, l, l * 0.9, l, a);
    }
  }
  function tree(x: number, z: number, size: number, isPalm: boolean) {
    if (displayModel) {
      x = T.MathUtils.clamp(x, 14, 1330);
      z = T.MathUtils.clamp(z, 14, 742);
      if (
        (z < 22 &&
          (Math.abs(x - 108) < 40 ||
            Math.abs(x - 500) < 45 ||
            Math.abs(x - 1120) < 46)) ||
        (z > 735 && Math.abs(x - 686) < 56) ||
        (x < 25 && Math.abs(z - 405) < 42) ||
        (x > 1320 && z > 525 && z < 747)
      )
        return;
    }
    if (real) {
      realTree(x, z, size, isPalm);
      return;
    }
    const h = size * (isPalm ? 1.15 : 0.68);
    part(trunk, 0x836548, x, h / 2, z, size * 0.065, h, size * 0.065);
    if (isPalm) {
      for (let j = 0; j < 17; j++) {
        const l = size * (0.42 + rand() * 0.22);
        part(
          palm,
          [0x577523, 0x587828, 0x70883a, 0x355921][j % 4],
          x,
          h,
          z,
          l,
          l,
          l,
          j * 2.4,
          (j / 17 - 0.44) * 1.3,
        );
      }
    } else
      for (let j = 0; j < 16; j++) {
        const l = size * (0.24 + rand() * 0.37),
          a = j * 2.4;
        part(
          leaf,
          [0x536e32, 0x68863f, 0x47662e, 0x64853b][j % 4],
          x + Math.cos(a) * size * 0.26,
          h + size * rand() * 0.36,
          z + Math.sin(a) * size * 0.26,
          l,
          l * 1.1,
          l,
          a,
        );
      }
  }
  for (let i = 0; i < 39; i++) {
    tree(i * 39 - 50, -45 + rand() * 60, 31 + rand() * 40, i % 4 === 0);
    tree(i * 39 - 50, 807 + rand() * 32, 42 + rand() * 35, i % 3 === 0);
  }
  for (let i = 0; i < 20; i++)
    for (const x of [24, 1380])
      tree(x + rand() * 26, i * 43, 34 + rand() * 40, i % 3 === 0);
  for (let i = 0; i < 11; i++)
    tree(158 + i * 28, 90 + rand() * 8, 36 + rand() * 15, i % 3 === 0);
  for (let i = 0; i < 20; i++)
    tree(
      556 + i * 29,
      242 - i * 7 - rand() * 15,
      30 + rand() * 25,
      i % 3 === 0,
    );
  for (let i = 0; i < 15; i++)
    tree(
      816 + i * 32,
      646 - i * 11 + rand() * 26,
      42 + rand() * 15,
      i % 3 === 0,
    );
  for (let i = 0; i < 6; i++)
    tree(135 + i * 35, 587 + rand() * 20, 38 + rand() * 16, i % 3 === 0);
  const highlights = new Map<
    Plot,
    T.Mesh<T.ShapeGeometry, T.MeshBasicMaterial>
  >();
  const seen = new Set<string>();
  function wall(a: Point, b: Point) {
    const [x, z] = mid(a, b),
      l = distance(a, b),
      yaw = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    part(cube, 0xc7b59a, x, 1.37, z, l, 2.74, 1.38, yaw);
    part(cube, 0xfff4d8, x, 2.84, z, l + 0.1, 0.32, 1.67, yaw);
    if (real) {
      // Plinth course at the foot of the wall, and pillars at regular spacing.
      part(cube, 0x9c8a6c, x, 0.24, z, l + 0.04, 0.48, 1.62, yaw);
      const n = Math.max(1, Math.round(l / 11));
      for (let k = 0; k <= n; k++) {
        const [px, pz] = mid(a, b, k / n);
        part(cube, 0xcdb99b, px, 1.6, pz, 1.75, 3.2, 1.95, yaw);
        part(cube, 0xf1e3c5, px, 3.3, pz, 2.05, 0.24, 2.25, yaw);
      }
    }
  }
  for (const p of plots) {
    if (!closeup) {
      const shape = new T.Shape(p.shape.map(([x, z]) => new T.Vector2(x, -z)));
      const overlay = new T.Mesh(
        new T.ShapeGeometry(shape),
        new T.MeshBasicMaterial({
          transparent: true,
          opacity: 0.22,
          color: 0xffcb51,
          depthWrite: false,
        }),
      );
      overlay.rotation.x = -Math.PI / 2;
      overlay.position.y = 0.13;
      overlay.visible = p === selected;
      scene.add(overlay);
      highlights.set(p, overlay);
    }
    p.shape.forEach((a, i) => {
      const b = p.shape[(i + 1) % p.shape.length],
        key = [a.join(), b.join()].sort().join("/");
      if (seen.has(key)) return;
      seen.add(key);
      if (i !== p.front || !p.road) {
        wall(a, b);
        return;
      }
      const gap = 10 / distance(a, b);
      const left = mid(a, b, 0.5 - gap),
        right = mid(a, b, 0.5 + gap);
      wall(a, left);
      wall(right, b);
      const yaw = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (const [x, z] of [left, right]) {
        part(cube, 0xdec8a7, x, 3.8, z, 3.1, 7.6, 3.1, yaw);
        part(cube, 0xfff1d8, x, 7.8, z, 3.5, 0.5, 3.5, yaw);
      }
      for (const t of [0.11, 0.89]) {
        const q = mid(mid(a, b, t), p.center, 0.09);
        for (let k = 0; k < 7; k++)
          part(
            leaf,
            k % 2 ? 0x68852f : 0x46632e,
            q[0] + rand() * 4 - 2,
            1.9,
            q[1] + rand() * 4 - 2,
            3 + rand() * 3,
            3 + rand() * 2,
            4,
          );
      }
      if (closeup && selected && distance(selected.center, p.center) < 210) {
        for (const t of [0.1, 0.89]) {
          const q = mid(mid(a, b, t), p.center, 0.09);
          for (let k = 0; k < 68; k++) {
            const h = rand() * Math.PI * 2,
              r = rand() * 3;
            const y = 4.1 - r * 0.21 + rand() * 0.8;
            part(
              leaf,
              k % 4 === 0 ? 0xffb5ac : k % 2 ? 0xe44967 : 0xc32f56,
              q[0] + Math.cos(h) * r,
              y,
              q[1] + Math.sin(h) * r,
              0.5,
              0.45,
              0.55,
            );
          }
        }
      }
      if (Number(p.number) % 2 === 1) {
        const q = mid(mid(a, b, 0.16), p.center, 0.135);
        tree(q[0], q[1], 29 + rand() * 9, true);
      }
      if (closeup || p === selected) {
        const map = texture(256, 128, (c) => {
          c.fillStyle = "#182b31";
          c.fillRect(0, 0, 256, 128);
          c.fillStyle = "#ffe4af";
          c.textAlign = "center";
          c.font = "bold 82px Georgia";
          c.fillText(p.code, 128, 91);
        });
        for (const sign of [1, -1]) {
          const plaque = new T.Mesh(
            new T.PlaneGeometry(3, 1.5),
            new T.MeshBasicMaterial({ map }),
          );
          plaque.position.set(
            left[0] + sign * 1.59 * Math.sin(yaw),
            5,
            left[1] + sign * 1.59 * Math.cos(yaw),
          );
          plaque.rotation.y = yaw + (sign < 0 ? Math.PI : 0);
          scene.add(plaque);
        }
      }
    });
  }
  for (const [geo, parts] of batches) {
    const foliage =
      geo === leaf
        ? real
          ? texture(256, 256, (c) => {
              // Transparent background: only leaves are opaque (see alphaTest).
              for (let k = 0; k < 2600; k++) {
                c.fillStyle = ["#5f723e", "#c8dd76", "#e1e49a", "#9ca356", "#e5f9ab", "#7d9148"][k % 6];
                c.beginPath();
                c.ellipse(
                  rand() * 256,
                  rand() * 256,
                  2 + rand() * 4.5,
                  1.4 + rand() * 1.6,
                  rand() * 3.2,
                  0,
                  Math.PI * 2,
                );
                c.fill();
              }
            })
          : texture(128, 128, (c) => {
            c.fillStyle = "#d5daa9";
            c.fillRect(0, 0, 128, 128);
            for (let k = 0; k < 3600; k++) {
              c.fillStyle = [
                "#5f723e",
                "#c8dd76",
                "#e1e49a",
                "#9ca356",
                "#e5f9ab",
              ][k % 5];
              c.beginPath();
              c.ellipse(
                rand() * 128,
                rand() * 128,
                1 + rand() * 3,
                1.5,
                rand() * 3,
                0,
                Math.PI * 2,
              );
              c.fill();
            }
          })
        : null;
    // Randomised stone grain uses world coordinates so long walls retain the
    // same grain size as the entry posts and capstones.
    const mesh = new T.InstancedMesh(
      geo,
      Mat({
        map: foliage,
        side: geo === palm || (real && geo === leaf) ? T.DoubleSide : T.FrontSide,
        // Eye level: leaf-shaped cut-outs so canopies have broken, leafy edges.
        alphaTest: real && geo === leaf ? 0.5 : 0,
        roughness: geo === cube ? 0.95 : 0.8,
      }),
      parts.length,
    );
    if (real && (geo === bark || geo === palmTrunk)) {
      const palmy = geo === palmTrunk;
      mesh.material.onBeforeCompile = (shader) => {
        shader.vertexShader =
          "varying vec3 barkLocal;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nbarkLocal=position;",
          );
        shader.fragmentShader =
          "varying vec3 barkLocal;\n" +
          shader.fragmentShader.replace(
            "#include <color_fragment>",
            palmy
              ? `#include <color_fragment>
           float ringV=abs(fract(barkLocal.y*34.)-.5);
           diffuseColor.rgb*=mix(.62,1.05,smoothstep(.12,.42,ringV));
           diffuseColor.rgb*=mix(.8,1.,smoothstep(-.5,.2,barkLocal.y));`
              : `#include <color_fragment>
           float ang=atan(barkLocal.z,barkLocal.x);
           float fis=fract(sin(floor(ang*5.)*91.7+floor(barkLocal.y*9.)*13.1)*4375.5);
           float groove=smoothstep(.0,.25,abs(fract(ang*2.55+barkLocal.y*.6)-.5));
           diffuseColor.rgb*=(.72+fis*.22)*mix(.6,1.,groove);`,
          );
      };
    }
    if (closeup && geo === cube) {
      mesh.material.onBeforeCompile = (shader) => {
        shader.vertexShader =
          "varying vec3 stonePosition;\nvarying vec2 stoneLocal;\n" +
          shader.vertexShader.replace(
            "#include <project_vertex>",
            "#include <project_vertex>\nstonePosition=(instanceMatrix*vec4(transformed,1.)).xyz;\nstoneLocal=vec2(transformed.x*length(instanceMatrix[0].xyz),transformed.z*length(instanceMatrix[2].xyz));",
          );
        shader.fragmentShader =
          "varying vec3 stonePosition;\nvarying vec2 stoneLocal;\n" +
          shader.fragmentShader.replace(
            "#include <color_fragment>",
            `#include <color_fragment>
           vec3 st=stonePosition;
           float grain=fract(sin(dot(floor(st*21.),vec3(12.138,13.225,7.411)))*1347.523);
           float patina=sin(st.y*15.+sin(st.x*1.23+st.z*2.15))*0.026;
           diffuseColor.rgb *= (0.925+grain*0.14+patina)*mix(.71,1.,smoothstep(.0,1.5,st.y));
           ${real ? `
           // Block courses with mortar joints, staggered every other course.
           float along=stoneLocal.x+stoneLocal.y;
           float course=st.y/.44;
           float row=floor(course);
           float bx=fract(along/1.05+mod(row,2.)*.5);
           float joint=max(1.-smoothstep(.0,.07,fract(course)),1.-smoothstep(.0,.035,min(bx,1.-bx)));
           float block=fract(sin(row*17.3+floor(along/1.05+mod(row,2.)*.5)*7.1)*9341.7);
           diffuseColor.rgb*=mix(.94+block*.1,.78,joint);
           // Rain streaks below the coping and damp/moss at the foot.
           float streak=fract(sin(floor(along*3.)*12.9898)*43758.5)*smoothstep(1.4,2.6,st.y)*(1.-smoothstep(2.6,2.7,st.y));
           diffuseColor.rgb*=1.-streak*.12;
           diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.78,.86,.66),(1.-smoothstep(.05,.7,st.y))*.5);` : ""}`,
          );
      };
    }
    parts.forEach((item, i) => {
      mesh.setMatrixAt(i, item.matrix);
      mesh.setColorAt(i, item.color);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const a = selected?.shape[selected.front],
    b = selected?.shape[(selected.front + 1) % selected.shape.length];
  const line = new T.Mesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({ color: 0xffb43e }),
  );
  if (a && b && selected) {
    line.position.copy(at(selected.edge, 3.6));
    line.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    line.scale.set(distance(a, b), 0.9, 2.2);
    scene.add(line);
  }
  return {
    scene,
    globe,
    highlights,
    line,
    dispose() {
      const maps = new Set<T.Texture>();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          if (o instanceof T.InstancedMesh) o.dispose();
          o.geometry.dispose();
          if (o.material.map) maps.add(o.material.map);
          o.material.dispose();
        }
      });
      maps.forEach((m) => m.dispose());
      sun.shadow.dispose();
    },
  };
}
