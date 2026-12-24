import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const designs = [
  "Teak Pavilion",
  "Travertine Court",
  "Arcade House",
  "Crescent House",
  "Brick Courtyard",
  "Gable House",
  "Terracotta Lodge",
  "Lattice House",
  "Basalt Pavilion",
  "Limestone House",
];
// Metres, Y up. The entrance faces +Z. Batch by finish for a small draw call count.
export function villaModel(
  id: number,
  duplex: boolean,
  reflection?: T.Texture,
  images: (HTMLImageElement | undefined)[] = [],
) {
  const group = new T.Group(),
    batches = new Map<string, T.BufferGeometry[]>();
  let seed = id * 37;
  function rand() {
    return (seed = (seed * 16807) % 2147483647) / 2147483647;
  }
  const cream = "#ead8bc",
    white = "#fff4df",
    metal = "#302a26",
    wood = "#99582f",
    brick = "#ab573a",
    stone = "#534e46",
    light = "#ffdc98",
    glass = "#536260",
    green = "#718047",
    tile = "#98492d";
  const glazing = [glass, "#536162", "#526161", "#525f61"];
  const wall = [
    cream,
    cream,
    white,
    white,
    brick,
    cream,
    cream,
    brick,
    stone,
    cream,
  ][id - 1];
  const roof = [
    wood,
    cream,
    tile,
    white,
    tile,
    "#393636",
    tile,
    metal,
    metal,
    cream,
  ][id - 1];
  function put(
    g: T.BufferGeometry,
    c: string,
    x: number,
    y: number,
    z: number,
    ry = 0,
    rz = 0,
  ) {
    g.rotateZ(rz).rotateY(ry).translate(x, y, z);
    const a = batches.get(c) ?? [];
    a.push(g);
    batches.set(c, a);
  }
  function box(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    t = 0,
  ) {
    put(new T.BoxGeometry(w, h, d), c, x, y, z, r, t);
  }
  function oval(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    t = 0,
  ) {
    put(new T.SphereGeometry(1, 8, 5).scale(w, h, d), c, x, y, z, r, t);
  }
  function pier(
    c: string,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
  ) {
    put(new T.CylinderGeometry(r, r, h, 20), c, x, y, z);
  }
  const H = duplex ? 6.4 : 3.2;
  box(cream, 0, 0.16, 0, 15, 0.32, 9.6);
  box(wall, 0, H / 2 + 0.3, 0, 14, H, 8);
  function windowBay(
    x: number,
    z: number,
    y: number,
    w: number,
    r: number,
    door = false,
  ) {
    function panel(
      c: string,
      u: number,
      v: number,
      f: number,
      a: number,
      b: number,
      d: number,
    ) {
      box(
        c,
        x + Math.cos(r) * u + Math.sin(r) * f,
        y + v,
        z - Math.sin(r) * u + Math.cos(r) * f,
        a,
        b,
        d,
        r,
      );
    }
    panel(metal, 0, 1.34, 0.06, w, 2.65, 0.18);
    const room =
      y > 3 ? (x < 0 ? 3 : 1) : z < -3 ? (x < 0 ? 1 : 2) : x > 0 ? 1 : 0;
    panel(door ? wood : glazing[room], 0, 1.34, 0.16, w - 0.16, 2.48, 0.045);
    for (let i = 1; i < (door ? 9 : 3); i++)
      panel(
        door ? "#724127" : metal,
        w * (i / (door ? 9 : 3) - 0.5),
        1.34,
        0.19,
        door ? 0.012 : 0.056,
        2.49,
        0.05,
      );
    if (door) panel("#e6b86f", w * 0.32, 1.22, 0.26, 0.05, 1, 0.08);
    else panel(metal, 0, 2.24, 0.2, w, 0.055, 0.045);
    for (const u of [-1, 1]) {
      panel(wood, (u * w) / 2, 1.38, 0.12, 0.09, 2.76, 0.32);
    }
    panel(wood, 0, 2.76, 0.14, w + 0.1, 0.08, 0.4);
  }
  for (let l = 0; l < (duplex ? 2 : 1); l++) {
    const y = 0.32 + l * 3.2;
    for (const s of [-1, 1]) {
      windowBay(s * 4.42, 4, y, id === 3 ? 2.25 : 3.7, 0);
      windowBay(s * 4.65, -4, y, 3.55, Math.PI);
      for (const z of [-2, 1.9])
        windowBay(s * 7, z, y, 2.48, (s * Math.PI) / 2);
    }
    windowBay(0, 4, y, l ? 3.75 : 1.75, 0, !l);
    windowBay(0, -4, y, 4.12, Math.PI);
  }
  function rail(x: number, y: number, z: number, w: number) {
    for (const h of [0.09, 1.04]) box(metal, x, y + h, z, w, 0.045, 0.06);
    for (let i = 0; i <= 8; i++)
      box(metal, x - w / 2 + (w * i) / 8, y + 0.54, z, 0.038, 1, 0.04);
  }
  function slats(x: number, z: number, y: number, n: number) {
    for (let i = 0; i < n; i++)
      box(wood, x + i * 0.185, y, z, 0.093, 2.97, 0.29, -0.23);
  }
  if (duplex) {
    box(cream, 0, 3.48, -0.68, 14.6, 0.22, 9.72);
    rail(0, 3.6, -5.45, 14.4);
    for (const s of [-1, 1])
      box(metal, s * 7.15, 4.64, -4.78, 0.045, 0.045, 1.4);
    for (const s of [-1, 1]) box(wood, s * 6.7, 1.88, -5.2, 0.2, 3.2, 0.2);
  }
  function hip(
    x: number,
    z: number,
    y: number,
    w: number,
    d: number,
    h: number,
  ) {
    box(wood, x, y - 0.09, z, w, 0.18, d);
    // Four continuous pitches meet at a ridge. Local V runs uphill on each face.
    const half = w / 2,
      depth = d / 2,
      ridge = Math.max(0.01, half - depth),
      slope = Math.hypot(depth, h);
    for (const sign of [-1, 1]) {
      for (const end of [false, true]) {
        const width = end ? depth : half,
          run = end ? half : depth,
          top = end ? 0 : ridge;
        const face = new T.BufferGeometry();
        face.setAttribute(
          "position",
          new T.Float32BufferAttribute(
            [
              -width,
              0,
              run,
              width,
              0,
              run,
              top,
              h,
              end ? ridge : 0,
              -top,
              h,
              end ? ridge : 0,
            ],
            3,
          ),
        );
        face.setAttribute(
          "uv",
          new T.Float32BufferAttribute(
            [-width, 0, width, 0, top, slope, -top, slope],
            2,
          ),
        );
        face.setIndex(end ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]);
        face.computeVertexNormals();
        put(
          face,
          roof,
          x,
          y,
          z,
          end ? (sign * Math.PI) / 2 : sign === 1 ? 0 : Math.PI,
        );
      }
      for (const side of [-1, 1]) {
        const from = new T.Vector3(sign * half, 0, side * depth),
          to = new T.Vector3(sign * ridge, h, 0);
        const axis = to.clone().sub(from);
        const cap = new T.CylinderGeometry(0.082, 0.082, axis.length(), 10);
        cap.applyQuaternion(
          new T.Quaternion().setFromUnitVectors(
            new T.Vector3(0, 1, 0),
            axis.normalize(),
          ),
        );
        const mid = from.lerp(to, 0.5);
        put(
          cap,
          roof === tile ? "#934427" : metal,
          x + mid.x,
          y + mid.y,
          z + mid.z,
        );
      }
    }
    box(
      roof === tile ? "#934427" : metal,
      x,
      y + h,
      z,
      2 * ridge + 0.1,
      0.16,
      0.16,
    );
  }
  // Leaf fans use folded, tapered blades. One mesh per shade avoids a draw call per leaf.
  const leaves = new Map<string, number[]>();
  function spray(
    x: number,
    y: number,
    z: number,
    size: number,
    count: number,
    flowers = false,
  ) {
    const palette = flowers
      ? ["#9d1644", "#cc376f", "#ed6390", "#ad144d"]
      : ["#233d1c", "#466125", "#657833", "#344e24", "#889142"];
    for (let j = 0; j < count; j++) {
      const angle = rand() * 6.283,
        dx = Math.cos(angle),
        dz = Math.sin(angle);
      const length = size * (0.48 + rand() * 0.62),
        reach = length * (0.18 + rand() * 0.73),
        rise =
          length * (flowers ? rand() - 0.55 : 1.12 - (0.95 * reach) / length);
      const w = length * (flowers ? 0.35 : 0.105),
        col = palette[Math.floor(rand() * palette.length)];
      const arr = leaves.get(col) ?? [];
      const point = (t: number, side: number, lift: number) => [
        x + t * reach * dx + side * w * dz,
        y + rise * t + lift * length,
        z + t * reach * dz - side * w * dx,
      ];
      const root = [x, y, z],
        tip = point(1, 0, 0),
        center = point(0.58, 0, 0.21);
      for (const sign of [-1, 1]) {
        const edge = point(0.56, sign, 0.14);
        arr.push(...root, ...edge, ...center, ...edge, ...tip, ...center);
      }
      leaves.set(col, arr);
    }
  }
  switch (id) {
    case 1:
      box(wood, 0, 4.53, 0, 16.6, 0.26, 10.6, 0, 0.142);
      box(metal, 0, 4.7, 0, 16.7, 0.09, 10.7, 0, 0.142);
      for (let i = -35; i <= 35; i++) {
        const h = 1.05 + i * 0.0285;
        box(wood, i * 0.198, 3.48 + h / 2, 0, 0.2, h, 7.98);
      }
      for (const x of [-6.8, 1.9, 6.8])
        box(
          x === 1.9 ? cream : stone,
          x,
          2.28 + x * 0.071,
          4.41,
          0.65,
          4.08 + x * 0.142,
          0.9,
        );
      break;
    case 2:
      box(stone, 0, 6.7, 0, 14.9, 0.22, 9);
      box(cream, 2.1, 3.49, 4.9, 10.6, 0.36, 2.38);
      box(cream, 2.1, 6.86, 4.9, 10.6, 0.44, 2.38);
      for (const x of [-2.93, 7.13]) box(cream, x, 5.1, 4.9, 0.54, 3.38, 2.38);
      rail(2.1, 3.66, 5.94, 9.6);
      slats(-6.9, 4.42, 5.08, 20);
      break;
    case 3:
      hip(0, 0, 3.55, 15.8, 10.6, 1.65);
      for (const x of [-4.4, 0, 4.4]) {
        const arch = new T.Shape();
        arch.moveTo(-2.2, 0);
        arch.lineTo(-1.72, 0);
        arch.lineTo(-1.72, 1.37);
        arch.absarc(0, 1.37, 1.72, Math.PI, 0, true);
        arch.lineTo(1.72, 0);
        arch.lineTo(2.2, 0);
        arch.lineTo(2.2, 3.21);
        arch.lineTo(-2.2, 3.21);
        arch.closePath();
        const g = new T.ExtrudeGeometry(arch, {
          depth: 0.44,
          bevelEnabled: false,
        });
        g.setIndex(
          Array.from({ length: g.attributes.position.count }, (_, i) => i),
        );
        put(g, white, x, 0.3, 4.72);
        for (let i = 0; i < 52; i++) {
          const xx = x - 2.19 + i * 0.085,
            yy =
              3.48 - 0.13 * rand() - 0.45 * Math.pow(Math.abs(xx - x) / 2.2, 5);
          spray(xx, yy, 5.26, 0.24, 12);
          if (rand() > 0.26) spray(xx, yy + 0.12, 5.4, 0.135, 11, true);
        }
      }
      break;
    case 4:
      for (const y of [3.48, 6.72]) {
        box(white, -2, y, 0, 11.3, 0.29, 10.1);
        pier(white, 3.4, y, 2.55, 4.06, 0.29);
        box(white, 4, y, -1, 6.9, 0.29, 7.1);
      }
      for (let i = 0; i <= 40; i++) {
        const a = -1.2 + i * 0.067;
        box(
          wood,
          3.4 + 3.78 * Math.sin(a),
          5.1,
          2.55 + 3.78 * Math.cos(a),
          0.1,
          3.1,
          0.23,
          a,
        );
      }
      rail(-3.5, 3.61, 4.94, 7.6);
      slats(1.28, 4.5, 1.85, 7);
      break;
    case 5:
    case 7:
      hip(0, 0, 3.55, 16.1, id === 7 ? 12 : 10, 2.27);
      if (id === 5) {
        hip(0, 4.2, 3.32, 6.8, 4.7, 1.15);
        slats(-2.15, 5.49, 1.8, 5);
        slats(1.4, 5.49, 1.8, 5);
      } else
        for (const x of [-6.68, -2.23, 2.23, 6.68]) {
          box(cream, x, 1.85, 5.51, 0.45, 3.1, 0.45);
          box(stone, x, 0.5, 5.51, 0.64, 0.85, 0.64);
          box(wood, x, 3.25, 5.51, 0.72, 0.34, 0.72);
        }
      break;
    case 6:
      hip(0, 0, 6.76, 15.6, 9.55, 1.88);
      for (const s of [-1, 1]) {
        box(roof, -4 + s * 1.97, 7.91, 1, 5.13, 0.22, 12, 0, -s * 0.64);
        box(wood, -4 + s * 3.27, 3.56, 5.3, 0.27, 6.8, 0.4);
      }
      box(glass, -4, 3.6, 5.12, 6.4, 6.42, 0.18);
      for (let i = -4; i <= 4; i++) {
        const h = 8.9 - Math.abs(i) * 0.54;
        box(metal, -4 + i * 0.77, 0.3 + h / 2, 5.25, 0.07, h, 0.09);
      }
      for (let i = 0; i < 40; i++)
        box(glass, -4, 6.74 + i * 0.063, 1, 6.6 - i * 0.16, 0.072, 8.2);
      for (let j = 1; j <= 3; j++)
        box(metal, -4, 0.3 + j * 2.1, 5.28, 6.4, 0.08, 0.08);
      box(cream, 3, 3.46, 5, 8.4, 0.22, 2.2);
      rail(3, 3.6, 6, 8);
      break;
    case 8:
      hip(0, 0, 6.73, 15.25, 10.6, 1.3);
      hip(4, 2, 6.95, 8, 7.6, 1.47);
      box(metal, 0, 3.5, 4.95, 14.9, 0.24, 2.36);
      rail(-3.55, 3.62, 5.96, 7.6);
      for (let i = 0; i < 16; i++)
        box(brick, 1 + i * 0.39, 5.1, 5.61, 0.21, 3.1, 0.28);
      for (let i = 0; i < 11; i++)
        box(brick, 3.92, 3.72 + i * 0.277, 5.61, 6.18, 0.13, 0.31);
      break;
    case 9:
      box(metal, -2, 3.6, 0, 13.3, 0.28, 11.25);
      box(metal, 4.3, 3.95, 0, 6.8, 0.32, 10.1);
      box(stone, 5.7, 2.03, 4.47, 3.1, 3.58, 1.24);
      box(cream, -4.7, 0.04, 6.95, 6.4, 0.13, 3.42);
      box("#438e91", -4.7, 0.12, 6.95, 6, 0.06, 3.05);
      break;
    case 10:
      box(cream, 0, 3.55, 0, 15.4, 0.42, 9.56);
      box(wood, 0, 3.22, 4.85, 6, 0.2, 2.5);
      slats(-3.2, 5.75, 1.79, 11);
      box(cream, 1.87, 1.79, 5.16, 0.82, 3.07, 1.88);
  }
  for (let i = 0; i < 3; i++)
    box(cream, 0, 0.27 - i * 0.1, 4.96 + i * 0.55, 4, 0.1, 0.59);
  for (let i = 0; i < 7; i++)
    box("#d5c7ab", 0, 0.023, 6.48 + i * 0.79, 2.42, 0.06, 0.71);
  for (const x of [-1.57, 1.57])
    for (const z of [6.6, 8.8, 11]) {
      box(metal, x, 0.29, z, 0.13, 0.59, 0.13);
      box(light, x, 0.61, z, 0.12, 0.12, 0.12);
    }
  for (const s of [-1, 1]) {
    box(wood, s * 2.11, 1.81, 4.24, 0.18, 0.54, 0.21);
    box(light, s * 2.11, 1.81, 4.36, 0.14, 0.33, 0.08);
  }
  put(
    new T.PlaneGeometry(200, 200, 80, 80).rotateX(-Math.PI / 2),
    green,
    0,
    -0.01,
    0,
  );
  box("#c9baa0", 0, 0.045, -6, 13, 0.12, 4);
  for (let i = 0; i < 8; i++)
    box(wood, -4 + i * 0.42, 3.12, -6.1, 0.16, 0.18, 4.23);
  for (const x of [-4, -1.05]) box(wood, x, 1.58, -8, 0.16, 3.1, 0.16);
  box(cream, 2, 0.34, -6.87, 3.1, 0.56, 1.2);
  box(wood, 2, 0.72, -7.38, 3.2, 0.85, 0.18);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 39; i++) {
      const x = s * (i < 14 ? 2.58 + i * 0.41 : 8.05),
        z = i < 14 ? (id === 7 ? 6.04 : 5.32) : 5 - (i - 14) * 0.46;
      if (id === 9 && x < 0 && i < 14) continue;
      const size = 0.66 + rand() * 0.49 + (i % 7 === 0 ? 0.52 : 0);
      spray(x, 0, z, size, 26);
      spray(x + s * 0.33, 0.015, z + 0.36, 0.52, 15);
      if (i % 4 === 1)
        for (let k = 0; k < 5; k++)
          spray(
            x + rand() * 0.45,
            0.4 + rand() * 0.19,
            z + 0.31,
            0.114,
            9,
            true,
          );
    }
    for (let i = 0; i < 12; i++)
      spray(s * (2.1 + i * 0.55), 0.03, -8.36, 0.62 + rand() * 0.64, 23);
    for (let i = 0; i < 15; i++)
      spray(s * (9.9 + rand()), 0, i - 7, 1.15 + rand() * 0.74, 24);
  }
  for (const [shade, points] of leaves) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    g.setAttribute(
      "uv",
      new T.Float32BufferAttribute(
        new Float32Array((points.length / 3) * 2),
        2,
      ),
    );
    g.setIndex(Array.from({ length: points.length / 3 }, (_, i) => i));
    g.computeVertexNormals();
    put(g, shade, 0, 0, 0);
  }
  // Mirrored panorama around the lawn. The planting line meets the ground at Y=0.
  if (images[0]) {
    const ring = new T.CylinderGeometry(85, 85, 47, 160, 12, true)
      .scale(-1, 1, 1)
      .rotateY(0.7 + id * 0.53)
      .translate(0, 12, 0);
    const u = ring.attributes.uv;
    for (let i = 0; i < u.count; i++)
      u.setX(i, 1 - Math.abs(2 * u.getX(i) - 1));
    // Extend the upper sky beyond shallow viewing angles.
    const skyPos = ring.attributes.position;
    for (let i = 0; i < skyPos.count; i++)
      if (skyPos.getY(i) > 35) skyPos.setY(i, 85);
    const sky = new T.Texture(images[0]);
    sky.colorSpace = T.SRGBColorSpace;
    sky.needsUpdate = true;
    const horizon = new T.Mesh(
      ring,
      new T.MeshBasicMaterial({ map: sky, fog: false }),
    );
    horizon.name = "horizon";
    group.add(horizon);
  }
  for (const [c, parts] of batches) {
    const g = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    const uv = g.attributes.uv,
      n = g.attributes.normal,
      p = g.attributes.position;
    const glazed = glazing.includes(c);
    if (!glazed && c !== tile)
      for (let i = 0; i < p.count; i++)
        uv.setXY(
          i,
          Math.abs(n.getX(i)) > 0.6 ? p.getZ(i) : p.getX(i),
          Math.abs(n.getY(i)) > 0.6 ? p.getZ(i) : p.getY(i),
        );
    const shiny = glazed || c === "#438e91";
    const material = new T.MeshStandardMaterial({
      color: c,
      roughness: shiny ? 0.095 : 0.81,
      metalness: shiny ? 0.32 : 0,
      envMap: shiny ? reflection : null,
      envMapIntensity: 1.65,
      emissive: c === light ? "#ffc474" : "#000",
    });
    if (
      typeof document !== "undefined" &&
      [cream, white, brick, wood, green, stone, tile].includes(c)
    ) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#eee";
      ctx.fillRect(0, 0, 256, 256);
      if (c === brick || c === stone || c === cream || c === tile) {
        const h = c === brick ? 16 : c === tile ? 32 : c === stone ? 48 : 128;
        for (let y = 0; y < 256; y += h)
          for (let x = -((y / h) % 2) * h * 1.5; x < 256; x += 3 * h) {
            ctx.fillStyle = "hsl(0 0% " + (84 + rand() * 15) + "%)";
            ctx.fillRect(x, y, 3 * h - 1, h - 1);
          }
      }
      const pixels = ctx.getImageData(0, 0, 256, 256);
      for (let i = 0; i < pixels.data.length; i += 4) {
        const v =
          pixels.data[i] +
          (rand() - 0.5) * (c === green ? 95 : 28) +
          (c === wood ? Math.sin(i * 0.00767) * 15 : 0);
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v;
      }
      ctx.putImageData(pixels, 0, 0);
      const map = new T.CanvasTexture(canvas);
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.repeat.setScalar(0.5);
      map.anisotropy = 4;
      material.map = map;
    }
    if (leaves.has(c)) material.side = T.DoubleSide;
    const swatch = [green, wood, cream, tile].indexOf(
      c === white || c === stone || c === "#d5c7ab" ? cream : c,
    );
    const source = glazed ? images[2 + glazing.indexOf(c)] : images[1];
    if (source && (swatch >= 0 || glazed)) {
      const sheet = document.createElement("canvas");
      sheet.width = sheet.height = 512;
      const brush = sheet.getContext("2d")!;
      if (glazed) {
        brush.drawImage(
          source,
          source.width * (0.25 + 0.025 * (id % 5)),
          source.height * 0.27,
          source.width * 0.34,
          source.height * 0.49,
          0,
          0,
          512,
          512,
        );
        material.color.set("#7b7970");
        material.emissive.set("#ffdaab");
        material.emissiveIntensity = 0.36;
      } else {
        const q = source.width / 2;
        brush.drawImage(
          source,
          (swatch % 2) * q + 2,
          Math.floor(swatch / 2) * q + 2,
          q - 4,
          q - 4,
          0,
          0,
          512,
          512,
        );
        if (swatch === 2) {
          brush.fillStyle = "rgba(255,248,235,.4)";
          brush.fillRect(0, 0, 512, 512);
        }
        material.color.set(
          c === green
            ? "#c5c8b0"
            : c === stone
              ? "#5e5751"
              : c === tile
                ? "#e3c5b2"
                : c === wood
                  ? "#e3cfc1"
                  : "#fffdfb",
        );
      }
      material.map?.dispose();
      const map = new T.CanvasTexture(sheet);
      map.colorSpace = T.SRGBColorSpace;
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.anisotropy = 8;
      map.repeat.setScalar(
        glazed ? 1 : c === green ? 0.24 : c === tile ? 0.34 : 0.48,
      );
      material.map = map;
      if (glazed) material.emissiveMap = map;
      else {
        material.bumpMap = map;
        material.bumpScale = c === tile ? 0.055 : 0.018;
      }
    }
    if (c === green) {
      const tint = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i),
          r = Math.hypot(x, z);
        const shade =
          (0.78 +
            0.12 * Math.cos(0.54 * x + z * 0.63) +
            0.08 * Math.sin(1.41 * x - z * 0.31)) *
          (r < 9 ? 0.68 : r < 18 ? 1 : 0.78);
        tint.push(shade, shade, shade);
      }
      g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
      material.vertexColors = true;
    }
    const mesh = new T.Mesh(g, material);
    mesh.name = glazed
      ? "windows"
      : c === green
        ? "grass"
        : leaves.has(c)
          ? "foliage"
          : "";
    mesh.castShadow = c !== green;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
