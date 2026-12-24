import {useEffect,useRef,useState} from "react";
import * as T from "three";
import GardenPanorama from "./GardenPanorama";
import {gardenSoftware} from "./GardenSoftware";
import {ArrowDown,ArrowLeft,ArrowRight,ArrowUp,RotateCcw,RotateCw,Home,TreePine} from "lucide-react";
type Move="forward"|"back"|"left"|"right"|"turnLeft"|"turnRight";
const base=import.meta.env.BASE_URL;
export default function GardenVisit({code,twoStorey,onExit,onHouse}:{code:string;twoStorey:boolean;onExit:()=>void;onHouse:()=>void}){
 const host=useRef<HTMLDivElement>(null),action=useRef<(m:Move)=>void>(()=>{}),reset=useRef(()=>{}),[panorama,setPanorama]=useState(true),[software,setSoftware]=useState(false),[fallback,setFallback]=useState(false),[place,setPlace]=useState("Garden entrance"),[photo,setPhoto]=useState(0);
 const photos=["sunset-house-entrance.webp","sunset-arrival-road.webp","sunset-arrival-open.webp"], labels=["Villa entrance","Community drive","Community gate"];
 useEffect(()=>{
  if(panorama)return;
  const node=host.current!;let renderer:T.WebGLRenderer|ReturnType<typeof gardenSoftware>;
  try{const gpu=new T.WebGLRenderer({antialias:true,powerPreference:"high-performance"});gpu.setPixelRatio(Math.min(1.5,devicePixelRatio));gpu.outputColorSpace=T.SRGBColorSpace;gpu.toneMapping=T.ACESFilmicToneMapping;gpu.toneMappingExposure=1.32;renderer=gpu;}catch{renderer=gardenSoftware();setSoftware(true);}
  const scene=new T.Scene();scene.background=new T.Color("#b7d1da");scene.fog=new T.Fog("#c9d8d4",25,65);
  const camera=new T.PerspectiveCamera(65,1,.06,85);node.append(renderer.domElement);renderer.domElement.setAttribute("aria-label","Interactive private backyard 3D walkthrough");renderer.domElement.tabIndex=0;
  scene.add(new T.HemisphereLight("#fff4da","#637c4a",2.3));const sun=new T.DirectionalLight("#ffe0af",2.8);sun.position.set(-8,13,5);scene.add(sun);
  const boxGeo=new T.BoxGeometry(1,1,1),leafGeo=new T.IcosahedronGeometry(1,renderer instanceof T.WebGLRenderer?1:0),trunkGeo=new T.CylinderGeometry(.13,.24,1,8),mats=new Map<string,T.MeshStandardMaterial>();
  const mat=(c:string)=>{if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.86}));return mats.get(c)!};
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:string)=>{const mesh=new T.Mesh(boxGeo,mat(c));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);scene.add(mesh);return mesh;};
  let seed=17;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const leaf=(x:number,y:number,z:number,sx:number,sy:number,sz:number,c:string)=>{const m=new T.Mesh(leafGeo,mat(c));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.y=rand()*Math.PI;scene.add(m);};
  box(0,-.12,0,40,.24,40,"#64834e");
  box(0,-.02,1.3,14,.07,16,"#82a363");
  // Villa's rear elevation, glazed doors, warm timber and covered patio.
  box(0,1.7,-6.1,12,3.4,4.2,"#d9cbb4");
  box(0,3.5,-6.05,12.45,.32,4.5,"#e9ded0");
  if(twoStorey){box(-1.4,5.05,-6.4,9,3.1,3.5,"#e5d8c5");box(-1.4,6.65,-6.4,9.5,.3,3.9,"#d7c9b6");box(-1.4,4.85,-4.59,5.5,2,.08,"#384f51");}
  box(-.8,1.3,-3.96,5.3,2.6,.11,"#263c41");
  for(let x=-3.35;x<1.95;x+=1.73){box(x,1.3,-3.87,1.59,2.36,.08,"#719897");box(x+.6,1.3,-3.805,.04,2.38,.04,"#243b3a");}
  for(let x=2.6;x<5.7;x+=.22)box(x,1.5,-3.85,.10,3,.12,"#8d6344");
  box(0,.06,-2.7,11,.13,2.8,"#bfb2a0");box(0,2.95,-2.7,11,.15,2.85,"#c9b7a0");
  for (const x of [-5.25,5.25])box(x,1.5,-1.4,.16,3,.16,"#9b7555");
  for(let z=-1;z<=8;z+=.72)box(0,.055,z,1.7,.09,.61,"#d3c5ab");
  for(let x=-4;x<=4;x+=.72)box(x,.06,6.8,.61,.09,1.6,"#d3c5ab");
  for(const x of [-6.7,6.7])box(x,.9,2.6,.17,1.8,14.5,"#c6bca7");
  box(0,.9,9.8,13.6,1.8,.18,"#c6bca7");
  // Border hedges, palms and flowering plants clear of the pedestrian paths.
  for(const x of [-5.8,5.8])for(let z=-.4;z<9.2;z+=.58){leaf(x,.48,z,.55,.56,.5,["#466d38","#6d914b","#375d34"][Math.floor(rand()*3)]);if(rand()>.55)leaf(x-.2,.91,z,.12,.12,.12,"#e2a0a1");}
  for(let x=-5.5;x<=5.5;x+=.52)leaf(x,.5,9.12,.54,.7,.46,"#426c38");
  for(const [x,z] of [[-4.4,1.7],[4.5,3],[-4.2,8],[4.8,8.1]]){const trunk=new T.Mesh(trunkGeo,mat("#8b6f50"));trunk.position.set(x,1.75,z);trunk.scale.y=3.5;scene.add(trunk);for(let a=0;a<9;a++){const angle=a*Math.PI*2/9;const frond=new T.Mesh(leafGeo,mat(a%2?"#59984a":"#397440"));frond.scale.set(.23,.12,1.6);frond.rotation.set(.2,angle,.12);frond.position.set(x+Math.sin(angle)*.84,3.6-Math.abs(Math.cos(angle))*.18,z+Math.cos(angle)*.84);scene.add(frond);}}
  for(let i=0;i<55;i++){let x=(rand()>.5?1:-1)*(3.1+rand()*2.1),z=rand()*8;leaf(x,.18,z,.17+rand()*.2,.23,.25,"#78994c");}
  for(const x of [-3.5,3.5]){box(x,.47,6.65,1.9,.16,.53,"#966e48");box(x,.22,6.65,1.6,.44,.35,"#5f6157");box(x,.8,6.91,1.9,.4,.09,"#b28b60");}
  for(const x of [-1.25,1.25])for(const z of [0,3,6]){box(x,.24,z,.08,.48,.08,"#303a33");box(x,.45,z,.16,.11,.16,"#f4d79d");}
  let x=0,z=-.5,yaw=Math.PI,pitch=0,tx=x,tz=z,tyaw=yaw,tpitch=0,frame=0,prev=performance.now(),lastPlace="",lastDraw=0,dirty=true;
  const clamp=T.MathUtils.clamp; const move=(m:Move)=>{if(m==="turnLeft")tyaw+=Math.PI/6;else if(m==="turnRight")tyaw-=Math.PI/6;else{const a=tyaw+(m==="left"?Math.PI/2:m==="right"?-Math.PI/2:m==="back"?Math.PI:0);tx=clamp(tx-Math.sin(a)*.85,-4.8,4.8);tz=clamp(tz-Math.cos(a)*.85,-1.3,8.3);}};action.current=move;reset.current=()=>{tx=0;tz=-.5;tyaw=Math.PI;tpitch=0;};
  const resize=()=>{const w=node.clientWidth,h=node.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix();dirty=true;};const ro=new ResizeObserver(resize);ro.observe(node);resize();
  let drag:{x:number;y:number}|null=null;const canvas=renderer.domElement;canvas.style.touchAction="none";
  const down=(e:PointerEvent)=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)};const pointer=(e:PointerEvent)=>{if(!drag)return;tyaw+=(e.clientX-drag.x)*.005;tpitch=clamp(tpitch+(e.clientY-drag.y)*.004,-.65,.65);drag={x:e.clientX,y:e.clientY};};
  const up=()=>drag=null;const keys:Record<string,Move>={ArrowUp:"forward",w:"forward",ArrowDown:"back",s:"back",ArrowLeft:"left",a:"left",ArrowRight:"right",d:"right",q:"turnLeft",e:"turnRight"};
  const key=(e:KeyboardEvent)=>{const m=keys[e.key];if(m){e.preventDefault();move(m);}};canvas.addEventListener("pointerdown",down);canvas.addEventListener("pointermove",pointer);canvas.addEventListener("pointerup",up);canvas.addEventListener("pointercancel",up);window.addEventListener("keydown",key);
  function tick(now:number){const dt=Math.min(.05,(now-prev)/1000);prev=now;const k=1-Math.exp(-dt*7);x+=(tx-x)*k;z+=(tz-z)*k;yaw+=(tyaw-yaw)*k;pitch+=(tpitch-pitch)*k;const bob=Math.min(.037,Math.hypot(tx-x,tz-z)*.07)*Math.sin(now*.015);camera.position.set(x,1.66+bob,z);camera.rotation.set(pitch,yaw,0,"YXZ");if((dirty||Math.abs(tx-x)+Math.abs(tz-z)+Math.abs(tyaw-yaw)+Math.abs(tpitch-pitch)>.001)&&now-lastDraw>25){renderer.render(scene,camera);lastDraw=now;dirty=false;}const p=z<.7?"Garden entrance":z<4.8?"Garden pathway":"Backyard seating";if(p!==lastPlace){lastPlace=p;setPlace(p);}frame=requestAnimationFrame(tick);}frame=requestAnimationFrame(tick);
  return()=>{cancelAnimationFrame(frame);ro.disconnect();window.removeEventListener("keydown",key);canvas.remove();boxGeo.dispose();leafGeo.dispose();trunkGeo.dispose();mats.forEach(m=>m.dispose());renderer.dispose();};
 },[twoStorey,panorama]);
 const move=(m:Move)=>{if(fallback)setPhoto(p=>(p+(m==="back"||m==="left"||m==="turnLeft"?2:1))%photos.length);else action.current(m);};
 return <section className="garden-visit" aria-label={code+" garden walkthrough"}>{panorama?<GardenPanorama on3D={()=>setPanorama(false)}/>:<div className={"garden-view "+(fallback?"garden-photo-mode":"")} ref={host}>{fallback&&<img src={base+photos[photo]} alt={labels[photo]+" shared concept photo"}/>}</div>}<header className="garden-head"><div><div className="av-label">SUNSET HOME / {code}</div><h1>Private garden</h1><span>{panorama?"Realistic 360° garden":fallback?labels[photo]:place}</span></div><button onClick={onExit}><ArrowLeft size={17}/> Entrance</button></header>{!panorama&&<div className="garden-help"><strong>Explore the backyard</strong><p>{fallback?"Use the arrows to browse shared concept garden photographs.":"Drag to look around. Use W A S D, arrow keys or the controls to walk in any direction. Q / E turn."}</p><button className="garden-mode" onClick={()=>{setFallback(false);setPanorama(true)}}>Realistic garden panorama</button><small>{fallback?"Shared garden reference images":software?"Software 3D concept garden":"Interactive concept garden · not a surveyed plot"}</small></div>}<div className="garden-bottom">{!panorama&&<div className="garden-pad">{([["forward",ArrowUp,"Forward"],["left",ArrowLeft,"Left"],["back",ArrowDown,"Backward"],["right",ArrowRight,"Right"],["turnLeft",RotateCcw,"Turn left"],["turnRight",RotateCw,"Turn right"]] as const).map(([m,Icon,label])=><button key={m} onClick={()=>move(m)} aria-label={label}><Icon size={19}/><span>{label}</span></button>)}<button onClick={()=>fallback?setPhoto(0):reset.current()} aria-label="Reset garden"><RotateCcw size={18}/> Reset</button></div>}<button className="arrival-primary" onClick={onHouse}><Home size={18}/> Go to House <ArrowRight size={18}/></button></div></section>;
}
