import * as T from "three";
import { plotPhoto } from "./stopPhotos";
import type { Plot } from "./data";

export function photoWorld(
  invalidate: () => void,
  onFail: () => void,
  plot: Plot,
) {
  const scene = new T.Scene();
  const globe = new T.Group();
  scene.add(globe);
  let live = true;
  const map = new T.TextureLoader().load(
    plotPhoto(plot),
    () => {
      if (live) invalidate();
    },
    undefined,
    () => {
      if (live) onFail();
    },
  );
  map.wrapS = T.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  const sphere = new T.SphereGeometry(800, 96, 64);
  sphere.scale(-1, 1, 1);
  const material = new T.MeshBasicMaterial({ map, toneMapped: false });
  globe.add(new T.Mesh(sphere, material));
  return {
    scene,
    globe,
    highlights: new Map<Plot, T.Mesh>(),
    line: { visible: false },
    dispose() {
      live = false;
      map.dispose();
      material.dispose();
      sphere.dispose();
    },
  };
}
