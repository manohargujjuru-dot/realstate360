import type {Part} from "./geometry"
import type {Face} from "./SoftwareVisit"
import {walkLayout} from "./home"
import {navigation} from "./route"

// One world in metres. The two flights share a turning platform at the west window.
export const rise=3.35, lip=2.66, landing=.98, run=lip-landing, radius=.53,
  bend=Math.PI*radius, length=run*2+bend, lowerZ=8.39, upperZ=lowerZ-2*radius
export function stairPose(d:number){
  const turn=Math.max(0,Math.min(Math.PI,(d-run)/radius))
  const leg=Math.min(run,d,length-d)
  const fraction=Math.max(0,leg/run)
  // Follow the pitch line, with a small continuous rise over each tread.
  const climb=rise*.5*(fraction-.16*Math.sin(16*Math.PI*fraction)/(16*Math.PI))
  return {x:lip-leg-radius*Math.sin(turn),z:lowerZ-radius+radius*Math.cos(turn),
    height:d<length*.5?climb:rise-climb,yaw:turn-Math.PI/2}
}
export function walkLevel(upper:boolean){
 const layout=walkLayout(false,upper?"upper":"ground")
 const parts:Part[]=[]
 for(const p of layout.parts){
  const [x,z,a,d,h,b,c,kind]=p
  // Remove plan-only treads, short door returns and their decorative trim.
  if(x===.18&&d===.225 || x>2.49&&x<2.61&&z>6.64&&a<.21)continue
  if(kind==="glass"&&(x<.1||x>11.8||z<1.6))continue
  if(x===0&&z===0&&a===12&&d===9&&((upper&&b<=0)||(!upper&&b===3))){
    parts.push([0,0,12,6.8,h,b,c,kind],[lip,6.8,12-lip,2.2,h,b,c,kind]);continue
  }
  if(x<0&&a<.2&&z>3&&d>5){
    parts.push([x,z,a,6.8-z,h,b,c,kind])
    continue
  }
  // Keep the refrigerator against the end of the kitchen run, off the aisle.
  if(!upper&&c==="#8e9795"){
   parts.push([8.16,7.44,.85,.72,1.92,0,"#687373"],[8.17,7.421,.83,.02,.54,.04,"#889292"],[8.17,7.421,.83,.02,1.28,.6,"#9aa29e"],[8.87,7.38,.026,.045,.68,.78,"#443b32"])
   continue
  }
  if(upper&&c==="#4b6961")parts.push([x,z,a,d,h,b,"#a2643c",kind])
  else parts.push(p)
 }
 if(!upper)parts.push([7.94,0,.12,1.5,3,0,"#eeeae2"])
 // Close the unused side of the stairwell, and guard the first-floor entrance void.
 const closed:Part=[lip-.1,upper?7.86:6.8,.1,1.06,upper?1.03:3,0,"#e6dbca"]
 parts.push(closed,[lip-.12,7.825,.14,.07,3,0,"#88603d","timber"])
 if(upper){
  parts.push([5.39,8.94,1.22,.12,3,0,"#f3e8d5"],[lip-.13,7.86,.16,1.06,.065,1.03,"#76482f","timber"])
  // Walnut console and shelves at the family lounge, clear of the landing.
  for(let i=0;i<5;i++)parts.push([7.98,8.64,3.62,.28,.055,.4+i*.47,"#72472d","timber"])
  for(let i=0;i<4;i++)parts.push([8+i*1.17,8.64,.05,.28,2.34,0,"#72472d","timber"])
  for(let i=0;i<25;i++)parts.push([8.12+(i%6)*.14+(Math.floor(i/6)%3)*1.17,8.68,.122,.18,.25+.04*(i%4),.455+(Math.floor(i/6)%4)*.47,["#5d7468","#986247","#c5ac83"][i%3]])
 }
 // A low parapet with thin vertical balusters keeps the sight line to the garden open.
 if(upper)parts.push([4,.01,4,.09,.18,0,"#d6c3a3"],[4,.01,4,.08,.065,1.02,"#794729","timber"])
 if(upper)for(let i=0;i<=20;i++)parts.push([4+i*.197,.02,.027,.035,.87,.17,"#344142"])
 if(!("stops" in layout.plan))throw new Error("Duplex layout required")
 const stops=layout.plan.stops
 const z=upper?upperZ:lowerZ
 stops[stops.length-1]=["Stairs",3.45,z,.4,z]
 if(upper)stops[0]=["Stair landing",4.52,7.58,6.24,2.8]
 // Keep room routing out of the open stairwell. Manual motion takes over at the lip.
 const barriers:Part[]=[[0,6.8,lip-.03,2.2,3,0,"#ffffff"],[4,0,4,.07,upper?1:.01,0,"#ffffff"]]
 const nav=navigation([...parts,...barriers],12,stops,!upper)
 return {...layout,parts,nav}
}
export function staircaseParts():Part[]{
 const p:Part[]=[]
 const step=rise/16
 p.push([0,6.8,landing,2.14,rise/2,0,"#bb946c","timber"])
 for(let i=0;i<16;i++){
  const up=i>=8,x=up?landing+(i-8)*run/8:lip-(i+1)*run/8,z=up?6.81:7.86,h=step*(i+1)
  p.push([x,z,run/8,1.065,h-.045,0,"#e3d1b7"],[x-.012,z,run/8+.024,1.065,.045,h-.045,"#905935","timber"])
  const railZ=up?7.802:7.89
  p.push([x+.08,railZ,.032,.032,.89,h,"#38433f"],[x,railZ-.016,run/8+.006,.065,.055,h+.87,"#73432b","timber"])
  if(i%2===0)p.push([up?x-.002:x+run/8-.002,z+.21,.006,.62,.017,h-.069,"#ffe3ac","glow"])
 }
 // A double-height stair window, with a sill and timber reveals.
 p.push([-.06,6.8,.12,2.2,2.34,0,"#efe2cf"],[-.06,6.8,.12,2.2,.95,5.4,"#efe2cf"])
 for(const z of [6.81,7.85,8.89])p.push([-.03,z,.12,.06,3.06,2.34,"#573c29","timber"])
 for(const y of [2.34,5.38])p.push([-.06,6.8,.23,2.2,.07,y,"#835a3d","timber"])
 return p
}
export function courtyard(faces:Face[],id:number){
 // A distant treeline, lawn, patio and garden path are fixed at ground level.
 const corners=[[-12,-13],[24,-13],[24,23],[-12,23]]
 for(let i=0;i<4;i++){
   const [x,z]=corners[i],[a,b]=corners[(i+1)%4],u=(i+id)%2
   faces.push({vertices:[[x,-4,z],[a,-4,b],[a,12.5,b],[x,12.5,z]],normal:[(z-b)/36,0,(a-x)/36],color:[255,255,255],material:"landscape",uv:[[u,1],[1-u,1],[1-u,0],[u,0]]})
 }
 faces.push({vertices:[[-12,-.23,-13],[-12,-.23,23],[24,-.23,23],[24,-.23,-13]],normal:[0,1,0],color:[190,197,158],material:"lawn",uv:[[0,0],[0,10],[10,10],[10,0]]})
 const p:Part[]=[[3.3,-1.5,5.4,1.53,.18,-.19,"#c2a787","timber"]]
 for(let i=0;i<13;i++){
   p.push([5+.8*Math.sin(i*.36),-2.34-i*.79,1.92,.69,.055,-.23,"#e0cdb1"])
 }
 for(const side of [-1,1]){
   for(let i=0;i<7;i++){
     const x=6+side*3.16,z=-2-i*1.4
     p.push([x,z,.105,.105,.68,-.22,"#47382d"],[x,z,.105,.105,.12,.46,"#ffe5af","glow"])
   }
   for(let i=0;i<13;i++){
     const x=6+side*(4.3+.52*Math.sin(i*.83+id)),z=-1-i*.94
     p.push([x,z,1.11,1.18,.69+.23*Math.sin(i),-.23,i%2?"#536832":"#6d803b","oval"])
   }
 }
 // Timber screens, soffit lights and a low step frame the garden threshold.
 for(const x of [2.03,8.46]){
   for(let j=0;j<12;j++)p.push([x+j*.125,-.16,.068,.106,2.82,0,j%2?"#8e6040":"#775036","timber"])
 }
 p.push([3.38,-.65,5.24,.69,.12,2.85,"#744b30","timber"],[3.4,-.67,5.2,.035,.018,2.86,"#bf9b63"])
 for(const x of [4.22,5.95,7.68])p.push([x,-.43,.13,.13,.034,2.828,"#ffeac3","glow"])
 p.push([4.72,-1.69,2.56,.21,.12,-.23,"#ab8e71"])
 for(let i=0;i<9;i++)p.push([3.3,-1.48+i*.16,5.4,.008,.003,-.009,"#76583b"])
 // Recessed terrace seat and timber slats under the canopy.
 p.push([1.08,-2.36,2.08,.73,.47,-.23,"#8c613e","timber"],[1.08,-2.38,2.08,.14,.56,.22,"#835336","timber"])
 for(const x of [1.12,2.13]){
   p.push([x,-2.22,.98,.55,.13,.24,"#ece1cc","soft"],[x,-2.24,.98,.16,.46,.36,"#afb5a1","soft"])
 }
 for(const x of [3.2,8.21]){
   p.push([x,-1.1,.54,.54,.72,-.23,"#b08464","round"])
   for(let i=0;i<8;i++)p.push([x+.15+.21*Math.cos(i*2.4),-.94+.21*Math.sin(i*2.4),.22,.22,.45+.33*Math.cos(i),.41,i%2?"#527037":"#79964a","oval"])
 }
 for(const x of [4,6.96])p.push([x,0,1,.075,.15,0,"#e3d3b8"],[x,0,1,.07,.055,1,"#734d34","timber"])
 for(const x of [4,4.45,4.92,6.97,7.44,7.92])p.push([x,0,.04,.06,.86,.14,"#344142"])
 // Ground-floor shade canopy visible from above.
 for(let i=0;i<9;i++)p.push([-.3+i*.48,-2.6,.14,2.6,.13,2.79,"#895837","timber"])
 p.push([-.35,-2.61,4.12,.14,.16,2.63,"#71472e","timber"])
 for(const x of [-.3,3.51])p.push([x,-2.61,.14,.14,2.85,-.22,"#75462b","timber"])
 return p
}
