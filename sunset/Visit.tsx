import {WalkMap,type MapPoint} from "./WalkMap";
import { advance, pace, paceControl } from "./WalkMotion";
import { Drawing, RealisticDrawing } from "./Plans";

import { useEffect, useRef, useState } from "react";
import * as T from "three";
import {
  X,
  Play,
  Pause,
  ArrowUp,
  ArrowDown,
  Info,
  RotateCcw,
  Minus,
  Plus,
  Move3d,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import type { Flat } from "./data";
import { furnished } from "./home";
import { landscape } from "./estate";
import { entrance } from "./Entry";
import { Bearing } from "./Bearing";
import { point } from "./route";
import { softwareVisit } from "./SoftwareVisit";
import { panoramaVisit } from "./PanoramaVisit";
import StairJourney from "./StairJourney";

type Options = {
  communityMode?: string;
  planImage?:string;initialGuided?:boolean; initialPhoto?:boolean; floor?:number; floorCount?:number; onFloorChange?:(floor:number)=>void;
  flat: Flat | null;
  block?: string;
  close: () => void;
  choose: (tower: string) => void;
};
type Action = (type: string, value?: number) => void;
const clamp = T.MathUtils.clamp;
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export default function Visit({ planImage,flat, block, close, choose, communityMode, initialGuided, initialPhoto, floor=0, floorCount=1, onFloorChange }: Options) {
  const connected=communityMode==="walk"&&!!flat?.duplex;
  const [climbing,setClimbing]=useState(false);
  const [stairs,setStairs]=useState(false);
  const priorFloor=useRef(floor);
  const resumeRoom=useRef<string|undefined>(undefined);
  const dial = useRef<HTMLDivElement>(null);
  const [entering, setEntering] = useState(false);
  const [softwareFallback, setSoftwareFallback] = useState(false);
  const [photoMode, setPhotoMode] = useState((initialPhoto??(communityMode === "360")) && !!flat);
  const walk=communityMode==="walk";
  const [speedControl]=useState(paceControl);
  const [multiplier,setMultiplier]=useState(speedControl.target);
  const [hd,setHD]=useState(false);
  const [showPlan,setShowPlan]=useState(false);
  const [inspect,setInspect]=useState(false);
  const resumeAfterPhoto=useRef(false);
  function returnFromPhoto(){setInspect(false);if(resumeAfterPhoto.current)send.current("toggle");resumeAfterPhoto.current=false;}
  const [photoRoom,setPhotoRoom]=useState("");
  const mapPin=useRef<SVGGElement>(null);
  const [points,mapReady]=useState<MapPoint[]>([]);
  function mapMove(x:number,z:number,yaw:number){
    mapPin.current?.setAttribute("transform","translate("+x+" "+z+") rotate("+yaw*180/Math.PI+")");
  }
  function destination(i:number){
    if(climbing)return;
    if(walk)manual();
    if(rooms[i]==="Stairs"&&floorCount>1&&!connected)setStairs(true);
    else send.current("room",i);
  }
  const marker=useRef<SVGGElement>(null);
  const [imageError,setImageError]=useState(false);
  const panoramaOnly=photoMode&&!walk;
  const [instructions,setInstructions]=useState(false);
  const [tourActive,setTourActive]=useState(!!initialGuided);
  const [finished,setFinished]=useState(false);
  const autoStart=useRef(!!initialGuided);
  function cancelTour(){autoStart.current=false;setTourActive(false);setFinished(false);}
  function completeFloor(){
    setPlaying(false);
    if(connected){cancelTour();setFinished(true);return;}
    if(floor+1<floorCount){autoStart.current=true;setStairs(true);}
    else {cancelTour();setFinished(true);}
  }
  function manual(){send.current("manual");cancelTour();}
  function guide(){
    if(playing||pausedView){send.current("toggle");return;}
    setFinished(false);setInstructions(false);setTourActive(true);
    if(connected){send.current("guide");return;}
    if(floor>0){autoStart.current=true;onFloorChange?.(0);}
    else send.current("guide");
  }
  const modal = useRef<HTMLDialogElement>(null),
    host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Preparing the view…"),
    [rooms, setRooms] = useState<string[]>([]),
    [current, setCurrent] = useState(-1),
    [playing, setPlaying] = useState(false);
  const [pausedView, setPausedView] = useState(false);
  const send = useRef<Action>(() => {});
  function switchView(photo:boolean){
    if(photo===photoMode||status)return;
    resumeRoom.current=rooms[current];if(walk){manual();setShowPlan(false)}
    setPhotoMode(photo);
  }
  const pick = useRef(choose);
  pick.current = choose;
  useEffect(() => {
    const dialog = modal.current!,
      el = host.current!;
    if(!dialog.open)dialog.showModal();
    const changedFloor=priorFloor.current!==floor;priorFloor.current=floor;
    const startRoom=changedFloor&&!connected?undefined:resumeRoom.current;
    resumeRoom.current=undefined;
    setCurrent(-1);send.current=()=>{};
    setStatus("Preparing the view…");setSoftwareFallback(false);setEntering(false);setPlaying(false);setPausedView(false);
    let disposed = false,
      frame = 0;
    const clean: (() => void)[] = [];
    const controller = new AbortController(),
      opts = { signal: controller.signal };
    async function init() {
      if(walk&&(photoMode||connected||flat?.code.startsWith("House "))&&flat){
        setPhotoRoom("");
        const view=softwareVisit({onLevel:onFloorChange,onFlight:setClimbing,modelOnly:!photoMode,mapReady,mapMove,speedControl,host:el,flat,mode:"walk",startRoom,signal:controller.signal,
          onRooms:setRooms,onCurrent:setCurrent,onPlaying:setPlaying,onPaused:setPausedView,
          onComplete:completeFloor,onManual:cancelTour,onYaw:yaw=>dial.current?.style.setProperty("--yaw",yaw+"rad"),
          pin:(x,z,yaw)=>marker.current?.setAttribute("transform","translate("+x+" "+z+") rotate("+yaw*180/Math.PI+")"),
          photo:setPhotoRoom});
        setSoftwareFallback(!view.accelerated);
        if(hd)view.action("quality",1);
        if(autoStart.current){autoStart.current=false;view.action("guide");}
        clean.push(view.dispose);send.current=view.action;setStatus("");return;
      }
      if(panoramaOnly && communityMode && flat){
        try{
          const view=await panoramaVisit({host:el,flat,startRoom,mode:communityMode,signal:controller.signal,onRooms:rs=>setRooms(floor>0&&!flat?.duplex?rs.map(r=>r==="Entrance"?"Landing":r==="Living room"?"Family lounge":r):rs),onCurrent:setCurrent,onPlaying:setPlaying,onPaused:setPausedView,onYaw:yaw=>dial.current?.style.setProperty("--yaw",yaw+"rad")});
          if(disposed){view.dispose();return;}
          clean.push(view.dispose);send.current=view.action;setStatus("");return;
        }catch(error){console.warn("Concept panorama unavailable",error);if(!disposed)setPhotoMode(false);return;}
      }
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
      const panoramic = communityMode === "360" && !!flat;
      const world = await landscape(scene, outside, flat?.level ?? 0, block);
      if (disposed) {
        world.dispose();
        return;
      }
      clean.push(world.dispose);
      const mirror = flat?.pos === 2 || flat?.pos === 3;
      const home = flat ? furnished(scene, flat.beds === 3, mirror,flat.duplex) : null;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const entry =
        home && flat && floor===0
          ? entrance(scene, mirror ? 6 : home.w - 6, flat.code, mirror)
          : null;
      if (entry) clean.push(entry.dispose);
      let entering = !!entry && !reduced && communityMode !== "360" && floor===0 && !changedFloor && !startRoom,
        enterAt: number | null = null,
        lastStep = 0;
      setEntering(entering);
      entry?.swing(entering ? 0 : 1);
      if (home && software) home.fill.intensity = 3;
      if (home) clean.push(home.dispose);
      const nav = home?.nav,
        stops = nav?.stops ?? [];
      if(walk)mapReady(stops);
      setRooms(stops.map((r) => floor>0&&!flat?.duplex?(r.name==="Entrance"?"Landing":r.name==="Living room"?"Family lounge":r.name):r.name));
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
        manualMove = 0,
        stepRemaining = 0, moveHeld = false,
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
        if(panoramic)lookRoom(1);else setCurrent(0);
      }
      function lookRoom(i:number){
        if(!stops[i])return;
        stop();pos.copy(stops[i].p);
        const delta=stops[i].look.clone().sub(pos);
        aimYaw=yaw=Math.atan2((mirror?1:-1)*delta.x,-delta.y);
        aimPitch=pitch=-.08;setCurrent(i);dirty=true;
      }
      let lastTracked=-1;
      function trackRoom(){
        if(!stops.length)return;
        const nearest=stops.reduce((best,s,i)=>s.p.distanceToSquared(pos)<stops[best].p.distanceToSquared(pos)?i:best,0);
        if(nearest!==lastTracked){lastTracked=nearest;setCurrent(nearest);}
      }
      function travel(end: T.Vector2, index = -1) {
        if (!nav) return;
        route = nav.path(pos, end)[0];
        if (!route) {
          stop();
          return;
        }
        distance = 0;
        goal = index;
        dwell = 0;
        paused = false;
        setPausedView(false);
        manualLook = false;
        setCurrent(index);
        setPlaying(!!route);
        dirty = true;
      }
      function stop() {
        if(walk&&guided)cancelTour();
        route = undefined;
        guided = false;
        dwell = 0;
        goal = -1;
        paused = false;
        setPausedView(false);
        speed = 0;
        setPlaying(false);
        if(communityMode==="walk"){lastTracked=-1;trackRoom();}else setCurrent(-1);
      }
      function act(type: string, n = 0) {
        dirty = true;
        if(type==="replay"&&walk&&!entry){stop();lookRoom(0);cancelTour();return;}
        if(type === "replay" && panoramic){lookRoom(0);return;}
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
        if(type==="skip"&&autoStart.current){autoStart.current=false;act("guide");return;}
        if(type==="manual"){stop();return;}
        if(type==="guide"){
          clearKeys();guided=true;manualLook=false;travel(stops[1].p,1);return;
        }
        if (type === "room") {
          if(panoramic){lookRoom(n);return;}
          guided = false;
          if(stops[n])travel(stops[n].p, n);
        }
        if(type==="left"||type==="right"){if(!panoramic&&!outside)stop();auto=false;setPlaying(false);aimYaw+=(type==="left"?1:-1)*Math.PI/6;manualLook=true;}
        if(type==="up"||type==="down"){auto=false;setPlaying(false);aimPitch=clamp(aimPitch+(type==="up"?.16:-.16),-1.1,1.1);manualLook=true;}
        if(type==="move"&&!panoramic){
          if(n){stop();manualMove=n;moveHeld=true;stepRemaining=pace.tap/Math.max(1,speedControl.target);}
          else {moveHeld=false;if(stepRemaining<=0)manualMove=0;}
        }
        if(type==="step"&&!panoramic){stop();manualMove=n;moveHeld=false;stepRemaining=pace.tap/Math.max(1,speedControl.target);}
        if (type === "walk" && !panoramic) {
          held = !!n;
          if (held) stop();
        }
        if (type === "zoom") aimZoom = clamp(aimZoom * n, 0.65, 1.65);
        if (type === "reset") {
          aimYaw = yaw - angle(yaw);
          aimPitch = outside ? 0.29 : -.08;
          aimZoom = 1;
          auto = false;
          setPlaying(false);
        }
        if (type === "toggle") {
          if (outside || panoramic) {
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
            Math.sqrt((software ? 330000 : walk ? 2400000 : 1030000) / (w * h)),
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
        manualMove = 0;moveHeld=false;stepRemaining=0;
        keys.clear();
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
              "ArrowRight", "KeyQ", "KeyE",
            ].includes(e.code) ||
            e.altKey ||
            e.ctrlKey ||
            e.metaKey
          )
            return;
          e.preventDefault();
          if (entering) {finishEntry();cancelTour();}
          if(communityMode==="walk"&&!keys.has(e.code)){
            const direction:Record<string,number>={KeyW:1,ArrowUp:1,KeyS:2,ArrowDown:2,KeyA:3,ArrowLeft:3,KeyD:4,ArrowRight:4};
            if(direction[e.code])act("step",direction[e.code]);
          }
          keys.add(e.code);
          if (outside || panoramic) {
            auto = false;
            setPlaying(false);
          } else if (!keys.has(e.code) || communityMode === "walk" || !["ArrowLeft", "ArrowRight"].includes(e.code)) stop();
        },
        opts,
      );
      document.addEventListener("keyup", (e) => keys.delete(e.code), opts);
      const pointers = new Map<number, T.Vector2>();
      let origin = point(0, 0),
        drag = false,
        pinch = 0;
      canvas.onpointerdown = (e) => {
        if (entering) {
          finishEntry();if(walk)cancelTour();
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
        if (outside || panoramic) {
          auto = false;
          setPlaying(false);
        }
        if (pointers.size > 1) {
          prev.copy(here);
          const [a, b] = Array.from(pointers.values()),
            d = a.distanceTo(b);
          if ((outside||panoramic) && pinch > 0) act("zoom", d / pinch);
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
        } else if (home && !panoramic && ray.ray.direction.y < -0.06) {
          const p = ray.ray.intersectPlane(
            new T.Plane(new T.Vector3(0, 1, 0), -0.02),
            new T.Vector3(),
          );
          if (p && p.x >= 0 && p.x <= home.w && p.z >= 0 && p.z <= 9.6) {
            if(walk)cancelTour();guided = false;
            travel(point(mirror ? home.w - p.x : p.x, p.z));
          }
        }
      };
      canvas.onwheel = (e) => {
        e.preventDefault();
        if (outside||panoramic) act("zoom", Math.exp(-e.deltaY * 0.001));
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
        rendered = 0;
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
          (communityMode==="walk"?1.64:1.59) + 0.022 * step,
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
          if(autoStart.current){autoStart.current=false;act("guide");}else if (!reduced && communityMode !== "walk") {
            guided = true;
            travel(stops[1].p, 1);
          }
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
        const dt = clamp((now - last) / 1000, 0, walk ? .10 : communityMode ? .055 : .17);
        if (entering) {
          enter(now);
          dirty = true;
        }
        last = now;
        const factor=walk?speedControl.tick(dt):1;
        const turn = communityMode==="walk" ? down("KeyQ")-down("KeyE") : down("ArrowLeft") - down("ArrowRight");
        if (turn) {
          aimYaw += turn * dt * (walk ? pace.turn : 1.3);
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
        } else if (home && nav && panoramic && !entering) {
          if(auto){aimYaw+=dt*.30;dirty=true;}
          const horizontal=down("KeyA")-down("KeyD"),vertical=down("KeyW","ArrowUp")-down("KeyS","ArrowDown");
          if(horizontal||vertical){aimYaw+=horizontal*dt*1.3;aimPitch=clamp(aimPitch+vertical*dt*.55,-1.1,1.1);dirty=true;}
        } else if (home && nav && !entering) {
          if (home.doors.update(pos.x, pos.y, dt)) dirty = true;
          if (route && !paused) {
            const remain = route.length - distance;
            // Turn toward the next doorway before moving out of a room.
            const headingError = manualLook ? 0 : Math.abs(angle(aimYaw - yaw));
            const stride =
              (walk ? pace.guided * factor : 1.12) * (1 - T.MathUtils.smoothstep(headingError, 0.22, 1.48));
            speed = Math.min(
              Math.max(stride, speed - dt * (walk ? 3.8 * factor : 1.8)),
              speed + dt * (walk ? 3.2 * factor : 1.15),
              Math.sqrt(Math.max(0, remain * (walk ? 6 * factor : 1.9))),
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
              if(walk&&guided&&(goal+1>=stops.length || (floor>0&&stops[goal+1]?.name==="Stairs"))){
                guided=false;completeFloor();
              }else if (guided && goal + 1 < stops.length) dwell = walk ? pace.dwell / Math.sqrt(factor) : 2.35;
              else {
                guided = false;
                setPlaying(false);
              }
            }
          } else if (dwell > 0 && !paused) {
            dwell -= dt;
            if (dwell <= 0) travel(stops[goal + 1].p, goal + 1);
          }
          if(manualMove){if(!moveHeld&&stepRemaining<=0)manualMove=0;stepRemaining-=dt;}
          const forward =
              (held || manualMove===1 ? 1 : down("KeyW", "ArrowUp")) - (manualMove===2 ? 1 : down("KeyS", "ArrowDown")),
            side = (manualMove===4?1:down("KeyD",...(communityMode==="walk"?["ArrowRight"]:[]))) - (manualMove===3?1:down("KeyA",...(communityMode==="walk"?["ArrowLeft"]:[])));
          const v = point(
            side * Math.cos(yaw) - forward * Math.sin(yaw),
            -forward * Math.cos(yaw) - side * Math.sin(yaw),
          )
            .normalize()
            .multiplyScalar(walk ? pace.manual * factor : 1.25);
          if (mirror) v.x *= -1;
          if (route) velocity.set(0, 0);
          else if(walk){
            if(forward||side||velocity.lengthSq()){
              advance(pos,velocity,v.x,v.y,dt,nav.clear);
              trackRoom();
              dirty=true;
            }
          }else velocity.lerp(v, 1 - Math.exp(-dt * (communityMode ? 14 : 9)));
          if (!walk && velocity.lengthSq() > 0.0001) {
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
              -dt * (pointers.size ? 16 : walk ? (manualLook ? 12 : 7) : manualLook || outside ? 9 : 4.6),
            );
          yaw += clamp(
            (aimYaw - yaw) * rate,
            -dt * (!outside && !manualLook ? (walk ? 2.7 : 1.55) : 5),
            dt * (!outside && !manualLook ? (walk ? 2.7 : 1.55) : 5),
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
            if(panoramic){camera.zoom=zoom;camera.updateProjectionMatrix();}
            const walking =
              reduced || paused
                ? 0
                : Math.min(1, route ? speed : velocity.length());
            lastStep += dt * walking * 10.5;
            strideOffset.lerp(
              point(
                Math.sin(lastStep * 0.5) * (communityMode==="walk"?.005:.013) * walking,
                Math.sin(lastStep) * (communityMode==="walk"?.006:.015) * walking,
              ),
              1 - Math.exp(-dt * 12),
            );
            camera.position.set(
              (mirror ? home.w - pos.x : pos.x) +
                Math.cos(yaw) * strideOffset.x,
              (communityMode==="walk"?1.64:1.59) + strideOffset.y,
              pos.y - Math.sin(yaw) * strideOffset.x,
            );
            if(walk)mapMove(mirror?home.w-pos.x:pos.x,pos.y,-yaw);
            home.fill.position.set(camera.position.x, 2.42, camera.position.z);

            camera.rotation.set(
              pitch + strideOffset.y * 0.18,
              yaw,
              strideOffset.x * 0.32,
              "YXZ",
            );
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
            if (elapsed / samples > 33 && ratio > (software ? .42 : walk ? .82 : .52))
              renderer.setPixelRatio(Math.max(software ? .42 : walk ? .82 : .52, ratio * 0.82));
            samples = elapsed = 0;
          }
          canvas.dataset.cameraPosition = camera.position.toArray().map(v=>v.toFixed(3)).join(",");
          renderer.render(scene, camera);
          dirty = false;
        }
        frame = requestAnimationFrame(tick);
      };
      if (!entering && entry) finishEntry();
      const resumeIndex=stops.findIndex(s=>s.name===startRoom);
      if(resumeIndex>=0)lookRoom(resumeIndex);
      else if(!entry&&flat)lookRoom(panoramic?1:0);
      if(!entering&&autoStart.current){autoStart.current=false;act("guide");}
      tick(last);
      // Start timing after shader preparation so slower devices see the door open.
      enterAt = null;
      setStatus("");
    }
    init().catch((e) => {
      console.error(e);
      if (disposed) return;
      if (communityMode && flat && !photoMode) {
        try {
          clean.reverse().forEach(f=>f());
          clean.length=0;
          const view=softwareVisit({mapReady,mapMove,speedControl,onComplete:completeFloor,onManual:cancelTour,host:el,flat,startRoom,mode:communityMode,signal:controller.signal,onRooms:rs=>setRooms(floor>0&&!flat?.duplex?rs.map(r=>r==="Entrance"?"Landing":r==="Living room"?"Family lounge":r):rs),onCurrent:setCurrent,onPlaying:setPlaying,onPaused:setPausedView,onYaw:yaw=>dial.current?.style.setProperty("--yaw",yaw+"rad")});
          clean.push(view.dispose);
          send.current=view.action;
          if(autoStart.current){autoStart.current=false;view.action("guide");}
          setSoftwareFallback(true);
          setEntering(false);
          setStatus("");
          return;
        } catch (fallbackError) { console.error(fallbackError); }
      }
      setStatus("Unable to initialise the 3D view. Close to return to the tour.");
    });
    return () => {
      disposed = true;
      controller.abort();
      cancelAnimationFrame(frame);
      clean.reverse().forEach((f) => f());
      dialog.close();
    };
  }, [photoMode, connected?0:floor]);
  return (
    <dialog
      className="av-visit"
      ref={modal}
      onKeyDown={e=>{if(walk&&(!climbing||tourActive)&&!inspect&&!stairs&&!status&&!entering&&e.code==="KeyG"&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();guide()}}}
      onCancel={(e) => {
        e.preventDefault();
        if(inspect)returnFromPhoto();else if(stairs){cancelTour();setStairs(false);}else close();
      }}
      aria-label={communityMode === "360" ? "360° interior view" : flat ? "Apartment walkthrough" : "360° tower view"}
    >
      <div className="av-world" ref={host} inert={inspect||stairs} />
      {walk&&photoMode&&flat&&<div className="photo-route" hidden={!showPlan}>
        <div className="photo-route-sheet">
          {flat.duplex||!planImage||imageError?<Drawing flat={flat} pick={()=>{}} furnishedMode balcony={()=>send.current("room",rooms.findIndex(n=>n.startsWith("Balcony")))} onStairs={()=>{manual();setStairs(true)}}/>:
            <RealisticDrawing flat={flat} src={planImage} failed={()=>setImageError(true)} balcony={()=>send.current("room",rooms.indexOf("Balcony"))}/>}
          <svg className="photo-route-marker" aria-label="Your position on the furnished plan" viewBox="-7.6 -5.3 15.2 10.6">
            <g ref={marker}><path d="M0 0L-.48 -.87 Q0 -1.2 .48 -.87Z" fill="#177c99" opacity=".65"/><circle r=".235" stroke="white" strokeWidth=".06" fill="#0b647c"/><path d="M0 -.16L.12 .1 0 .05 -.12 .1Z" fill="white"/></g>
          </svg>
        </div>
      </div>}
      <Bearing dial={dial} />
      <div className="av-visit-head">
        <div>
          <small>{communityMode ? photoMode ? walk ? (finished?"TOUR COMPLETE":tourActive?"GUIDED TOUR":"MANUAL WALK")+" · "+(photoRoom||"Loading…") : "SUNSET HOME / AI CONCEPT PANORAMA" : walk ? finished?"TOUR COMPLETE":tourActive?"SUNSET HOME / GUIDED TOUR":"SUNSET HOME / MANUAL WALK":"SUNSET HOME / SHARED CONCEPT PLACEHOLDER" : "THE HORIZON / CONCEPT"}</small>
          <strong>
            {flat
              ? flat.code + " · " + (flat.duplex?"3-bedroom home":flat.beds + " BHK") + (floorCount>1?(floor===0?" · Ground floor":" · First floor"):"")
              : block
                ? "Tower " + block + " · 360°"
                : "360° tower view"}
          </strong>
        </div>
        {walk&&photoMode&&<button className="route-switch" onClick={()=>setShowPlan(!showPlan)}>{showPlan?"Room view":"Floor plan"}</button>}
        {walk&&tourActive&&!entering&&!status&&<button className="take-control" onClick={manual}>Take control</button>}
        {communityMode&&!walk && <div className="av-photo-toggle"><button aria-pressed={photoMode} disabled={!!status} onClick={()=>switchView(true)}>360° photos</button><button aria-pressed={!photoMode} disabled={!!status} onClick={()=>switchView(false)}>3D model</button></div>}
        {softwareFallback && !walk && <span className="av-software-note">Canvas 3D · concept model</span>}
        <button onClick={close} aria-label="Close 3D view">
          <X size={20} />
        </button>
      </div>
      {communityMode && !status && !entering && <div className="av-manual-help" role="region" aria-label="Navigation instructions">
        <button className="av-help-trigger" aria-expanded={instructions} onClick={()=>setInstructions(!instructions)}><Info size={17}/> {instructions?"Hide instructions":"Manual instructions"}</button>
        {walk&&<div className="walk-pace" role="group" aria-label="Walking speed">
          <button aria-label="Slow down" disabled={multiplier<=.5} onClick={()=>setMultiplier(speedControl.change(-.25))}>−</button>
          <output aria-live="polite">Speed {multiplier}×</output>
          <button aria-label="Speed up" disabled={multiplier>=2} onClick={()=>setMultiplier(speedControl.change(.25))}>+</button>
        </div>}
        {walk&&flat&&<div hidden={instructions||showPlan||inspect||stairs}><WalkMap flat={flat} points={points} current={current} pin={mapPin} visit={destination}/></div>}
        {instructions&&<div className="av-help-content">
          <strong>{communityMode==="360"?"Look around":"Manual navigation"}</strong>
          <span><kbd>{panoramaOnly?"A / D":communityMode==="walk"?"Q / E":"← / →"}</kbd> Turn left or right</span>
          {communityMode==="walk"?<><span><kbd>W / S or ↑ / ↓</kbd> Walk forward / back</span><span><kbd>A / D or ← / →</kbd> Step left / right</span></>:<span><kbd>↑ / ↓</kbd> Look up / down</span>}
          {flat?.code.startsWith("House ")&&<span>Doors open as you approach and close after you move away. Walk through the ground-floor balcony to the garden, or tap Garden to walk there.</span>}
          {connected&&<span>Walk into the stairs or select Stairs to approach them. Hold W or Walk forward to follow the turn. Release to stop, or use S to retrace your steps. Drag to look down from the balcony.</span>}
          {walk&&<span><kbd>G</kbd> Start, pause or resume guided tour</span>}
          <span>Drag with mouse or finger to look around.</span>
          {panoramaOnly&&<span>Scroll or pinch to zoom. Choose a room to look around.</span>}
          {walk&&photoMode&&softwareFallback&&<span>HD keeps the view sharp while walking. Turn it off if movement slows down.</span>}
          {walk&&photoMode&&<span>Use Floor plan to locate yourself. Room photo opens a fixed 360° view.</span>}
          {communityMode==="walk"&&<span>Tap an arrow to take a step, or hold it to keep walking. Walls and furniture block movement.</span>}
        </div>}
      </div>}
      {floorCount>1&&!status&&!entering&&<div className="av-floor-nav">
        <span>{floor===0?"Ground floor":"First floor"} · 2 storeys</span>
        {connected?<span aria-live="polite">{climbing?"On stairs · W / S":rooms[current]==="Stairs"?"Face steps · hold forward":"Walk to the stairs"}</span>:<button onClick={()=>onFloorChange?.(floor===0?1:0)}>{floor===0?<ArrowUp size={16}/>:<ArrowDown size={16}/>} {floor===0?"Go upstairs":"Go downstairs"}</button>}
      </div>}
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
          <div className="av-guide">
            <Move3d size={16} />{" "}
            {climbing?"Hold forward to continue · Release to stop · Backward to reverse":walk ? tourActive ? (pausedView?"Paused · ":"Walking to ")+(rooms[current]||"Entrance") : "WASD or arrows to walk · Drag to look · Q / E to turn" : photoMode ? "Drag to explore 360° · Scroll or pinch to zoom" : softwareFallback
              ? communityMode === "360" ? "Drag or use arrow controls to look around · Choose a room" : "Drag to look · Arrow keys or WASD to walk · Choose a room"
              : flat
              ? "Drag to look · Tap the floor or use WASD"
              : block
                ? "Drag to orbit · Scroll or pinch to zoom"
                : "Drag to orbit · Select a tower"}
          </div>
          {flat && (
            <div className="av-destinations">
              {rooms.map((r, i) => (
                <button
                  key={r} disabled={climbing}
                  aria-pressed={current === i}
                  onClick={()=>destination(i)}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
          <div className="av-controlrow">
            {walk&&<button disabled={climbing} className="render-switch" onClick={()=>switchView(!photoMode)}>{photoMode?"3D model":"Furnished walk"}</button>}
            {walk&&photoMode&&softwareFallback&&<button aria-pressed={hd} title="Keep high resolution during movement. May reduce frame rate." onClick={()=>{send.current("quality",hd?0:1);setHD(!hd)}}>{hd?"HD on":"HD"}</button>}
            {walk&&photoMode&&photoRoom!=="Garden"&&<button disabled={climbing} onClick={()=>{resumeAfterPhoto.current=playing;if(playing)send.current("toggle");setInspect(true)}}>Room photo</button>}
            {(communityMode || softwareFallback) && <button aria-label="Turn left" onClick={()=>send.current("left")}><RotateCcw size={17}/> Turn left</button>}
            {flat && (
              <button
                disabled={climbing} aria-label="Replay entrance"
                title="Replay entrance"
                onClick={() => send.current("replay")}
              >
                <RotateCcw size={16} />
              </button>
            )}
            {(!walk||playing||pausedView)&&<button className="av-play" onClick={() => walk?guide():send.current("toggle")}>
              {playing ? <Pause size={16} /> : <Play size={16} />}
              {playing
                ? "Pause"
                : pausedView
                  ? "Resume"
                  : flat
                    ? communityMode === "360" ? "Auto rotate" : walk?"Guided tour":"Guided walk"
                    : "Auto orbit"}
            </button>}
            {panoramaOnly ? <><button aria-label="Zoom out" onClick={()=>send.current("zoom",.86)}><Minus size={16}/></button><button aria-label="Zoom in" onClick={()=>send.current("zoom",1.16)}><Plus size={16}/></button></> : flat && !communityMode ? (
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
            ) : !flat || communityMode === "360" ? (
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
            ) : null}
            {(communityMode || softwareFallback) && <button aria-label="Turn right" onClick={()=>send.current("right")}><RotateCcw size={17} style={{transform:"scaleX(-1)"}}/> Turn right</button>}
          </div>
          {communityMode==="walk"&&<div className="av-manual-row">
            {
            ([["Step left",3,ArrowLeft],["Walk forward",1,ArrowUp],["Walk backward",2,ArrowDown],["Step right",4,ArrowRight]] as const).map(([label,value,Icon])=><button key={label} aria-label={label} title={label} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);send.current("move",value)}} onPointerUp={()=>send.current("move",0)} onPointerCancel={()=>send.current("move",0)} onLostPointerCapture={()=>send.current("move",0)} onClick={e=>{if(e.detail===0)send.current("step",value)}} onKeyDown={e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();if(!e.repeat)send.current("move",value)}}} onKeyUp={e=>{if(e.key===" "||e.key==="Enter")send.current("move",0)}} onBlur={()=>send.current("move",0)}><Icon size={17}/><span>{label}</span></button>)}
          </div>}
        </div>
      )}
      {inspect&&flat&&<RoomPhoto flat={flat} room={photoRoom} back={returnFromPhoto}/>}
      {stairs&&<StairJourney up={floor===0} onCancel={()=>{cancelTour();setStairs(false)}} onDone={()=>{setStairs(false);onFloorChange?.(floor===0?1:0)}}/>}
    </dialog>
  );
}

function RoomPhoto({flat,room,back}:{flat:Flat;room:string;back:()=>void}){
  const ref=useRef<HTMLDivElement>(null);
  const [message,setMessage]=useState("Opening 360° photo…");
  useEffect(()=>{
    const ctrl=new AbortController();
    const noop=()=>{};
    let dispose=()=>{};
    panoramaVisit({host:ref.current!,flat,mode:"360",embedded:true,startRoom:room,signal:ctrl.signal,
      onRooms:noop,onCurrent:noop,onPlaying:noop,onPaused:noop,onYaw:noop}).then(view=>{
        if(ctrl.signal.aborted){view.dispose();return;}
        dispose=view.dispose;setMessage("");
      }).catch(()=>{if(!ctrl.signal.aborted)setMessage("Room photo unavailable")});
    return ()=>{ctrl.abort();dispose()};
  },[flat,room]);
  return <div className="room-photo-layer">
    <div ref={ref} className="av-world"/>
    <div className="av-visit-head"><div><small>360° CONCEPT PHOTO</small><strong>{room}</strong></div>
      <button autoFocus onClick={back}>Return to walk</button></div>
    <div className="av-controls"><span className="av-guide">{message||"Drag to look around"}</span></div>
  </div>
}
