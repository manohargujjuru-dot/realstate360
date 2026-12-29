import { use, useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  ArrowLeft,
  ArrowRight,
  Minus,
  Plus,
  RotateCcw,
  Play,
  Pause,
  X,
  Home,
} from "lucide-react";
import { villaModel, designs } from "./villaModel";
import { softwareOrbit } from "./villaCPU";
import { community } from "./community";

// Decode once per visit to Sunset Home, including when the user changes villas.
const finishes = Promise.all(
  [
    `${import.meta.env.BASE_URL}villa-horizon.webp`,
    `${import.meta.env.BASE_URL}villa-surfaces.webp`,
    `${import.meta.env.BASE_URL}sunset-pano-living.webp`,
    `${import.meta.env.BASE_URL}sunset-pano-bedroom-1.webp`,
    `${import.meta.env.BASE_URL}sunset-pano-dining.webp`,
    `${import.meta.env.BASE_URL}sunset-pano-bedroom-2.webp`,
  ].map(async (src) => {
    const image = new Image();
    image.src = src;
    try {
      await image.decode();
      return image;
    } catch {
      return undefined;
    }
  }),
);

export default function VillaOrbit({
  house,
  close,
  change,
  inside,
}: {
  house: (typeof community)[number];
  close: () => void;
  change: (id: number) => void;
  inside: () => void;
}) {
  const images = use(finishes);
  const canvas = useRef<HTMLCanvasElement>(null);
  const action = useRef((cmd: string) => {});
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = canvas.current!,
      scene = new T.Scene(),
      camera = new T.PerspectiveCamera(42, 1, 0.15, 150);
    const gl = el.getContext("webgl2", { antialias: true, alpha: true });
    const renderer = gl
      ? new T.WebGLRenderer({
          canvas: el,
          context: gl,
          antialias: true,
          alpha: true,
        })
      : null;
    let disposed = false,
      frame = 0,
      dragging = false;
    function lost(e: Event) {
      e.preventDefault();
      setFailed(true);
    }
    el.addEventListener("webglcontextlost", lost);
    const env = new T.TextureLoader().load(
      `${import.meta.env.BASE_URL}sunset-pano-garden.webp`,
      () => {
        if (!disposed) request();
      },
    );
    if (env) {
      env.mapping = T.EquirectangularReflectionMapping;
      env.colorSpace = T.SRGBColorSpace;
    }
    const model = villaModel(house.id, house.twoStorey, env, images);
    scene.add(model);
    const cpu = renderer ? null : softwareOrbit(el, model, env);
    if (renderer) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      const sun = new T.DirectionalLight(0xffe1b2, 2.3);
      sun.position.set(-14, 11, 8);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, {
        left: -16,
        right: 16,
        top: 16,
        bottom: -16,
        near: 0.2,
        far: 48,
      });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = 0.024;
      sun.shadow.bias = -0.00018;
      // Gentle pools of warm light under the porch sconces.
      for (const side of [-1, 1]) {
        const glow = new T.PointLight(0xffb760, 2.3, 2.8, 1.7);
        glow.position.set(side * 2.11, 1.82, 4.76);
        scene.add(glow);
      }
      scene.add(sun, new T.HemisphereLight(0xfff9f3, 0xf0ceb0, 1.52));
      scene.fog = new T.FogExp2(0xffeed7, 0.004);
    }
    const controls = new OrbitControls(camera, el);
    controls.target.set(0, house.twoStorey ? 3.25 : 1.95, 0);
    controls.enablePan = false;
    controls.enableDamping = !!renderer;
    controls.dampingFactor = 0.13;
    controls.minPolarAngle = 0.26;
    controls.maxPolarAngle = 1.506;
    controls.autoRotateSpeed = -1.6;
    let distance = 24;
    function preset(angle: number, pitch = 0.145) {
      controls.autoRotate = false;
      setPlaying(false);
      controls.enableDamping = false;
      controls.update();
      camera.position
        .setFromSphericalCoords(distance, Math.PI / 2 - pitch, angle)
        .add(controls.target);
      controls.update();
      controls.enableDamping = !!renderer;
      request();
    }
    function resize() {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      distance = Math.max(house.twoStorey ? 23 : 20, 24 / camera.aspect + 6);
      camera.far = distance * 3 + 130;
      camera.updateProjectionMatrix();
      controls.minDistance = 12;
      controls.maxDistance = Math.max(distance, 37);
      renderer?.setPixelRatio(
        Math.min(1.7, devicePixelRatio, 2200 / Math.max(w, h)),
      );
      renderer?.setSize(w, h, false);
      preset(0.24, 0.145);
    }
    function request() {
      if (!frame && !disposed) frame = requestAnimationFrame(draw);
    }
    let last = 0;
    function draw(now: number) {
      frame = 0;
      controls.update(Math.min(0.05, (now - last) / 1000));
      last = now;
      camera.updateMatrixWorld();
      if (renderer) renderer.render(scene, camera);
      else cpu!(camera, dragging || controls.autoRotate);
      if (controls.autoRotate) request();
    }
    controls.addEventListener("change", request);
    controls.addEventListener("start", () => {
      dragging = true;
      controls.autoRotate = false;
      setPlaying(false);
    });
    controls.addEventListener("end", () => {
      dragging = false;
      request();
    });
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    action.current = (cmd) => {
      if (cmd === "spin") {
        controls.autoRotate = !controls.autoRotate;
        setPlaying(controls.autoRotate);
        request();
        return;
      }
      if (cmd === "+" || cmd === "-") {
        const diff = camera.position.clone().sub(controls.target);
        camera.position
          .copy(controls.target)
          .addScaledVector(diff, cmd === "+" ? 0.82 : 1.22);
        request();
        return;
      }
      if (cmd === "left" || cmd === "right") {
        preset(
          controls.getAzimuthalAngle() + (cmd === "left" ? -0.24 : 0.24),
          Math.PI / 2 - controls.getPolarAngle(),
        );
        return;
      }
      preset(cmd === "reset" ? 0.24 : (Number(cmd) * Math.PI) / 2);
    };
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") close();
      if (["ArrowLeft", "ArrowRight", "+", "-", "="].includes(e.key)) {
        e.preventDefault();
        action.current(
          e.key === "ArrowLeft"
            ? "left"
            : e.key === "ArrowRight"
              ? "right"
              : e.key === "="
                ? "+"
                : e.key,
        );
      }
    }
    window.addEventListener("keydown", key);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("keydown", key);
      el.removeEventListener("webglcontextlost", lost);
      controls.dispose();
      model.children.forEach((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
      env?.dispose();
      scene.children.forEach((o) => {
        if (o instanceof T.DirectionalLight) o.shadow.dispose();
      });
      renderer?.dispose();
    };
  }, [house]);
  return (
    <section className="villa-orbit" aria-label={house.flat.code + " exterior"}>
      <canvas
        ref={canvas}
        aria-label="Drag to orbit the villa. Pinch or scroll to zoom."
      />
      <div className="vo-title">
        <small>
          {house.flat.code} &nbsp; / &nbsp;{" "}
          {house.twoStorey ? "G + 1" : "Single storey"}
        </small>
        <h1>{designs[house.id - 1]}</h1>
        <span>360° exterior · Concept model</span>
      </div>
      <button className="vo-close" onClick={close} aria-label="Close exterior">
        <X />
      </button>
      <div className="vo-tools">
        {[
          ["-", <Minus />, "Zoom out"],
          ["+", <Plus />, "Zoom in"],
          ["reset", <RotateCcw />, "Reset view"],
          [
            "spin",
            playing ? <Pause /> : <Play />,
            playing ? "Pause rotation" : "Auto rotate",
          ],
        ].map(([cmd, icon, label]) => (
          <button
            key={String(cmd)}
            title={String(label)}
            aria-label={String(label)}
            onClick={() => action.current(String(cmd))}
          >
            {icon}
          </button>
        ))}
      </div>
      {failed && (
        <button className="vo-recover" onClick={close}>
          Graphics interrupted · Return to entrance
        </button>
      )}
      <div className="vo-bar">
        <p>Drag to orbit · Scroll or pinch to zoom</p>
        <div className="vo-faces">
          {["Front", "Right", "Rear", "Left"].map((label, i) => (
            <button key={i} onClick={() => action.current(String(i))}>
              {label}
            </button>
          ))}
        </div>
        <div className="vo-nav">
          <button
            aria-label="Previous villa"
            onClick={() => change(((house.id + 8) % 10) + 1)}
          >
            <ArrowLeft />
          </button>
          <button onClick={inside}>
            <Home />
            Go to House
          </button>
          <button
            aria-label="Next villa"
            onClick={() => change((house.id % 10) + 1)}
          >
            <ArrowRight />
          </button>
        </div>
      </div>
    </section>
  );
}
