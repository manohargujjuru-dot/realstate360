import * as T from "three";

// Local +Z faces the corridor. The leaf swings into the flat around the jamb.
export function entrance(
  scene: T.Scene,
  x: number,
  code: string,
  mirror: boolean,
) {
  const root = new T.Group(),
    pivot = new T.Group(),
    lever = new T.Group();
  const geometry = new T.BoxGeometry();
  const materials = new Map<string, T.MeshLambertMaterial>();
  const panel = (
    group: T.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
  ) => {
    if (!materials.has(color))
      materials.set(color, new T.MeshLambertMaterial({ color }));
    const m = new T.Mesh<
      T.BoxGeometry,
      T.MeshLambertMaterial | T.MeshBasicMaterial
    >(geometry, materials.get(color)!);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };
  root.position.set(x, 0, 9);
  scene.add(root);
  const sign = mirror ? -1 : 1;
  pivot.position.set(-0.432 * sign, 0, 0);
  root.add(pivot);
  const grain = document.createElement("canvas");
  grain.width = 384;
  grain.height = 1024;
  const ctx = grain.getContext("2d")!;
  ctx.fillStyle = "#865537";
  ctx.fillRect(0, 0, 384, 1024);
  for (let i = 0; i < 1800; i++) {
    const u = ((i * 17.113) % 394) - 5,
      y = ((i * 173.77) % 1300) - 220;
    ctx.strokeStyle = i % 3 ? "#31190522" : "#ffcb8c1a";
    ctx.lineWidth = 0.7 + (i % 5) * 0.36;
    ctx.beginPath();
    ctx.moveTo(u, y);
    ctx.bezierCurveTo(u + 6, y + 92, u - 3, y + 145, u, y + 320);
    ctx.stroke();
  }
  const map = new T.CanvasTexture(grain);
  map.colorSpace = T.SRGBColorSpace;
  const door = panel(
    pivot,
    sign * 0.432,
    1.147,
    0,
    0.863,
    2.26,
    0.067,
    "#fffffe",
  );
  door.material.map = map;
  for (let j = 0; j < 8; j++)
    panel(
      pivot,
      sign * (0.03 + j * 0.027),
      1.147,
      0.038,
      0.013,
      2.25,
      0.018,
      "#432714",
    );
  const gold = "#d2a76b",
    dark = "#32221a";
  panel(pivot, sign * 0.247, 1.147, 0.037, 0.009, 2.25, 0.009, gold);
  panel(pivot, sign * 0.786, 1.08, 0.042, 0.075, 0.37, 0.028, dark);
  panel(pivot, sign * 0.786, 1.2, 0.061, 0.042, 0.047, 0.012, gold);
  lever.position.set(sign * 0.785, 1.061, 0.083);
  pivot.add(lever);
  panel(lever, 0, 0, -0.008, 0.037, 0.04, 0.06, gold);
  panel(lever, -sign * 0.077, 0, 0.037, 0.188, 0.031, 0.029, gold);
  for (const side of [-1, 1]) {
    panel(root, side * 0.49, 1.16, 0.118, 0.11, 2.32, 0.076, dark);
    panel(root, side * 0.5, 1.16, 0.159, 0.009, 2.32, 0.008, gold);
  }
  panel(root, 0, 2.34, 0.118, 1.09, 0.115, 0.076, dark);
  panel(root, 0, 0.016, 0.16, 1.02, 0.02, 0.28, "#987045");
  const plate = document.createElement("canvas");
  plate.width = 512;
  plate.height = 170;
  const c = plate.getContext("2d")!;
  c.fillStyle = "#102a2a";
  c.fillRect(0, 0, 512, 170);
  c.fillStyle = "#f2d3a0";
  c.font = "80px Georgia";
  c.textAlign = "center";
  c.fillText(code, 256, 111);
  const label = new T.CanvasTexture(plate);
  label.colorSpace = T.SRGBColorSpace;
  const plaque = panel(
    root,
    sign * 0.884,
    1.52,
    0.109,
    0.48,
    0.156,
    0.03,
    "#fffffd",
  );
  plaque.material.map = label;
  panel(root, sign * 0.884, 1.52, 0.088, 0.495, 0.169, 0.024, gold);
  panel(root, sign * 0.884, 1.81, 0.143, 0.31, 0.032, 0.084, gold);
  const lamp = new T.MeshBasicMaterial({ color: "#fff0c6" });
  const light = panel(
    root,
    sign * 0.884,
    1.788,
    0.16,
    0.286,
    0.021,
    0.034,
    "#fff1d4",
  );
  light.material = lamp;
  return {
    swing(progress: number) {
      const t = T.MathUtils.smoothstep(progress, 0.09, 0.56);
      pivot.rotation.y = sign * 1.635 * t;
      lever.rotation.z =
        sign * 0.36 * Math.sin(Math.PI * Math.min(1, progress / 0.27));
    },
    dispose() {
      geometry.dispose();
      label.dispose();
      map.dispose();
      lamp.dispose();
      materials.forEach((m) => m.dispose());
      scene.remove(root);
    },
  };
}
