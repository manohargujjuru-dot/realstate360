import * as T from "three";
// CPU rasterization of the same garden geometry for browsers without WebGL.
export function gardenSoftware(){
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d")!;
 let w=1,h=1,faces:{vertices:T.Vector3[];color:string;normal:T.Vector3;center:T.Vector3}[]|null=null;
 const light=new T.Vector3(-.5,.85,.35).normalize(),view=new T.Matrix4(),v=new T.Vector3(),color=new T.Color();
 function init(scene:T.Scene){
  faces=[];scene.updateMatrixWorld(true);
  scene.traverse(o=>{if(!(o instanceof T.Mesh))return;const geo=o.geometry as T.BufferGeometry,pos=geo.attributes.position,index=geo.index,m=o.material as T.MeshStandardMaterial;
   if(!pos||!m.color)return;
   for(let i=0;i<(index?index.count:pos.count);i+=3){
    const ps=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(pos,index?index.getX(i+k):i+k).applyMatrix4(o.matrixWorld));
    const normal=ps[1].clone().sub(ps[0]).cross(ps[2].clone().sub(ps[0])).normalize();const center=ps[0].clone().add(ps[1]).add(ps[2]).multiplyScalar(1/3);
    color.copy(m.color).multiplyScalar(.67+.32*Math.max(0,normal.dot(light))+.14*Math.max(0,normal.y));
    faces!.push({vertices:ps,center,normal,color:"#"+color.getHexString()});
   }
  });
 }
 return {domElement:canvas,setSize(width:number,height:number,_style?:boolean){const k=Math.min(1,1000/Math.max(1,width));w=Math.max(1,Math.floor(width*k));h=Math.max(1,Math.floor(height*k));canvas.width=w;canvas.height=h;},
 render(scene:T.Scene,camera:T.PerspectiveCamera){
  if(!faces)init(scene);camera.updateMatrixWorld(true);view.copy(camera.matrixWorldInverse);const focal=h/2/Math.tan(camera.fov*Math.PI/360);
  const horizon=h/2+Math.tan(camera.rotation.x)*focal,sky=ctx.createLinearGradient(0,0,0,Math.max(1,horizon));sky.addColorStop(0,"#a1c4da");sky.addColorStop(1,"#f1e4cc");ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);ctx.fillStyle="#74934e";ctx.fillRect(0,Math.max(0,horizon),w,h);
  const projected:{p:number[][];depth:number;color:string}[]=[];
  for(const f of faces!){if(f.normal.dot(v.copy(camera.position).sub(f.center))<=0)continue;
   const points=f.vertices.map(p=>p.clone().applyMatrix4(view)),clipped:T.Vector3[]=[];
   // Clip triangles at the camera near plane before perspective projection.
   for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];const ai=a.z<-.065,bi=b.z<-.065;if(ai)clipped.push(a);if(ai!==bi)clipped.push(a.clone().lerp(b,(-.065-a.z)/(b.z-a.z)));}
   if(clipped.length<3)continue;
   const p=clipped.map(q=>[w/2-q.x/q.z*focal,h/2+q.y/q.z*focal]);
   if(p.every(q=>q[0]<0)||p.every(q=>q[0]>w)||p.every(q=>q[1]<0)||p.every(q=>q[1]>h))continue;
   projected.push({p,depth:clipped.reduce((s,q)=>s-q.z,0)/clipped.length,color:f.color});
  }
  projected.sort((a,b)=>b.depth-a.depth);
  for(const f of projected){ctx.beginPath();ctx.moveTo(f.p[0][0],f.p[0][1]);for(let i=1;i<f.p.length;i++)ctx.lineTo(f.p[i][0],f.p[i][1]);ctx.closePath();ctx.fillStyle=f.color;ctx.fill();ctx.strokeStyle=f.color;ctx.lineWidth=.6;ctx.stroke();}
 },dispose(){faces=null;}};
}
