import {installDoors} from "./WalkDoors"
import {navigation} from "./route"
import {walkLevel, rise, stairPose, length as stairLength, lip, lowerZ, upperZ, courtyard, staircaseParts} from "./DuplexWalk";
import { advance, pace, type paceControl } from "./WalkMotion";

// Canvas 2D depth-buffer renderer for the same furnished walkthrough geometry.
// Also renders the furnished-plan walk with photographs anchored to fixed surfaces.
import type { Flat } from "./data";
import { walkLayout } from "./home";
import { walkGPU } from "./WalkGPU";
import { surface } from "./finishes";

type V = [number, number, number];
type RGB = [number, number, number];
type UV = [number, number];
type Vertex = [number,number,number,number,number];
type Finish="landscape"|"art"|"cabinets"|"stone"|"grain"|"tile"|"mirror"|"shelf";
export type Material = "lawn"|"upperFloor"|Finish|"floor"|"wood"|"fabric"|"plaster"|"glass"|"glow";
export type Texture={width:number;height:number;data:Uint8ClampedArray};
export type Face = {movable?:boolean;  vertices: V[]; uv:UV[]; normal: V; color: RGB; material:Material };
const near = .065;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
function texture(canvas:HTMLCanvasElement):Texture{
 return {width:canvas.width,height:canvas.height,data:canvas.getContext("2d")!.getImageData(0,0,canvas.width,canvas.height).data};
}
function materialTexture(kind:Material){
 const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
 const ctx=canvas.getContext("2d")!,img=ctx.createImageData(128,128);
 let seed=1327;const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  let v=233+(random()-.5)*12;
  if(kind==="wood"){
   const wave= Math.sin(y*.43+Math.sin(x*.045)*2.8)+.42*Math.sin(y*1.8+Math.sin(x*.023)*3);
   v=224+wave*15+(random()-.5)*12;
  }else if(kind==="fabric")v=220+(x%3===0?14:-3)+(y%3===0?15:-2)+(random()-.5)*14;
  else if(kind==="plaster")v=240+Math.sin(x*.12)*2+Math.sin(y*.09)*2+(random()-.5)*7;
  const i=(y*128+x)*4;img.data[i]=img.data[i+1]=img.data[i+2]=v;img.data[i+3]=255;
 }
 ctx.putImageData(img,0,0);return texture(canvas);
}
function facesFor(flat: Flat, parts: ReturnType<typeof walkLayout>["parts"], w: number, furnished=false, villa=false) {
  const faces: Face[] = [];
  const mirror = flat.pos === 2 || flat.pos === 3;
  const add = (v: V[], n: V, rgb: RGB, material:Material) => {
    const uv:UV[]=v.map(([x,y,z])=>{
      if(material==="floor")return [x/w,z/9];
      if(material==="glass"){const axis=Math.abs(n[0])>.6?2:0;const min=Math.min(...v.map(p=>p[axis])),max=Math.max(...v.map(p=>p[axis]));const lo=Math.min(...v.map(p=>p[1])),hi=Math.max(...v.map(p=>p[1]));return [(axis===2?z-min:x-min)/Math.max(.01,max-min),1-(y-lo)/Math.max(.01,hi-lo)];}
      const horizontal=Math.abs(n[1])>.58;
      const scale=material==="wood"?1.4:material==="fabric"?3.5:1.1;
      return [(Math.abs(n[0])>.65?z:x)*scale,(horizontal?z:y)*scale];
    });
    if (mirror) { v = v.map(([x,y,z])=>[w-x,y,z]); n = [-n[0],n[1],n[2]]; }
    faces.push({vertices:v,uv,normal:n,color:rgb,material});
  };
  if(furnished){
    // Fixed world coordinates. Panels are clipped, depth-tested and occluded like furniture.
    const panel=(mat:Finish,x:number,z:number,y:number,width:number,height:number,side:0|1|2|3)=>{
      const [dx,dz]=[[1,0],[0,-1],[-1,0],[0,1]][side];
      const verts:V[]=[[x,y,z],[x+dx*width,y,z+dz*width],[x+dx*width,y+height,z+dz*width],[x,y+height,z]];
      add(verts,[-dz,0,dx],[255,255,255],mat);
      faces[faces.length-1].uv=[[0,1],[1,1],[1,0],[0,0]];
    };
    const s=w-8;
    if(!flat.duplex&&!villa){
    panel("landscape",-10,-6,-3,w+20,10,0);
    panel("landscape",-5,16,-3,24,10,1);
    panel("landscape",w+5,-7,-3,24,10,3);
    panel("landscape",w+9,16,-3,w+18,9,2);
    }
    for(const x of [0,...(!flat.duplex||flat.duplex==="upper"?[w-4]:[])]){
      panel("art",x+1.17,.18,1.42,1.66,.74,0);
    }
    if(flat.duplex!=="upper"){
      panel("cabinets",w-.57,5.04,1.47,2.94,1.04,3);
      panel("tile",w-.56,5.04,.99,2.94,.47,3);
    }
    if(flat.duplex){
      panel("mirror",1.29,4.61,1.02,.90,1.02,0);
      if(flat.duplex==="upper")panel("mirror",10.18,4.61,1.02,.90,1.02,0);
      
    }
    for(const x of [s+.47,s+3.45]){
      const a=x+.033;
      panel("grain",x,1.61,.01,.075,2.63,0);
      panel("grain",a,1.45,.01,.16,2.63,3);
    }
  }
  for (const [x,z,a,d,h,b,c,kind,yaw=0] of parts) {
    if (a<=0 || d<=0 || h<=0) continue;
    if(furnished&&kind==="glass"&&(x<.1||x>w-.2||z<1.6))continue;
    const hex = Number.parseInt(c.slice(1),16);
    const color: RGB = [hex>>16&255,hex>>8&255,hex&255];
    const turn = -yaw, cos=Math.cos(turn), sin=Math.sin(turn);
    const transform = (p: V): V => {
      const px=p[0]-a/2, pz=p[2]-d/2;
      return [x+a/2+px*cos-pz*sin,b+p[1],z+d/2+px*sin+pz*cos];
    };
    const normal = (n: V): V => [n[0]*cos-n[2]*sin,n[1],n[0]*sin+n[2]*cos];
    let material:Material=kind==="floor"?"floor":kind==="timber"?"wood":kind==="soft"?"fabric":kind==="glow"?"glow":kind==="glass"&&(x<.1||x>w-.2||z<.1)?"glass":"plaster";
    // Room-scale shading: warm light from the balcony, softer ambient light toward the entrance.
    const daylight=.82+.20*Math.exp(-Math.max(0,z-1.3)*.15);
    const face = (v: V[], n: V, light:number) => {
      const worldNormal=normal(n);
      const shade=material==="glow"?1.12:material==="floor"?.98:light*daylight;
      const rgb=(material==="floor"||material==="glass"?[255,255,255]:color).map(k=>Math.min(255,Math.round(k*shade+9))) as RGB;
      add(v.map(transform),worldNormal,rgb,material);
    };
    if (kind==="round" || kind==="oval") {
      const sides=16;
      const ring=(i:number,y:number,r=1):V=>[a/2+a/2*r*Math.cos(i*Math.PI*2/sides),y,d/2+d/2*r*Math.sin(i*Math.PI*2/sides)];
      for(let i=0;i<sides;i++) {
        const theta=(i+.5)*Math.PI*2/sides;
        const n:V=[Math.cos(theta),0,Math.sin(theta)], light=.80+.18*Math.cos(theta-.6);
        if(kind==="oval"){
          const rings=4;
          for(let j=0;j<rings;j++){
            const t=-Math.PI/2+j*Math.PI/rings,u=t+Math.PI/rings;
            const mid=(t+u)/2;
            face([ring(i,h*(.5+.5*Math.sin(t)),Math.cos(t)),ring(i+1,h*(.5+.5*Math.sin(t)),Math.cos(t)),ring(i+1,h*(.5+.5*Math.sin(u)),Math.cos(u)),ring(i,h*(.5+.5*Math.sin(u)),Math.cos(u))],[n[0]*Math.cos(mid),Math.sin(mid),n[2]*Math.cos(mid)],light*(.88+.12*Math.sin(mid)));
          }
        }else face([ring(i,0),ring(i+1,0),ring(i+1,h),ring(i,h)],n,light);
      }
      if(kind==="round")face(Array.from({length:sides},(_,i)=>ring(i,h)),[0,1,0],1.05);
    } else if(kind==="soft"&&Math.min(a,d,h)>.05){
      // Beveled upholstery: rounded edges catch the light rather than looking like cubes.
      const r=Math.min(a,d,h)*.18, k=r*.6;
      const ring=(y:number,inset:number):V[]=>[[inset+r,y,inset],[a-inset-r,y,inset],[a-inset,y,inset+r],[a-inset,y,d-inset-r],[a-inset-r,y,d-inset],[inset+r,y,d-inset],[inset,y,d-inset-r],[inset,y,inset+r]];
      const lower=ring(0,k),lo=ring(k,0),hi=ring(h-k,0),upper=ring(h,k);
      for(let i=0;i<8;i++){
        const j=(i+1)%8,dx=hi[j][0]-hi[i][0],dz=hi[j][2]-hi[i][2],len=Math.hypot(dx,dz)||1,n:V=[dz/len,0,-dx/len];
        const light=.83+.13*n[0]-.09*n[2];
        face([lo[i],lo[j],hi[j],hi[i]],n,light);
        face([hi[i],hi[j],upper[j],upper[i]],[n[0]*.7,.7,n[2]*.7],light*.95+.07);
        face([lower[i],lower[j],lo[j],lo[i]],[n[0]*.7,-.7,n[2]*.7],light*.83);
      }
      face(upper,[0,1,0],1.04);face(lower,[0,-1,0],.68);
    } else {
      face([[0,0,0],[0,h,0],[a,h,0],[a,0,0]],[0,0,-1],.92);
      face([[0,0,d],[a,0,d],[a,h,d],[0,h,d]],[0,0,1],.80);
      face([[0,0,0],[0,0,d],[0,h,d],[0,h,0]],[-1,0,0],.87);
      face([[a,0,0],[a,h,0],[a,h,d],[a,0,d]],[1,0,0],.98);
      face([[0,h,0],[0,h,d],[a,h,d],[a,h,0]],[0,1,0],1.04);
      face([[0,0,0],[a,0,0],[a,0,d],[0,0,d]],[0,-1,0],.9);
    }
  }
  return faces;
}
function clip(poly:Vertex[]) {
  const out:Vertex[]=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i], b=poly[(i+1)%poly.length], inside=a[2]>=near, next=b[2]>=near;
    if(inside)out.push(a);
    if(inside!==next){
      const t=(near-a[2])/(b[2]-a[2]);
      out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,near,a[3]+(b[3]-a[3])*t,a[4]+(b[4]-a[4])*t]);
    }
  }
  return out;
}
type Controls = {
  onLevel?:(n:number)=>void; onFlight?:(v:boolean)=>void; modelOnly?:boolean;
  mapReady?:(points:import("./WalkMap").MapPoint[])=>void; mapMove?:(x:number,z:number,yaw:number)=>void;
  speedControl: ReturnType<typeof paceControl>;
  photo?:(room:string)=>void;pin?:(x:number,y:number,heading:number)=>void;
  onComplete:()=>void;onManual:()=>void;
  host: HTMLElement; flat: Flat; mode: string; startRoom?:string;
  signal: AbortSignal;
  onRooms: (r:string[])=>void; onCurrent:(i:number)=>void;
  onPlaying:(playing:boolean)=>void; onPaused:(paused:boolean)=>void;
  onYaw:(yaw:number)=>void;
};
export function softwareVisit({onLevel,onFlight,modelOnly,mapReady,mapMove,speedControl,photo,pin,onComplete,onManual,host,flat,mode,startRoom,signal,onRooms,onCurrent,onPlaying,onPaused,onYaw}:Controls) {
  const villa=mode==="walk"&&flat.code.startsWith("House ")
  const stack=mode==="walk"&&flat.duplex?[walkLevel(false),walkLevel(true)]:undefined
  let level=flat.duplex==="upper"?1:0
  const {parts,w,plan,nav:initialNav}=stack?.[level]??walkLayout(flat.beds===3,flat.duplex)
  let nav=initialNav, elevation=stack?rise*level:0
  let flight:undefined|{d:number,dir:number,offset:number}
  const furnished=!!photo&&!modelOnly

  const mirror=flat.pos===2||flat.pos===3, sign=mirror?-1:1;
  if(villa&&!stack){
    const body=parts.filter(([x,z,a,d,h,b,c,k])=>!(k==="glass"&&(x<.1||x>w-.2||z<1.6))&&!(z===0&&b===.95&&a===4))
    // Move the small balcony table out of the garden passage.
    for(const item of body)if(item[1]===.19&&item[2]===.65){item[0]=w-7.84;item[1]=-1.15}
    parts.splice(0,parts.length,...body)
    nav=navigation(parts,w,undefined,true)
  }
  if(mode==="walk")mapReady?.(nav.stops);
  const faces:Face[]=[]
  if(stack){
    for(const [i,shell] of stack.entries()){
      const levelFaces=facesFor({...flat,duplex:i?"upper":"ground"},shell.parts,w,furnished)
      for(const f of levelFaces){
        if(i){
          for(const v of f.vertices)v[1]+=rise
          if(f.material==="floor")f.material="upperFloor"
        }
        faces.push(f)
      }
    }
    faces.push(...facesFor(flat,staircaseParts(),w))
  }else faces.push(...facesFor(flat,parts,w,villa?furnished:!!photo,villa))
  if(villa){
    const scenery:Face[]=[]
    const garden=courtyard(scenery,Number(flat.code.split(" ").pop())||0)
    for(const f of scenery){
      for(const v of f.vertices)v[0]=mirror?12-v[0]:v[0]+w-12
      if(mirror)f.normal[0]*=-1
    }
    for(const p of garden)p[0]+=w-12
    faces.push(...scenery,...facesFor(flat,garden,w))
  }
  const doors=villa?installDoors(w,!!stack,mirror,items=>facesFor(flat,items,w),faces):[]
  

  const textures:Partial<Record<Material,Texture>>={};
  {
  const floorMap=surface(w,stack?.[0].plan.parts??plan.parts);const floor=texture(floorMap.image);floorMap.dispose();
  Object.assign(textures,{floor,wood:materialTexture("wood"),fabric:materialTexture("fabric"),plaster:materialTexture("plaster")});
  if(stack){
    const upper=surface(w,stack[1].plan.parts)
    textures.upperFloor=texture(upper.image);upper.dispose()
  }
  if(villa){
    const load=(url:string,kind:"lawn"|"landscape")=>{
      const img=new Image()
      img.onload=()=>{
        if(signal.aborted)return
        const c=document.createElement("canvas"),lawn=kind==="lawn"
        const resolution=gpu?512:192
        c.width=lawn?resolution:img.width;c.height=lawn?resolution:img.height
        const g=c.getContext("2d")!
        if(lawn)g.imageSmoothingQuality="high"
        if(lawn)g.drawImage(img,1,1,img.width/2-3,img.height/2-3,0,0,resolution,resolution)
        else g.drawImage(img,0,0)
        textures[kind]=texture(c);dirty=true
      }
      img.src=url
    }
    load(`${import.meta.env.BASE_URL}villa-horizon.webp`,"landscape")
    load(`${import.meta.env.BASE_URL}villa-surfaces.webp`,"lawn")
  }
  if(furnished){
    // Material samples from the project's own equirectangular concepts.
    const sample=(name:string,regions:[Finish,number,number,number,number][])=>{
      const img=new Image();
      img.onload=()=>{
        if(signal.aborted)return;
        for(const [kind,x,y,a,d] of regions){
          const sheet=document.createElement("canvas");
          sheet.width=Math.max(16,Math.round(img.width*a));sheet.height=Math.max(16,Math.round(img.height*d));
          const c=sheet.getContext("2d",{willReadFrequently:true})!;
          c.drawImage(img,img.width*x,img.height*y,img.width*a,img.height*d,0,0,sheet.width,sheet.height);
          textures[kind]=texture(sheet);
        }
        dirty=true;
      };
      img.src=import.meta.env.BASE_URL+"sunset-pano-"+name+".webp";
    };
    if(!villa)sample("garden",[["landscape",.04,.19,.81,.58]]);
    sample("bedroom-1",[["art",.434,.36,.128,.12],["grain",.83,.345,.04,.29]]);
    sample("kitchen",[["cabinets",.12,.25,.175,.177],["tile",.198,.485,.092,.10],["shelf",.685,.31,.065,.29]]);
    sample("bath",[["mirror",.397,.235,.18,.346],["stone",.287,.30,.049,.22]]);
  }else if(!villa){
  const outdoor=new Image();outdoor.src=import.meta.env.BASE_URL+"sunset-arrival-road.webp";
  outdoor.onload=()=>{if(signal.aborted)return;const c=document.createElement("canvas");c.width=640;c.height=360;c.getContext("2d")!.drawImage(outdoor,0,0,640,360);textures.glass=texture(c);dirty=true;};
  }
  }
  let canvas=document.createElement("canvas");
  let gpu:ReturnType<typeof walkGPU>;
  if(photo||stack)try{gpu=walkGPU(canvas,faces,textures);}catch{canvas=document.createElement("canvas");}
  canvas.dataset.renderer=gpu?"webgl":"canvas";
  canvas.setAttribute("aria-label",photo?"Interactive furnished floor plan walkthrough":"Interactive furnished interior, software 3D view");
  canvas.tabIndex=0;
  const ctx=gpu?null:canvas.getContext("2d",{alpha:false});
  if(!gpu&&!ctx) throw new Error("Canvas 2D unavailable");
  host.append(canvas);
  let width=0,height=0, image:ImageData, depth:Float32Array;
  let pos=nav.stops[mode==="360"?1:0].p.clone(), yaw=0,pitch=-.05,fov=62,manualMove=0,stepRemaining=0,moveHeld=false;
  let room=mode==="360"?1:0, route:ReturnType<typeof nav.path>[number]|undefined,
    distance=0, goal=-1, auto=false, paused=false, held=false, frame=0, dirty=true, last=performance.now(), dwell=0;
  let startX=0,startY=0,drag=false,aimYaw=0,aimPitch=-.05,phase=0,stride=0;
  const velocity=pos.clone().set(0,0);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const keys=new Set<string>();
  const worldX=(x:number)=>mirror?w-x:x;
  const targetYaw=(p:typeof pos, target:typeof pos)=>Math.atan2((target.x-p.x)*sign,-(target.y-p.y));
  if(mode==="walk"&&level===0&&nav.clear(pos.x,8.3))pos.y=photo?9.12:8.3;
  const resume=nav.stops.findIndex(s=>s.name===startRoom);
  if(resume>=0){room=resume;pos=nav.stops[room].p.clone();}
  yaw=aimYaw=targetYaw(pos,nav.stops[room].look);
  onRooms(nav.stops.map(s=>s.name));onCurrent(room);photo?.(nav.stops[room].name);
  // Lower the raster budget only while moving. Restore detail when settled.
  let hd=false;
  let movingPixels=gpu?3200000:410000, lastMotion=-Infinity, preview=false, slowFrames=0;
  let background:Uint32Array;
  function sizeForMotion(active:boolean){
    preview=active;
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    const scale=Math.min(devicePixelRatio||1,2,Math.sqrt((gpu?3200000:active&&!hd?movingPixels:2100000)/(w*h)));
    const nw=Math.max(1,Math.round(w*scale)),nh=Math.max(1,Math.round(h*scale));
    if(nw===width&&nh===height)return;
    if(gpu){gpu.size(width=nw,height=nh);return;}
    canvas.width=width=nw;canvas.height=height=nh;
    image=ctx!.createImageData(width,height);depth=new Float32Array(width*height);
    background=new Uint32Array(image.data.buffer);
  }
  function resize(){sizeForMotion(true);dirty=true;}
  function triangle(a:Vertex,b:Vertex,c:Vertex,color:RGB,material:Material){
    const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    if(Math.abs(area)<.00001)return;
    const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(width-1,Math.ceil(Math.max(a[0],b[0],c[0])));
    const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(height-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    const inv=1/area,tex=textures[material],td=tex?.data,tw=tex?.width||1,th=tex?.height||1;
    if(!tex&&["art","landscape","cabinets","mirror","shelf","grain","tile"].includes(material))return;
    // Clip each row to its three half-planes, then interpolate depth and UVs
    // incrementally. This avoids scanning empty areas of large wall triangles.
    const ux=(b[1]-c[1])*inv,vx=(c[1]-a[1])*inv,tx=-ux-vx;
    const dz=ux*a[2]+vx*b[2]+tx*c[2],ds=ux*a[3]+vx*b[3]+tx*c[3],dt=ux*a[4]+vx*b[4]+tx*c[4];
    const red=color[0]/255,green=color[1]/255,blue=color[2]/255;
    const flatColor=0xff000000|color[2]<<16|color[1]<<8|color[0], bounded=material==="upperFloor"||material==="floor"||material==="glass";
    for(let y=y0;y<=y1;y++){
      const u=((b[0]-.5)*(c[1]-y-.5)-(b[1]-y-.5)*(c[0]-.5))*inv;
      const v=((c[0]-.5)*(a[1]-y-.5)-(c[1]-y-.5)*(a[0]-.5))*inv;
      const t=1-u-v;
      let lo=x0,hi=x1;
      if(ux>0)lo=Math.max(lo,(-u-1e-7)/ux);else if(ux<0)hi=Math.min(hi,(-u-1e-7)/ux);else if(u<0)continue;
      if(vx>0)lo=Math.max(lo,(-v-1e-7)/vx);else if(vx<0)hi=Math.min(hi,(-v-1e-7)/vx);else if(v<0)continue;
      if(tx>0)lo=Math.max(lo,(-t-1e-7)/tx);else if(tx<0)hi=Math.min(hi,(-t-1e-7)/tx);else if(t<0)continue;
      lo=Math.ceil(lo);if(lo>hi)continue;
      let iz=u*a[2]+v*b[2]+t*c[2]+dz*lo;
      let su=u*a[3]+v*b[3]+t*c[3]+ds*lo,sv=u*a[4]+v*b[4]+t*c[4]+dt*lo;
      for(let i=y*width+lo,end=y*width+hi;i<=end;i++,iz+=dz,su+=ds,sv+=dt){
        if(iz<=depth[i])continue;
        depth[i]=iz;
        if(!td){background[i]=flatColor;continue;}
        const z=1/iz;
        let x=su*z,yTex=sv*z;
        if(bounded){x=clamp(x,0,.99999);yTex=clamp(yTex,0,.99999);}
        else{x-=Math.floor(x);yTex-=Math.floor(yTex);}
        const k=((yTex*th|0)*tw+(x*tw|0))*4;
        background[i]=0xff000000|(td[k+2]*blue)<<16|(td[k+1]*green)<<8|(td[k]*red);
      }
    }
  }
  // Reuse camera-space vertices for all faces of a given size.
  const scratch:Vertex[][]=[];
  for(const f of faces)scratch[f.vertices.length]??=f.vertices.map(()=>[0,0,0,0,0] as Vertex);
  let zone=room;
  function render(){
    mapMove?.(worldX(pos.x),pos.y,yaw);
    if(photo){
      const previous=zone;
      const nearest=nav.stops.reduce((best,s,i)=>s.p.distanceToSquared(pos)<nav.stops[best].p.distanceToSquared(pos)?i:best,0);
      if(!route&&pos.distanceTo(nav.stops[room].p)<.44)zone=room;
      else if(pos.distanceTo(nav.stops[nearest].p)+.36<pos.distanceTo(nav.stops[zone].p))zone=nearest;
      if(previous!==zone)photo(nav.stops[zone].name);
      pin?.((flat.pos%2?1:-1)*(pos.x-w/2),(flat.pos<=2?1:-1)*(pos.y-4.5),yaw+(flat.pos>2?Math.PI:0));
    }
    const co=Math.cos(yaw),si=Math.sin(yaw);
    const bob=reduced?0:Math.sin(phase)*stride*.006,sway=reduced?0:Math.sin(phase*.5)*stride*.005;
    const cp=Math.cos(pitch+bob*.23),sp=Math.sin(pitch+bob*.23),cx=worldX(pos.x)+co*sway,cz=pos.y+si*sway,eye=1.64+elevation+bob-(villa?.175*clamp((-pos.y-1.17)/.76,0,1):0);
    const focal=height/(2*Math.tan(fov*Math.PI/360));
    canvas.dataset.fov=String(fov);
    canvas.dataset.cameraPosition=[worldX(pos.x),1.64+elevation,pos.y].map(v=>v.toFixed(3)).join(",");
    onYaw(yaw);
    if(gpu){gpu.draw(cx,eye,cz,yaw,pitch+bob*.23);return;}
    depth.fill(0);
    const half=Math.ceil(height/2)*width;
    background.fill(0xffc7cdb7,0,half);
    background.fill(0xff708999,half);
    for(const face of faces){
      const p=face.vertices[0],n=face.normal;
      if((cx-p[0])*n[0]+(eye-p[1])*n[1]+(cz-p[2])*n[2]<=.00001)continue;
      const verts=scratch[face.vertices.length];
      let mask=31,needsClip=false;
      for(let i=0;i<verts.length;i++){
        const src=face.vertices[i],v=verts[i],uv=face.uv[i];
        const dx=src[0]-cx,dy=src[1]-eye,dz=src[2]-cz,forward=dx*si-dz*co;
        v[0]=dx*co+dz*si;v[1]=dy*cp-forward*sp;v[2]=forward*cp+dy*sp;
        v[3]=uv[0];v[4]=uv[1];
        const X=v[0]*focal,Y=v[1]*focal,W=width*v[2]*.5,H=height*v[2]*.5;
        if(v[2]<near)needsClip=true;
        mask&=(v[2]<near?1:0)|(X < -W?2:0)|(X>W?4:0)|(Y < -H?8:0)|(Y>H?16:0);
      }
      if(mask)continue;
      const poly=needsClip?clip(verts):verts;
      for(const v of poly){
        const inv=1/v[2];
        v[0]=width/2+v[0]*focal*inv;v[1]=height/2-v[1]*focal*inv;
        v[2]=inv;v[3]*=inv;v[4]*=inv;
      }
      for(let i=1;i<poly.length-1;i++)triangle(poly[0],poly[i],poly[i+1],face.color,face.material);
    }
    ctx!.putImageData(image,0,0);
  }
  const stop=()=>{if(mode==="walk")onManual();route=undefined;auto=false;paused=false;onPlaying(false);onPaused(false);};
  // Moving across the threshold enters a continuous, reversible stair path.
  // W/S and touch controls supply the distance. No elapsed-time floor switch.
  function enterFlight(){
    const dir=level?-1:1
    flight={d:level?stairLength+.22:-.22,dir,offset:pos.y-(level?upperZ:lowerZ)}
    velocity.set(0,0);onFlight?.(true)
    room=zone=nav.stops.length-1;onCurrent(room);photo?.("Stairs")
    aimYaw=-Math.PI/2
    aimPitch=level?-.84:-.16
  }
  function followFlight(input:number,dt:number,factor:number){
    if(!flight||!stack)return
    const {dir}=flight
    const next=flight.d+input*dir*dt*Math.min(1.45,1.04*factor)
    const d=flight.d=clamp(next,-.22,stairLength+.22)
    const pose=stairPose(d)
    const fade=clamp(1-(dir===1?d+.22:stairLength+.22-d)/.54,0,1)
    pos.set(pose.x,pose.z+flight.offset*fade);elevation=pose.height
    if(input){
      aimYaw=stairPose(d+dir*.24).yaw+(dir<0?Math.PI:0)
      aimPitch=dir===1?-.17:-.88
      dirty=true
    }
    if(next>stairLength+.22||next<-.22){
      flight=undefined;onFlight?.(false)
      level=next>0?1:0
      elevation=level*rise
      nav=stack[level].nav
      pos.set(lip+.24,level?upperZ:lowerZ)
      aimPitch=-.1
      room=zone=nav.stops.length-1
      onLevel?.(level);mapReady?.(nav.stops);onRooms(nav.stops.map(s=>s.name))
      onCurrent(room);photo?.("Stairs")
      if(auto)go(0)
    }
  }
  function go(index:number){
    if(flight)return
    const target=nav.stops[index];if(!target)return;
    room=index;onCurrent(room);paused=false;onPaused(false);
    if(mode==="360"){
      pos=target.p.clone();yaw=aimYaw=targetYaw(pos,target.look);dirty=true;
    }else{
      route=nav.path(pos,target.p)[0];distance=0;goal=index;dwell=0;
      if(!route){stop();return;}
      onPlaying(true);
    }
  }
  function action(type:string,value=0){
    if(type==="quality"){hd=!!value;sizeForMotion(true);dirty=true;return;}
    if(type==="manual"){stop();held=moveHeld=false;manualMove=0;keys.clear();velocity.set(0,0);return;}
    if(flight&&["room","guide","toggle","replay","reset"].includes(type)){
      if(type==="toggle"&&auto){paused=!paused;onPaused(paused);onPlaying(!paused)}
      return
    }
    if(type==="guide"){auto=true;paused=false;manualMove=0;keys.clear();go(1);return;}
    if(type==="room"){auto=false;go(value);}
    else if(type==="toggle"){
      if(auto||route){paused=!paused;onPaused(paused);onPlaying(!paused);return;}
      paused=false;auto=true;onPlaying(true);onPaused(false);if(mode!=="360")go((room+1)%nav.stops.length);
    }else if(type==="walk"){held=!!value;if(held)stop();}
    else if(type==="move"){if(value){stop();manualMove=value;moveHeld=true;stepRemaining=pace.tap/Math.max(1,speedControl.target);}else{moveHeld=false;if(stepRemaining<=0)manualMove=0;}}
    else if(type==="step"){stop();manualMove=value;moveHeld=false;stepRemaining=pace.tap/Math.max(1,speedControl.target);}
    else if(type==="zoom"&&mode==="360"){fov=Math.max(35,Math.min(95,fov/value));dirty=true;}
    else if(type==="up"||type==="down"){aimPitch=Math.max(-.65,Math.min(.65,aimPitch+(type==="up"?.12:-.12)));dirty=true;}
    else if(type==="replay"||type==="reset"){stop();room=type==="replay"?0:mode==="360"?1:0;fov=62;pos=nav.stops[room].p.clone();if(mode==="walk"&&level===0&&nav.clear(pos.x,8.3))pos.y=photo?9.12:8.3;yaw=aimYaw=targetYaw(pos,nav.stops[room].look);pitch=aimPitch=-.05;onCurrent(room);dirty=true;}
    else if(type==="left"||type==="right"){stop();aimYaw+=(type==="left"?-1:1)*Math.PI/6;dirty=true;}
  }
  function move(dx:number,dz:number,dt:number){
    advance(pos,velocity,dx,dz,dt,(x,z)=>nav.clear(x,z)&&!blocked(x,z))
    if(stack&&dx<-.05&&pos.x<=lip+.22&&Math.abs(pos.y-(level?upperZ:lowerZ))<.35){
      enterFlight();dirty=true;return
    }
    const nearest=nav.stops.reduce((best,s,i)=>s.p.distanceToSquared(pos)<nav.stops[best].p.distanceToSquared(pos)?i:best,0);
    if(nearest!==room){room=nearest;onCurrent(room);}
    dirty=true;
  }
  function blocked(x:number,z:number){
    return doors.some(d=>d.level===level&&d.t<.98&&d.near(x,z,.225))
  }
  function updateDoors(dt:number){
    const ahead=route&&!paused?route.at(distance+1.1):null
    let changed=false
    for(const door of doors){
      // Measure from the doorway on either side. A wider exit zone avoids
      // repeated opening and closing when the visitor pauses or backs up.
      const normal=Math.abs(door.horizontal?pos.y-door.z:pos.x-door.x)
      const lateral=Math.abs(door.horizontal?pos.x-door.x:pos.y-door.z)-door.width/2
      const sameFloor=!flight&&door.level===level
      const approaching=normal<1.72&&lateral<.38
      const routed=ahead&&normal<2.1&&door.near(ahead.x,ahead.y,.55)
      if(sameFloor&&(approaching||routed)){
        door.open=true
        door.hold=.7
      }else if(!sameFloor||normal>1.95||lateral>.67){
        door.hold=Math.max(0,door.hold-dt)
        if(!door.hold)door.open=false
      }
      const target=+door.open
      if(door.t!==target){
        const duration=door.open?Math.min(.48, .32*1.25/speedControl.target+.12):.82
        door.t=reduced?target:door.t+clamp(target-door.t,-dt/duration,dt/duration)
        door.update(door.t);changed=dirty=true
      }
    }
    if(changed)gpu?.refreshDoors()
  }
  function tick(now:number){
    if(signal.aborted)return;
    const dt=clamp((now-last)/1000,0,.10);last=now;
    if(host.inert){frame=requestAnimationFrame(tick);return;}
    if(villa)updateDoors(dt)
    const factor=mode==="walk"?speedControl.tick(dt):1;
    if(auto&&mode==="360"&&!paused){aimYaw+=dt*.35;dirty=true;}
    if(flight){/* motion follows input below */}else if(route&&!paused){
      const ahead=route.at(distance+.91).sub(pos);
      if(ahead.length()>.04){
        const heading=Math.atan2(ahead.x*sign,-ahead.y);
        aimYaw+=Math.atan2(Math.sin(heading-aimYaw),Math.cos(heading-aimYaw))*(1-Math.exp(-dt*7));
      }
      const easeIn=Math.min(1,.26+distance*1.7),easeOut=Math.min(1,.25+(route.length-distance)*1.4);
      const before=distance;distance=Math.min(route.length,distance+dt*pace.guided*factor*Math.min(easeIn,easeOut));
      const next=route.at(distance);
      if(blocked(next.x,next.y)||blocked((pos.x+next.x)/2,(pos.y+next.y)/2)){
        distance=before
        for(const door of doors)if(door.level===level&&door.near(next.x,next.y,.55))door.open=true
      }else pos=next;dirty=true;
      if(distance>=route.length){route=undefined;onCurrent(goal);const desired=targetYaw(pos,nav.stops[goal].look);aimYaw=desired;dirty=true;dwell=pace.dwell/Math.sqrt(factor);aimPitch=stack&&nav.stops[goal].name.startsWith("Balcony")?(level?-.54:-.14):stack&&nav.stops[goal].name==="Stairs"?(level?-.84:-.18):-.15;if(!auto)onPlaying(false);}
    }else if(auto&&mode!=="360"&&!paused){dwell-=dt;if(dwell<=0){
      if(stack&&level===0&&room===nav.stops.length-1){
        // The optional guided tour follows the same treads.
        if(pos.x>lip+.22){pos.x=Math.max(lip+.22,pos.x-dt*1.22);dirty=true}
        else enterFlight()
      }else if(room+1>=nav.stops.length||(level===1&&nav.stops[room+1].name==="Stairs")){auto=false;onComplete();}
      else go(room+1);
    }}
    if(manualMove){if(!moveHeld&&stepRemaining<=0)manualMove=0;stepRemaining-=dt;}
    let f=Number(held||manualMove===1||keys.has("w")||keys.has("arrowup"))-Number(manualMove===2||keys.has("s")||keys.has("arrowdown")), side=Number(manualMove===4||keys.has("d")||(mode==="walk"&&keys.has("arrowright")))-Number(manualMove===3||keys.has("a")||(mode==="walk"&&keys.has("arrowleft")));
    if(mode!=="360"){
      const norm=Math.hypot(f,side)||1,speed=pace.manual*factor;
      const dx=(Math.sin(yaw)*f+Math.cos(yaw)*side)*sign/norm*speed,dz=(-Math.cos(yaw)*f+Math.sin(yaw)*side)/norm*speed;
      const ease=1-Math.exp(-dt*12);
      const stairInput=auto?(paused?0:1):f
      if(flight)followFlight(stairInput,dt,factor)
      else if(route)velocity.set(0,0);
      else if(f||side||velocity.lengthSq())move(dx,dz,dt);
      const targetStride=flight?Math.abs(stairInput):route&&!paused?Math.min(1,distance*2,(route.length-distance)*2):Math.min(1,velocity.length()/speed);
      stride+=(targetStride-stride)*ease;if(stride>.008){phase+=dt*10.8*stride;dirty=true;}
    }
    if(mode==="360"){if(keys.has("a")||keys.has("d")){aimYaw+=dt*1.5*(keys.has("a")?-1:1);dirty=true;}if(f){aimPitch=Math.max(-.65,Math.min(.65,aimPitch+f*dt*.65));dirty=true;}}
    if(mode==="walk"?(keys.has("q")||keys.has("e")):(keys.has("arrowleft")||keys.has("arrowright"))){aimYaw+=dt*(mode==="walk"?pace.turn:1.5)*(keys.has(mode==="walk"?"q":"arrowleft")?-1:1);dirty=true;}
    const dyaw=Math.atan2(Math.sin(aimYaw-yaw),Math.cos(aimYaw-yaw)),dp=aimPitch-pitch;
    if(Math.abs(dyaw)+Math.abs(dp)>.0003){const blend=reduced?1:1-Math.exp(-dt*12);yaw+=clamp(dyaw*blend,-dt*2.7,dt*2.7);pitch+=dp*blend;dirty=true;}

    if(dirty){
      lastMotion=now;
      if(!preview)sizeForMotion(true);
      const start=performance.now();
      render();dirty=false;
      slowFrames=performance.now()-start>23?slowFrames+1:0;
      if(!gpu&&!hd&&slowFrames>=4&&movingPixels>202500){
        movingPixels=Math.max(202500,Math.round(movingPixels*.72));
        slowFrames=0;preview=false;dirty=true;
      }
    }else if(!gpu&&!hd&&preview&&now-lastMotion>250){sizeForMotion(false);render();}
    frame=requestAnimationFrame(tick);
  }
  const opts={signal};
  canvas.addEventListener("pointerdown",e=>{startX=e.clientX;startY=e.clientY;drag=true;canvas.setPointerCapture(e.pointerId);canvas.focus();},opts);
  canvas.addEventListener("pointermove",e=>{if(!drag)return;if(auto||route)stop();aimYaw-=(e.clientX-startX)*.005;aimPitch=Math.max(stack?-1.32:-.65,Math.min(stack?1.15:.65,aimPitch+(e.clientY-startY)*.004));startX=e.clientX;startY=e.clientY;dirty=true;},opts);
  for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,()=>{drag=false;},opts);
  window.addEventListener("keydown",e=>{if(host.inert)return;const k=e.key.toLowerCase();if(["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright","q","e"].includes(k)){if(e.altKey||e.ctrlKey||e.metaKey)return;e.preventDefault();if(!keys.has(k)){stop();if(mode==="walk"){const directions:Record<string,number>={w:1,arrowup:1,s:2,arrowdown:2,a:3,arrowleft:3,d:4,arrowright:4};if(directions[k])action("step",directions[k]);}}keys.add(k);}},opts);
  window.addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()),opts);
  window.addEventListener("blur",()=>{keys.clear();held=false;manualMove=0;moveHeld=false;stepRemaining=0;velocity.set(0,0);},opts);
  const observer=new ResizeObserver(resize);observer.observe(host);resize();frame=requestAnimationFrame(tick);
  return {action,accelerated:!!gpu,dispose(){observer.disconnect();cancelAnimationFrame(frame);gpu?.dispose();canvas.remove();}};
}
