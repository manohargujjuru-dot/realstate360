import { floorCamera } from "./FloorArrival";
import React, { useRef, useState, useLayoutEffect } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RotateCcw, ZoomIn, ZoomOut, Move3d } from "lucide-react";
import { layout, type Part } from "./geometry";
import { units, type Flat } from "./data";

import { Bearing } from "./Bearing";
import { interiors } from "./finishes";
const shapes = [layout(false), layout(true)];
const core: Part[] = [
  [-12, -1.5, 26, 3, 0.25, -0.27, "#c8c0ad"],
  [-2.4, -1.4, 4.8, 1.7, 0.82, 0, "#566365"],
  [-2.25, -1.25, 2.1, 1.4, 0.08, 0.82, "#9aa6a3"],
  [0.15, -1.25, 2.1, 1.4, 0.08, 0.82, "#9aa6a3"],
];
function sceneParts(pos: number, single: boolean): Part[] {
  const { parts, w } = shapes[pos % 2 ? 0 : 1];
  const left = pos % 2 === 1,
    top = pos <= 2;
  return parts.map(([x, z, a, d, h, b, c, kind, yaw = 0, tilt = 0]) => [
    single ? (left ? x - w / 2 : w / 2 - x - a) : left ? x - w : w - x - a,
    single ? (top ? z - 4.5 : 4.5 - z - d) : top ? z - 10.5 : 10.5 - z - d,
    a,
    d,
    h,
    b,
    c,
    kind,
    (left === top ? 1 : -1) * yaw,
    top ? tilt : -tilt,
  ]);
}
type Options = {
  arrival: React.RefObject<null | ((t: number) => void)>;
  focusHome: React.RefObject<
    | null
    | ((i: number) => { x: number; y: number; turn: number; scale: number })
  >;
  ready: () => void;
  release: () => void;
  flat: Flat | null;
  pick: (i: number) => void;
  preview: number;
  hover: (i: number) => void;
  balcony: () => void;
  selectedRoom?: string;
  onSelectRoom?: (id: string) => void;
  roomHover?: (id: string) => void;
};
function Drawing({
  flat,
  pick,
  balcony,
  selectedRoom,
  onSelectRoom,
  roomHover,
}: Options) {
  const single = !!flat;
  const positions = flat ? [flat.pos] : units;
  return (
    <svg
      className="av-drawing"
      viewBox={single ? "-7.6 -5.3 15.2 10.6" : "-13 -11.5 28 23"}
      aria-label={single ? "Furnished plan" : "Floor plan"}
      role="group"
    >
      {!single && (
        <rect x="-12" y="-1.5" width="26" height="3" fill="#c6c0b6" />
      )}
      {positions.map((pos) => {
        const { labels, w, plan } = shapes[pos % 2 ? 0 : 1];
        const left = pos % 2 === 1,
          top = pos <= 2;
        return (
          <g key={pos}>
            {sceneParts(pos, single).map(
              ([x, z, a, d, , , color, kind, yaw], i) => (
                <rect
                  key={i}
                  x={x}
                  y={z}
                  width={a}
                  height={d}
                  rx={
                    kind === "oval" || kind === "round" || kind === "glow"
                      ? Math.min(a, d) / 2
                      : kind === "soft"
                        ? 0.055
                        : 0
                  }
                  transform={
                    yaw
                      ? `rotate(${(-yaw * 180) / Math.PI} ${x + a / 2} ${z + d / 2})`
                      : undefined
                  }
                  fill={color}
                  stroke="#112b3c33"
                  strokeWidth=".011"
                />
              ),
            )}
            {single &&
              plan.rooms
                .filter((r) => r.zone !== "Service Shaft")
                .flatMap((r) =>
                  (r.areas ?? [r.bounds]).map((b, areaIndex) => {
                    const rx = left ? b.x1 - w / 2 : w / 2 - b.x2;
                    const rz = top ? b.z1 - 4.5 : 4.5 - b.z2;
                    const active = selectedRoom === r.id;
                    return (
                      <rect
                        key={r.id + areaIndex}
                        x={rx}
                        y={rz}
                        width={b.width_m}
                        height={b.depth_m}
                        fill={active ? "#ffcf7744" : "transparent"}
                        stroke={active ? "#96592f" : "transparent"}
                        strokeWidth={active ? ".06" : "0"}
                        style={{ cursor: "pointer" }}
                        onMouseEnter={() => roomHover?.(r.id)}
                        onMouseLeave={() => roomHover?.("")}
                        onClick={() => {
                          onSelectRoom?.(r.id);
                          if (r.id === "balcony") balcony();
                        }}
                      />
                    );
                  }),
                )}
            {single ? (
              labels.map(([x, z, label, roomId], i) => {
                const active = selectedRoom === roomId;
                return (
                  <g
                    key={i}
                    transform={
                      "translate(" +
                      (pos % 2 ? 1 : -1) * (x - w / 2) +
                      " " +
                      (pos <= 2 ? 1 : -1) * (z - 4.5) +
                      ")"
                    }
                    onClick={() => {
                      onSelectRoom?.(roomId);
                      if (roomId === "balcony") balcony();
                    }}
                    style={{ cursor: "pointer" }}
                    onMouseEnter={() => roomHover?.(roomId)}
                    onMouseLeave={() => roomHover?.("")}
                  >
                    <rect
                      x={-label.length * 0.105 - 0.12}
                      y={-0.27}
                      width={label.length * 0.21 + 0.24}
                      height=".54"
                      rx=".07"
                      fill={
                        active || roomId === "balcony" ? "#96592f" : "#102f3e"
                      }
                    />
                    <text
                      textAnchor="middle"
                      fontSize=".32"
                      fill="white"
                      y=".11"
                    >
                      {label}
                    </text>
                  </g>
                );
              })
            ) : (
              <g className="av-unitHit" onClick={() => pick(pos)}>
                <rect
                  x={pos % 2 ? -12 : 0}
                  y={pos <= 2 ? -10.5 : 1.5}
                  width={w}
                  height={9}
                />
                <rect
                  x={pos % 2 ? -7.2 : 5.8}
                  y={pos <= 2 ? -6.8 : 5.2}
                  width={2.4}
                  height={1.6}
                  rx={0.18}
                  style={{ fill: "#112b3c" }}
                />
                <text
                  textAnchor="middle"
                  fill="white"
                  x={pos % 2 ? -6 : 7}
                  y={pos <= 2 ? -5.65 : 6.35}
                  fontSize={1}
                >
                  0{pos}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
export default function Plans(props: Options) {
  const { flat, preview, focusHome, selectedRoom } = props;
  const dial = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null),
    api = useRef<{
      light: (v: number) => void;
      lightRoom: (id: string) => void;
      reset: () => void;
      zoom: (v: number) => void;
    } | null>(null);
  const handlers = useRef(props);
  handlers.current = props;
  useLayoutEffect(() => () => handlers.current.release(), []);
  const [plan, setPlan] = useState(false),
    [fallback, setFallback] = useState(false);
  const single = !!flat,
    pos = flat?.pos;
  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    if (plan || fallback) {
      const drawing = element.querySelector("svg");
      handlers.current.ready();
      if (!drawing || single) return;
      focusHome.current = (i) => {
        const rect = drawing
          .querySelectorAll(".av-unitHit rect:first-child")
          [i - 1].getBoundingClientRect();
        const box = element.getBoundingClientRect();
        return {
          x: rect.left + rect.width / 2 - box.left - box.width / 2,
          y: rect.top + rect.height / 2 - box.top - box.height / 2,
          turn: 0,
          scale:
            0.92 * Math.min(box.width / rect.width, box.height / rect.height),
        };
      };
      return () => {
        if (!single) focusHome.current = null;
      };
    }
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
    if (!gl) {
      setFallback(true);
      return;
    }
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        canvas,
        context: gl,
        antialias: true,
        alpha: true,
      });
    } catch {
      setFallback(true);
      return;
    }
    element.appendChild(canvas);
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    const software =
      debug &&
      /swiftshader|llvmpipe|basic render driver/i.test(
        gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
      );
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, software ? 1 : 1.55),
    );
    renderer.shadowMap.enabled = !software;
    renderer.shadowMap.type = T.PCFShadowMap;
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180);
    const controls = new OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.minPolarAngle = 0.045;
    controls.maxPolarAngle = 1.04;
    controls.minZoom = 0.72;
    controls.maxZoom = 2.4;
    const sun = new T.DirectionalLight("#ffedd8", 1.77);
    sun.position.set(-9, 26, -8);
    sun.castShadow = true;
    const b = single ? 10 : 22;
    Object.assign(sun.shadow.camera, {
      left: -b,
      right: b,
      bottom: -b,
      top: b,
      near: 0.2,
      far: 65,
    });
    sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.normalBias = 0.014;
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.00016;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const fill = new T.DirectionalLight("#e4f1ff", 0.46);
    fill.position.set(10, 14, 8);
    scene.add(fill);
    scene.add(sun, new T.HemisphereLight("#fcfdff", "#e7d5bc", 1.42));
    const geometry = new T.BoxGeometry(),
      finishes = interiors(scene, shapes);
    const tint = new T.MeshBasicMaterial({
      color: 0xffcf77,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    const hit: T.Mesh[] = [];
    const make = finishes.add;
    function target(
      id: number,
      x: number,
      z: number,
      w: number,
      d: number,
      roomId?: string,
    ) {
      const mesh = new T.Mesh(geometry, tint);
      mesh.position.set(x, 0.8, z);
      mesh.scale.set(w, 1.86, d);
      mesh.userData.id = id;
      mesh.userData.roomId = roomId;
      mesh.visible = false;
      scene.add(mesh);
      hit.push(mesh);
    }
    if (single && pos) {
      make(sceneParts(pos, true), pos);
      const { plan: unitPlan, w } = shapes[pos % 2 ? 0 : 1];
      const left = pos % 2 === 1,
        top = pos <= 2;
      unitPlan.rooms
        .filter((r) => r.zone !== "Service Shaft")
        .forEach((r, idx) => {
          const b = r.bounds;
          const rx = left ? b.x1 - w / 2 : w / 2 - b.x2;
          const rz = top ? b.z1 - 4.5 : 4.5 - b.z2;
          target(
            r.id === "balcony" ? 5 : 10 + idx,
            rx + b.width_m / 2,
            rz + b.depth_m / 2,
            b.width_m,
            b.depth_m,
            r.id,
          );
        });
    } else {
      make(core, 0);
      for (const i of units) {
        make(sceneParts(i, false), i);
        target(i, i % 2 ? -6 : 7, i <= 2 ? -6 : 6, i % 2 ? 12 : 14, 9);
      }
    }
    finishes.build();
    // Project the cutaway bounds onto both camera axes to keep corners
    // visible while rotating. Explicit zoom remains independent of the fit.
    const extent = new T.Vector3(
      single ? (pos && pos % 2 ? 6.08 : 7.08) : 13.08,
      1.7,
      single ? 4.58 : 10.58,
    );
    const axis = new T.Vector3();
    function halfSpan(column: number) {
      axis.setFromMatrixColumn(camera.matrixWorld, column);
      return (
        Math.abs(axis.x) * extent.x +
        Math.abs(axis.y) * extent.y +
        Math.abs(axis.z) * extent.z
      );
    }
    let frame = 0,
      first = true;
    let width = 1,
      height = 1;
    const paint = () => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          dial.current?.style.setProperty(
            "--yaw",
            controls.getAzimuthalAngle() + "rad",
          );
          camera.updateMatrixWorld();
          const k = Math.max(halfSpan(0) / width, halfSpan(1) / height) * 1.067;
          camera.left = -width * k;
          camera.right = width * k;
          camera.bottom = -height * k;
          camera.top = height * k;
          camera.updateProjectionMatrix();
          renderer.render(scene, camera);
          if (first) {
            first = false;
            handlers.current.ready();
          }
        });
    };
    const reset = () => {
      camera.position.set(single ? 0.3 : 1, single ? 36 : 51, single ? 15 : 22);
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      controls.target.set(single ? 0 : 1, 0.6, 0);
      controls.update();
      paint();
    };
    const resize = () => {
      const w = element.clientWidth,
        h = element.clientHeight;
      if (!w || !h) return;
      width = w;
      height = h;
      renderer.setSize(w, h);
      paint();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(element);
    controls.addEventListener("change", paint);
    reset();
    resize();
    if (!single) props.arrival.current = floorCamera(renderer, scene, camera);
    // Project the actual picked room centre, even after orbit and zoom.
    if (!single)
      focusHome.current = (i) => {
        const c = new T.Vector3(i % 2 ? -6 : 7, 0.6, i <= 2 ? -6 : 6).project(
          camera,
        );
        const fit =
          Math.max((i % 2 ? 6.08 : 7.08) / width, 4.9 / height) * 1.067;
        return {
          x: (c.x * width) / 2,
          y: (-c.y * height) / 2,
          turn: -controls.getAzimuthalAngle(),
          scale: camera.right / (width * fit * camera.zoom),
        };
      };
    const ray = new T.Raycaster(),
      pointer = new T.Vector2();
    function at(e: PointerEvent) {
      const r = canvas.getBoundingClientRect();
      pointer.set(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        1 - ((e.clientY - r.top) / r.height) * 2,
      );
      ray.setFromCamera(pointer, camera);
      const obj = ray.intersectObjects(hit, false)[0]?.object;
      return {
        id: Number(obj?.userData.id || 0),
        roomId: (obj?.userData.roomId as string | undefined) || "",
      };
    }
    let start = [0, 0],
      moved = false;
    canvas.onpointerdown = (e) => {
      start = [e.clientX, e.clientY];
      moved = false;
    };
    canvas.onpointermove = (e) => {
      if (e.buttons) {
        if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5)
          moved = true;
        return;
      }
      const { id, roomId } = at(e);
      handlers.current.roomHover?.(single ? roomId : "");
      canvas.style.cursor = id ? "pointer" : "grab";
      if (!single) handlers.current.hover(id);
      else if (roomId) {
        hit.forEach(
          (m) =>
            (m.visible =
              m.userData.roomId === roomId ||
              m.userData.roomId === handlers.current.selectedRoom),
        );
        paint();
      }
    };
    canvas.onpointerleave = () => {
      handlers.current.hover(0);
      handlers.current.roomHover?.("");
      if (single) {
        hit.forEach(
          (m) =>
            (m.visible = m.userData.roomId === handlers.current.selectedRoom),
        );
        paint();
      }
    };
    canvas.onpointerup = (e) => {
      if (moved || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5)
        return;
      const { id, roomId } = at(e);
      if (single && roomId) {
        handlers.current.onSelectRoom?.(roomId);
        if (roomId === "balcony") handlers.current.balcony();
      } else if (id === 5) handlers.current.balcony();
      else if (id) handlers.current.pick(id);
    };
    const lost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    canvas.addEventListener("webglcontextlost", lost);
    api.current = {
      light(v) {
        if (!single) {
          hit.forEach((m) => (m.visible = m.userData.id === v));
          paint();
        }
      },
      lightRoom(roomId) {
        if (single) {
          hit.forEach((m) => (m.visible = m.userData.roomId === roomId));
          paint();
        }
      },
      reset,
      zoom(v) {
        camera.zoom = Math.max(0.72, Math.min(2.4, camera.zoom * v));
        camera.updateProjectionMatrix();
        paint();
      },
    };
    api.current.light(handlers.current.preview);
    if (handlers.current.selectedRoom)
      api.current.lightRoom(handlers.current.selectedRoom);
    return () => {
      cancelAnimationFrame(frame);
      if (!single) props.arrival.current = null;
      ro.disconnect();
      controls.dispose();
      canvas.removeEventListener("webglcontextlost", lost);
      if (!single) focusHome.current = null;
      dial.current?.style.setProperty("--yaw", "0rad");
      api.current = null;
      finishes.dispose();
      geometry.dispose();
      sun.shadow.dispose();
      tint.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, [pos, plan, fallback, single]);
  useLayoutEffect(() => api.current?.light(preview), [preview, pos]);
  useLayoutEffect(
    () => api.current?.lightRoom(selectedRoom || ""),
    [selectedRoom, pos],
  );
  return (
    <div className="av-plan">
      <div className="av-model" ref={host}>
        {(plan || fallback) && <Drawing {...props} />}
      </div>
      <Bearing dial={dial} />
      <div className="av-modelbar">
        {!fallback && (
          <button onClick={() => setPlan(!plan)}>
            {plan ? "3D view" : "2D plan"}
          </button>
        )}
        {!plan && !fallback && (
          <>
            <button
              aria-label="Zoom out"
              onClick={() => api.current?.zoom(0.87)}
            >
              <ZoomOut />
            </button>
            <button
              aria-label="Zoom in"
              onClick={() => api.current?.zoom(1.15)}
            >
              <ZoomIn />
            </button>
            <button
              aria-label="Reset camera"
              onClick={() => api.current?.reset()}
            >
              <RotateCcw />
            </button>
          </>
        )}
      </div>
      <div className="av-hint">
        {plan || fallback ? (
          "2D plan"
        ) : (
          <>
            <Move3d size={16} /> Drag to rotate
          </>
        )}{" "}
        · {single ? "Select the balcony" : "Select a home"}
      </div>
    </div>
  );
}
