import * as T from "three";
import { getPlan } from "./floorPlans";

// Door jambs use the same unmirrored coordinates as the navigation mesh.
// Keep a visited door open so a returning visitor can see the way back.
export function roomDoors(parent: T.Group, large: boolean) {
  const plan = getPlan(large);
  const geometry = new T.BoxGeometry();
  const wood = new T.MeshStandardMaterial({
    color: "#754630",
    roughness: 0.58,
  });
  const edge = new T.MeshStandardMaterial({ color: "#45291d" });
  const handle = new T.MeshStandardMaterial({
    color: "#d1a566",
    metalness: 0.32,
    roughness: 0.36,
  });

  const doors = plan.doors
    .filter((d) => d.anim)
    .map((d) => {
      const { x, z, span: w, dir: direction } = d.anim!;
      const pivot = new T.Group();
      parent.add(pivot);
      pivot.position.set(x, 0, z);
      function bar(
        a: number,
        b: number,
        c: number,
        width: number,
        height: number,
        depth: number,
        mat: T.Material,
      ) {
        const m = new T.Mesh(geometry, mat);
        m.scale.set(width, height, depth);
        m.position.set(a, b, c);
        pivot.add(m);
        return m;
      }
      bar(0, 1.15, -w / 2, 0.044, 2.25, w - 0.014, wood);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++)
          bar(side * 0.024, 1.15, -0.04 - i * 0.025, 0.009, 2.23, 0.012, edge);
        bar(side * 0.024, 1.15, -0.22, 0.008, 2.23, 0.006, handle);
        bar(side * 0.025, 1, -w + 0.087, 0.017, 0.23, 0.056, edge);
        bar(side * 0.054, 1.04, -w + 0.087, 0.065, 0.025, 0.027, handle);
        bar(side * 0.085, 1.04, -w + 0.145, 0.026, 0.03, 0.152, handle);
      }
      return { pivot, x, z: z - w / 2, direction, opened: 0 };
    });

  return {
    update(x: number, z: number, dt: number) {
      let moving = false;
      for (const door of doors) {
        const dist = Math.hypot(door.x - x, door.z - z);
        if (door.opened >= 1 || (!door.opened && dist > 1.62)) continue;
        door.opened = Math.min(
          1,
          Math.max(1 - dist / 1.62, door.opened + dt / 0.78),
        );
        door.pivot.rotation.y =
          -door.direction * T.MathUtils.smootherstep(door.opened, 0, 1) * 1.59;
        moving = true;
      }
      return moving;
    },
    dispose() {
      geometry.dispose();
      wood.dispose();
      edge.dispose();
      handle.dispose();
    },
  };
}
