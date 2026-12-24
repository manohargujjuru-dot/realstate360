import { roomDoors } from "./RoomDoors";
import * as T from "three";
import { layout, type Part } from "./geometry";
import { interiors } from "./finishes";
import { navigation } from "./route";

// Restore the upper half of the cutaway and add moving interior doors after building the navigation mesh.
export function walkLayout(large: boolean) {
  const layoutData = layout(large),
    { plan, w } = layoutData;
  const parts: Part[] = [];
  const add = (...p: Part) => parts.push(p);
  const cream = "#f1eae0",
    walnut = "#603e29",
    brass = "#ba905b";

  for (const part of layoutData.parts) {
    const [x, z, a, d, h, b, c, k, yaw] = part;
    if (c === "#211f20" || (h === 1.47 && yaw)) continue;
    if (h === 1.65) {
      part[4] = 3;
      add(x - 0.014, z - 0.014, a + 0.028, d + 0.028, 0.095, 0, "#9b8062");
      add(x - 0.03, z - 0.03, a + 0.06, d + 0.06, 0.108, 2.87, "#e2d3be");
    }
    if (h === 1.64) part[4] = 2.32;
    if (h === 1.08) part[4] = 2.04;
    if (b === 1.62) part[5] = 2.55;
    if (h === 1.5 || h === 1.52) part[4] = 2.58;
    if (h === 1.38 && k === "timber") part[4] = 2.52;
    add(...part);
  }

  // Window lintels & sills
  for (const win of plan.windows) {
    if (win.type === "sliding") {
      add(win.x1, win.z1 - 0.02, win.x2 - win.x1, 0.16, 0.4, 2.6, cream);
      add(win.x1, win.z1 - 0.02, win.x2 - win.x1, 0.16, 0.06, 2.54, walnut);
    } else if (win.type !== "vent" && win.type !== "louver") {
      const ww = win.x2 - win.x1;
      const wd = win.z2 - win.z1;
      add(win.x1, win.z1, ww, wd, 0.44, 2.56, cream);
      add(win.x1 - 0.04, win.z1 - 0.04, ww + 0.08, wd + 0.08, 0.04, 0.51, walnut);
    }
  }

  // Lintels across doorways
  for (const d of plan.doors) {
    const horiz = d.dir === "up-right" || d.dir === "down-right";
    const lx = horiz ? d.hx : d.hx - d.thick / 2;
    const lz = horiz ? d.hz - d.thick / 2 : d.hz;
    const la = horiz ? d.w : d.thick;
    const ld = horiz ? d.thick : d.w;
    add(lx, lz, la, ld, 0.68, 2.32, cream);
    add(lx - 0.012, lz - 0.012, la + 0.024, ld + 0.024, 0.055, 2.28, walnut);
  }

  // Ceiling slab & sheltered corridor entry vestibule centered on plan.entryX
  const ex = plan.entryX;
  add(0, 0, w, plan.depth, 0.12, 3, "#f8f4ea");
  add(ex - 1.5, 9, 3, 2.6, 0.05, -0.04, "#ad957c");
  add(ex - 1.5, 11.48, 3, 0.1, 3, 0, cream);
  add(ex - 1.5, 9, 0.12, 2.55, 3, 0, walnut);
  add(ex + 1.38, 9, 0.12, 2.55, 3, 0, walnut);
  add(ex - 1.5, 9, 3, 2.6, 0.1, 3, cream);
  for (const side of [ex - 0.56, ex + 0.51]) {
    add(side, 8.85, 0.07, 0.25, 2.32, 0, walnut);
  }

  // Ceiling downlights from central config
  for (const [x, z] of plan.ceilingLights) {
    for (const dx of [-0.9, 0.9]) {
      add(x + dx, z, 0.18, 0.18, 0.04, 2.96, brass, "round");
      add(x + dx + 0.02, z + 0.02, 0.14, 0.14, 0.036, 2.95, "#fff1c9", "glow");
    }
  }

  // Realistic walkthrough detailing: curtains, slatted media wall, dining pendants, upper kitchen cabinets, bedroom headboards
  for (const win of plan.windows) {
    if (win.type === "sliding") {
      for (const cx of [win.x1 + 0.05, win.x2 - 0.4]) {
        for (let i = 0; i < 6; i++) {
          add(cx + i * 0.055, win.z1 + 0.08, 0.08, 0.14, 2.55, 0.02, i % 2 ? "#dacdbb" : "#eee8db", "round");
        }
      }
    } else if (win.type !== "vent" && win.type !== "louver") {
      const horiz = win.orient === "H";
      for (const t of [0.05, 0.85]) {
        for (let i = 0; i < 4; i++) {
          const cx = horiz ? win.x1 + (win.x2 - win.x1) * t + i * 0.05 : win.x1 + 0.18;
          const cz = horiz ? win.z1 + 0.18 : win.z1 + (win.z2 - win.z1) * t + i * 0.05;
          add(cx, cz, 0.09, 0.09, 2.52, 0.02, i % 2 ? "#d2bfaa" : "#f1e8db", "round");
        }
      }
    }
  }

  for (const f of plan.furniture) {
    if (f.type === "tv-unit") {
      const wallX = f.x < 6 ? f.x - 0.04 : f.x + f.w + 0.01;
      for (let i = 0; i < 24; i++) {
        add(wallX, f.z - 0.1 + i * ((f.d + 0.2) / 24), 0.045, 0.036, 2.88, 0, i % 3 ? "#986b4d" : "#ae8163");
      }
    } else if (f.type === "dining-table") {
      for (const dx of [-0.55, 0, 0.55]) {
        const px = f.x + f.w / 2 + dx;
        const pz = f.z + f.d / 2;
        add(px, pz, 0.015, 0.015, 0.93, 2.07, walnut, "round");
        add(px - 0.05, pz - 0.05, 0.11, 0.11, 0.14, 2.03, brass, "round");
        add(px - 0.14, pz - 0.14, 0.28, 0.28, 0.22, 1.82, "#fff0d4", "glow");
      }
    } else if (f.type === "bed") {
      const panelX = f.head === "left" ? f.x - 0.04 : f.x + f.w + 0.01;
      add(panelX, f.z - 0.15, 0.034, f.d + 0.3, 1.36, 0.86, "#877054", "timber");
      add(panelX, f.z - 0.1, 0.045, f.d + 0.2, 0.025, 2.22, "#ffda94", "glow");
    } else if (f.type === "counter" && f.d > 2) {
      // Upper kitchen wall cabinets & under-cabinet LED strip
      for (let i = 0; i < 4; i++) {
        add(f.x + 0.18, f.z + 0.1 + i * ((f.d - 0.2) / 4), 0.38, (f.d - 0.28) / 4, 0.85, 1.62, walnut, "timber");
      }
      add(f.x + 0.15, f.z + 0.1, 0.05, f.d - 0.2, 0.026, 1.58, "#ffe6ad", "glow");
    }
  }

  // Warm cove lighting strips along Living & Dining ceiling
  const livRoom = plan.rooms.find((r) => r.id === "living-room");
  if (livRoom) {
    const b = livRoom.bounds;
    add(b.x1 + 0.18, b.z1 + 0.18, 0.08, b.depth_m + 2.6, 0.05, 2.84, "#ffe3b1", "glow");
    add(b.x2 - 0.26, b.z1 + 0.18, 0.08, b.depth_m + 2.6, 0.05, 2.84, "#ffe3b1", "glow");
  }

  const nav = navigation(parts, w);
  return { nav, plan: layoutData, parts, w, entryX: ex };
}

export function furnished(scene: T.Scene, large: boolean, mirror: boolean) {
  const { nav, plan, parts, w, entryX } = walkLayout(large);
  const mesh = interiors(scene, [plan]);
  mesh.add(parts, 1);
  mesh.build();
  const room = new T.Group();
  for (const child of scene.children.slice())
    if (child instanceof T.InstancedMesh) room.add(child);
  if (mirror) {
    room.scale.x = -1;
    room.position.x = w;
  }
  const doors = roomDoors(room, large);
  scene.add(room);

  const hemi = new T.HemisphereLight("#fff8ef", "#f2dcca", 2.05);
  const fill = new T.PointLight("#ffe2b9", 5.5, 5.5, 1.6);
  fill.position.set(entryX, 2.49, 9.6);
  scene.add(hemi, fill);

  const sun = new T.DirectionalLight("#fff0cf", 2.4);
  sun.position.set(w / 2 + 2, 6, -7);
  sun.target.position.set(w / 2, 0, 5);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -10,
    right: 10,
    top: 6,
    bottom: -6,
    near: 0.1,
    far: 32,
  });
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.012;
  sun.shadow.bias = -0.0002;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  return {
    nav,
    doors,
    fill,
    w,
    entryX,
    dispose() {
      doors.dispose();
      mesh.dispose();
      sun.shadow.dispose();
    },
  };
}
