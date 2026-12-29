import type { Part } from "./geometry";
export type DuplexLevel="ground"|"upper";
export type Stop=[string,number,number,number,number];
// 12 × 9 m concept footprint. One staircase footprint serves both floors.
export const staircase={x:.18,z:6.85,w:2.2,d:2.0};
export function duplexLayout(level:DuplexLevel){
 const ground=level==="ground",w=12,parts:Part[]=[],labels:[number,number,string][]=[],stops:Stop[]=[];
 const add=(x:number,z:number,a:number,d:number,h:number,c:string,b=0,k?:Part[7])=>parts.push([x,z,a,d,h,b,c,k]);
 const wall=(x:number,z:number,a:number,d:number)=>add(x-.06,z-.06,a+.12,d+.12,1.65,"#eeeae2");
 const wood="#865e43",cream="#eee6d5",teal="#4b6961",dark="#344143";
 const room=(name:string,x:number,z:number,a:number,d:number,px:number,pz:number,lx:number,lz:number)=>{labels.push([x+a/2,z+d/2,name]);stops.push([name,px,pz,lx,lz]);};
 const bed=(x:number,z:number)=>{add(x+.95,z+.22,2.1,.18,1.04,wood,0,"timber");add(x+1,z+.42,2,2.25,.35,wood,0,"soft");add(x+1.02,z+.44,1.96,2.2,.3,cream,.35,"soft");for(const dx of [1.2,2.15])add(x+dx,z+.56,.68,.48,.21,"#fff6e7",.65,"soft");add(x+1.04,z+1.46,1.93,1.16,.12,"#9b9886",.65,"soft");for(const dx of [.27,3.19])add(x+dx,z+.36,.54,.52,.48,wood,0,"timber");add(x+.13,z+3.74,1.5,.55,1.32,wood,0,"timber");};
 const bath=(x:number,z:number)=>{add(x+.15,z+.12,.84,1.0,.05,"#b9d0cc",.02);add(x+.94,z+.1,.045,1.04,1.0,"#98bdc1",.055,"glass");add(x+.18,z+1.35,.6,.7,.45,"#fffdf6",0,"soft");add(x+.18,z+1.48,.56,.44,.13,"#e5e1d8",.45,"oval");add(x+1.37,z+.15,.75,.51,.78,wood,0,"timber");add(x+1.5,z+.24,.5,.32,.12,cream,.78,"oval");add(x+1.36,z+.05,.77,.04,.8,"#9bacab",.99,"glass");};
 const sofa=(x:number,z:number)=>{add(x,z,.87,2.45,.37,cream,0,"soft");add(x,z,.2,2.45,.72,"#c1af97",0,"soft");for(let i=0;i<3;i++){add(x+.22,z+.08+i*.78,.58,.74,.16,"#e3d8c3",.37,"soft");add(x+.28,z+.15+i*.78,.23,.29,.24,teal,.55,"soft");}add(x+1.4,z+.7,.86,.86,.44,wood,0,"round");add(x+1.47,z+.77,.72,.72,.04,cream,.44,"round");add(x+2.75,z+.05,.28,.85,.42,wood,0,"timber");add(x+2.91,z+.10,.07,.73,.83,dark,.45);};
 const dining=(x:number,z:number)=>{add(x+1.05,z+1.26,1.9,.94,.78,wood,0,"timber");for(const dx of [1.02,1.64,2.26])for(const dz of [.78,2.32])add(x+dx,z+dz,.48,.45,.65,teal,0,"soft");for(const dx of [1.15,1.8,2.45])for(const dz of [1.35,1.86])add(x+dx,z+dz,.26,.26,.02,cream,.79,"round");};
 const kitchen=(x:number,z:number)=>{add(x+.15,z+3.66,3.7,.68,.91,wood,0,"timber");add(x+3.24,z+.3,.64,3.4,.91,wood,0,"timber");add(x+.15,z+3.65,3.7,.7,.06,cream,.91);add(x+3.21,z+.3,.7,3.4,.06,cream,.91);add(x+2.35,z+3.8,.72,.37,.035,"#7e8889",.98);add(x+3.34,z+1.0,.44,.8,.02,dark,.99);add(x+.2,z+.15,.85,.75,1.8,"#8e9795");};
 const window=(x:number,z:number,d:number)=>{add(x-.06,z,.12,d,.52,"#ece7dd");add(x-.02,z,.04,d,1.08,"#98c2c4",.52,"glass");for(const a of [0,d*.5,d-.05])add(x-.05,z+a,.09,.05,1.12,dark,.52);};
 // Floor and continuous exterior shell.
 add(0,0,w,9,.23,"#d4c8b6",-.23);add(0,0,w,9,.018,"#ded3bf",0,"floor");
 for(const x of [0,w]){wall(x,0,0,.7);window(x,.7,2.5);wall(x,3.2,0,5.8);}
 wall(0,0,4,0);wall(8,0,4,0);wall(0,9,5.45,0);wall(6.55,9,5.45,0);
 add(4,0,4,.06,.95,"#80adb0",0,"glass");
 wall(4,1.5,.55,0);wall(7.45,1.5,.55,0);add(4.55,1.5,1,.05,1.45,"#91b3b4",0,"glass");add(6.45,1.5,1,.05,1.45,"#91b3b4",0,"glass");
 // Bedroom left, door opening in its right wall.
 wall(0,4.5,4,0);wall(4,0,0,3.16);wall(4,4.24,0,.26);bed(0,0);
 room(ground?"Bedroom 1":"Bedroom 2",0,0,4,4.5,3.38,3.12,2.0,1.2);
 // Two matching stairwell footprints, with accessible landing outside.
 wall(0,6.75,2.6,0);wall(2.6,6.75,0,.32);wall(2.6,8.35,0,.65);
 for(let i=0;i<8;i++){const step=ground?i:7-i;add(staircase.x,staircase.z+i*.237,staircase.w,.225,.17*(step+1),i%2?"#98724d":"#bd966d",0,"timber");}
 labels.push([1.3,7.75,ground?"Stairs ↑":"Stairs ↓"]);
 // Bathroom 1 downstairs / no duplicate kitchen upstairs.
 wall(2.6,4.5,0,.48);wall(2.6,6.06,0,.69);bath(0,4.5);
 room(ground?"Bathroom 1":"Bathroom 2",0,4.5,2.6,2.25,1.79,5.92,.65,5.0);
 sofa(4.78,2.0);room(ground?"Living room":"Family living",4,1.5,4,4.05,6.9,5.15,5.0,2.8);
 room(ground?"Balcony 1":"Balcony 2",4,0,4,1.5,6,1.0,6,-6);
 add(4.19,.2,.55,.55,.48,teal,0,"round");add(7.15,.26,.54,.52,.43,wood,0,"soft");
 if(ground){
  dining(8,0.4);room("Dining",8,0,4,4.5,8.72,3.62,10,1.8);
  kitchen(8,4.5);room("Kitchen",8,4.5,4,4.5,9.8,6.62,11.4,8.2);
 }else{
  wall(8,0,0,3.16);wall(8,4.24,0,.26);wall(8,4.5,4,0);bed(8,0);
  room("Bedroom 3",8,0,4,4.5,8.61,3.13,10,1);
  wall(9.4,4.5,0,.48);wall(9.4,6.06,0,.69);wall(9.4,6.75,2.6,0);const start=parts.length;bath(9.4,4.5);for(const p of parts.slice(start))p[0]=21.4-p[0]-p[2];
  room("Bathroom 3",9.4,4.5,2.6,2.25,10.21,5.91,11.2,5);
 }
 const ordered:Stop[]=[[ground?"Entrance":"Stair landing",6,ground?9.57:8.2,6,4],...stops.filter(s=>s[0]===(ground?"Living room":"Family living")),...stops.filter(s=>s[0]!==(ground?"Living room":"Family living")),["Stairs",3.28,8.1,1.3,7.65]];
 return {parts,labels,w,stops:ordered};
}
