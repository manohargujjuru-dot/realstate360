import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronRight, Map } from "lucide-react";
import { useEffect, useRef } from "react";
import { community } from "./community";

const scenes = [
  { photo:"sunset-arrival-gate.webp", title:"Welcome to Sunset Home", description:"Your private community begins here.", action:"Open the gate", short:"Entrance", alt:"A closed timber entrance gate framed by limestone pillars, palms and landscaped gardens" },
  { photo:"sunset-arrival-open.webp", title:"Step inside", description:"Explore the quiet, landscaped neighbourhood.", action:"Enter the community", short:"Open gate", alt:"The same entrance gate opened to reveal the residential drive" },
  { photo:"sunset-arrival-road.webp", title:"A place to call home", description:"Ten residences arranged along a private, tree-lined drive.", action:"Explore the master plan", short:"Community drive", alt:"A landscaped internal road between modern cream stone Sunset Home villas" },
] as const;

type Props={ step:number; onStep:(step:number)=>void; onComplete:()=>void; onHouse:(id:number)=>void; pending:number };
export default function Arrival({step,onStep,onComplete,onHouse,pending}:Props){
  const previous=useRef(step);
  const opening=previous.current===0&&step===1;
  const advancing=previous.current===1&&step===2;
  const scene=scenes[step];
  const next=()=>step<scenes.length-1?onStep(step+1):onComplete();
  useEffect(()=>{
    previous.current=step;
    // Preload the next photograph without delaying the first view.
    if(step<scenes.length-1){const image=new Image();image.src=import.meta.env.BASE_URL+scenes[step+1].photo;}
  },[step]);
  return <section className={`arrival-stage arrival-step-${step}${opening?" arrival-opening":""}${advancing?" arrival-advancing":""}`} aria-label="Sunset Home entrance experience" data-house-pending={pending||undefined}>
    <button className="arrival-photo" aria-label={scene.action} onClick={next}>
      {scenes.map((s,i)=><img key={s.photo} className={i===step?"arrival-frame active":"arrival-frame"} src={import.meta.env.BASE_URL+s.photo} alt={i===step?s.alt:""} aria-hidden={i!==step} draggable={false} loading={i===0?"eager":"lazy"}/>)}
      {opening&&<span className="arrival-gate-plane" aria-hidden="true" style={{"--gate-photo":`url("${import.meta.env.BASE_URL+scenes[0].photo}")`} as React.CSSProperties}><span className="arrival-gate-leaf left"/><span className="arrival-gate-leaf right"/></span>}
      <span className="arrival-photo-shade" aria-hidden="true"/>
      <span className="arrival-light" aria-hidden="true"/>
      {step===2&&<span className="arrival-drive-guide" aria-hidden="true"><span/><span/><span/></span>}
      <span className="arrival-hotspot" aria-hidden="true"><ChevronRight size={24}/></span>
    </button>
    <div className="arrival-copy" key={step} aria-live="polite">
      <div className="av-label">SUNSET HOME / THE ARRIVAL</div>
      <h1>{scene.title}</h1>
      <p>{scene.description}</p>
      <button className="arrival-primary" onClick={next}>{scene.action}<ArrowRight size={18}/></button>
      <span className="arrival-disclosure">AI-generated architectural illustration</span>
    </div>
    {step===2&&<div className="arrival-house-picker">
      <div className="arrival-picker-head"><strong>Choose your home</strong><span>10 private residences</span></div>
      <div className="arrival-house-grid">{community.map((h,i)=><button key={h.id} style={{"--house-delay":`${i*50}ms`} as React.CSSProperties} aria-label={`Explore ${h.flat.code}`} aria-pressed={pending===h.id} onClick={()=>onHouse(h.id)} disabled={!!pending}><span>{h.flat.code}{h.twoStorey&&<small> G+1</small>}</span><ArrowRight size={14}/></button>)}</div>
      <button className="arrival-picker-map" onClick={onComplete}>View all plots on master plan <Map size={15}/></button>
    </div>}
    <div className="arrival-controls">
      <div className="arrival-steps" aria-label="Entrance sequence">
        {scenes.map((s,i)=><button key={s.photo} aria-label={s.short} aria-current={i===step?"step":undefined} onClick={()=>onStep(i)}><span className="arrival-step-mark"/>{s.short}</button>)}
      </div>
      <div className="arrival-nav">
        <button aria-label="Previous entrance image" disabled={step===0} onClick={()=>onStep(step-1)}><ArrowLeft size={18}/></button>
        <button aria-label={step===2?"View master plan":"Next entrance image"} onClick={next}><ArrowRight size={18}/></button>
        <button className="arrival-skip" onClick={onComplete}><Map size={16}/> Master plan <ArrowUpRight size={14}/></button>
      </div>
    </div>
  </section>;
}
