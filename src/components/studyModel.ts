import * as T from "three";

// Architectural study in metres. Batch repeated architectural parts by finish.
export function buildStudy() {
  const group = new T.Group();
  const structure = new T.Plane(new T.Vector3(0, -1, 0), 0);
  const surfaces = new T.Plane(new T.Vector3(0, -1, 0), 0);
  const outline = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const lines: number[] = [];
  const cube = new T.BoxGeometry();
  const edge = new T.EdgesGeometry(cube);
  const positions = edge.getAttribute("position");
  const batches = new Map<string, T.Matrix4[]>();
  const finishes: Record<string, T.MeshStandardMaterialParameters> = {
    slab: { color: 0xd1c4b4 },
    stone: { color: 0xe5d1b5 },
    timber: { color: 0x885137 },
    frame: { color: 0x293439, metalness: 0.42 },
    window: { color: 0x365261, roughness: 0.17, metalness: 0.46 },
    lit: { color: 0xffd4a0, emissive: 0xff9b40, emissiveIntensity: 1.2 },
    glass: {
      color: 0x799ba6,
      metalness: 0.32,
      roughness: 0.14,
      transparent: true,
      opacity: 0.54,
    },
    hedge: { color: 0x546339 },
    leaf: { color: 0x7a884f },
    lawn: { color: 0x818760 },
    base: { color: 0xcabda9 },
    shadow: { color: 0x968877 },
    unit: { color: 0xc4beb3, roughness: 0.6 },
    road: { color: 0x4b5053, roughness: 0.95 },
    paint: { color: 0xf0e8d6 },
    path: { color: 0xd9cdb9 },
    tank: { color: 0xcfc9bd, roughness: 0.5 },
    solar: { color: 0x1f3445, metalness: 0.6, roughness: 0.2 },
    carA: { color: 0x9c2f2a, metalness: 0.5, roughness: 0.3 },
    carB: { color: 0xe9e6df, metalness: 0.5, roughness: 0.3 },
    carC: { color: 0x24323d, metalness: 0.5, roughness: 0.3 },
    trunk: { color: 0x5c4330 },
  };
  function part(
    kind: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    wire = false,
  ) {
    const m = new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z);
    if (!batches.has(kind)) batches.set(kind, []);
    batches.get(kind)!.push(m);
    if (wire)
      for (let i = 0; i < positions.count; i++) {
        const v = new T.Vector3()
          .fromBufferAttribute(positions, i)
          .applyMatrix4(m);
        lines.push(v.x, v.y, v.z);
      }
  }
  let seed = 31;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function plant(x: number, y: number, z: number, r: number) {
    for (let j = 0; j < 8; j++)
      part(
        j % 3 ? "hedge" : "leaf",
        x + (rand() - 0.5) * r,
        y + rand() * r * 0.6,
        z + (rand() - 0.5) * r,
        r * 0.91,
        r * (0.55 + rand() * 0.5),
        r * 0.91,
      );
  }
  part("base", 0, -0.4, 0, 46, 0.8, 38, true);
  part("shadow", -1, 0.02, -1, 35, 0.05, 21);
  // Street frontage: road, lane markings, footpath, lamps and parked cars.
  part("road", 0, 0.06, 16.6, 46, 0.12, 3.6);
  for (let j = -10; j <= 10; j++) part("paint", j * 2.2, 0.14, 16.6, 1.1, 0.02, 0.12);
  part("path", 0, 0.1, 14.3, 46, 0.2, 1.1);
  part("path", 2, 0.1, 8.5, 2.6, 0.2, 11);
  for (const x of [-18, -9, 0, 9, 18]) {
    part("frame", x, 2, 14.6, 0.1, 4, 0.1);
    part("frame", x, 4.05, 14.9, 0.1, 0.1, 0.7);
    part("lit", x, 3.95, 15.2, 0.4, 0.12, 0.22);
  }
  const car = (x: number, k: string) => {
    part(k, x, 0.55, 17.4, 3.4, 0.7, 1.5);
    part("window", x - 0.1, 1.15, 17.4, 1.8, 0.55, 1.35);
    part("frame", x - 1.4, 0.2, 16.7, 0.55, 0.4, 0.2);
    part("frame", x + 1.2, 0.2, 16.7, 0.55, 0.4, 0.2);
    part("frame", x - 1.4, 0.2, 18.1, 0.55, 0.4, 0.2);
    part("frame", x + 1.2, 0.2, 18.1, 0.55, 0.4, 0.2);
  };
  car(-14, "carB");
  car(-4, "carA");
  car(11, "carC");
  car(19, "carB");
  for (const side of [-1, 1]) {
    part("lawn", side * 13, 0.1, 12, 12, 0.22, 6);
    for (let j = 0; j < 6; j++) {
      const x = side * (8 + j * 2.1),
        z = 10 + rand() * 4;
      part("trunk", x, 1.3, z, 0.24, 2.6, 0.24);
      plant(x, 2.4, z, 1.7 + rand());
      plant(x, 0.35, z + 1, 1);
    }
  }
  function tower(cx: number, cz: number, floors: number) {
    const top = floors * 3.2 + 0.3;
    part("slab", cx, top / 2, cz, 4.8, top, 4.4, true);
    for (let f = 0; f <= floors; f++) {
      const y = f * 3.2 + 0.2;
      if (f < floors)
        for (const dx of [-6, -2, 2, 6])
          for (const dz of [-4, 4]) {
            part("slab", cx + dx, y + 1.6, cz + dz, 0.44, 3.2, 0.44);
          }
      part("slab", cx, y, cz, 15, 0.29, 12, true);
      part("timber", cx, y - 0.16, cz, 14.8, 0.05, 11.8);
      if (f === floors) break;
      for (const s of [-1, 1]) {
        for (const lateral of [false, true]) {
          const face = (
            k: string,
            u: number,
            v: number,
            a: number,
            w: number,
            h: number,
            d: number,
            wire = false,
          ) =>
            lateral
              ? part(k, cx + s * a, y + v, cz + u, d, h, w, wire)
              : part(k, cx + u, y + v, cz + s * a, w, h, d, wire);
          const width = lateral ? 11.8 : 14.8,
            bays = lateral ? 6 : 9,
            depth = lateral ? 5.95 : 4.42,
            front = lateral ? 7.34 : 5.84;
          face("frame", 0, 1.6, depth, width, 2.92, 0.11);
          for (let j = 0; j < bays; j++) {
            const u = ((j + 0.5) * width) / bays - width / 2;
            face(
              rand() > 0.68 ? "lit" : "window",
              u,
              1.58,
              depth + 0.08,
              width / bays - 0.09,
              2.68,
              0.07,
            );
            face("frame", u, 2.5, depth + 0.13, width / bays, 0.048, 0.04);
            face("frame", u - width / bays / 2, 0.69, front, 0.038, 1.1, 0.045);
          }
          face("glass", 0, 0.67, front, width, 1.05, 0.05);
          for (let j = 0; j <= bays; j++)
            face("frame", (j * width) / bays - width / 2, 1.58, depth + 0.13, 0.05, 2.68, 0.05);
          if (rand() > 0.55)
            face("unit", (rand() - 0.5) * (width - 2), 0.35, front - 0.2, 0.9, 0.55, 0.45);
          face("stone", 0, 3.1, front, width + 0.1, 0.1, 0.12);
          face("frame", 0, 1.21, front, width, 0.055, 0.065);
          if (!lateral) {
            for (let j = -3; j <= 3; j++)
              face("timber", j * 0.24, 1.6, 5.9, 0.12, 3.2, 0.4);
            for (const j of [-1, 1]) {
              face("stone", j * 1.13, 1.6, 5.22, 0.32, 3.2, 1.55, true);
              face("stone", j * 6.95, 1.6, 4.96, 0.35, 3.2, 1.12);
              if (f % 3 === 1) {
                face("stone", j * 5.6, 0.42, 5.45, 2.3, 0.55, 0.72);
                plant(cx + j * 5.6, y + 0.86, cz + s * 5.45, 0.69);
              }
            }
          } else {
            for (let j = 0; j < 7; j++)
              face("timber", j * 0.25 - 1, 1.6, 7.34, 0.13, 3.2, 0.25);
          }
        }
      }
    }
    // Ground-floor entrance: lit glazed lobby, canopy and steps.
    part("lit", cx, 1.6, cz + 5.1, 5.2, 2.8, 0.1);
    part("frame", cx, 3.25, cz + 6.2, 6.4, 0.16, 2.6);
    part("stone", cx, 0.12, cz + 6.6, 6.4, 0.24, 1.6);
    part("stone", cx, 0.04, cz + 7.4, 6.8, 0.1, 0.9);
    // Roof: parapet, lift core, water tanks and solar panels.
    for (const sz of [-1, 1]) part("stone", cx, top + 0.45, cz + sz * 6, 15, 0.9, 0.22);
    for (const sx of [-1, 1]) part("stone", cx + sx * 7.5, top + 0.45, cz, 0.22, 0.9, 12);
    part("stone", cx, top + 0.85, cz - 1, 6, 1.7, 4, true);
    part("tank", cx + 4.4, top + 1.0, cz - 3.4, 1.9, 2.0, 1.9);
    part("tank", cx + 4.4, top + 1.0, cz - 0.9, 1.9, 2.0, 1.9);
    for (let j = 0; j < 4; j++)
      part("solar", cx - 5.5 + j * 1.8, top + 1.05, cz + 4.7, 1.6, 0.08, 1.8);
    for (let j = -7; j <= 7; j++)
      part("timber", cx + j * 0.86, top + 1.4, cz + 3, 0.2, 0.16, 4);
    for (const x of [-6, 6])
      part("stone", cx + x, top + 0.75, cz + 3, 0.26, 1.5, 4);
  }
  tower(-8, -3, 8);
  tower(8, 2, 12);
  part("stone", 2, 3.22, 9, 12, 0.48, 5, true);
  for (const x of [-3, 7]) part("stone", x, 1.6, 11, 0.5, 3.2, 0.5);
  const tankGeo = new T.CylinderGeometry(0.5, 0.5, 1, 20);
  const foliage = new T.IcosahedronGeometry(0.58, 1);
  for (const [name, matrices] of batches) {
    const material = new T.MeshStandardMaterial({
      roughness: 0.76,
      ...finishes[name],
      clippingPlanes: [["base", "slab"].includes(name) ? structure : surfaces],
    });
    const mesh = new T.InstancedMesh(
      ["leaf", "hedge"].includes(name) ? foliage : name === "tank" ? tankGeo : cube,
      material,
      matrices.length,
    );
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = !material.transparent;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const drawing = new T.BufferGeometry().setAttribute(
    "position",
    new T.Float32BufferAttribute(lines, 3),
  );
  group.add(
    new T.LineSegments(
      drawing,
      new T.LineBasicMaterial({
        color: 0x355566,
        transparent: true,
        opacity: 0.64,
        clippingPlanes: [outline],
      }),
    ),
  );
  edge.dispose();
  return {
    group,
    update(t: number) {
      structure.constant = T.MathUtils.clamp((t - 0.04) * 100, -2, 46);
      outline.constant = -structure.constant;
      surfaces.constant = T.MathUtils.clamp((t - 0.41) * 97, -2, 46);
    },
  };
}
