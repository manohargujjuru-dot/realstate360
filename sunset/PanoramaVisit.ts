// Interactive spherical concept panoramas. WebGL accelerates projection when
// available; the adaptive Canvas fallback keeps the same controls on low-end devices.
import type { Flat } from "./data";
import {duplexLayout} from "./DuplexLayout";
type Options={host:HTMLElement;flat?:Flat;mode:string;signal:AbortSignal;garden?:boolean;embedded?:boolean;startRoom?:string;
 onRooms:(rooms:string[])=>void;onCurrent:(i:number)=>void;onPlaying:(playing:boolean)=>void;onPaused:(paused:boolean)=>void;onYaw:(yaw:number)=>void};
type Source={width:number;height:number;data:Uint8ClampedArray};
const TAU=2*Math.PI, clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
const assets:Record<string,string>={"Entrance":"entry","Living room":"living","Kitchen":"kitchen","Bedroom 1":"bedroom-1","Bedroom 2":"bedroom-2","Bedroom 3":"bedroom-2","Balcony":"balcony","Balcony 1":"balcony","Balcony 2":"balcony","Bathroom 1":"bath","Bathroom 2":"bath","Bathroom 3":"bath","Dining":"dining","Family living":"living","Stair landing":"entry","Stairs":"entry","Private garden":"garden"};
const cache=new Map<string,Promise<Source>>();
function load(name:string):Promise<Source>{
 if(cache.has(name))return cache.get(name)!;
 const task=(async()=>{const img=new Image();img.src=import.meta.env.BASE_URL+"sunset-pano-"+name+".webp";await img.decode();
 const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;
 const ctx=c.getContext("2d",{willReadFrequently:true})!;ctx.drawImage(img,0,0);
 return {width:c.width,height:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};})();
 cache.set(name,task);task.catch(()=>cache.delete(name));return task;
}
type Render={resize:(w:number,h:number)=>void;draw:(source:Source,yaw:number,pitch:number,fov:number,moving:boolean)=>void;dispose:()=>void};
function gpu(canvas:HTMLCanvasElement):Render|null{
 let gl:WebGLRenderingContext|null=null;
 try{gl=canvas.getContext("webgl",{alpha:false,antialias:false,powerPreference:"high-performance"});}catch{return null;}
 if(!gl)return null;
 const g=gl;
 const compile=(kind:number,code:string)=>{const s=g.createShader(kind)!;g.shaderSource(s,code);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS)){g.deleteShader(s);throw Error("Panorama shader failed");}return s;};
 let vs:WebGLShader|undefined,fs:WebGLShader|undefined,program:WebGLProgram|undefined;
 try {
  vs=compile(g.VERTEX_SHADER,"attribute vec2 p; varying vec2 pos; void main(){pos=p;gl_Position=vec4(p,0.,1.);}");
  fs=compile(g.FRAGMENT_SHADER,`precision mediump float; varying vec2 pos; uniform sampler2D pano; uniform vec4 camera;
   void main(){float a=pos.x*camera.w*camera.z,b=pos.y*camera.z;float cp=cos(camera.y),sp=sin(camera.y);
   float vy=b*cp+sp,vz=cp-b*sp;
   float u=fract((atan(a,vz)+camera.x)/6.28318530718+.5);
   float v=clamp(.5-atan(vy,length(vec2(a,vz)))/3.14159265359,0.,1.);
   gl_FragColor=texture2D(pano,vec2(u,v));}`);
  program=g.createProgram()!;g.attachShader(program,vs);g.attachShader(program,fs);g.linkProgram(program);
  if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error("Panorama shader link failed");
 }catch{if(vs)g.deleteShader(vs);if(fs)g.deleteShader(fs);if(program)g.deleteProgram(program);return null;}
 g.useProgram(program);
 const buffer=g.createBuffer(),texture=g.createTexture(),camera=g.getUniformLocation(program,"camera");
 g.bindBuffer(g.ARRAY_BUFFER,buffer);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW);
 const p=g.getAttribLocation(program,"p");g.enableVertexAttribArray(p);g.vertexAttribPointer(p,2,g.FLOAT,false,0,0);
 g.bindTexture(g.TEXTURE_2D,texture);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
 let loaded:Source|null=null;
 return {resize(w,h){const k=Math.min(devicePixelRatio||1,1.5,Math.sqrt(1500000/Math.max(1,w*h)));canvas.width=Math.max(1,Math.round(w*k));canvas.height=Math.max(1,Math.round(h*k));g.viewport(0,0,canvas.width,canvas.height);},
 draw(source,yaw,pitch,fov){if(source!==loaded){g.texImage2D(g.TEXTURE_2D,0,g.RGBA,source.width,source.height,0,g.RGBA,g.UNSIGNED_BYTE,source.data);loaded=source;}g.uniform4f(camera,yaw%TAU,pitch,Math.tan(fov*Math.PI/360),canvas.width/canvas.height);g.drawArrays(g.TRIANGLE_STRIP,0,4);},
 dispose(){g.deleteTexture(texture);g.deleteBuffer(buffer);g.deleteProgram(program!);g.deleteShader(vs!);g.deleteShader(fs!);}};
}
function cpu(canvas:HTMLCanvasElement):Render{
 const ctx=canvas.getContext("2d",{alpha:false})!;if(!ctx)throw Error("2D canvas unavailable");
 let hostW=1,hostH=1,w=1,h=1,output:ImageData,u:Float32Array,v:Float32Array,oldPitch=Infinity,oldFov=Infinity,oldSource:Source|null=null;
 let low=false;
 function quality(moving:boolean){
  const maxPixels=moving?170000:650000,scale=Math.min(moving?.75:1,Math.sqrt(maxPixels/Math.max(1,hostW*hostH)),(moving?760:1200)/hostW);
  const nw=Math.max(1,Math.round(hostW*scale)),nh=Math.max(1,Math.round(hostH*scale));
  if(nw===w&&nh===h&&output&&low===moving)return;
  low=moving;w=nw;h=nh;canvas.width=w;canvas.height=h;output=ctx.createImageData(w,h);u=new Float32Array(w*h);v=new Float32Array(w*h);oldPitch=Infinity;
 }
 return {resize(width,height){hostW=width;hostH=height;quality(false);},draw(source,yaw,pitch,fov,moving){
  quality(moving);const sx=source.width,sy=source.height;
  if(oldSource!==source||oldPitch!==pitch||oldFov!==fov){oldSource=source;oldPitch=pitch;oldFov=fov;
   const focal=h/(2*Math.tan(fov*Math.PI/360)),cp=Math.cos(pitch),sp=Math.sin(pitch);
   for(let y=0;y<h;y++){const b=(h*.5-y-.5)/focal,vy=b*cp+sp,vz=cp-b*sp;
    // Interpolate short spans during motion, then resolve every pixel at rest.
    const step=moving?8:1;
    let a=(.5-w*.5)/focal;
    let leftU=(Math.atan2(a,vz)/TAU+.5)*sx;
    let leftV=clamp((.5-Math.atan2(vy,Math.sqrt(a*a+vz*vz))/Math.PI)*sy,0,sy-1);
    for(let x=0;x<w;x+=step){
      const span=Math.min(step,w-x);
      a=(x+span+.5-w*.5)/focal;
      const rightU=(Math.atan2(a,vz)/TAU+.5)*sx;
      const rightV=clamp((.5-Math.atan2(vy,Math.sqrt(a*a+vz*vz))/Math.PI)*sy,0,sy-1);
      const diff=rightU-leftU;
      for(let k=0;k<span;k++){
        const i=y*w+x+k;
        if(Math.abs(diff)>sx/2){
          const ray=(x+k+.5-w*.5)/focal;
          u[i]=(Math.atan2(ray,vz)/TAU+.5)*sx;
          v[i]=clamp((.5-Math.atan2(vy,Math.hypot(ray,vz))/Math.PI)*sy,0,sy-1);
        }else{u[i]=leftU+diff*k/span;v[i]=leftV+(rightV-leftV)*k/span;}
      }
      leftU=rightU;leftV=rightV;
    }}
  }
  const shift=((yaw/TAU*sx)%sx+sx)%sx,src=source.data,dst=output.data;
  if(moving){const packed=new Uint32Array(src.buffer,src.byteOffset,src.length/4),out=new Uint32Array(dst.buffer);
   for(let i=0;i<out.length;i++){let xp=u[i]+shift;if(xp>=sx)xp-=sx;out[i]=packed[(v[i]|0)*sx+(xp|0)];}
  }else{
   for(let i=0;i<w*h;i++){let xp=u[i]+shift;if(xp>=sx)xp-=sx;const x=xp|0,y=v[i]|0,fx=xp-x,fy=v[i]-y;
    const x2=x+1===sx?0:x+1,y2=Math.min(sy-1,y+1),k=(y*sx+x)*4,l=(y*sx+x2)*4,m=(y2*sx+x)*4,n=(y2*sx+x2)*4,p=i*4;
    for(let c=0;c<3;c++)dst[p+c]=(src[k+c]*(1-fx)+src[l+c]*fx)*(1-fy)+(src[m+c]*(1-fx)+src[n+c]*fx)*fy;dst[p+3]=255;}
  }
  ctx.putImageData(output,0,0);
 },dispose(){}};
}
export async function panoramaVisit({host,flat,mode,startRoom,signal,embedded,garden,onRooms,onCurrent,onPlaying,onPaused,onYaw}:Options){
 const rooms=garden?["Private garden"]:flat?.duplex?duplexLayout(flat.duplex).stops.map(r=>r[0]):["Entrance","Living room","Dining","Kitchen","Bedroom 1","Bedroom 2",...(flat?.beds===3?["Bedroom 3"]:[]),"Bathroom 1","Bathroom 2","Balcony"];
 let current=garden?0:mode==="360"?1:0;
 if(startRoom&&rooms.includes(startRoom))current=rooms.indexOf(startRoom);
 const source0=await load(assets[rooms[current]]);
 if(signal.aborted)return {action:()=>{},dispose:()=>{}};
 // Start the initial room immediately. Nearby rooms decode in the background.
 const ready=new Map<string,Source>([[assets[rooms[current]],source0]]);
 if(!embedded)for(const name of new Set(rooms.map(r=>assets[r])))load(name).then(s=>ready.set(name,s)).catch(()=>{});
 let canvas=document.createElement("canvas"),renderer=gpu(canvas);
 if(!renderer){canvas=document.createElement("canvas");renderer=cpu(canvas);}
 let source=source0;
 const setupCanvas=()=>{canvas.setAttribute("aria-label","Interactive photorealistic concept panorama");canvas.tabIndex=0;canvas.className="av-pano-canvas";host.append(canvas);};
 setupCanvas();canvas.dataset.renderer=renderer===null?"canvas":"interactive";
 let yaw=0,pitch=0,fov=95,aimYaw=0,aimPitch=0,aimFov=95;
 let playing=false,paused=false,frame=0,last=performance.now(),dwell=0,dirty=true,wasMoving=false,loading=false,request=0;
 let transition:Animation|null=null;
 let outgoing:HTMLCanvasElement|undefined;
 const pointers=new Map<number,{x:number;y:number}>();
 let pinch=0;
 const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 onRooms(rooms);onCurrent(current);
 function resize(){renderer!.resize(Math.max(1,host.clientWidth),Math.max(1,host.clientHeight));dirty=true;wake();}
 function stop(){if(playing||paused){playing=false;paused=false;onPlaying(false);onPaused(false);}}
 function interrupt(){stop();request++;loading=false;}
 async function go(i:number){
  if(i<0||i>=rooms.length||signal.aborted)return;
  const ticket=++request;loading=true;const name=assets[rooms[i]];
  let next:Source;try{next=ready.get(name)||await load(name);}catch{loading=false;stop();return;}
  if(signal.aborted||ticket!==request)return;
  const forward=i>current;
  outgoing?.remove();outgoing=undefined;
  transition?.cancel();
  if(mode==="walk"&&!reduced&&i!==current){
    // Reproject the outgoing panorama so WebGL need not preserve its drawing buffer.
    renderer!.draw(source,yaw,pitch,fov,true);
    const still=document.createElement("canvas");
    still.width=canvas.width;still.height=canvas.height;
    still.getContext("2d")?.drawImage(canvas,0,0);
    still.setAttribute("aria-hidden","true");
    still.style.cssText="position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
    host.append(still);outgoing=still;
    const fade=still.animate([{opacity:1,transform:forward?"scale(1)":"scale(1.12)"},{opacity:0,transform:forward?"scale(1.13)":"scale(1)"}],{duration:540,fill:"forwards",easing:"ease-in-out"});
    fade.onfinish=()=>still.remove();
  }
  loading=false;current=i;source=next;yaw=aimYaw=0;pitch=aimPitch=0;fov=aimFov=95;
  dwell=0;dirty=true;onCurrent(i);
  if(!reduced&&mode==="walk"){
    fov=forward?104:84;aimFov=95;
  }else if(!reduced)transition=canvas.animate([{opacity:.42,transform:forward?"scale(1.065)":"scale(1.025)"},{opacity:1,transform:"scale(1)"}],{duration:460,easing:"cubic-bezier(.18,.65,.3,1)"});
  wake();
 }
 function action(type:string,n=0){
  if(type==="room"){interrupt();void go(n);}
  else if(type==="next"){interrupt();void go(Math.min(rooms.length-1,current+1));}
  else if(type==="prev"){interrupt();void go(Math.max(0,current-1));}
  else if(type==="replay"){interrupt();void go(0);}
  else if(type==="reset"){interrupt();aimYaw=yaw-Math.atan2(Math.sin(yaw),Math.cos(yaw));aimPitch=0;aimFov=95;}
  else if(type==="left"||type==="right"){interrupt();aimYaw+=(type==="left"?-1:1)*Math.PI/6;}
  else if(type==="up"||type==="down"){interrupt();aimPitch=clamp(aimPitch+(type==="up"?.16:-.16),-1.25,1.25);}
  else if(type==="zoom"){interrupt();aimFov=clamp(aimFov/n,35,110);}
  else if(type==="toggle"){if(playing){playing=false;paused=true;}else{playing=true;paused=false;if(mode!=="360"&&current===rooms.length-1)void go(0);}onPlaying(playing);onPaused(paused);}
  dirty=true;wake();
 }
 function wake(){if(!frame&&!signal.aborted){last=performance.now();frame=requestAnimationFrame(tick);}}
 function tick(now:number){
  frame=0;if(signal.aborted)return;const dt=clamp((now-last)/1000,.001,.12);last=now;
  if(playing&&!loading){if(mode==="360")aimYaw+=dt*.32;else{dwell+=dt;if(!reduced)aimYaw+=dt*.085;if(dwell>=4.5){if(current<rooms.length-1)void go(current+1);else stop();}}}
  const delta=Math.abs(yaw-aimYaw)+Math.abs(pitch-aimPitch)+Math.abs(fov-aimFov)/30;
  const moving=playing||pointers.size>0||delta>.001;
  const ease=reduced?1:1-Math.exp(-dt*(pointers.size?20:12));
  if(delta>.001){yaw+=(aimYaw-yaw)*ease;pitch+=(aimPitch-pitch)*ease;fov+=(aimFov-fov)*ease;dirty=true;}else if(delta>0){yaw=aimYaw;pitch=aimPitch;fov=aimFov;dirty=true;}
  if(dirty||moving!==wasMoving){renderer!.draw(source,yaw,pitch,fov,moving);onYaw(yaw);dirty=false;}
  wasMoving=moving;
  if(playing||pointers.size||moving||loading)frame=requestAnimationFrame(tick);
 }
 const opts={signal};
 function bind(){
  canvas.addEventListener("pointerdown",e=>{interrupt();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);canvas.focus();if(pointers.size===2){const [a,b]=[...pointers.values()];pinch=Math.hypot(a.x-b.x,a.y-b.y);}wake();},opts);
  canvas.addEventListener("pointermove",e=>{const old=pointers.get(e.pointerId);if(!old)return;const next={x:e.clientX,y:e.clientY};pointers.set(e.pointerId,next);
   if(pointers.size>1){const [a,b]=[...pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y);if(pinch>0)aimFov=clamp(aimFov*pinch/Math.max(1,d),35,110);pinch=d;}
   else{aimYaw-=(next.x-old.x)*.005;aimPitch=clamp(aimPitch+(next.y-old.y)*.005,-1.25,1.25);}dirty=true;wake();},opts);
  for(const name of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(name,e=>{pointers.delete((e as PointerEvent).pointerId);pinch=0;dirty=true;wake();},opts);
  canvas.addEventListener("wheel",e=>{e.preventDefault();action("zoom",Math.exp(-e.deltaY*.001));},{signal,passive:false});
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();renderer!.dispose();canvas.remove();canvas=document.createElement("canvas");renderer=cpu(canvas);pointers.clear();setupCanvas();bind();resize();},opts);
 }
 bind();
 if(!embedded)window.addEventListener("keydown",e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||(e.target instanceof HTMLElement&&e.target.matches("input,textarea,select,[contenteditable=true]")))return;
  const key=e.key.toLowerCase();
  const keys:Record<string,string>={a:"left",d:"right",arrowleft:"left",arrowright:"right",arrowup:mode==="360"?"up":"next",arrowdown:mode==="360"?"down":"prev",w:mode==="360"?"up":"next",s:mode==="360"?"down":"prev",q:"up",e:"down",r:"reset"};
  if(!keys[key])return;e.preventDefault();if(e.repeat&&(["w","s","arrowup","arrowdown"].includes(key))&&mode!=="360")return;action(keys[key]);
 },opts);
 window.addEventListener("blur",()=>{pointers.clear();pinch=0;dirty=true;wake();},opts);
 const observer=new ResizeObserver(resize);observer.observe(host);resize();
 return {action,dispose(){request++;observer.disconnect();cancelAnimationFrame(frame);outgoing?.remove();transition?.cancel();renderer!.dispose();canvas.remove();}};
}

