import * as T from "three";
import type { Face, Texture, Material } from "./SoftwareVisit";

// Batch static surfaces by finish. Camera motion only changes a view matrix.
export function walkGPU(canvas: HTMLCanvasElement, faces: Face[], textures: Partial<Record<Material,Texture>>) {
  const context=canvas.getContext("webgl2",{alpha:false,antialias:true,powerPreference:"high-performance",failIfMajorPerformanceCaveat:true});
  if(!context)return;
  const renderer=new T.WebGLRenderer({canvas,context});
  renderer.outputColorSpace=T.LinearSRGBColorSpace;
  const camera=new T.PerspectiveCamera(62,1,.065,65);
  const scene=new T.Scene();
  scene.background=new T.Color(.72,.80,.78);
  const batches=new Map<Material,T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>>();
  const moving:{attr:T.BufferAttribute,points:[number,number[]][]}[]=[]
  const ab=new T.Vector3(),ac=new T.Vector3(),origin=new T.Vector3(),normal=new T.Vector3();
  for(const kind of new Set(faces.map(f=>f.material))){
    const points:[number,number[]][]=[];const positions:number[]=[], colors:number[]=[], uv:number[]=[];
    for(const f of faces){
      if(f.material!==kind)continue;
      origin.fromArray(f.vertices[0]);normal.fromArray(f.normal);
      for(let i=1;i+1<f.vertices.length;i++){
        ab.fromArray(f.vertices[i]).sub(origin);ac.fromArray(f.vertices[i+1]).sub(origin);
        const forward=ab.cross(ac).dot(normal)>0;
        for(const j of forward?[0,i,i+1]:[0,i+1,i]){
          if(f.movable)points.push([positions.length/3,f.vertices[j]]);positions.push(...f.vertices[j]);uv.push(...f.uv[j]);
          colors.push(f.color[0]/255,f.color[1]/255,f.color[2]/255);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    if(points.length)moving.push({attr:g.getAttribute("position") as T.BufferAttribute,points});const mesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true}));
    mesh.visible=["glow","glass","stone"].includes(kind);
    batches.set(kind,mesh);scene.add(mesh);
  }
  return {
    refreshDoors(){
      for(const {attr,points} of moving){
        for(const [index,p] of points)attr.setXYZ(index,p[0],p[1],p[2])
        attr.needsUpdate=true
      }
    },
    size(width:number,height:number){
      renderer.setSize(width,height,false);
      camera.aspect=width/height;camera.updateProjectionMatrix();
    },
    draw(x:number,y:number,z:number,yaw:number,pitch:number){
      for(const [kind,mesh] of batches){
        const src=textures[kind];
        if(!src||mesh.material.map)continue;
        const map=new T.DataTexture(new Uint8Array(src.data.buffer),src.width,src.height);
        if(!["floor","upperFloor","glass","art","landscape","cabinets","mirror","shelf","tile","grain"].includes(kind))
          map.wrapS=map.wrapT=T.RepeatWrapping;
        map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
        map.magFilter=T.LinearFilter;map.anisotropy=4;map.needsUpdate=true;
        mesh.material.map=map;mesh.material.needsUpdate=true;mesh.visible=true;
      }
      camera.position.set(x,y,z);camera.rotation.set(pitch,-yaw,0,"YXZ");
      renderer.render(scene,camera);
    },
    dispose(){
      for(const mesh of batches.values()){
        mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose();
      }
      renderer.dispose();renderer.forceContextLoss();
    }
  };
}
