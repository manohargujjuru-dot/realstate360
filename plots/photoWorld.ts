import * as T from "three";
import { stopPhotos } from "./stopPhotos";
import type { Plot } from "./data";

// The entry view faces into the site. The other three face the street.
// Keep the azimuth relative to each plot's approach when dragging the view.
export function photoWorld(invalidate: () => void, onFail: () => void) {
  const scene = new T.Scene(),
    globe = new T.Group();
  scene.add(globe);
  const loader = new T.TextureLoader();
  const sphere = new T.SphereGeometry(800, 96, 64);
  sphere.scale(-1, 1, 1);
  let live = true;
  const shots = stopPhotos.map((src, i) => {
    const map = loader.load(
      src,
      () => {
        if (live) invalidate();
      },
      undefined,
      () => {
        if (live) onFail();
      },
    );
    map.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshBasicMaterial({
      map,
      depthWrite: false,
      transparent: true,
    });
    const mesh = new T.Mesh(sphere, material);
    mesh.visible = i === 0;
    globe.add(mesh);
    return mesh;
  });
  let active = 0,
    last = -1,
    mix = 1;
  function select(index: number, heading: number, smooth: boolean) {
    if (active !== index) {
      last = active;
      active = index;
      mix = smooth ? 0 : 1;
    }
    shots.forEach((shot, i) => {
      shot.visible = i === active || (i === last && mix < 1);
      shot.renderOrder = i === active ? 2 : 1;
      shot.material.opacity = i === active ? mix : 1;
      // The middle of an equirectangular image lies on the negative x axis.
      shot.rotation.y = heading - Math.PI / 2;
    });
    invalidate();
  }
  function tick(dt: number) {
    if (mix === 1 || !shots[active].material.map?.image) return false;
    mix = Math.min(1, mix + dt * 1.45);
    shots[active].material.opacity = mix * mix * (3 - 2 * mix);
    if (mix === 1) shots[last].visible = false;
    return true;
  }
  return {
    scene,
    globe,
    select,
    tick,
    highlights: new Map<Plot, T.Mesh>(),
    line: { visible: false },
    dispose() {
      live = false;
      sphere.dispose();
      for (const shot of shots) {
        shot.material.map?.dispose();
        shot.material.dispose();
      }
    },
  };
}
