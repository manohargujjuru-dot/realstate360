import { useLayoutEffect, useRef, useState } from "react";
import * as T from "three";
import { ArrowUpRight } from "lucide-react";
import aerial from "./aerial.webp";
import { photoWorld } from "./photoWorld";
import { panoramaYaw } from "./stopPhotos";
import { at, buildWorld } from "./world";
import {
  byBlock,
  plots,
  frame,
  mid,
  distance,
  inside,
  siteStops,
  stopYaw,
  blockCentre,
  blocks,
  type Plot,
  type Point,
} from "./data";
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
  // Viewpoints come from the shared plot geometry (see siteStops in data.ts).
  const stopList = siteStops(props.block, props.plot);
  const stopNames = stopList.map((s) => s.name);
  // The plan card always frames the whole block (the selected plot is highlighted).
  const planItems = props.block ? byBlock(props.block) : props.plot ? [props.plot] : [];
  const planBox = planItems.length ? frame(planItems) : null;
  const pad = 46;
  const planW = planBox ? planBox.w + pad * 2 : 1,
    planH = planBox ? planBox.h + pad * 2 : 1;
  // Card is 230 px wide (170 on phones); height follows the block's shape.
  const cardW = typeof window !== "undefined" && window.innerWidth <= 820 ? 170 : 230;
  const cardH = Math.round(Math.min(220, Math.max(96, (cardW * planH) / planW)));
  const pano = props.mode === "Panorama";
  // A single plot opens that plot's own panorama (plan-views/<code>.webp); a whole
  // block opens the site-model 360° built from the shared coordinates.
  const photo = pano && !!props.plot;
  // Floating labels for the 360° view: blocks, plot codes, frontage roads, compass.
  const tags: { text: string; kind: string; pt?: Point; y?: number; dir?: Point }[] = pano && !photo
    ? [
        ...blocks.map((b) => ({ text: "Block " + b, kind: "block", pt: blockCentre(b), y: 26 })),
        ...(props.block ? byBlock(props.block) : []).map((p) => ({
          text: p.code,
          kind: p === props.plot ? "plot active" : "plot",
          pt: p.center,
          y: 7,
        })),
        ...siteStops(props.block)
          .filter((s) => s.road)
          .map((s) => ({ text: s.name + " · " + s.road + " ft", kind: "road", pt: s.at, y: 2 })),
        ...([["N", [0, -1]], ["E", [1, 0]], ["S", [0, 1]], ["W", [-1, 0]]] as const).map(
          ([text, dir]) => ({ text, kind: "compass", dir: [dir[0], dir[1]] as Point }),
        ),
      ]
    : [];
  const tagData = useRef(tags);
  tagData.current = tags;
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
    const tagEls = Array.from(el.querySelectorAll<HTMLElement>("[data-tag]"));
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
    renderer.shadowMap.type = orbit ? T.PCFShadowMap : T.PCFSoftShadowMap;
    if (!orbit) {
      // Filmic tone mapping: camera-like highlight roll-off and contrast.
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
    }
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    let live = true,
      dirty = true;
    refresh.current = () => {
      dirty = true;
    };
    // The 360° view renders the same site model as the aerial and 3D views,
    // from eye level at the selected block or plot, so its surroundings match.
    const pano = mode === "Panorama";
    const photo = pano && !!plot;
    const firstStop = siteStops(block, plot)[0]?.at;
    const world = photo
      ? photoWorld(refresh.current, props.onFail, plot!)
      : buildWorld(plot, !orbit, refresh.current, firstStop);
    const camera = new T.PerspectiveCamera(50, 1, orbit ? 1 : 0.35, 12500);
    const bounds = frame(plot ? [plot] : block ? byBlock(block) : plots);
    const focus: Point = [bounds.x, bounds.y];
    const insidePoint = plot?.center || focus;
    const approach = plot?.edge || focus;
    const stops = siteStops(block, plot);
    const points = !orbit && stops.length ? stops.map((s) => s.at) : [focus];
    const aims = stops.map(stopYaw);
    const gate = photo ? insidePoint : points[0],
      hotspots = [...el.querySelectorAll<HTMLButtonElement>("[data-stop]")];
    const initialYaw = photo
      ? panoramaYaw(plot!)
      : aims.length
        ? aims[0]
        : Math.atan2(approach[0] - insidePoint[0], approach[1] - insidePoint[1]);
    // Plot panoramas are north-centred equirectangular images.
    if (photo) world.globe.rotation.y = -Math.PI / 2;
    const initialPitch = orbit ? (plot ? 1.04 : 1.13) : photo ? -0.14 : pano ? -0.05 : -0.12;
    const last = points.length - 1;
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
      if (on && pano && !photo && index === last) step(0, true);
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
      aim = aims[i] ?? initialYaw;
      if ((walk || pano) && (!instant || guide)) dest = points[i];
      else {
        pos = points[i];
        yaw = aim;
        dest = undefined;
      }
      pitch = initialPitch;
      dirty = true;
    }
    function scale(factor: number) {
      zoom = clamp(zoom * factor, 0.72, orbit ? 3.8 : photo ? 1.65 : 2.4);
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
      camera.fov = orbit ? 44 : (photo ? (w < h ? 94 : 74) : pano ? (w < h ? 92 : 72) : 75) / zoom;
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
      hotspots.forEach((button, i) => {
        const q = at(points[i], 1.4).project(camera);
        const visible =
          q.z < 1 &&
          q.z > 0 &&
          Math.abs(q.x) < 0.82 &&
          Math.abs(q.y) < 0.7 &&
          distance(pos, points[i]) > 7 &&
          (plot
            ? index === 1
              ? i === 0
              : index === 2
                ? i === 3
                : i === 1
            : i !== index);
        button.hidden = !visible;
        if (visible) {
          button.style.left = (q.x + 1) * 50 + "%";
          button.style.top = (1 - q.y) * 50 + "%";
        }
      });
      tagEls.forEach((tag, i) => {
        const t = tagData.current[i];
        if (!t) return;
        const v = t.dir
          ? at([pos[0] + t.dir[0] * 900, pos[1] + t.dir[1] * 900], 150)
          : at(t.pt!, t.y);
        const far = t.pt ? distance(pos, t.pt) : 0;
        const q = v.project(camera);
        const x = ((q.x + 1) * w) / 2,
          y = ((1 - q.y) * h) / 2;
        const hide =
          q.z > 1 || x < -40 || x > w + 40 || y < -20 || y > h + 20 ||
          (t.kind.startsWith("plot") && (far > 260 || far < 45)) ||
          (t.kind === "road" && far < 12) ||
          (t.kind === "block" && far < 60);
        tag.style.display = hide ? "none" : "";
        if (!hide)
          tag.style.transform =
            "translate(" + x + "px," + y + "px) translate(-50%,-50%)";
      });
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
            if (index === last) playback(false);
            else step(index + 1, true);
          }
        } else if (photo) yaw += dt * 0.09;
        else if (pano) {
          if (dest) pause = 0;
          else {
            pause += dt;
            // Guided visit: turn a full circle at each stop, then move on.
            if (!instant) yaw = aim + (pause / 7) * Math.PI * 2;
          }
          if (pause > 7) {
            if (index === last) playback(false);
            else step(index + 1, true);
          }
        } else yaw += dt * 0.19;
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
        // Walking pace in the walkthrough; a quicker glide between 360° stops.
        const pace = pano ? Math.max(45, d * 2.2) : 9;
        pos = mid(pos, dest, Math.min(1, (dt * pace) / Math.max(0.01, d)));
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
    <div ref={root} className={"landWorld" + (props.mode === "3D" || photo ? "" : " landLens")}>
      <canvas
        aria-label={props.mode + " view of " + (props.plot?.code || "the site")}
        onPointerLeave={() => props.light()}
      />
      {photo && props.plot && (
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
            <image href="./plots-plan.webp" width="1344" height="756" />
            <polygon
              points={props.plot.shape.join(" ")}
              fill="#29744f"
              fillOpacity=".86"
              stroke="#114936"
              strokeWidth="3"
            />
            <g ref={marker}>
              <path d="M0 0L-37 -43Q0 -64 37 -43Z" fill="#ffdb83" fillOpacity=".65" />
              <path d="M0 -23L13 12L0 6L-13 12Z" fill="#112739" stroke="white" strokeWidth="2.5" />
            </g>
          </svg>
        </div>
      )}
      {props.mode !== "3D" && !photo && planBox && stopList.length > 0 && (
        <>
          <div className="landMini">
            <button
              aria-expanded={mini}
              onClick={() => {
                openMini(!mini);
                refresh.current();
              }}
            >
              {mini ? "Hide plan" : "Block plan"}
            </button>
            {/* Same aerial plate and coordinates as the aerial view. */}
            <svg
              style={{ display: mini ? "block" : "none", width: cardW, height: cardH }}
              role="group"
              aria-label="Aerial position map"
              preserveAspectRatio="xMidYMid meet"
              viewBox={[
                planBox.x - planW / 2,
                planBox.y - planH / 2,
                planW,
                planH,
              ].join(" ")}
            >
              <image href={aerial} x="0" y="0" width="1344" height="756" preserveAspectRatio="none" />
              {(props.block ? byBlock(props.block) : planItems).map((p) => (
                <polygon
                  key={p.code}
                  points={p.shape.join(" ")}
                  fill={p === props.plot ? "#ffcb5155" : "transparent"}
                  stroke={p === props.plot ? "#ffe7ba" : "#ffe7ba88"}
                  strokeWidth={p === props.plot ? 1.6 : 0.8}
                />
              ))}
              {stopList.map(({ at: [x, y] }, i) => (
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
                  <circle cx={x} cy={y} r={props.plot ? 7 : 11} stroke="#fff5dd" fill="#102635" />
                  <text
                    x={x}
                    y={y + (props.plot ? 3 : 4.4)}
                    fontSize={props.plot ? 9 : 13}
                    textAnchor="middle"
                    fill="white"
                  >
                    {i + 1}
                  </text>
                </g>
              ))}
              <g ref={marker} pointerEvents="none">
                <g transform="scale(1.6)">
                  <path d="M0 0L-7 -16A17 17 0 0 1 7 -16Z" fill="#ffcf7766" />
                  <path d="M0 -10L5 -5H-5Z" fill="#ffcf77" />
                  <circle r="7" stroke="#ffcf77" strokeWidth="2" fill="#10263588" />
                </g>
              </g>
            </svg>
          </div>
          {pano && !photo &&
            stopNames.map((label, i) => (
              <button
                hidden
                key={i}
                data-stop={i}
                className="landHot"
                onClick={() => props.controls.current?.go?.(i)}
              >
                {label}
                <ArrowUpRight size={14} />
              </button>
            ))}
        </>
      )}
      {tags.map((t, i) => (
        <span key={i} data-tag={i} className={"landTag " + t.kind} style={{ display: "none" }}>
          {t.text}
        </span>
      ))}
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
