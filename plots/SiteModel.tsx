import { useLayoutEffect, useRef, useState } from "react";
import * as T from "three";
import { Plate } from "./TourPlate";
import { panoramaYaw } from "./stopPhotos";
import { photoWorld } from "./photoWorld";
import { at, buildWorld } from "./world";
import {
  byBlock,
  plots,
  frame,
  mid,
  distance,
  inside,
  viewpoints,
  type Plot,
  type Point,
} from "./viewData";
import type { Mode, Controls } from "./PlotTour";

type Props = {
  plot?: Plot;
  block: string;
  mode: Mode;
  controls: React.RefObject<Controls | null>;
  dial: React.RefObject<HTMLDivElement | null>;
  pick: (p: Plot) => void;
  light: (p?: Plot) => void;
  hover?: Plot;
  edge: boolean;
  playing: boolean;
  setPlaying: (v: boolean) => void;
  setStop: (i: number) => void;
  onFail: () => void;
};
const clamp = T.MathUtils.clamp;
const angle = (n: number) => Math.atan2(Math.sin(n), Math.cos(n));
export default function SiteModel(props: Props) {
  const [mini, openMini] = useState(window.innerWidth > 760);
  const marker = useRef<SVGGElement>(null);
  const planBox = props.plot ? frame([props.plot]) : null;
  const stopNames = ["Entrance", "Centre", "Rear", "Road view"];
  if (!props.plot?.road) {
    stopNames[0] = "Front";
    stopNames[3] = "Outlook";
  }
  const root = useRef<HTMLDivElement>(null),
    current = useRef(props),
    refresh = useRef(() => {});
  current.current = props;
  useLayoutEffect(() => refresh.current(), [props.hover, props.edge]);
  useLayoutEffect(() => {
    const { plot, block, mode, controls, dial } = props;
    const walk = mode === "Walk",
      orbit = mode === "3D";
    const el = root.current!,
      canvas = el.querySelector("canvas")!;
    const labels = Array.from(el.querySelectorAll<HTMLElement>("[data-code]"));
    const ctx = canvas.getContext("webgl2", { antialias: true, alpha: false });
    if (!ctx) {
      props.onFail();
      return;
    }
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, context: ctx, antialias: true });
    } catch {
      props.onFail();
      return;
    }
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    let live = true,
      dirty = true;
    refresh.current = () => {
      dirty = true;
    };
    const panorama = mode === "Panorama";
    const world =
      panorama && plot
        ? photoWorld(refresh.current, props.onFail, plot)
        : buildWorld(plot, !orbit, refresh.current);
    const camera = new T.PerspectiveCamera(50, 1, orbit ? 1 : 0.35, 12500);
    const bounds = frame(plot ? [plot] : block ? byBlock(block) : plots);
    if (orbit && block === "C" && !plot) {
      bounds.h += 68;
      bounds.y += 30;
      bounds.w += 100;
    }
    const focus: Point = [bounds.x, bounds.y];
    const insidePoint = plot?.center || focus;
    const approach = plot?.edge || focus;
    const points = plot ? viewpoints(plot) : [focus];
    const gate = panorama ? insidePoint : points[0];
    const initialYaw =
      panorama && plot
        ? panoramaYaw(plot)
        : Math.atan2(
            approach[0] - insidePoint[0],
            approach[1] - insidePoint[1],
          );
    if (panorama) world.globe.rotation.y = -Math.PI / 2;
    const initialPitch = orbit
      ? plot
        ? 1.04
        : 1.13
      : panorama
        ? -0.14
        : -0.12;
    let yaw = orbit ? 0 : initialYaw,
      pitch = initialPitch,
      zoom = 1,
      w = 1,
      h = 1;
    let pos: Point = gate,
      dest: Point | undefined,
      aim = yaw;
    let auto = props.playing,
      hold = false,
      index = 0,
      pause = 0,
      manual = false,
      guidedLeg = false;
    const keys = new Set<string>();
    const instant = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let stride = 0,
      sway = 0;
    // Start at the verge outside a confirmed opening. Manual movement remains inside.
    const verge = plot?.road
      ? mid(approach, insidePoint, -10 / distance(approach, insidePoint))
      : gate;
    let approachProgress = walk && auto && !instant && plot?.road ? 0 : 1;
    const resize = () => {
      w = Math.max(1, el.clientWidth);
      h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      dirty = true;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    function playback(on: boolean) {
      auto = on;
      current.current.setPlaying(on);
      dirty = true;
      if (on && walk) {
        if (manual || (index === 3 && !dest)) {
          index = 0;
          dest = undefined;
          pos = gate;
          approachProgress = instant ? 1 : 0;
          yaw = initialYaw;
          pitch = initialPitch;
          current.current.setStop(0);
          pause = 0;
        }
        manual = false;
      }
    }
    function manualMode() {
      if (auto) playback(false);
      manual = true;
      approachProgress = 1;
      guidedLeg = false;
      dest = undefined;
      aim = yaw;
    }
    function step(i: number, guide = false) {
      if (!guide) playback(false);
      index = i;
      approachProgress = 1;
      guidedLeg = guide;
      manual = false;
      current.current.setStop(i);
      pause = 0;
      aim = initialYaw + (i >= 2 ? Math.PI : 0);
      if (walk && (!instant || guide)) dest = points[i];
      else {
        pos = points[i];
        yaw = aim;
        dest = undefined;
      }
      pitch = initialPitch;
      dirty = true;
    }
    function scale(factor: number) {
      zoom = clamp(zoom * factor, 0.72, orbit ? 3.8 : panorama ? 1.65 : 2.4);
      dirty = true;
    }
    controls.current = {
      zoom: scale,
      reset() {
        playback(false);
        manual = false;
        hold = false;
        index = 0;
        approachProgress = 1;
        current.current.setStop(0);
        dest = undefined;
        pos = gate;
        yaw = aim = orbit ? 0 : initialYaw;
        pitch = initialPitch;
        zoom = 1;
        dirty = true;
      },
      walk(on) {
        manualMode();
        hold = on;
      },
      play: playback,
      go: step,
    };
    const ray = new T.Raycaster(),
      floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
    function point(e: PointerEvent): Point | undefined {
      const rect = canvas.getBoundingClientRect();
      ray.setFromCamera(
        new T.Vector2(
          ((e.clientX - rect.left) / w) * 2 - 1,
          1 - ((e.clientY - rect.top) / h) * 2,
        ),
        camera,
      );
      const v = ray.ray.intersectPlane(floor, new T.Vector3());
      return v ? [v.x, v.z] : undefined;
    }
    function hit(e: PointerEvent) {
      const pt = point(e);
      return pt
        ? (block ? byBlock(block) : plots).find((p) => inside(pt, p))
        : undefined;
    }
    const touches = new Map<number, Point>();
    let dragged = false;
    function down(e: PointerEvent) {
      canvas.setPointerCapture(e.pointerId);
      if (!touches.size) dragged = false;
      touches.set(e.pointerId, [e.clientX, e.clientY]);
    }
    function pointer(e: PointerEvent) {
      const last = touches.get(e.pointerId);
      if (!last) {
        if (orbit && e.pointerType === "mouse") {
          const p = hit(e);
          canvas.style.cursor = p ? "pointer" : "grab";
          current.current.light(p);
        }
        return;
      }
      const pt: Point = [e.clientX, e.clientY];
      if (!dragged && distance(last, pt) < 4) return;
      dragged = true;
      manualMode();
      current.current.light();
      const prev = [...touches.values()];
      touches.set(e.pointerId, pt);
      if (touches.size === 2) {
        const now = [...touches.values()];
        scale(
          distance(now[0], now[1]) / Math.max(1, distance(prev[0], prev[1])),
        );
      } else {
        yaw += (pt[0] - last[0]) * (orbit ? -0.006 : 0.005);
        pitch = clamp(
          pitch + (pt[1] - last[1]) * 0.005,
          orbit ? 0.23 : -1.35,
          orbit ? 1.53 : 1.35,
        );
        dirty = true;
      }
    }
    function up(e: PointerEvent) {
      touches.delete(e.pointerId);
      if (dragged || e.type === "pointercancel") return;
      if (orbit) {
        const p = hit(e);
        if (p) current.current.pick(p);
      } else if (walk && plot) {
        const q = point(e);
        if (q && inside(q, plot)) {
          manualMode();
          dest = mid(q, plot.center, 0.09);
          current.current.setStop(-1);
        }
      }
    }
    function wheel(e: WheelEvent) {
      e.preventDefault();
      scale(Math.exp(-0.001 * e.deltaY));
    }
    function key(e: KeyboardEvent) {
      if (
        orbit ||
        ![
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
        ].includes(e.code)
      )
        return;
      e.preventDefault();
      if (e.type === "keydown") {
        manualMode();
        keys.add(e.code);
      } else keys.delete(e.code);
    }
    const release = () => {
      keys.clear();
      hold = false;
    };
    const lose = (e: Event) => {
      e.preventDefault();
      if (live) current.current.onFail();
    };
    canvas.addEventListener("webglcontextlost", lose);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", pointer);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", release);
    function render() {
      camera.fov = orbit ? 44 : (panorama ? (w < h ? 94 : 74) : 75) / zoom;
      if (orbit) {
        const extent = Math.max(bounds.w / camera.aspect, bounds.h);
        const r = (extent * (plot ? 2.02 : 1.8)) / zoom;
        camera.position
          .copy(at(focus))
          .add(
            new T.Vector3(
              Math.sin(yaw) * Math.cos(pitch) * r,
              Math.sin(pitch) * r,
              Math.cos(yaw) * Math.cos(pitch) * r,
            ),
          );
        camera.lookAt(at(focus));
      } else {
        const eye =
          approachProgress < 1 ? mid(verge, gate, approachProgress) : pos;
        camera.position.copy(at(eye, 9.5 + sway));
        camera.rotation.set(pitch, yaw, 0, "YXZ");
      }
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      world.globe.position.copy(camera.position);
      world.line.visible = orbit && current.current.edge;
      world.highlights.forEach((mesh, p) => {
        const hover = current.current.hover;
        mesh.visible =
          p === plot ||
          (!!hover && (block ? p === hover : p.block === hover.block));
      });
      renderer.render(world.scene, camera);
      dial.current?.style.setProperty("--yaw", yaw + "rad");
      if (marker.current)
        marker.current.setAttribute(
          "transform",
          "translate(" +
            pos.join(" ") +
            ") rotate(" +
            (-yaw * 180) / Math.PI +
            ")",
        );
      labels.forEach((label, i) => {
        const p = plots[i];
        const coord = at(
          !block ? mid(p.center, plots[i + 1]?.center || p.center) : p.center,
          0.5,
        ).project(camera);
        const x = ((coord.x + 1) * w) / 2,
          y = ((1 - coord.y) * h) / 2;
        label.style.display =
          (!block &&
            (p.number !== "04" || current.current.hover?.block !== p.block)) ||
          x < 0 ||
          x > w ||
          y < 0 ||
          y > h ||
          coord.z > 1 ||
          (plot && p !== plot && current.current.hover !== p) ||
          (!plot && block && p.block !== block)
            ? "none"
            : "";
        label.style.transform =
          "translate(" + x + "px," + y + "px) translate(-50%,-50%)";
      });
    }
    let prev = performance.now(),
      raf = 0;
    function animate(t: number) {
      const dt = Math.min(0.08, (t - prev) * 0.001);
      prev = t;
      const previous = pos;
      if (auto) {
        if (walk) {
          if (approachProgress < 1)
            approachProgress = Math.min(1, approachProgress + dt / 1.75);
          else if (!dest && (pause += dt) > 1.35) {
            if (index === 3) playback(false);
            else step(index + 1, true);
          }
        } else if (panorama) yaw += dt * 0.09;
        else yaw += dt * 0.19;
        dirty = true;
      }
      if (keys.size || hold) {
        yaw += (+keys.has("ArrowLeft") - +keys.has("ArrowRight")) * dt * 1.58;
        if (walk && plot) {
          const f =
            Number(hold || keys.has("KeyW") || keys.has("ArrowUp")) -
            Number(keys.has("KeyS") || keys.has("ArrowDown"));
          const s = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
          const speed = (dt * 9) / Math.max(1, Math.hypot(f, s));
          const q: Point = [
            pos[0] + (s * Math.cos(yaw) - f * Math.sin(yaw)) * speed,
            pos[1] + (-s * Math.sin(yaw) - f * Math.cos(yaw)) * speed,
          ];
          if ((f || s) && inside(mid(insidePoint, q, 1.07), plot)) {
            pos = q;
            current.current.setStop(-1);
          }
        } else
          pitch = clamp(
            pitch + (+keys.has("ArrowUp") - +keys.has("ArrowDown")) * dt,
            -1.3,
            1.3,
          );
        dirty = true;
      }
      if (dest && (!guidedLeg || auto)) {
        const d = distance(pos, dest);
        pos = mid(pos, dest, Math.min(1, (dt * 9) / Math.max(0.01, d)));
        if (!manual) {
          const target = guidedLeg && index === 2 && d > 4 ? initialYaw : aim;
          yaw += angle(target - yaw) * Math.min(1, dt * 2.1);
        }
        if (d < 0.2 && (manual || Math.abs(angle(aim - yaw)) < 0.015))
          dest = undefined;
        dirty = true;
      }
      if (walk && !instant) {
        const moved =
          distance(previous, pos) + (auto && approachProgress < 1 ? dt * 8 : 0);
        stride += moved * 1.22;
        if (moved || Math.abs(sway) > 0.001) {
          sway = T.MathUtils.lerp(
            sway,
            moved ? Math.sin(stride) * 0.17 : 0,
            Math.min(1, dt * 14),
          );
          dirty = true;
        }
      }
      if (dirty) {
        dirty = false;
        render();
      }
      raf = requestAnimationFrame(animate);
    }
    raf = requestAnimationFrame(animate);
    return () => {
      live = false;
      controls.current = null;
      observer.disconnect();
      cancelAnimationFrame(raf);
      canvas.removeEventListener("webglcontextlost", lose);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", pointer);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", release);
      world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, []);
  return (
    <div ref={root} className="landWorld">
      <canvas
        aria-label={props.mode + " view of " + (props.plot?.code || "the site")}
        onPointerLeave={() => props.light()}
      />
      {props.mode === "Panorama" && props.plot && (
        <div className="landMini landPhotoPlan">
          <button aria-expanded={mini} onClick={() => openMini(!mini)}>
            {mini ? "Hide plan" : "Show plan"}
          </button>
          <svg
            style={{ display: mini ? "block" : "none" }}
            role="img"
            aria-label={props.plot.code + " on the master plan, north up"}
            viewBox={[
              props.plot.center[0] - 146,
              props.plot.center[1] - 146,
              292,
              292,
            ].join(" ")}
          >
            <Plate plan />
            <polygon
              points={props.plot.shape.join(" ")}
              fill="#29744f"
              fillOpacity=".86"
              stroke="#114936"
              strokeWidth="3"
            />
            <g ref={marker}>
              <path
                d="M0 0L-37 -43Q0 -64 37 -43Z"
                fill="#ffdb83"
                fillOpacity=".65"
              />
              <path
                d="M0 -23L13 12L0 6L-13 12Z"
                fill="#112739"
                stroke="white"
                strokeWidth="2.5"
              />
            </g>
          </svg>
        </div>
      )}
      {props.mode === "Walk" && props.plot && planBox && (
        <>
          <div className="landMini">
            <button
              aria-expanded={mini}
              onClick={() => {
                openMini(!mini);
                refresh.current();
              }}
            >
              {mini ? "Hide plan" : "Plot plan"}
            </button>
            <svg
              style={{ display: mini ? "block" : "none" }}
              role="group"
              aria-label="Interactive plot plan"
              viewBox={[
                planBox.x - planBox.w / 2 - 14,
                planBox.y - planBox.h / 2 - 15,
                planBox.w + 28,
                planBox.h + 30,
              ].join(" ")}
            >
              <polygon
                points={props.plot.shape.join(" ")}
                fill="#667e55"
                stroke="#ffe7ba"
                strokeWidth={1.4}
              />
              {viewpoints(props.plot).map(([x, y], i) => (
                <g
                  key={i}
                  role="button"
                  aria-label={"Go to " + stopNames[i]}
                  tabIndex={0}
                  onClick={() => props.controls.current?.go?.(i)}
                  onKeyDown={(e) => {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      props.controls.current?.go?.(i);
                    }
                  }}
                >
                  <circle cx={x} cy={y} r="6" stroke="#fff5dd" fill="#102635" />
                  <text
                    x={x}
                    y={y + 2.6}
                    fontSize="7.8"
                    textAnchor="middle"
                    fill="white"
                  >
                    {i + 1}
                  </text>
                </g>
              ))}
              <g ref={marker} pointerEvents="none">
                <path d="M0 -10L5 -5H-5Z" fill="#ffcf77" />
                <circle r="7" stroke="#ffcf77" strokeWidth="2" fill="none" />
              </g>
            </svg>
          </div>
        </>
      )}
      {props.mode === "3D" &&
        plots.map((p) => (
          <span
            data-code={p.code}
            key={p.code}
            className={props.plot === p ? "active" : ""}
          >
            {props.block ? p.code : "Block " + p.block}
          </span>
        ))}
    </div>
  );
}
