import * as T from "three";

import facade from "./single.webp";
import elevation from "./elevation.webp";

// Sample the existing architectural plates in UV space, preserving the source.
function sample(tex: T.Texture, x: number, y: number, w: number, h: number) {
  const map = tex.clone();
  map.repeat.set(w / 1536, h / 1024);
  map.offset.set(x / 1536, 1 - (y + h) / 1024);
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
export async function landscape(
  scene: T.Scene,
  outside: boolean,
  level: number,
  blockId?: string,
) {
  const loader = new T.TextureLoader();
  const source = await loader.loadAsync(elevation);
  source.colorSpace = T.SRGBColorSpace;
  const root = new T.Group();
  scene.add(root);
  let seed = 5177;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ground = outside ? 0 : -3.2 * level;
  const haze = "#e4d7bd";
  scene.fog = new T.FogExp2(haze, outside ? 0.0021 : 0.0028);
  scene.background = new T.Color("#d0e2e8");
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 512;
  const c = canvas.getContext("2d")!,
    g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "#5680ac");
  g.addColorStop(0.33, "#92b8d5");
  g.addColorStop(0.49, "#ffe6c5");
  g.addColorStop(0.56, "#e3d8c7");
  g.addColorStop(1, "#a3a891");
  c.fillStyle = g;
  c.fillRect(0, 0, 8, 512);
  const skyTex = new T.CanvasTexture(canvas);
  skyTex.colorSpace = T.SRGBColorSpace;
  const sky = new T.Mesh(
    new T.SphereGeometry(600, 48, 32),
    new T.MeshBasicMaterial({ map: skyTex, side: T.BackSide, fog: false }),
  );
  root.add(sky);
  const ridge = sample(source, 0, 0, 1536, 151);
  ridge.wrapS = T.MirroredRepeatWrapping;
  ridge.repeat.x = 6;
  const ridgeMesh = new T.Mesh(
    new T.CylinderGeometry(225, 225, 59, 160, 1, true),
    new T.MeshBasicMaterial({ map: ridge, side: T.BackSide }),
  );
  ridgeMesh.position.y = ground + 38;
  root.add(ridgeMesh);
  const box = new T.BoxGeometry(),
    bush = new T.PlaneGeometry(1, 1),
    trunk = new T.CylinderGeometry(0.36, 0.56, 1, 6);
  // Use intersecting foliage cards with cutout leaves instead of high-poly crowns.
  const leaves = document.createElement("canvas");
  leaves.width = leaves.height = 256;
  const pen = leaves.getContext("2d")!;
  for (let i = 0; i < 220; i++) {
    const a = random() * 6.283,
      r = Math.sqrt(random()) * 104,
      u = 128 + r * Math.cos(a),
      v = 126 + r * Math.sin(a);
    for (let j = 0; j < 55; j++) {
      const x = u + (random() - 0.5) * 35,
        y = v + (random() - 0.5) * 34,
        l = Math.floor(
          clampTone(164 + (v - y) * 3 + (128 - y) * 0.38 + random() * 64),
        );
      pen.fillStyle = "rgb(" + l + "," + l + "," + l + ")";
      pen.fillRect(x, y, 1 + random() * 5, 1 + random() * 5);
    }
  }
  function clampTone(v: number) {
    return Math.max(64, Math.min(255, v));
  }
  const foliage = new T.CanvasTexture(leaves);
  foliage.colorSpace = T.SRGBColorSpace;
  type Item = [number, number, number, number, number, number, string];
  const boxes: Item[] = [],
    trees: Item[] = [],
    stems: Item[] = [];
  function batch(geo: T.BufferGeometry, items: Item[]) {
    if (!items.length) return;
    const m = new T.InstancedMesh(
      geo,
      geo === bush
        ? new T.MeshLambertMaterial({
            map: foliage,
            alphaTest: 0.37,
            side: T.DoubleSide,
          })
        : new T.MeshLambertMaterial(),
      items.length,
    );
    items.forEach(([x, y, z, a, h, d, color], i) => {
      const matrix =
        geo === bush
          ? new T.Matrix4()
              .makeRotationFromEuler(
                new T.Euler(
                  (random() - 0.6) * 1.9,
                  random() * Math.PI,
                  0,
                  "YXZ",
                ),
              )
              .scale(new T.Vector3(a * 1.3, h * 1.3, d))
          : new T.Matrix4().makeScale(a, h, d);
      matrix.setPosition(x, y + h / 2, z);
      m.setMatrixAt(i, matrix);
      m.setColorAt(i, new T.Color(color));
    });
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
  function slab(...args: Item) {
    boxes.push(args);
  }
  const grain = document.createElement("canvas");
  grain.width = grain.height = 512;
  const gc = grain.getContext("2d")!;
  gc.fillStyle = "#b0bd8d";
  gc.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12000; i++) {
    const x = random() * 512,
      y = random() * 512,
      size = 2 + random() * 8;
    gc.fillStyle = random() > 0.5 ? "#50663540" : "#e6e4964a";
    gc.fillRect(x, y, size, size);
  }
  const turf = new T.CanvasTexture(grain);
  turf.colorSpace = T.SRGBColorSpace;
  turf.wrapS = turf.wrapT = T.MirroredRepeatWrapping;
  turf.repeat.set(53, 53);
  turf.anisotropy = 4;
  const lawn = new T.Mesh(
    new T.PlaneGeometry(1100, 1100),
    new T.MeshLambertMaterial({ map: turf, color: "#999e70" }),
  );
  lawn.position.y = ground - 0.04;
  lawn.rotation.x = -Math.PI / 2;
  lawn.receiveShadow = true;
  root.add(lawn);
  for (let band = 0; band < 2; band++) {
    const radius = 180 - band * 28;
    const geo = new T.PlaneGeometry(1, 1, 240, 1);
    const positions = geo.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const a = ((i % 241) / 240) * Math.PI * 2;
      const height =
        13 -
        band * 4 +
        7 * Math.sin(a * 5 + band) +
        4 * Math.cos(a * 9) +
        2 * Math.sin(19 * a) +
        random() * 1.8;
      positions.setXYZ(
        i,
        Math.sin(a) * radius,
        ground + (i < 241 ? height : -1),
        Math.cos(a) * radius,
      );
    }
    const canopy = turf.clone();
    canopy.repeat.set(22, 1);
    canopy.needsUpdate = true;
    const hill = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        map: canopy,
        color: ["#9cabbd", "#829481", "#637960", "#476445"][band],
        side: T.DoubleSide,
      }),
    );
    root.add(hill);
  }
  const leaf = [
    "#445721",
    "#758137",
    "#527036",
    "#3c602f",
    "#859349",
    "#285139",
  ];
  function tree(x: number, y: number, z: number, h: number) {
    stems.push([x, y, z, h * 0.049, h * 0.72, h * 0.049, "#5a4936"]);
    const tone = leaf[Math.floor(random() * leaf.length)];
    for (let j = 0; j < 6; j++) {
      const t = j * 2.4,
        scale = h * (0.31 + random() * 0.14);
      trees.push([
        x + Math.cos(t) * h * 0.17,
        y + h * (0.42 + random() * 0.25),
        z + Math.sin(t) * h * 0.17,
        scale,
        scale * 1.08,
        scale,
        j % 3 ? tone : leaf[Math.floor(random() * leaf.length)],
      ]);
    }
  }
  for (let i = 0; i < (outside ? 35 : 0); i++) {
    const x = random() * 205 - 102,
      z = random() * 205 - 102;
    if (Math.abs(x) < 63 && Math.abs(z) < 43) continue;
    tree(x, ground, z, 4 + random() * 6);
  }
  const picks: T.Mesh[] = [];
  if (outside) {
    for (let i = 0; i < 36; i++) {
      const a = i * 2.4,
        r = 76 + random() * 16;
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      if (z > 27) continue;
      const h = 4 + random() * 12;
      slab(x, 0, z, 7, h, 7, i % 2 ? "#e0d7c7" : "#cab8a6");
      for (let j = 1; j < h / 3; j++)
        slab(x, j * 3, z, 7.1, 0.55, 7.1, "#877f76");
    }
    slab(0, 0, 106, 380, 0.065, 122, "#679fae");
  }
  // Distant foliage and foothills stay behind the estate, even on narrow screens.
  const horizon = new T.Group();
  for (const obj of root.children.slice())
    if (obj !== sky && obj !== lawn) horizon.add(obj);
  root.add(horizon);
  if (!outside) {
    for (let i = 0; i < 8; i++)
      tree(random() * 54 - 27, ground, -7 - random() * 36, 4 + random() * 9);
    for (let i = 0; i < 28; i++) {
      const x = random() * 146 - 73;
      slab(
        x,
        ground,
        -48 - random() * 28,
        4 + random() * 4,
        4 + random() * 17,
        7,
        i % 3 ? "#dad2c3" : "#b1a897",
      );
    }
  } else {
    const hemi = new T.HemisphereLight("#fffbf1", "#c3b594", 1.65),
      sun = new T.DirectionalLight("#ffe0b4", 2.3);
    sun.position.set(-45, 82, 53);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -76,
      right: 76,
      top: 70,
      bottom: -70,
      near: 0.1,
      far: 210,
    });
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.034;
    root.add(hemi, sun);
    // Map the same thirteen balcony rows as the interactive elevation.
    const frontImage = await loader.loadAsync(facade);
    const panel = document.createElement("canvas");
    panel.width = 470;
    panel.height = 920;
    const face = panel.getContext("2d")!;
    face.drawImage(frontImage.image, 534, 90, 470, 322, 0, 0, 470, 326);
    face.drawImage(frontImage.image, 534, 350, 470, 495, 0, 326, 470, 491);
    face.drawImage(frontImage.image, 534, 845, 470, 134, 0, 817, 470, 103);
    frontImage.dispose();
    const facadeMap = new T.CanvasTexture(panel);
    facadeMap.colorSpace = T.SRGBColorSpace;
    facadeMap.anisotropy = 4;
    for (const [i, originalX] of [-34, 0, 34].entries()) {
      if (blockId && blockId !== "ABC"[i]) continue;
      const x = blockId ? 0 : originalX;

      const broad = new T.MeshBasicMaterial({
        map: facadeMap,
      });
      const narrow = new T.MeshBasicMaterial({
        map: facadeMap,
        color: "#d6d0c4",
      });
      const cap = new T.MeshLambertMaterial({ color: "#b7ab92" });
      const block = new T.Mesh(new T.BoxGeometry(25, 44, 19), [
        narrow,
        narrow,
        cap,
        cap,
        broad,
        broad,
      ]);
      block.position.set(x, 22, 0);
      block.userData.tower = "ABC"[i];
      block.castShadow = true;
      root.add(block);
      picks.push(block);
      for (let j = 0; j <= 13; j++) {
        const y = 4.9 + j * 3;
        slab(x, y, 0, 26, 0.18, 20, "#e2d4ba");
        for (const sign of [-1, 1]) {
          slab(x, y + 0.23, sign * 9.96, 25.8, 0.06, 0.06, "#644a32");
          slab(x, y + 1, sign * 9.96, 25.8, 0.055, 0.06, "#493f35");
          for (let k = 0; k < 3; k++) {
            const a = x - 10 + random() * 20;
            for (let v = 0; v < 3; v++)
              trees.push([
                a + v * 0.19,
                y + 0.15,
                sign * 9.84,
                1.1,
                0.88,
                0.85,
                leaf[k],
              ]);
          }
        }
      }
      for (const a of [-12.6, 12.6])
        for (const z of [-9.6, 9.6])
          slab(x + a, 0, z, 0.37, 44.1, 0.4, "#f1dbc2");
      for (const z of [-9.85, 9.85]) {
        slab(x, 4.7, z, 2.5, 39.2, 0.24, "#65442d");
        for (let k = -5; k <= 5; k++)
          slab(
            x + k * 0.22,
            4.7,
            z + Math.sign(z) * 0.13,
            0.076,
            39.3,
            0.16,
            "#aa7850",
          );
      }
      slab(x, 44.09, 0, 24, 0.09, 18, "#819150");
      slab(x, 44.2, 0, 12, 0.12, 14, "#ba9875");
      for (const a of [-5, 5])
        for (const z of [-3, 3]) slab(x + a, 44, z, 0.25, 3.6, 0.25, "#77503a");
      for (let j = -16; j <= 16; j++)
        slab(x + j * 0.38, 47.5, 0, 0.22, 0.22, 8.2, "#906343");
      for (const a of [-9, 9])
        for (const z of [-6, 6]) tree(x + a, 44.1, z, 3.3);
      slab(x, 0.01, 0, 30, 0.11, 25, "#bfaf92");
      for (const sign of [-1, 1]) {
        slab(x, 0.02, sign * 17, 4, 0.1, 12, "#d7c2a2");
        for (const v of [-12, 12]) tree(x + v, 0, sign * 15, 5 + random() * 4);
      }
    }
    for (const z of [-21, 21]) slab(0, 0.01, z, 107, 0.08, 3, "#cfb895");
    for (const x of [-53, 53]) slab(x, 0, 0, 3, 0.09, 44, "#c1ae91");
    slab(0, 0.01, 31, 51, 0.15, 17, "#d6be9d");
    slab(0, 0.17, 31, 44, 0.05, 12, "#279497");
    for (let k = 0; k < 95; k++)
      slab(
        random() * 42 - 21,
        0.225,
        random() * 11 + 25.5,
        random() * 1.8,
        0.01,
        0.045,
        "#83c6bb",
      );
    for (let i = 0; i < 15; i++)
      slab(i * 3 - 21, 0.19, 38, 1.18, 0.28, 2.3, "#f0dfbe");
    for (let i = 0; i < 13; i++) {
      const x = random() * 115 - 57,
        z = random() * 70 - 35;
      if ((Math.abs(x) > 26 && z > 24) || z < -23 || Math.abs(x) > 55)
        tree(x, 0, z, 4 + random() * 7);
    }
  }
  batch(box, boxes);
  batch(trunk, stems);
  batch(bush, trees);
  return {
    picks,
    horizon,
    dispose() {
      root.traverse((m) => {
        if (m instanceof T.InstancedMesh) m.dispose();
        if (m instanceof T.Mesh) {
          m.geometry.dispose();
          for (const mat of Array.isArray(m.material)
            ? m.material
            : [m.material]) {
            mat.map?.dispose();
            mat.dispose();
          }
        }
        if (m instanceof T.DirectionalLight) m.shadow.dispose();
      });
      source.dispose();
    },
  };
}
