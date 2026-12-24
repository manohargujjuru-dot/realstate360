import type { Vector2 } from 'three';

// Metres and seconds, shared by the furnished and model views.
export const pace = { manual: 2.15, guided: 1.95, tap: .245, turn: 2.05, dwell: 1.45 };

// Integrate the velocity curve over elapsed time. Short collision checks keep
// diagonal motion sliding along walls even when a frame takes longer.
export function advance(pos: Vector2, velocity: Vector2, x: number, z: number,
  dt: number, clear: (x:number,z:number)=>boolean) {
  const rate = x || z ? 15 : 21;
  const count = Math.max(1, Math.ceil(dt * 60));
  const h = dt / count, blend = -Math.expm1(-rate*h);
  for(let i=0;i<count;i++) {
    const dvx=(x-velocity.x)*blend, dvz=(z-velocity.y)*blend;
    const nx=pos.x+x*h-dvx/rate, nz=pos.y+z*h-dvz/rate;
    velocity.x+=dvx; velocity.y+=dvz;
    if(clear(nx,pos.y)) pos.x=nx;
    else velocity.x=0;
    if(clear(pos.x,nz)) pos.y=nz;
    else velocity.y=0;
  }
  if(Math.abs(velocity.x)<.001)velocity.x=0;
  if(Math.abs(velocity.y)<.001)velocity.y=0;
}

export function paceControl(){
  let current=1.25;
  try {
    const saved=Number(localStorage.getItem("sunset.walk.speed"));
    if(saved>=.5&&saved<=2&&Number.isInteger(saved*4))current=saved;
  } catch { /* Offline previews may disable storage. */ }
  let target=current;
  return {
    get target(){return target},
    change(delta:number){
      target=Math.max(.5,Math.min(2,target+delta));
      try{localStorage.setItem("sunset.walk.speed",String(target))}catch{}
      return target;
    },
    tick(dt:number){
      current+=(target-current)*-Math.expm1(-dt*9);
      return current;
    }
  };
}
