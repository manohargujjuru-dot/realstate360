import React, { useRef, useState, useLayoutEffect } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RotateCcw, ZoomIn, ZoomOut, Move3d, Rotate3d, Footprints } from "lucide-react";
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
function sceneParts(pos: number, single: boolean, flat?:Flat|null): Part[] {
  const { parts, w } = flat?.duplex?layout(false,flat.duplex):shapes[pos % 2 ? 0 : 1];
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
  initial2D?: boolean;
  realistic?: string;
  stairFloor?: number;
  onStairs?: ()=>void;
  onModel?:(model:boolean)=>void;
  onTour?: (mode:string)=>void;
  furnishedMode?:boolean;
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
};
export function Drawing({ flat, pick, balcony, onStairs, furnishedMode }: Pick<Options,"flat"|"pick"|"balcony"|"onStairs"|"furnishedMode">) {
  const single = !!flat;
  const positions = flat ? [flat.pos] : units;
  return (
    <svg
      className="av-drawing"
      viewBox={single ? "-7.6 -5.3 15.2 10.6" : "-13 -11.5 28 23"}
      aria-label={single ? "Furnished plan" : "Floor plan"}
      role="group"
    >
      {furnishedMode&&<defs><pattern id="duplex-timber" width=".43" height="1.5" patternUnits="userSpaceOnUse"><rect width=".43" height="1.5" fill="#cdb79b"/><path d="M0 0V1.5 M0 .75H.43 M.09 .12V.6 M.32 .83V1.42" stroke="#9d7c5d" strokeWidth=".018" opacity=".55"/></pattern><filter id="duplex-plan-shadow" x="-15%" y="-15%" width="130%" height="130%"><feDropShadow dx=".06" dy=".08" stdDeviation=".055" floodColor="#534231" floodOpacity=".45"/></filter></defs>}
      {!single && (
        <rect x="-12" y="-1.5" width="26" height="3" fill="#c6c0b6" />
      )}
      {positions.map((pos) => {
        const { labels, w } = flat?.duplex?layout(false,flat.duplex):shapes[pos % 2 ? 0 : 1];
        return (
          <g key={pos}>
            {sceneParts(pos, single,flat).map(
              ([x, z, a, d, height, base, color, kind, yaw], i) => (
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
                  fill={furnishedMode&&kind==="floor"?"url(#duplex-timber)":color}
                  filter={furnishedMode&&height>.13&&base>=0?"url(#duplex-plan-shadow)":undefined}
                  stroke="#112b3c33"
                  strokeWidth=".011"
                />
              ),
            )}
            {single ? (
              labels.map(([x, z, label], i) => (
                <g
                  key={i}
                  transform={
                    "translate(" +
                    (pos % 2 ? 1 : -1) * (x - w / 2) +
                    " " +
                    (pos <= 2 ? 1 : -1) * (z - 4.5) +
                    ")"
                  }
                  onClick={label.startsWith("Balcony") ? balcony : label.startsWith("Stairs")?onStairs:undefined}
                  role={label.startsWith("Stairs")?"button":undefined} tabIndex={label.startsWith("Stairs")?0:undefined} aria-label={label.startsWith("Stairs")?"Switch floor using stairs":undefined} onKeyDown={e=>{if(label.startsWith("Stairs")&&(e.key==="Enter"||e.key===" ")){e.preventDefault();onStairs?.()}}} style={{ cursor: label.startsWith("Balcony")||label.startsWith("Stairs") ? "pointer" : "auto" }}
                >
                  <rect
                    x={-label.length * 0.113 - 0.13}
                    y={-0.29}
                    width={label.length * 0.226 + 0.26}
                    height=".58"
                    rx=".07"
                    fill={label.startsWith("Balcony")||label.startsWith("Stairs") ? "#96592f" : "#102f3e"}
                  />
                  <text textAnchor="middle" fontSize=".36" fill="white" y=".13">
                    {label}
                  </text>
                </g>
              ))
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

export function RealisticDrawing({flat,src,balcony,failed}:{flat:Flat;src:string;balcony:()=>void;failed:()=>void}){
  const {w,labels}=shapes[flat.pos%2?0:1];
  const flipX=flat.pos%2?1:-1, flipY=flat.pos<=2?1:-1;
  return <svg className="av-drawing realistic-drawing" viewBox="-7.6 -5.3 15.2 10.6" role="group" aria-label="Photorealistic furnished concept floor plan">
    <image href={src} x={-w/2-.2} y={-4.7} width={w+.4} height={9.4}
      preserveAspectRatio="none" transform={`scale(${flipX} ${flipY})`} onError={failed} />
    {labels.map(([x,z,label],i)=><g key={i} transform={`translate(${flipX*(x-w/2)} ${flipY*(z-4.5)})`}
      role={label==="Balcony"?"button":undefined} tabIndex={label==="Balcony"?0:undefined}
      aria-label={label==="Balcony"?"Open balcony view":undefined}
      onClick={label==="Balcony"?balcony:undefined} onKeyDown={label==="Balcony"?e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();balcony()}}:undefined}
      className={label==="Balcony"?"realistic-balcony":undefined}>
      <rect x={-label.length*.098-.14} y="-.25" width={label.length*.196+.28} height=".5" rx=".07" fill={label==="Balcony"?"#96592f":"#102f3e"} opacity=".94"/>
      <text textAnchor="middle" fontSize=".30" fill="white" y=".105">{label}</text>
    </g>)}
  </svg>;
}

export default function Plans(props: Options) {
  const { flat, preview, focusHome } = props;
  const dial = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null),
    api = useRef<{
      light: (v: number) => void;
      reset: () => void;
      zoom: (v: number) => void;
    } | null>(null);
  const handlers = useRef(props);
  handlers.current = props;
  useLayoutEffect(() => () => handlers.current.release(), []);
  const [photo, setPhoto] = useState(!!props.realistic);
  const [photoError, setPhotoError] = useState(false);
  const [plan, setPlan] = useState(!!props.initial2D),
    [fallback, setFallback] = useState(false);
  useLayoutEffect(()=>{props.onModel?.(!photo&&!plan&&!fallback)},[photo,plan,fallback]);
  const single = !!flat,
    pos = flat?.pos;
  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    if (photo && !photoError) {
      handlers.current.ready();
      return;
    }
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
      finishes = interiors(scene, flat?.duplex?[layout(false,flat.duplex),layout(false,flat.duplex)]:shapes);
    const tint = new T.MeshBasicMaterial({
      color: 0xffcf77,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    const hit: T.Mesh[] = [];
    const make = finishes.add;
    function target(id: number, x: number, z: number, w: number, d: number) {
      const mesh = new T.Mesh(geometry, tint);
      mesh.position.set(x, 0.8, z);
      mesh.scale.set(w, 1.86, d);
      mesh.userData.id = id;
      mesh.visible = false;
      scene.add(mesh);
      hit.push(mesh);
    }
    if (single && pos) {
      make(sceneParts(pos, true,flat), pos);
      target(5, pos % 2 ? 0 : -1, pos <= 2 ? -3.75 : 3.75, 4, 1.5);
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
      return Number(
        ray.intersectObjects(hit, false)[0]?.object.userData.id || 0,
      );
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
      const id = at(e);
      canvas.style.cursor = id ? "pointer" : "grab";
      handlers.current.hover(id);
    };
    canvas.onpointerleave = () => handlers.current.hover(0);
    canvas.onpointerup = (e) => {
      if (moved || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5)
        return;
      const id = at(e);
      if (id === 5) handlers.current.balcony();
      else if (id) handlers.current.pick(id);
    };
    const lost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    canvas.addEventListener("webglcontextlost", lost);
    api.current = {
      light(v) {
        hit.forEach((m) => (m.visible = m.userData.id === v));
        paint();
      },
      reset,
      zoom(v) {
        camera.zoom = Math.max(0.72, Math.min(2.4, camera.zoom * v));
        camera.updateProjectionMatrix();
        paint();
      },
    };
    api.current.light(handlers.current.preview);
    return () => {
      cancelAnimationFrame(frame);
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
  }, [pos, plan, fallback, single, photo, photoError]);
  useLayoutEffect(() => api.current?.light(preview), [preview, pos]);
  return (
    <div className="av-plan">
      <div className="av-model" ref={host}>
        {photo && !photoError && flat && props.realistic ? (
          flat.duplex?<Drawing {...props} furnishedMode/>:<RealisticDrawing flat={flat} src={props.realistic} balcony={props.balcony} failed={()=>{setPhotoError(true);setPhoto(false);setPlan(true)}} />
        ) : (plan || fallback) && <Drawing {...props} />}
      </div>
      <Bearing dial={dial} />
      <div className="av-modelbar">
        {props.realistic && !photoError && (
          <button aria-pressed={photo} onClick={() => {setPhoto(true);setPlan(true)}}>Furnished render</button>
        )}
        {props.realistic && !photoError && (
          <button aria-pressed={!photo && (plan || fallback)} onClick={() => {setPhoto(false);setPlan(true)}}>2D plan</button>
        )}
        {props.realistic && !fallback ? (
          <button aria-pressed={!photo && !plan} onClick={() => {setPhoto(false);setPlan(false)}}>3D view</button>
        ) : !props.realistic && !fallback && (
          <button onClick={() => setPlan(!plan)}>
            {plan ? "3D view" : "2D plan"}
          </button>
        )}
        {!photo && !plan && !fallback && (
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
      {props.stairFloor!==undefined&&<button className="plan-stairs" onClick={props.onStairs} aria-label={props.stairFloor===0?"View first floor plan":"View ground floor plan"}>
        <svg width="36" height="28" viewBox="0 0 36 28" aria-hidden="true"><path d="M3 25H10V19H16V13H22V7H32" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M24 3H32V11" fill="none" stroke="currentColor" strokeWidth="2"/></svg><span>{props.stairFloor===0?"Stairs to first floor":"Stairs to ground floor"}</span>
      </button>}
      {props.onTour && <div className="plan-tour-actions" aria-label="Explore this floor plan">
        <button onClick={()=>props.onTour?.(photo?"360-photo":"360")}><Rotate3d size={16}/> 360° interior</button>
        <button onClick={()=>props.onTour?.(photo||plan||fallback?"walk-photo":"walk")}><Footprints size={16}/> Manual walk</button>
        <button onClick={()=>props.onTour?.(photo||plan||fallback?"guided-photo":"guided")}><Rotate3d size={16}/> Guided tour</button>
      </div>}
      <div className="av-hint">
        {photo && !photoError ? (
          flat?.duplex?"Furnished concept plan · matching room geometry":"AI concept render"
        ) : plan || fallback ? (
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
