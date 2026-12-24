import React, { useEffect, useRef, useState } from "react";
import * as T from "three";
import {
  X,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Map as MapIcon,
  AlertTriangle,
  ArrowUpRight,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { Flat } from "./data";
import { getPlan } from "./floorPlans";
import { roomLabel } from "./labels";
import {
  type ApartmentPanoramaConfig,
  type PanoramaRoom,
} from "./panoramaConfig";
import "./panorama.css";

type Props = {
  flat: Flat;
  config: ApartmentPanoramaConfig;
  initialRoomId?: string;
  close: () => void;
};

const clamp = T.MathUtils.clamp;

function createSphereGeo(aspect: number) {
  // Preserve native image aspect ratio on the sphere without stretching.
  const phiLength = Math.min(Math.PI, (Math.PI * 2) / aspect);
  const phiStart = (Math.PI - phiLength) / 2;
  const geo = new T.SphereGeometry(
    50,
    64,
    48,
    0,
    Math.PI * 2,
    phiStart,
    phiLength,
  );
  geo.scale(-1, 1, 1);
  return { geo, maxPitch: Math.max(0.18, phiLength / 2 - 0.14) };
}

export default function PanoramaTour({
  flat,
  config,
  initialRoomId,
  close,
}: Props) {
  const modalRef = useRef<HTMLDialogElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const hotspotLayerRef = useRef<HTMLDivElement>(null);

  const startRoom =
    config.rooms.find(
      (r) => r.id === initialRoomId || r.planRoomId === initialRoomId,
    ) || config.rooms[0];

  const [roomId, setRoomId] = useState(startRoom.id);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fallbackNote, setFallbackNote] = useState("");
  // Closed by default on phones so the plan never covers the panorama.
  const [showPlan, setShowPlan] = useState(
    () => !matchMedia("(max-width: 820px), (pointer: coarse)").matches,
  );
  const [yawDeg, setYawDeg] = useState(0);
  // Floor-plan panel can be dragged by its header; the offset is clamped to the screen.
  const planBox = useRef<HTMLDivElement | null>(null);
  const planOffset = useRef({ x: 0, y: 0 });
  const planDrag = useRef<{
    id: number;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
  } | null>(null);
  const placePlan = () => {
    const el = planBox.current,
      o = planOffset.current;
    if (!el) return;
    el.style.transform = `translate(${o.x}px, ${o.y}px)`;
    const r = el.getBoundingClientRect(),
      m = 8;
    // Not laid out yet (e.g. inside a dialog that is still closed): nothing to clamp.
    if (!r.width || !r.height) return;
    const dx =
        r.left < m
          ? m - r.left
          : r.right > innerWidth - m
            ? innerWidth - m - r.right
            : 0,
      dy =
        r.top < m
          ? m - r.top
          : r.bottom > innerHeight - m
            ? innerHeight - m - r.bottom
            : 0;
    if (dx || dy) {
      o.x += dx;
      o.y += dy;
      el.style.transform = `translate(${o.x}px, ${o.y}px)`;
    }
  };
  useEffect(() => {
    addEventListener("resize", placePlan);
    return () => removeEventListener("resize", placePlan);
  }, []);

  const currentRoom =
    config.rooms.find((r) => r.id === roomId) || config.rooms[0];
  const currentIndex = config.rooms.findIndex((r) => r.id === currentRoom.id);
  const plan = getPlan(config.apartmentType === "3BHK");

  const apiRef = useRef<{
    goTo: (room: PanoramaRoom) => void;
    reset: () => void;
    zoom: (deltaFov: number) => void;
  } | null>(null);

  useEffect(() => {
    const dialog = modalRef.current!;
    const host = hostRef.current!;
    dialog.showModal();

    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { antialias: true });
    if (!gl) {
      setError("WebGL 2 is unavailable on this device.");
      setLoading(false);
      return () => dialog.close();
    }

    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        canvas,
        context: gl,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      setError("Unable to initialise 3D panorama renderer.");
      setLoading(false);
      return () => dialog.close();
    }

    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    host.appendChild(canvas);

    const scene = new T.Scene();
    scene.background = new T.Color("#0b141a");
    const camera = new T.PerspectiveCamera(70, 1, 0.1, 200);
    camera.position.set(0, 0, 0);

    // Two-layer sphere setup for smooth crossfades with zero black frames
    const matA = new T.MeshBasicMaterial({
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const matB = new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const initGeo = createSphereGeo(startRoom.expectedAspect);
    const meshA = new T.Mesh(initGeo.geo, matA);
    const meshB = new T.Mesh(initGeo.geo.clone(), matB);
    // Align equirectangular U=0.5 (center of image) with yaw=0 (-Z)
    meshA.rotation.y = -Math.PI / 2;
    meshB.rotation.y = -Math.PI / 2;
    scene.add(meshA, meshB);

    let maxPitch = initGeo.maxPitch;
    let yaw = startRoom.initialYaw;
    let pitch = startRoom.initialPitch;
    let targetYaw = yaw;
    let targetPitch = pitch;
    let fov = 70;
    let targetFov = 70;
    let activeIsA = true;
    let fading = false;
    let fadeProgress = 1;
    let activeRoom = startRoom;

    // LRU texture cache (max 4 textures)
    const loader = new T.TextureLoader();
    const cache = new Map<string, { tex: T.Texture; aspect: number }>();
    const inflight = new Map<
      string,
      Promise<{ tex: T.Texture; aspect: number }>
    >();

    function loadRoomTexture(room: PanoramaRoom) {
      const hit = cache.get(room.id);
      if (hit) {
        cache.delete(room.id);
        cache.set(room.id, hit);
        return Promise.resolve(hit);
      }
      const pending = inflight.get(room.id);
      if (pending) return pending;

      const p = new Promise<{ tex: T.Texture; aspect: number }>(
        (resolve, reject) => {
          loader.load(
            room.src,
            (tex) => {
              tex.colorSpace = T.SRGBColorSpace;
              tex.minFilter = T.LinearFilter;
              tex.magFilter = T.LinearFilter;
              tex.generateMipmaps = false;
              const img = tex.image as { width?: number; height?: number };
              const aspect =
                img?.width && img?.height
                  ? img.width / img.height
                  : room.expectedAspect;
              if (cache.size >= 4) {
                const oldestKey = cache.keys().next().value;
                if (oldestKey && oldestKey !== activeRoom.id) {
                  cache.get(oldestKey)?.tex.dispose();
                  cache.delete(oldestKey);
                }
              }
              cache.set(room.id, { tex, aspect });
              inflight.delete(room.id);
              resolve({ tex, aspect });
            },
            undefined,
            (err) => {
              inflight.delete(room.id);
              reject(err);
            },
          );
        },
      );
      inflight.set(room.id, p);
      return p;
    }

    function prefetchNeighbors(room: PanoramaRoom) {
      for (const h of room.hotspots) {
        const next = config.rooms.find((r) => r.id === h.targetRoomId);
        if (next && !cache.has(next.id)) {
          loadRoomTexture(next).catch(() => {});
        }
      }
    }

    let requestToken = 0;
    function applyRoom(room: PanoramaRoom, instant = false) {
      const token = ++requestToken;
      activeRoom = room;
      setError("");
      if (!cache.has(room.id)) setLoading(true);

      loadRoomTexture(room)
        .then(({ tex, aspect }) => {
          if (token !== requestToken) return;
          setLoading(false);
          const { geo, maxPitch: nextMaxPitch } = createSphereGeo(aspect);
          maxPitch = Math.min(0.55, nextMaxPitch);

          if (instant) {
            meshA.geometry.dispose();
            meshA.geometry = geo;
            matA.map = tex;
            matA.opacity = 1;
            matA.needsUpdate = true;
            matB.opacity = 0;
            activeIsA = true;
            fading = false;
          } else {
            const incomingMesh = activeIsA ? meshB : meshA;
            const incomingMat = activeIsA ? matB : matA;
            const outgoingMesh = activeIsA ? meshA : meshB;
            incomingMesh.geometry.dispose();
            incomingMesh.geometry = geo;
            incomingMat.map = tex;
            incomingMat.opacity = 0;
            incomingMat.needsUpdate = true;
            incomingMesh.renderOrder = 2;
            outgoingMesh.renderOrder = 1;
            activeIsA = !activeIsA;
            fading = true;
            fadeProgress = 0;
          }

          yaw = targetYaw = room.initialYaw;
          pitch = targetPitch = clamp(room.initialPitch, -maxPitch, maxPitch);
          prefetchNeighbors(room);
        })
        .catch(() => {
          if (token !== requestToken) return;
          setLoading(false);
          setError(`Failed to load panorama for ${room.name}.`);
        });
    }

    apiRef.current = {
      goTo(room) {
        setRoomId(room.id);
        applyRoom(room, false);
      },
      reset() {
        targetYaw = activeRoom.initialYaw;
        targetPitch = clamp(activeRoom.initialPitch, -maxPitch, maxPitch);
        targetFov = 70;
      },
      zoom(delta) {
        targetFov = clamp(targetFov + delta, 42, 85);
      },
    };

    applyRoom(startRoom, true);

    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // Drag, touch-swipe, pinch-zoom & wheel controls
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;

    const onPointerDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      if (pointers.size === 2) {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [a, b] = Array.from(pointers.values());
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) {
          targetFov = clamp(targetFov - (d - pinchDist) * 0.08, 42, 85);
        }
        pinchDist = d;
        return;
      }
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const sens = (fov / 70) * 0.0032;
      targetYaw -= dx * sens;
      targetPitch = clamp(targetPitch + dy * sens, -maxPitch, maxPitch);
    };
    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchDist = 0;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetFov = clamp(targetFov + e.deltaY * 0.03, 42, 85);
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setError("WebGL context lost. Please reload or switch to 2D plan.");
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("webglcontextlost", onContextLost);

    const lookVec = new T.Vector3();
    const projVec = new T.Vector3();
    let raf = 0;
    let lastTime = performance.now();
    let lastDegUpdate = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const smooth = 1 - Math.exp(-12 * dt);
      yaw += (targetYaw - yaw) * smooth;
      pitch += (targetPitch - pitch) * smooth;
      fov += (targetFov - fov) * smooth;
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }

      const cosP = Math.cos(pitch);
      lookVec.set(Math.sin(yaw) * cosP, Math.sin(pitch), -Math.cos(yaw) * cosP);
      camera.lookAt(lookVec);

      if (fading) {
        fadeProgress = Math.min(1, fadeProgress + dt / 0.35);
        const inMat = activeIsA ? matA : matB;
        const outMat = activeIsA ? matB : matA;
        inMat.opacity = fadeProgress;
        outMat.opacity = 1 - fadeProgress;
        if (fadeProgress >= 1) fading = false;
      }

      renderer.render(scene, camera);

      // Project 3D spherical hotspots to 2D screen coordinates
      const layer = hotspotLayerRef.current;
      if (layer) {
        const w = host.clientWidth;
        const h = host.clientHeight;
        const nodes = layer.children;
        for (let i = 0; i < nodes.length; i++) {
          const el = nodes[i] as HTMLElement;
          const hyaw = Number(el.dataset.yaw || 0);
          const hpitch = Number(el.dataset.pitch || 0);
          const hc = Math.cos(hpitch);
          projVec.set(
            Math.sin(hyaw) * hc * 20,
            Math.sin(hpitch) * 20,
            -Math.cos(hyaw) * hc * 20,
          );
          projVec.project(camera);
          if (projVec.z > 1) {
            el.style.display = "none";
          } else {
            el.style.display = "inline-flex";
            const sx = ((projVec.x + 1) / 2) * w;
            const sy = ((1 - projVec.y) / 2) * h;
            el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
          }
        }
      }

      if (now - lastDegUpdate > 80) {
        lastDegUpdate = now;
        setYawDeg(Math.round((yaw * 180) / Math.PI));
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      for (const { tex } of cache.values()) tex.dispose();
      cache.clear();
      meshA.geometry.dispose();
      meshB.geometry.dispose();
      matA.dispose();
      matB.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      apiRef.current = null;
      dialog.close();
    };
  }, [config, startRoom]);

  const selectRoom = (id: string, note = "") => {
    setFallbackNote(note);
    const target = config.rooms.find((r) => r.id === id);
    if (target) apiRef.current?.goTo(target);
  };

  const prevRoom =
    config.rooms[
      (currentIndex - 1 + config.rooms.length) % config.rooms.length
    ];
  const nextRoom = config.rooms[(currentIndex + 1) % config.rooms.length];

  const activePlanRoom = plan.rooms.find(
    (r) => r.id === currentRoom.planRoomId,
  );
  const cx = activePlanRoom
    ? (activePlanRoom.bounds.x1 + activePlanRoom.bounds.x2) / 2
    : 6;
  const cz = activePlanRoom
    ? (activePlanRoom.bounds.z1 + activePlanRoom.bounds.z2) / 2
    : 4.5;

  return (
    <dialog
      ref={modalRef}
      className="av-pano-dialog"
      aria-label="360-degree panorama tour"
      onCancel={close}
    >
      <div ref={hostRef} className="av-pano-canvas" />

      <div ref={hotspotLayerRef} className="av-pano-hotspots">
        {currentRoom.hotspots.map((h) => (
          <button
            key={`${currentRoom.id}-${h.targetRoomId}`}
            type="button"
            className="av-pano-hotspot"
            data-yaw={h.yaw}
            data-pitch={h.pitch}
            onClick={() => selectRoom(h.targetRoomId)}
          >
            <span className="av-pano-hotspot-dot">
              <ArrowUpRight size={12} />
            </span>
            <span>{h.label}</span>
          </button>
        ))}
      </div>

      <div className="av-pano-hud-top">
        <div className="av-pano-card">
          <div className="av-pano-crumbs">
            {config.apartmentType} · {flat.code} · {currentRoom.name}
          </div>
          <div className="av-pano-title-row">
            <h2 className="av-pano-title">{currentRoom.name}</h2>
            <span className="av-pano-count">
              Room {currentRoom.number} of {config.rooms.length}
            </span>
          </div>
          {currentRoom.aspectFlag && (
            <div className="av-pano-flag" role="status">
              <AlertTriangle size={14} />
              <span>{currentRoom.aspectFlag}</span>
            </div>
          )}
          {fallbackNote && (
            <div className="av-pano-flag" role="status">
              <AlertTriangle size={14} />
              <span>{fallbackNote}</span>
            </div>
          )}
        </div>

        <div className="av-pano-actions">
          <button
            type="button"
            className={`av-pano-btn ${showPlan ? "is-active" : ""}`}
            onClick={() => setShowPlan((v) => !v)}
          >
            <MapIcon size={15} />
            <span className="av-pano-hide-sm">Floor Plan</span>
          </button>
          <button
            type="button"
            className="av-pano-btn"
            aria-label="Zoom in"
            onClick={() => apiRef.current?.zoom(-8)}
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            className="av-pano-btn"
            aria-label="Zoom out"
            onClick={() => apiRef.current?.zoom(8)}
          >
            <ZoomOut size={15} />
          </button>
          <button
            type="button"
            className="av-pano-btn"
            onClick={() => apiRef.current?.reset()}
          >
            <RotateCcw size={15} />
            <span className="av-pano-hide-sm">Reset View</span>
          </button>
          <button type="button" className="av-pano-btn" onClick={close}>
            <X size={15} />
            <span className="av-pano-hide-sm">Exit</span>
          </button>
        </div>
      </div>

      {showPlan && (
        <div
          className="av-pano-floorplan"
          aria-label="Interactive 2D floor plan"
          ref={(el) => {
            planBox.current = el;
            if (el) placePlan();
          }}
        >
          <div
            className="av-pano-fp-head"
            title="Drag to move, double-click to reset"
            onPointerDown={(e) => {
              if (e.button !== 0 || (e.target as HTMLElement).closest("button"))
                return;
              e.currentTarget.setPointerCapture(e.pointerId);
              const o = planOffset.current;
              planDrag.current = {
                id: e.pointerId,
                sx: e.clientX,
                sy: e.clientY,
                ox: o.x,
                oy: o.y,
              };
              e.currentTarget.classList.add("is-dragging");
            }}
            onPointerMove={(e) => {
              const d = planDrag.current;
              if (!d || d.id !== e.pointerId) return;
              planOffset.current = {
                x: d.ox + e.clientX - d.sx,
                y: d.oy + e.clientY - d.sy,
              };
              placePlan();
            }}
            onPointerUp={(e) => {
              planDrag.current = null;
              e.currentTarget.classList.remove("is-dragging");
            }}
            onPointerCancel={(e) => {
              planDrag.current = null;
              e.currentTarget.classList.remove("is-dragging");
            }}
            onDoubleClick={() => {
              planOffset.current = { x: 0, y: 0 };
              placePlan();
            }}
          >
            <span>
              {config.apartmentType} Plan {"\u00b7"} Concept <i>drag to move</i>
            </span>
            <button
              type="button"
              className="av-pano-fp-close"
              aria-label="Minimise floor plan"
              onClick={() => setShowPlan(false)}
            >
              <X size={14} />
            </button>
          </div>
          <svg
            viewBox={`-0.6 -0.8 ${plan.width + 1.8} ${plan.depth + 1.4}`}
            style={{ width: "100%", height: "auto", display: "block" }}
          >
            {/* Room highlights & click targets */}
            {plan.rooms
              .filter((r) => r.zone !== "Service Shaft")
              .map((r) => {
                const panoRoom = config.rooms.find(
                  (pr) => pr.planRoomId === r.id,
                );
                const fbRoom = config.fallbackRooms?.find(
                  (fb) => fb.planRoomId === r.id,
                );
                const isActive = currentRoom.planRoomId === r.id;
                const b = r.bounds;
                return (
                  <g
                    key={r.id}
                    style={{
                      cursor: panoRoom || fbRoom ? "pointer" : "default",
                    }}
                    onClick={() => {
                      if (panoRoom) selectRoom(panoRoom.id);
                      else if (fbRoom)
                        selectRoom(fbRoom.targetRoomId, fbRoom.note);
                    }}
                  >
                    <rect
                      x={b.x1}
                      y={b.z1}
                      width={b.width_m}
                      height={b.depth_m}
                      fill={
                        isActive
                          ? "rgba(201, 162, 107, 0.36)"
                          : "rgba(255, 255, 255, 0.05)"
                      }
                      stroke={isActive ? "#c9a26b" : "rgba(255,255,255,0.12)"}
                      strokeWidth={isActive ? 0.08 : 0.03}
                    />
                  </g>
                );
              })}

            {/* OTS Cross Hatch */}
            <line
              x1={plan.otsHatch[0]}
              y1={plan.otsHatch[1]}
              x2={plan.otsHatch[2]}
              y2={plan.otsHatch[3]}
              stroke="rgba(255,255,255,0.3)"
              strokeWidth={0.04}
            />
            <line
              x1={plan.otsHatch[2]}
              y1={plan.otsHatch[1]}
              x2={plan.otsHatch[0]}
              y2={plan.otsHatch[3]}
              stroke="rgba(255,255,255,0.3)"
              strokeWidth={0.04}
            />

            {/* Architectural furniture outlines */}
            {plan.furniture.map((f, i) => (
              <rect
                key={`f-${i}`}
                x={f.x}
                y={f.z}
                width={f.w}
                height={f.d}
                rx={0.04}
                fill="rgba(247, 242, 232, 0.14)"
                stroke="rgba(247, 242, 232, 0.32)"
                strokeWidth={0.03}
                pointerEvents="none"
              />
            ))}

            {/* Walls & Balcony rail */}
            {[...plan.extWalls, ...plan.intWalls].map(([x1, z1, x2, z2], i) => (
              <rect
                key={i}
                x={x1}
                y={z1}
                width={x2 - x1}
                height={z2 - z1}
                fill="#d8d0c3"
              />
            ))}
            <rect
              x={plan.balconyRail[0]}
              y={plan.balconyRail[1]}
              width={plan.balconyRail[2] - plan.balconyRail[0]}
              height={plan.balconyRail[3]}
              fill="#7ea3b0"
            />

            {/* Windows & Sliding Glass */}
            {plan.windows.map((win) => (
              <rect
                key={win.id}
                x={win.x1}
                y={win.z1}
                width={win.x2 - win.x1}
                height={win.z2 - win.z1}
                fill={win.type === "sliding" ? "#5fa8d3" : "#95c4cc"}
              />
            ))}

            {/* Doors & swing arcs */}
            {plan.doors.map((d) => {
              const x2 =
                d.dir === "up-right"
                  ? d.hx
                  : d.dir === "left-down"
                    ? d.hx - d.w
                    : d.hx + d.w;
              const z2 = d.dir === "up-right" ? d.hz - d.w : d.hz;
              const xA = d.dir === "up-right" ? d.hx + d.w : d.hx;
              const zA = d.dir === "up-right" ? d.hz : d.hz + d.w;
              const sw = d.dir === "left-down" ? 0 : 1;
              return (
                <g key={d.id} pointerEvents="none">
                  <path
                    d={`M ${xA} ${zA} A ${d.w} ${d.w} 0 0 ${sw} ${x2} ${z2}`}
                    fill="none"
                    stroke="rgba(247,242,232,0.45)"
                    strokeWidth={0.03}
                    strokeDasharray="0.1,0.08"
                  />
                  <line
                    x1={d.hx}
                    y1={d.hz}
                    x2={x2}
                    y2={z2}
                    stroke="#f7f2e8"
                    strokeWidth={0.06}
                  />
                </g>
              );
            })}

            {/* Room names, written inside each room */}
            {plan.rooms
              .filter((r) => r.zone !== "Service Shaft")
              .map((r) => {
                const isActive = currentRoom.planRoomId === r.id;
                const lines = roomLabel(r.name);
                const size = Math.min(
                  0.5,
                  Math.max(
                    0.3,
                    (r.bounds.width_m * 0.88) /
                      (Math.max(...lines.map((l) => l.length)) * 0.56),
                  ),
                );
                const rx = (r.bounds.x1 + r.bounds.x2) / 2;
                const rz =
                  (r.bounds.z1 + r.bounds.z2) / 2 + (isActive ? 0.8 : 0.1);
                return (
                  <text
                    key={`lbl-${r.id}`}
                    x={rx}
                    y={rz - (lines.length - 1) * size * 0.55}
                    textAnchor="middle"
                    fontSize={size}
                    className={
                      isActive ? "av-pano-label active" : "av-pano-label"
                    }
                    pointerEvents="none"
                  >
                    {lines.map((line, i) => (
                      <tspan key={line} x={rx} dy={i ? size * 1.15 : 0}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                );
              })}

            {/* North Direction Indicator */}
            <g transform={`translate(${plan.width + 0.65}, 0.65)`}>
              <circle
                cx={0}
                cy={0}
                r={0.42}
                fill="rgba(11,20,26,0.9)"
                stroke="#c9a26b"
                strokeWidth={0.04}
              />
              <polygon
                points="0,-0.32 0.12,0.16 0,0.06 -0.12,0.16"
                fill="#c9a26b"
              />
              <text
                x={0}
                y={-0.52}
                fontSize={0.3}
                fontWeight={700}
                fill="#c9a26b"
                textAnchor="middle"
              >
                N
              </text>
            </g>

            {/* Where you are: view wedge, then a person on a warm pin */}
            <g transform={`translate(${cx}, ${cz - 0.4})`}>
              <g transform={`rotate(${yawDeg + currentRoom.compassOffsetDeg})`}>
                <path
                  d="M 0 0 L -0.8 -1.7 A 1.9 1.9 0 0 1 0.8 -1.7 Z"
                  fill="rgba(224, 108, 88, 0.4)"
                />
              </g>
              <circle
                r="0.5"
                fill="#d9573f"
                stroke="#fff8ea"
                strokeWidth="0.08"
              />
              <circle cx="0" cy="-0.17" r="0.125" fill="#fff8ea" />
              <path
                d="M -0.26 0.32 C -0.26 0.01 -0.13 -0.01 0 -0.01 C 0.13 -0.01 0.26 0.01 0.26 0.32 Z"
                fill="#fff8ea"
              />
            </g>
          </svg>
        </div>
      )}

      <div className="av-pano-hud-bottom">
        <div className="av-pano-nav-group">
          <button
            type="button"
            className="av-pano-btn"
            onClick={() => selectRoom(prevRoom.id)}
          >
            <ChevronLeft size={15} />
            <span>{prevRoom.name}</span>
          </button>
          <button
            type="button"
            className="av-pano-btn"
            onClick={() => selectRoom(nextRoom.id)}
          >
            <span>{nextRoom.name}</span>
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {(loading || error) && (
        <div className="av-pano-status" role="status">
          {error || `Loading ${currentRoom.name}…`}
        </div>
      )}
    </dialog>
  );
}
