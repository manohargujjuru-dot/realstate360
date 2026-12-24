import { useEffect, useRef } from "react";
import { community } from "./community";

export function houseRoute(id:number) {
  // Follow the central drive, then turn into the selected plot's approach.
  const x=125+((id-1)%5)*181-9;
  return `M 38 310 L ${x} 310 L ${x} ${id<=5?239:389}`;
}
export function HouseWalker({id,onArrive}:{id:number;onArrive:()=>void}){
  const motion=useRef<SVGPathElement>(null),walker=useRef<SVGGElement>(null),figure=useRef<SVGGElement>(null);
  const latest=useRef(onArrive);latest.current=onArrive;
  useEffect(()=>{
    const path=motion.current!,avatar=walker.current!,body=figure.current!,len=path.getTotalLength();
    const start=performance.now(),duration= Math.min(6100,Math.max(2400,len*5.2));
    let frame=0,done=false;
    const tick=(now:number)=>{
      const t=Math.min(1,(now-start)/duration),dist=t*len,p=path.getPointAtLength(dist),next=path.getPointAtLength(Math.min(len,dist+1)),prev=path.getPointAtLength(Math.max(0,dist-1)),angle=Math.atan2(next.y-prev.y,next.x-prev.x)*180/Math.PI;
      avatar.setAttribute("transform",`translate(${p.x} ${p.y})`);
      body.setAttribute("transform",`rotate(${angle+90})`);
      if(t<1)frame=requestAnimationFrame(tick);else if(!done){done=true;latest.current();}
    };
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[id]);
  return <g pointerEvents="none" aria-label={`Walking to ${community[id-1].flat.code}`}>
    <path ref={motion} d={houseRoute(id)} fill="none" stroke="#102e3c" strokeWidth="8" strokeLinecap="round" opacity=".75"/>
    <path d={houseRoute(id)} fill="none" stroke="#ffdf99" strokeWidth="3" strokeDasharray="9 5" strokeLinecap="round"/>
    <g ref={walker} transform="translate(38 310)">
      <circle r="20" fill="#f4d28c" opacity=".19"/><circle r="17" fill="#132c36" stroke="#f4d28c" strokeWidth="1.5"/>
      <g ref={figure} transform="rotate(90)">
        <ellipse cx="0" cy="4" rx="6" ry="12" fill="#000" opacity=".25"/>
        <path className="walker-leg left" d="M-3 3 L-4 9 L-4 13" fill="none" stroke="#c4c2b8" strokeWidth="3.8" strokeLinecap="round"/>
        <path className="walker-leg right" d="M3 3 L4 9 L4 13" fill="none" stroke="#c4c2b8" strokeWidth="3.8" strokeLinecap="round"/>
        <path className="walker-arm left" d="M-5 -3 L-7 6" fill="none" stroke="#c49d80" strokeWidth="2.8" strokeLinecap="round"/>
        <path className="walker-arm right" d="M5 -3 L7 6" fill="none" stroke="#c49d80" strokeWidth="2.8" strokeLinecap="round"/>
        <rect x="-5" y="-6" width="10" height="13" rx="4" fill="#fff0d9"/><circle cy="-8" r="4.4" fill="#9c674b"/><path d="M-4 -9 Q0 -14 4 -9" fill="#332721"/>
      </g>
    </g>
  </g>;
}
