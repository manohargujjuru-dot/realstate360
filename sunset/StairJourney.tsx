import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowLeft, Pause, Play, X } from "lucide-react";

// A continuous perspective staircase, navigable between the two concept levels.
// The stair transition is separate from the shared floor geometry, not a surveyed stairwell.
type Vec=[number,number,number];
type Quad={points:Vec[];color:string};
const steps=16,rise=3.04/steps,run=.29,length=steps*run;
const walls:Quad[]=[];
function quad(points:Vec[],color:string){walls.push({points,color});}
for(let i=0;i<steps;i++){
 const z=i*run,y=(i+1)*rise;
 quad([[-.9,y,z],[.9,y,z],[.9,y,z+run],[-.9,y,z+run]],i%2?"#b8936c":"#c6a17b");
 quad([[-.9,y-rise,z],[.9,y-rise,z],[.9,y,z],[-.9,y,z]],"#967653");
 quad([[-.9,y+.012,z+.018],[.9,y+.012,z+.018],[.9,y+.012,z+.042],[-.9,y+.012,z+.042]],"#6f533e");
 // Wood grain strips and a small brass stair nosing.
 for(let j=1;j<7;j++)quad([[-.88,y+.003,z+j*run/8],[.88,y+.003,z+j*run/8],[.88,y+.003,z+j*run/8+.005],[-.88,y+.003,z+j*run/8+.005]],j%2?"#b48d68":"#d0ac8a");
 for(const x of [-.97,.97]){
  quad([[x,y-.25,z],[x,y-.25,z+run],[x,y+2.8,z+run],[x,y+2.8,z]],"#e2dbce");
  quad([[x*.94,y+.95,z],[x*.94,y+.95+rise,z+run],[x*.94,y+1.0+rise,z+run],[x*.94,y+1.0,z]],"#765339");
 }
}
quad([[-.95,0,-1.5],[.95,0,-1.5],[.95,0,0],[-.95,0,0]],"#b89e80");
quad([[-.95,steps*rise,length],[.95,steps*rise,length],[.95,steps*rise,length+1.5],[-.95,steps*rise,length+1.5]],"#b89e80");
for(const z of [-1.5,length+1.5]){
 const y=z<0?0:steps*rise;
 quad([[-.95,y,z],[.95,y,z],[.95,y+2.7,z],[-.95,y+2.7,z]],"#d6ccbc");
 const zz=z+(z<0?.015:-.015);
 quad([[-.65,y,zz],[.65,y,zz],[.65,y+2.35,zz],[-.65,y+2.35,zz]],"#765b45");
 const zz2=zz+(z<0?.015:-.015);
 quad([[-.55,y,zz2],[.55,y,zz2],[.55,y+2.25,zz2],[-.55,y+2.25,zz2]],"#bd9b76");
 for(let i=1;i<7;i++){const x=-.55+i*.16;quad([[x,y,zz2],[x+.012,y,zz2],[x+.012,y+2.25,zz2],[x,y+2.25,zz2]],"#9e7b59");}
}
function clip(points:Vec[]):Vec[]{
 const out:Vec[]=[];
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],ia=a[2]>.06,ib=b[2]>.06;
  if(ia)out.push(a);
  if(ia!==ib){const t=(.06-a[2])/(b[2]-a[2]);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,.06]);}
 }
 return out;
}
export default function StairJourney({up,onDone,onCancel}:{up:boolean;onDone:()=>void;onCancel:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null), progress=useRef(0), auto=useRef(true), held=useRef(0), step=useRef(0);
 const done=useRef(onDone);done.current=onDone;
 const [percent,setPercent]=useState(0),[playing,setPlaying]=useState(true);
 const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 const setAuto=(v:boolean)=>{auto.current=v;held.current=0;setPlaying(v)};
 function nudge(dir:number){setAuto(false);step.current=dir;held.current=dir;}
 function release(){held.current=0;}
 useEffect(()=>{
  const c=canvas.current!,ctx=c.getContext("2d")!;
  let frame=0,last=performance.now(),finished=false,prev=-1,impulse=0;
  const resize=()=>{c.width=Math.min(1200,c.clientWidth||900);c.height=Math.min(800,c.clientHeight||600);prev=-1;};
  const observer=new ResizeObserver(resize);observer.observe(c);resize();
  function draw(p:number){
   const w=c.width,h=c.height;const t=up?p:1-p,d=up?1:-1;
   const z=t*length,y=t*steps*rise+1.64+(reduced?0:Math.sin(p*steps*Math.PI*2)*.023);
   const eyeX=reduced?0:Math.sin(p*steps*Math.PI)*.025;
   const pitch=up?.26:-.28,cp=Math.cos(pitch),sp=Math.sin(pitch),f=h*.94;
   const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,"#c9c2b7");grad.addColorStop(.55,"#f1e5d0");grad.addColorStop(1,"#7d6350");ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
   const polys=walls.map(face=>{
    const verts=clip(face.points.map(([x,yy,zz]):Vec=>{const xx=d*(x-eyeX),dy=yy-y,dz=d*(zz-z);return [xx,dy*cp-dz*sp,dz*cp+dy*sp];}));
    return {verts,color:face.color,depth:verts.reduce((a,v)=>a+v[2],0)/(verts.length||1)};
   }).filter(face=>face.verts.length>=3).sort((a,b)=>b.depth-a.depth);
   for(const face of polys){
    ctx.beginPath();face.verts.forEach(([x,y,z],i)=>{const X=w/2+x*f/z,Y=h/2-y*f/z;i===0?ctx.moveTo(X,Y):ctx.lineTo(X,Y);});ctx.closePath();
    ctx.fillStyle=face.color;ctx.fill();
   }
   const shade=ctx.createRadialGradient(w*.52,h*.38,h*.08,w*.52,h*.45,Math.max(w,h)*.66);
   shade.addColorStop(0,"#fff0c110");shade.addColorStop(1,"#2c201a68");ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
  }
  function tick(now:number){
   const elapsed=(now-last)/1000;const dt=Math.max(0,Math.min(.06,elapsed));last=now;
   if(step.current){impulse=step.current*.065;step.current=0;}
   let delta=auto.current?dt*(reduced?1:.23):held.current*dt*.24;
   if(impulse){const n=Math.sign(impulse)*Math.min(Math.abs(impulse),dt*.28);delta+=n;impulse-=n;}
   progress.current=Math.max(0,Math.min(1,progress.current+delta));
   if(prev!==progress.current){
    prev=progress.current;draw(prev);setPercent(Math.round(prev*100));
   }
   if(progress.current>=1&&!finished){finished=true;done.current();return;}
   frame=requestAnimationFrame(tick);
  }
  function down(e:KeyboardEvent){
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   const k=e.key.toLowerCase(),dir=k==="w"||k==="arrowup"?1:k==="s"||k==="arrowdown"?-1:0;
   if(dir){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)nudge(dir);}
  }
  function keyup(e:KeyboardEvent){if(["w","s","arrowup","arrowdown"].includes(e.key.toLowerCase())){e.stopImmediatePropagation();release();}}
  window.addEventListener("keydown",down,true);window.addEventListener("keyup",keyup,true);window.addEventListener("blur",release);
  frame=requestAnimationFrame(tick);
  return()=>{observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener("keydown",down,true);window.removeEventListener("keyup",keyup,true);window.removeEventListener("blur",release)};
 },[up,reduced]);
 return <div className="stair-journey" role="region" aria-label={up?"Walk upstairs":"Walk downstairs"}>
  <canvas ref={canvas} aria-label="Interactive three-dimensional staircase"/>
  <div className="stair-head"><div><small>SUNSET HOME / STAIRCASE CONCEPT</small><h2>{up?"Walking upstairs":"Walking downstairs"}</h2></div><button onClick={onCancel} aria-label="Return to previous floor"><X size={20}/></button></div>
  <div className="stair-instructions"><strong>Manual staircase controls</strong><span>↑ / W · Walk toward the next floor</span><span>↓ / S · Step back</span><span>Tap or hold the direction arrows. Pause the automatic climb to walk manually.</span></div>
  <div className="stair-bottom">
    <div className="stair-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Staircase progress"><span style={{width:percent+"%"}}/></div>
    <p>{up?"Ground floor → First floor":"First floor → Ground floor"} · {percent}%</p>
    <div className="stair-buttons"><button onClick={onCancel}><ArrowLeft size={16}/> Return</button><button onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);nudge(-1)}} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onClick={e=>{if(e.detail===0){nudge(-1);release()}}}><ArrowDown size={16}/> Step back</button><button onClick={()=>setAuto(!playing)}>{playing?<Pause size={16}/>:<Play size={16}/>} {playing?"Pause":"Auto walk"}</button><button onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);nudge(1)}} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onClick={e=>{if(e.detail===0){nudge(1);release()}}}><ArrowUp size={16}/> Continue {up?"up":"down"}</button></div>
  </div>
 </div>;
}
