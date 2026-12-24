import { useEffect, useRef, useState } from "react";
import * as T from "three";
import {
  X,
  Play,
  Pause,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Minus,
  Plus,
  Move3d,
  Map as MapIcon,
} from "lucide-react";
import type { Flat } from "./data";
import { furnished } from "./home";
import { landscape } from "./estate";
import { entrance } from "./Entry";
import { Bearing } from "./Bearing";
import { point } from "./route";
import { getPlan } from "./floorPlans";
import { roomLabel } from "./labels";

type Options = {
  flat: Flat | null;
  block?: string;
  close: () => void;
  choose: (tower: string) => void;
};
type Action = (type: string, value?: number | string) => void;
const clamp = T.MathUtils.clamp;
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export default function Visit({ flat, block, close, choose }: Options) {
  const dial = useRef<HTMLDivElement>(null);
  const mapMarker = useRef<SVGGElement>(null);
  const mapCone = useRef<SVGGElement>(null);
  // Floor-plan panel: the visitor can drag it anywhere. The offset is kept
  // while the walkthrough is open and clamped so it never leaves the screen.
  const mapBox = useRef<HTMLDivElement | null>(null);
  const mapOffset = useRef({ x: 0, y: 0 });
  const mapDrag = useRef<{
    id: number;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
  } | null>(null);
  const placeMap = () => {
    const el = mapBox.current,
      o = mapOffset.current;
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
    addEventListener("resize", placeMap);
    return () => removeEventListener("resize", placeMap);
  }, []);
  const [entering, setEntering] = useState(false);
  const modal = useRef<HTMLDialogElement>(null),
    host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Preparing the view…"),
    [rooms, setRooms] = useState<string[]>([]),
    [current, setCurrent] = useState(-1),
    [playing, setPlaying] = useState(false);
  const [pausedView, setPausedView] = useState(false);
  // The floor plan starts closed on phones so it never covers the view.
  const [planOpen, setPlanOpen] = useState(
    () => !matchMedia("(max-width: 820px), (pointer: coarse)").matches,
  );
  const [activeRoom, setActiveRoom] = useState("");
  const send = useRef<Action>(() => {});
  const pick = useRef(choose);
  pick.current = choose;
  const floorPlan = flat ? getPlan(flat.beds === 3) : null;
  const mirrored = flat?.pos === 2 || flat?.pos === 3;
  useEffect(() => {
    const dialog = modal.current!,
      el = host.current!;
    dialog.showModal();
    let disposed = false,
      frame = 0;
    const clean: (() => void)[] = [];
    const controller = new AbortController(),
      opts = { signal: controller.signal };
    async function init() {
      const renderer = new T.WebGLRenderer({
        antialias: false,
        powerPreference: "high-performance",
      });
      const canvas = renderer.domElement;
      clean.push(() => {
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
      });
      const gl = renderer.getContext(),
        debug = gl.getExtension("WEBGL_debug_renderer_info");
      const software =
        debug &&
        /swiftshader|llvmpipe|basic render driver/i.test(
          gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
        );
      renderer.shadowMap.enabled = !software;
      renderer.shadowMap.type = T.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      const scene = new T.Scene(),
        camera = new T.PerspectiveCamera(62, 1, 0.038, 800);
      const outside = !flat;
      const world = await landscape(scene, outside, flat?.level ?? 0, block);
      if (disposed) {
        world.dispose();
        return;
      }
      clean.push(world.dispose);
      const mirror = flat?.pos === 2 || flat?.pos === 3;
      const home = flat ? furnished(scene, flat.beds === 3, mirror) : null;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const entry =
        home && flat
          ? entrance(
              scene,
              mirror ? home.w - home.entryX : home.entryX,
              flat.code,
              mirror,
            )
          : null;
      if (entry) clean.push(entry.dispose);
      // The entrance door always opens at the start, whatever the motion setting;
      // "Skip entry" is available during it.
      let entering = !!entry,
        enterAt: number | null = null,
        lastStep = 0;
      setEntering(entering);
      entry?.swing(entering ? 0 : 1);
      if (home && software) home.fill.intensity = 3;
      if (home) clean.push(home.dispose);
      const nav = home?.nav,
        stops = nav?.stops ?? [];
      setRooms(stops.map((r) => r.name));
      setActiveRoom(stops[0]?.id ?? "");
      const pos = stops[0]?.p.clone() ?? point(0, 0);
      let yaw = 0,
        pitch = outside ? 0.29 : -0.13,
        aimYaw = yaw,
        aimPitch = pitch;
      let zoom = 1,
        aimZoom = 1,
        radius = 105,
        auto = false,
        held = false,
        paused = false;
      let distance = 0,
        speed = 0,
        goal = -1,
        dwell = 0,
        guided = false,
        manualLook = false,
        dirty = true;
      let route:
        ReturnType<NonNullable<typeof nav>["path"]>[number] | undefined;
      const keys = new Set<string>(),
        virtual = new Set<string>(),
        velocity = point(0, 0);
      function finishEntry() {
        if (!entry || !nav) return;
        entering = false;
        setEntering(false);
        entry.swing(1);
        pos.set(stops[0].p.x, 8.3);
        aimPitch = pitch = -0.085;
        aimYaw = yaw = 0;
        dirty = true;
      }
      function travel(end: T.Vector2, index = -1) {
        if (!nav) return;
        route = nav.path(pos, end)[0];
        if (!route) {
          stop();
          return;
        }
        distance = 0;
        manualLook = false;
        face(route.at(Math.min(route.length, 0.55)).sub(pos));
        goal = index;
        dwell = 0;
        paused = false;
        setPausedView(false);
        setCurrent(index);
        setPlaying(!!route);
        dirty = true;
      }
      function stop() {
        route = undefined;
        guided = false;
        dwell = 0;
        goal = -1;
        paused = false;
        setPausedView(false);
        speed = 0;
        setPlaying(false);
        setCurrent(-1);
      }
      function act(type: string, n: number | string = 0) {
        dirty = true;
        if (type === "replay" && entry) {
          stop();
          clearKeys();
          manualLook = false;
          entering = true;
          enterAt = null;
          setEntering(true);
          entry.swing(0);
          return;
        }
        if (entering) finishEntry();
        if (type === "room") {
          guided = false;
          const index = Number(n);
          if (stops[index]) travel(stops[index].p, index);
        }
        if (type === "walk") {
          held = Number(n) !== 0;
          if (held) stop();
        }
        if (type === "move") {
          if (n === "stop") virtual.clear();
          else virtual.add(String(n));
          if (n !== "stop") stop();
        }
        if (type === "lock") {
          try {
            void canvas.requestPointerLock();
          } catch {}
        }
        if (type === "zoom") aimZoom = clamp(aimZoom * Number(n), 0.65, 1.65);
        if (type === "reset") {
          aimYaw = yaw - angle(yaw);
          aimPitch = 0.29;
          aimZoom = 1;
          auto = false;
          setPlaying(false);
        }
        if (type === "toggle") {
          if (outside) {
            auto = !auto;
            setPlaying(auto);
          } else if (route || dwell > 0) {
            paused = !paused;
            setPlaying(!paused);
            setPausedView(paused);
          } else {
            guided = true;
            travel(stops[1].p, 1);
          }
        }
      }
      send.current = act;
      const resize = () => {
        const w = el.clientWidth,
          h = el.clientHeight;
        if (!w || !h) return;
        camera.aspect = w / h;
        camera.fov = outside ? 42 : clamp(75 - camera.aspect * 10, 52, 73);
        radius = Math.max(
          108,
          54 / (Math.tan((Math.PI * camera.fov) / 360) * camera.aspect) + 16,
        );
        if (outside && radius > 180) {
          camera.fov = T.MathUtils.radToDeg(
            2 * Math.atan(54 / (164 * camera.aspect)),
          );
          radius = 180;
        }
        if (outside && block)
          radius = Math.max(
            73,
            18 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 10,
          );
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(
          Math.min(
            devicePixelRatio,
            1.35,
            Math.sqrt((software ? 215000 : 1030000) / (w * h)),
          ),
        );
        renderer.setSize(w, h);
        dirty = true;
      };
      const observer = new ResizeObserver(resize);
      observer.observe(el);
      clean.push(() => observer.disconnect());
      el.appendChild(canvas);
      resize();
      const clearKeys = () => {
        held = false;
        keys.clear();
        virtual.clear();
        velocity.set(0, 0);
      };
      window.addEventListener("blur", clearKeys, opts);
      document.addEventListener("visibilitychange", clearKeys, opts);
      document.addEventListener(
        "keydown",
        (e) => {
          if (
            ![
              "KeyW",
              "KeyS",
              "KeyA",
              "KeyD",
              "ArrowUp",
              "ArrowDown",
              "ArrowLeft",
              "ArrowRight",
            ].includes(e.code) ||
            e.altKey ||
            e.ctrlKey ||
            e.metaKey
          )
            return;
          e.preventDefault();
          if (entering) finishEntry();
          keys.add(e.code);
          if (outside) {
            auto = false;
            setPlaying(false);
          } else if (!["ArrowLeft", "ArrowRight"].includes(e.code)) stop();
        },
        opts,
      );
      document.addEventListener("keyup", (e) => keys.delete(e.code), opts);
      document.addEventListener(
        "mousemove",
        (e) => {
          if (document.pointerLockElement !== canvas) return;
          aimYaw -= e.movementX * 0.002;
          aimPitch = clamp(aimPitch + e.movementY * 0.002, -1.1, 1.1);
          manualLook = true;
          dirty = true;
        },
        opts,
      );
      const pointers = new Map<number, T.Vector2>();
      let origin = point(0, 0),
        drag = false,
        pinch = 0;
      canvas.onpointerdown = (e) => {
        if (entering) {
          finishEntry();
          return;
        }
        canvas.setPointerCapture(e.pointerId);
        origin = point(e.clientX, e.clientY);
        pointers.set(e.pointerId, origin.clone());
        drag = pointers.size > 1;
        if (drag) {
          const [a, b] = Array.from(pointers.values());
          pinch = a.distanceTo(b);
        }
      };
      canvas.onpointermove = (e) => {
        const prev = pointers.get(e.pointerId);
        if (!prev) return;
        const here = point(e.clientX, e.clientY);
        if (!drag && here.distanceTo(origin) < 4) return;
        drag = true;
        dirty = true;
        manualLook = true;
        if (!outside && guided) stop();
        if (outside) {
          auto = false;
          setPlaying(false);
        }
        if (pointers.size > 1) {
          prev.copy(here);
          const [a, b] = Array.from(pointers.values()),
            d = a.distanceTo(b);
          if (outside && pinch > 0) act("zoom", d / pinch);
          pinch = d;
          return;
        }
        const k = 3.5 / Math.max(canvas.clientWidth, 500);
        aimYaw -= (here.x - prev.x) * k;
        aimPitch = clamp(
          aimPitch + (here.y - prev.y) * k,
          outside ? 0.08 : -1.1,
          outside ? 0.88 : 1.1,
        );
        prev.copy(here);
      };
      canvas.onpointercancel = (e) => pointers.delete(e.pointerId);
      canvas.onpointerup = (e) => {
        if (!pointers.has(e.pointerId)) return;
        pointers.delete(e.pointerId);
        if (drag || pointers.size) return;
        const r = canvas.getBoundingClientRect(),
          ray = new T.Raycaster();
        ray.setFromCamera(
          point(
            ((e.clientX - r.left) / r.width) * 2 - 1,
            1 - ((e.clientY - r.top) / r.height) * 2,
          ),
          camera,
        );
        if (outside) {
          const hit = ray.intersectObjects(world.picks, false)[0];
          if (hit) pick.current(hit.object.userData.tower);
        } else if (home && ray.ray.direction.y < -0.06) {
          const p = ray.ray.intersectPlane(
            new T.Plane(new T.Vector3(0, 1, 0), -0.02),
            new T.Vector3(),
          );
          if (p && p.x >= 0 && p.x <= home.w && p.z >= 0 && p.z <= 9.6) {
            guided = false;
            travel(point(mirror ? home.w - p.x : p.x, p.z));
          }
        }
      };
      canvas.onwheel = (e) => {
        e.preventDefault();
        if (outside) act("zoom", Math.exp(-e.deltaY * 0.001));
      };
      canvas.addEventListener(
        "webglcontextlost",
        () => {
          if (!disposed)
            setStatus("3D view interrupted. Close and reopen to try again.");
        },
        opts,
      );
      function face(v: T.Vector2) {
        if (v.lengthSq() > 0.0001)
          aimYaw += angle(Math.atan2((mirror ? 1 : -1) * v.x, -v.y) - aimYaw);
      }
      const down = (...codes: string[]) => +codes.some((k) => keys.has(k));
      let last = performance.now(),
        samples = 0,
        elapsed = 0,
        rendered = 0,
        roomCheckAt = 0,
        activeMapRoom = stops[0]?.id ?? "";
      const strideOffset = new T.Vector2();
      // Use elapsed time, including on devices which cannot draw every frame.
      const entryDuration = 3050;
      function enter(now: number) {
        if (!entry || !home) return;
        enterAt ??= now;
        const t = clamp((now - enterAt) / entryDuration, 0, 1);
        const follow = T.MathUtils.smootherstep(t, 0.31, 1);
        const approach = T.MathUtils.smootherstep(t, 0, 0.49);
        const step = Math.sin(t * 19) * Math.sin(t * Math.PI);
        entry.swing(t);
        camera.position.set(
          (mirror ? 6 : home.w - 6) +
            (mirror ? -1 : 1) * (0.16 * (1 - approach)) +
            0.011 * step,
          1.59 + 0.017 * step,
          11.19 - 0.64 * approach - 2.25 * follow,
        );
        camera.rotation.set(
          -0.085 - 0.125 * (1 - follow),
          (mirror ? -1 : 1) * 0.055 * (1 - approach),
          0,
          "YXZ",
        );
        home.fill.position.set(
          camera.position.x,
          2.34,
          camera.position.z - 0.47,
        );
        if (t >= 1) {
          finishEntry();
          guided = true;
          travel(stops[1].p, 1);
        }
      }
      document.addEventListener(
        "visibilitychange",
        () => {
          last = performance.now();
        },
        opts,
      );

      const tick = (now: number) => {
        if (disposed) return;
        const dt = clamp((now - last) / 1000, 0, 0.17);
        if (entering) {
          enter(now);
          dirty = true;
        }
        last = now;
        const turn = down("ArrowLeft") - down("ArrowRight");
        if (turn) {
          aimYaw += turn * dt * 1.3;
          manualLook = true;
          dirty = true;
        }
        if (outside) {
          if (auto) {
            aimYaw += dt * 0.095;
            dirty = true;
          }
          const direction = down("KeyA") - down("KeyD");
          aimYaw += direction * dt * 1.3;
          aimPitch = clamp(
            aimPitch +
              (down("ArrowUp", "KeyW") - down("ArrowDown", "KeyS")) * dt * 0.48,
            0.08,
            0.88,
          );
        } else if (home && nav && !entering) {
          if (home.doors.update(pos.x, pos.y, dt)) dirty = true;
          if (route && !paused) {
            const remain = route.length - distance;
            // Turn toward the next doorway before moving out of a room.
            const headingError = manualLook ? 0 : Math.abs(angle(aimYaw - yaw));
            const stride =
              1.12 * (1 - T.MathUtils.smoothstep(headingError, 0.22, 1.48));
            speed = Math.min(
              Math.max(stride, speed - dt * 1.8),
              speed + dt * 1.15,
              Math.sqrt(Math.max(0, remain * 1.9)),
            );
            distance = Math.min(route.length, distance + speed * dt);
            pos.copy(route.at(distance));
            dirty = true;
            if (!manualLook) {
              const ahead = route.at(distance + 0.86).sub(pos);
              face(ahead);
              if (goal >= 0 && remain < 1.3) {
                const target = stops[goal].look.clone().sub(pos);
                const heading = Math.atan2(
                  (mirror ? 1 : -1) * target.x,
                  -target.y,
                );
                aimYaw +=
                  angle(heading - aimYaw) *
                  T.MathUtils.smootherstep(1 - remain / 1.3, 0, 1);
              }
              aimPitch = goal === stops.length - 1 ? -0.07 : -0.175;
            }
            if (route.length - distance < 0.003) {
              pos.copy(route.at(route.length));
              speed = 0;
              route = undefined;
              if (guided && goal + 1 < stops.length) dwell = 2.35;
              else {
                guided = false;
                setPlaying(false);
              }
            }
          } else if (dwell > 0 && !paused) {
            dwell -= dt;
            if (dwell <= 0) travel(stops[goal + 1].p, goal + 1);
          }
          const forward =
              Math.max(
                held || virtual.has("forward") ? 1 : 0,
                down("KeyW", "ArrowUp"),
              ) -
              Math.max(
                virtual.has("backward") ? 1 : 0,
                down("KeyS", "ArrowDown"),
              ),
            side =
              Math.max(virtual.has("right") ? 1 : 0, down("KeyD")) -
              Math.max(virtual.has("left") ? 1 : 0, down("KeyA"));
          const v = point(
            side * Math.cos(yaw) - forward * Math.sin(yaw),
            -forward * Math.cos(yaw) - side * Math.sin(yaw),
          )
            .normalize()
            .multiplyScalar(1.25);
          if (mirror) v.x *= -1;
          if (route) velocity.set(0, 0);
          else velocity.lerp(v, 1 - Math.exp(-dt * 9));
          if (velocity.lengthSq() > 0.0001) {
            const x = pos.x + velocity.x * dt,
              z = pos.y + velocity.y * dt;
            if (nav.clear(x, pos.y)) pos.x = x;
            if (nav.clear(pos.x, z)) pos.y = z;
            dirty = true;
          }
        }
        if (
          dirty ||
          Math.abs(yaw - aimYaw) +
            Math.abs(pitch - aimPitch) +
            Math.abs(zoom - aimZoom) >
            0.00008
        ) {
          // Dampen lens motion even after the route ends or the user lets go.
          const rate =
            1 -
            Math.exp(
              -dt * (pointers.size ? 16 : manualLook || outside ? 9 : 4.6),
            );
          yaw += clamp(
            (aimYaw - yaw) * rate,
            -dt * (!outside && !manualLook ? 1.55 : 5),
            dt * (!outside && !manualLook ? 1.55 : 5),
          );
          pitch += (aimPitch - pitch) * rate;
          zoom += (aimZoom - zoom) * rate;
          if (outside) {
            const r = radius / zoom;
            world.horizon.scale.setScalar(Math.max(1, r / 118));
            camera.position.set(
              Math.sin(yaw) * Math.cos(pitch) * r,
              21 + Math.sin(pitch) * r,
              Math.cos(yaw) * Math.cos(pitch) * r,
            );
            camera.lookAt(0, 21, 0);
          } else if (home && !entering) {
            const walking =
              reduced || paused
                ? 0
                : Math.min(1, route ? speed : velocity.length());
            lastStep += dt * walking * 10.5;
            strideOffset.lerp(
              point(
                Math.sin(lastStep * 0.5) * 0.013 * walking,
                Math.sin(lastStep) * 0.015 * walking,
              ),
              1 - Math.exp(-dt * 12),
            );
            camera.position.set(
              (mirror ? home.w - pos.x : pos.x) +
                Math.cos(yaw) * strideOffset.x,
              1.59 + strideOffset.y,
              pos.y - Math.sin(yaw) * strideOffset.x,
            );
            home.fill.position.set(camera.position.x, 2.42, camera.position.z);

            camera.rotation.set(
              pitch + strideOffset.y * 0.18,
              yaw,
              strideOffset.x * 0.32,
              "YXZ",
            );
            if (mapMarker.current) {
              // The person stays upright; only the view wedge turns with the camera.
              mapMarker.current.setAttribute(
                "transform",
                `translate(${pos.x} ${pos.y})`,
              );
              mapCone.current?.setAttribute(
                "transform",
                `rotate(${(yaw * 180) / Math.PI})`,
              );
            }
            if (floorPlan && now - roomCheckAt > 150) {
              roomCheckAt = now;
              const containing = floorPlan.rooms
                .filter(
                  (room) =>
                    room.zone !== "Service Shaft" &&
                    (room.areas ?? [room.bounds]).some(
                      (area) =>
                        pos.x >= area.x1 &&
                        pos.x <= area.x2 &&
                        pos.y >= area.z1 &&
                        pos.y <= area.z2,
                    ),
                )
                .sort((a, b) => a.bounds.area_sqm - b.bounds.area_sqm)[0];
              // On a wall line or in a doorway, fall back to the nearest room so the
              // panel never shows a blank name.
              const nearest =
                containing ??
                floorPlan.rooms
                  .filter((room) => room.zone !== "Service Shaft")
                  .map((room) => ({
                    room,
                    gap: Math.min(
                      ...(room.areas ?? [room.bounds]).map((a) =>
                        Math.hypot(
                          Math.max(a.x1 - pos.x, 0, pos.x - a.x2),
                          Math.max(a.z1 - pos.y, 0, pos.y - a.z2),
                        ),
                      ),
                    ),
                  }))
                  .filter((c) => c.gap < 0.9)
                  .sort((a, b) => a.gap - b.gap)[0]?.room;
              const id = nearest?.id ?? "";
              if (id !== activeMapRoom) {
                activeMapRoom = id;
                setActiveRoom(id);
              }
            }
          }
          if (dial.current)
            dial.current.style.setProperty(
              "--yaw",
              yaw + (flat && flat.pos > 2 ? Math.PI : 0) + "rad",
            );
          if (rendered && now - rendered < 240) {
            samples++;
            elapsed += now - rendered;
          }
          rendered = now;
          if (samples >= 18) {
            const ratio = renderer.getPixelRatio();
            if (elapsed / samples > 33 && ratio > 0.58)
              renderer.setPixelRatio(Math.max(0.58, ratio * 0.82));
            samples = elapsed = 0;
          }
          renderer.render(scene, camera);
          dirty = false;
        }
        frame = requestAnimationFrame(tick);
      };
      if (!entering && entry) finishEntry();
      tick(last);
      // Start timing after shader preparation so slower devices see the door open.
      enterAt = null;
      setStatus("");
    }
    init().catch((e) => {
      console.error(e);
      if (!disposed)
        setStatus("This view needs WebGL 2. Close to return to the tour.");
    });
    return () => {
      disposed = true;
      controller.abort();
      cancelAnimationFrame(frame);
      clean.reverse().forEach((f) => f());
      dialog.close();
    };
  }, []);
  return (
    <dialog
      className="av-visit"
      ref={modal}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={flat ? "Apartment walkthrough" : "360° tower view"}
    >
      <div className="av-world" ref={host} />
      <Bearing dial={dial} />
      <div className="av-visit-head">
        <div>
          <small>THE HORIZON &nbsp; / &nbsp; CONCEPT</small>
          <strong>
            {flat
              ? flat.code + " · " + flat.beds + " BHK"
              : block
                ? "Tower " + block + " · 360°"
                : "360° tower view"}
          </strong>
        </div>
        <button onClick={close} aria-label="Close 3D view">
          <X size={20} />
        </button>
      </div>
      {status ? (
        <div className="av-preparing" role="status">
          {status}
        </div>
      ) : entering ? (
        <div className="av-controls">
          <button className="av-play" onClick={() => send.current("skip")}>
            Skip entry <ArrowUp size={15} />
          </button>
        </div>
      ) : (
        <div className="av-controls">
          {floorPlan && !planOpen && (
            <button
              className="av-plan-toggle"
              aria-expanded="false"
              onClick={() => setPlanOpen(true)}
            >
              <MapIcon size={15} /> Plan
            </button>
          )}
          {floorPlan && planOpen && (
            <div
              className="av-minimap"
              aria-label="Walkthrough floor plan. Drag to move, double-click to reset"
              title="Drag to move · double-click to reset"
              ref={(el) => {
                mapBox.current = el;
                if (el) placeMap();
              }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                const o = mapOffset.current;
                mapDrag.current = {
                  id: e.pointerId,
                  sx: e.clientX,
                  sy: e.clientY,
                  ox: o.x,
                  oy: o.y,
                };
                e.currentTarget.classList.add("is-dragging");
              }}
              onPointerMove={(e) => {
                const d = mapDrag.current;
                if (!d || d.id !== e.pointerId) return;
                mapOffset.current = {
                  x: d.ox + e.clientX - d.sx,
                  y: d.oy + e.clientY - d.sy,
                };
                placeMap();
              }}
              onPointerUp={(e) => {
                mapDrag.current = null;
                e.currentTarget.classList.remove("is-dragging");
              }}
              onPointerCancel={(e) => {
                mapDrag.current = null;
                e.currentTarget.classList.remove("is-dragging");
              }}
              onDoubleClick={() => {
                mapOffset.current = { x: 0, y: 0 };
                placeMap();
              }}
            >
              <div className="av-minimap-title">
                <button
                  className="av-plan-close"
                  aria-label="Hide floor plan"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setPlanOpen(false)}
                >
                  <X size={14} />
                </button>
                <span>
                  FLOOR PLAN <i>drag to move</i>
                </span>
                <strong>
                  {floorPlan.rooms.find((room) => room.id === activeRoom)
                    ?.name ?? "Apartment"}
                </strong>
              </div>
              <svg
                viewBox={`0 0 ${floorPlan.width} ${floorPlan.depth}`}
                role="img"
                aria-label={`${flat?.beds} bedroom apartment plan and current position`}
              >
                <g
                  transform={
                    mirrored
                      ? `translate(${floorPlan.width} 0) scale(-1 1)`
                      : undefined
                  }
                >
                  {floorPlan.rooms
                    .filter((room) => room.zone !== "Service Shaft")
                    .flatMap((room) =>
                      (room.areas ?? [room.bounds]).map((area, areaIndex) => (
                        <rect
                          key={room.id + areaIndex}
                          x={area.x1}
                          y={area.z1}
                          width={area.width_m}
                          height={area.depth_m}
                          className={
                            room.id === activeRoom
                              ? "av-minimap-room active"
                              : "av-minimap-room"
                          }
                        />
                      )),
                    )}
                  {[...floorPlan.extWalls, ...floorPlan.intWalls].map(
                    (wall, index) => (
                      <rect
                        key={index}
                        x={wall[0]}
                        y={wall[1]}
                        width={wall[2] - wall[0]}
                        height={wall[3] - wall[1]}
                        className="av-minimap-wall"
                      />
                    ),
                  )}
                  {floorPlan.rooms
                    .filter((room) => room.zone !== "Service Shaft")
                    .map((room) => {
                      const areas = room.areas ?? [room.bounds];
                      const a = areas.reduce((big, cur) =>
                        cur.width_m * cur.depth_m > big.width_m * big.depth_m
                          ? cur
                          : big,
                      );
                      const lines = roomLabel(room.name);
                      const size = Math.min(
                        0.4,
                        Math.max(
                          0.24,
                          (a.width_m * 0.86) /
                            (Math.max(...lines.map((l) => l.length)) * 0.56),
                        ),
                      );
                      const cx = (a.x1 + a.x2) / 2,
                        cz = (a.z1 + a.z2) / 2 + 0.1;
                      return (
                        <text
                          key={"label-" + room.id}
                          className={
                            room.id === activeRoom
                              ? "av-minimap-label active"
                              : "av-minimap-label"
                          }
                          transform={`translate(${cx} ${cz})${mirrored ? " scale(-1 1)" : ""}`}
                          fontSize={size}
                          textAnchor="middle"
                        >
                          {lines.map((line, i) => (
                            <tspan
                              key={line}
                              x="0"
                              dy={
                                i
                                  ? size * 1.15
                                  : -((lines.length - 1) * size * 0.55)
                              }
                            >
                              {line}
                            </tspan>
                          ))}
                        </text>
                      );
                    })}
                  <g className="av-minimap-marker" ref={mapMarker}>
                    <g ref={mapCone}>
                      <path
                        className="av-minimap-cone"
                        d="M 0 0 L -0.62 -1.4 A 1.55 1.55 0 0 1 0.62 -1.4 Z"
                      />
                    </g>
                    <circle className="av-minimap-pulse" r="0.5" />
                    <circle className="av-minimap-pin" r="0.5" />
                    {/* Human icon: head and shoulders */}
                    <circle
                      className="av-minimap-person"
                      cx="0"
                      cy="-0.17"
                      r="0.125"
                    />
                    <path
                      className="av-minimap-person"
                      d="M -0.26 0.32 C -0.26 0.01 -0.13 -0.01 0 -0.01 C 0.13 -0.01 0.26 0.01 0.26 0.32 Z"
                    />
                  </g>
                </g>
              </svg>
            </div>
          )}
          <div className="av-guide">
            <Move3d size={16} />{" "}
            {flat
              ? "Drag to look · Tap the floor or use WASD"
              : block
                ? "Drag to orbit · Scroll or pinch to zoom"
                : "Drag to orbit · Select a tower"}
          </div>
          {flat && (
            <div className="av-destinations">
              {rooms.map((r, i) => (
                <button
                  key={r}
                  aria-pressed={current === i}
                  onClick={() => send.current("room", i)}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
          {flat && (
            <div className="av-movement" aria-label="Walk controls">
              <span />
              <button
                aria-label="Walk forward"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  send.current("move", "forward");
                }}
                onPointerUp={() => send.current("move", "stop")}
                onPointerCancel={() => send.current("move", "stop")}
                onLostPointerCapture={() => send.current("move", "stop")}
              >
                <ArrowUp size={17} />
              </button>
              <span />
              <button
                aria-label="Walk left"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  send.current("move", "left");
                }}
                onPointerUp={() => send.current("move", "stop")}
                onPointerCancel={() => send.current("move", "stop")}
                onLostPointerCapture={() => send.current("move", "stop")}
              >
                <ArrowLeft size={17} />
              </button>
              <button
                aria-label="Walk backward"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  send.current("move", "backward");
                }}
                onPointerUp={() => send.current("move", "stop")}
                onPointerCancel={() => send.current("move", "stop")}
                onLostPointerCapture={() => send.current("move", "stop")}
              >
                <ArrowDown size={17} />
              </button>
              <button
                aria-label="Walk right"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  send.current("move", "right");
                }}
                onPointerUp={() => send.current("move", "stop")}
                onPointerCancel={() => send.current("move", "stop")}
                onLostPointerCapture={() => send.current("move", "stop")}
              >
                <ArrowRight size={17} />
              </button>
              <button
                className="av-mouse-look"
                onClick={() => send.current("lock")}
              >
                Mouse look
              </button>
            </div>
          )}
          <div className="av-controlrow">
            {flat && (
              <button
                aria-label="Replay entrance"
                title="Replay entrance"
                onClick={() => send.current("replay")}
              >
                <RotateCcw size={16} />
              </button>
            )}
            <button className="av-play" onClick={() => send.current("toggle")}>
              {playing ? <Pause size={16} /> : <Play size={16} />}
              {playing
                ? "Pause"
                : pausedView
                  ? "Resume"
                  : flat
                    ? "Guided walk"
                    : "Auto orbit"}
            </button>
            {flat ? (
              <button
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  send.current("walk", 1);
                }}
                onLostPointerCapture={() => send.current("walk", 0)}
                onPointerUp={() => send.current("walk", 0)}
                onKeyDown={(e) => {
                  if (e.key === " " || e.key === "Enter")
                    send.current("walk", 1);
                }}
                onKeyUp={() => send.current("walk", 0)}
                onBlur={() => send.current("walk", 0)}
              >
                <ArrowUp size={16} />
                Hold to walk
              </button>
            ) : (
              <>
                <button
                  aria-label="Zoom out"
                  onClick={() => send.current("zoom", 0.86)}
                >
                  <Minus size={16} />
                </button>
                <button
                  aria-label="Zoom in"
                  onClick={() => send.current("zoom", 1.16)}
                >
                  <Plus size={16} />
                </button>
                <button
                  aria-label="Reset view"
                  onClick={() => send.current("reset")}
                >
                  <RotateCcw size={16} />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
