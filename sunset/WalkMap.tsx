import {useMemo,useState,type RefObject} from "react";
import {layout} from "./geometry";
import type {Flat} from "./data";
export type MapPoint={name:string,p:{x:number,y:number}};
export function WalkMap({flat,points,pin,visit,current}:{flat:Flat,points:MapPoint[],pin:RefObject<SVGGElement|null>,visit:(i:number)=>void,current:number}){
 const {w,parts}=useMemo(()=>layout(flat.beds===3,flat.duplex),[flat.beds,flat.duplex]);
 const [open,setOpen]=useState(true);
 const flip=flat.pos===2||flat.pos===3;
 const garden=points.some(p=>p.name==="Garden");
 const label=flat.duplex==="upper"?"First floor":flat.duplex?"Ground floor":"Mini map";
 return <div className="walk-map">
 <button className="walk-map-title" aria-expanded={open} onClick={()=>setOpen(!open)}>{label}<span>{open?"−":"+"}</span></button>
 <div hidden={!open}>
 <svg viewBox={garden?`-0.6 -9.4 ${w+1.2} 20`:`-0.6 -0.6 ${w+1.2} 11.1`} aria-label="Room navigation map">
 <g transform={flip?`translate(${w} 0) scale(-1 1)`:undefined}>
 {garden&&<g><rect x={w-9} y="-9" width="6" height="9" rx=".4" fill="#647c56"/><path stroke="#decda8" strokeWidth="1.3" strokeDasharray=".65 .12" d={`M${w-6} 0v-8.8`}/></g>}
 <rect width={w} height="9" fill="#eee2ca"/>
 {parts.map(([x,y,a,b,h,base,,kind],i)=>h===1.65||kind==="glass"||base>=0&&h>.28&&base<1.2?<rect key={i} x={x} y={y} width={a} height={b} fill={h===1.65?"#253c40":kind==="glass"?"#70a6ab":"#c8b79d"}/>:null)}
 </g>
 {points.map(({name,p},i)=>{
 const tag=name.replace("Bedroom ","B").replace("Bathroom ","WC").replace("Balcony","Bal").replace("Living room","Living").replace("Family living","Family").replace("Stair landing","Landing").replace("Entrance","In");
 return <g key={name} role="button" tabIndex={0} aria-label={"Navigate to "+name} transform={`translate(${flip?w-p.x:p.x} ${p.y})`} onClick={()=>visit(i)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();visit(i)}}}>
 <title>{name}</title><rect x={-Math.max(.69,tag.length*.208)} y="-.53" width={Math.max(1.38,tag.length*.416)} height="1.06" rx=".21" fill={current===i?"#985726":"#16464a"}/>
 <text textAnchor="middle" y=".22" fontSize=".64" fill="white">{tag}</text></g>})}
 <g ref={pin} pointerEvents="none"><circle r=".37" fill="#008eef" stroke="white" strokeWidth=".11"/><path d="M-.32 -.42L0 -1.06 .32 -.42Z" fill="#008eef" stroke="white" strokeWidth=".08"/></g>
 </svg><small>Tap a room to walk there</small>
 </div></div>
}
