import { roomDoors } from "./RoomDoors";
import * as T from "three";
import { layout, type Part } from "./geometry";
import { interiors } from "./finishes";
import { navigation } from "./route";

// Restore the upper half of the cutaway and add moving interior doors after building the navigation mesh.
import { duplexLayout, type DuplexLevel } from "./DuplexLayout";
export function walkLayout(large: boolean, duplex?:DuplexLevel) {
  if(duplex){const plan=duplexLayout(duplex),w=plan.w,s=w-8;const parts:Part[]=plan.parts.map(p=>{const copy=[...p] as Part;if(copy[4]===1.65)copy[4]=3;if(copy[4]===1.08)copy[4]=2.05;return copy;});parts.push([0,0,w,9,.12,3,"#f8f4ea"]);
  if(duplex==="ground")parts.push([4.5,9,3,1.6,.05,-.04,"#ad957c"]);
  const nav=navigation(parts,w,plan.stops);
  const add=(...p:Part)=>parts.push(p);
  // Trim, recessed lighting and furniture details sit outside the walking grid.
  const oak="#845439",bronze="#ad864e",light="#ffe6b1",linen="#e9dfcc";
  for(const [x,z,a,d,h] of plan.parts){
    if(h!==1.65)continue;
    add(x-.012,z-.012,a+.024,d+.024,.09,0,"#a68b70","timber");
    add(x-.024,z-.024,a+.048,d+.048,.11,2.89,"#e1d4bf");
  }
  for(const x of [0,12]){
    add(x-.06,.7,.12,2.5,.45,2.55,linen);
    add(x-.13,.7,.26,2.5,.04,.51,oak,"timber");
    for(const z of [.7,1.925,3.15])add(x-.045,z,.09,.045,2.03,.52,"#374240");
  }
  for(const x of [4.5,7.42])add(x,1.47,.06,.09,2.64,0,oak,"timber");
  add(4.5,1.45,3,.13,.4,2.6,linen);
  for(const x of [4.56,7.32]){
    add(x,1.62,.09,6.9,.1,2.9,oak,"timber");
    add(x+.02,1.62,.045,6.9,.02,2.88,light,"glow");
  }
  for(const z of [2.1,4.9,7.7])for(const x of [3.1,5.1,6.9,9.1]){
    add(x,z,.145,.145,.022,2.97,bronze,"round");
    add(x+.02,z+.02,.105,.105,.023,2.95,light,"glow");
  }
  // Paired reading lamps and slatted oak headboards.
  for(const x of duplex==="upper"?[0,8]:[0]){
    for(let j=0;j<22;j++)add(x+.35+j*.15,.075,.127,.06,2.3,.03,j%2?oak:"#986746","timber");
    add(x+.35,.14,3.28,.025,.026,2.3,light,"glow");
    for(const dx of [.53,3.45]){
      add(x+dx-.08,.54,.16,.16,.046,.48,bronze,"round");
      add(x+dx-.015,.6,.03,.03,.29,.51,bronze,"round");
      add(x+dx-.145,.47,.29,.29,.24,.76,light,"glow");
    }
  }
  if(duplex==="ground"){
    for(let i=0;i<6;i++){
      add(11.54,4.93+i*.54,.39,.522,.78,1.55,oak,"timber");
      add(11.52,4.99+i*.54,.028,.36,.018,1.61,bronze);
    }
    add(11.53,4.93,.38,3.2,.025,1.52,light,"glow");
    for(const x of [9.38,10.05,10.72]){
      add(x,2.1,.017,.017,.94,2.05,"#42372b","round");
      add(x-.13,1.97,.28,.28,.17,1.91,bronze,"round");
      add(x-.105,1.995,.23,.23,.045,1.87,light,"glow");
    }
  }
  return {plan,parts,w,s,nav};}

  const plan = layout(large),
    w = plan.w,
    s = w - 8;
  const parts: Part[] = [];
  const add = (...p: Part) => parts.push(p);
  const cream = "#f1eae0",
    walnut = "#603e29",
    brass = "#ba905b";
  for (const part of plan.parts) {
    const [x, z, a, d, h, b, c, k, yaw] = part;
    if (c === "#211f20" || (h === 1.47 && yaw)) continue;
    if (h === 1.65) {
      part[4] = 3;
      add(x - 0.014, z - 0.014, a + 0.028, d + 0.028, 0.095, 0, "#9b8062");
      add(x - 0.03, z - 0.03, a + 0.06, d + 0.06, 0.108, 2.87, "#e2d3be");
    }
    if (h === 1.64) part[4] = 2.32;
    if (h === 1.14 || h === 1.08) part[4] = 2.04;
    if (b === 1.62) part[5] = 2.55;
    if (h === 1.53 || h === 1.5 || h === 1.46) part[4] = 2.58;
    if (h === 1.36 && k === "timber") part[4] = 2.52;
    add(...part);
  }
  for (const x of [0, w])
    for (const z of large && x === 0 ? [0.7, 5.2] : [0.7]) {
      add(x - 0.065, z, 0.13, 2.5, 0.41, 2.59, cream);
      add(x - 0.13, z, 0.26, 2.5, 0.04, 0.51, walnut);
    }
  add(s + 0.5, 1.46, 3, 0.16, 0.4, 2.6, cream);
  add(s + 0.5, 1.46, 3, 0.16, 0.06, 2.54, walnut);
  // Lintels across doorways, recessed ceiling and a sheltered entry.
  for (const [x, z, a, d] of [
    [s + 1.45, 8.94, 1.1, 0.12],
    [s + 3.94, 3.26, 0.12, 1.03],
    [s + 3.94, 5.77, 0.12, 1.23],
    ...(large
      ? [
          [3.94, 0.78, 0.12, 0.78],
          [3.94, 4.61, 0.12, 1.51],
          [2.95, 4.44, 0.96, 0.12],
          [5.94, 2.83, 0.12, 1.1],
        ]
      : [
          [3.94, 3.15, 0.12, 1.07],
          [2.54, 5.5, 0.12, 1.02],
          [2.54, 7.87, 0.12, 0.99],
        ]),
  ]) {
    add(x, z, a, d, 0.68, 2.32, cream);
    add(x - 0.012, z - 0.012, a + 0.024, d + 0.024, 0.055, 2.28, walnut);
  }
  add(0, 0, w, 9, 0.12, 3, "#f8f4ea");
  add(s + 0.5, 9, 3, 2.6, 0.05, -0.04, "#ad957c");
  add(s + 0.5, 11.48, 3, 0.1, 3, 0, cream);
  add(s + 0.5, 9, 0.12, 2.55, 3, 0, walnut);
  add(s + 3.38, 9, 0.12, 2.55, 3, 0, walnut);
  add(s + 0.5, 9, 3, 2.6, 0.1, 3, cream);
  for (const side of [s + 1.44, s + 2.51])
    add(side, 8.9, 0.07, 0.21, 2.32, 0, walnut);
  // Slatted media wall, console and illuminated reveals
  for (let i = 0; i < 31; i++)
    add(
      s + 3.88,
      1.65 + i * 0.05,
      0.052,
      0.039,
      2.92,
      0,
      i % 3 ? "#986b4d" : "#ae8163",
    );
  add(s + 3.81, 1.8, 0.035, 1.1, 1.5, 0.46, cream);
  add(s + 3.7, 1.69, 0.09, 1.51, 1.03, 0.65, "#151d22");
  add(s + 3.69, 1.73, 0.014, 1.43, 0.95, 0.69, "#293036");
  for (let i = 0; i < 5; i++) {
    add(w - 0.48, 5 + i * 0.6, 0.394, 0.58, 0.88, 1.56, walnut, "timber");
    add(w - 0.5, 5.04 + i * 0.6, 0.03, 0.49, 0.018, 1.61, brass);
  }
  for (const [x, z] of [
    [s + 2, 3.5],
    [s + 2, 8.19],
    [s + 6, 6.5],
    [2, 3],
    [s + 6, 3],
    ...(large ? [[2, 7.4]] : []),
  ]) {
    for (const dx of [-1.1, 1.1]) {
      add(x + dx, z, 0.18, 0.18, 0.04, 2.96, brass, "round");
      add(x + dx + 0.02, z + 0.02, 0.14, 0.14, 0.036, 2.95, "#fff1c9", "glow");
    }
  }
  for (const dx of [-0.57, 0, 0.57]) {
    const x = s + 2 + dx;
    add(x, 6.61, 0.015, 0.015, 0.55, 2.45, walnut, "round");
    add(x - 0.053, 6.56, 0.12, 0.12, 0.15, 2.41, brass, "round");
    add(x - 0.145, 6.48, 0.3, 0.3, 0.24, 2.20, "#fff0d4", "glow");
  }
  // Artwork, a linen wall panel and edge lighting.
  for (const [x, z] of [[0, 0], [s + 4, 0], ...(large ? [[0, 4.5]] : [])]) {
    add(x + 0.73, z + 0.075, 2.54, 0.034, 1.36, 0.86, "#877054", "timber");
    add(x + 0.77, z + 0.098, 2.46, 0.034, 1.27, 0.895, "#c0ad95");
    for (let j = 0; j < 11; j++)
      add(
        x + 0.85 + j * 0.213,
        z + 0.122,
        0.203,
        0.04,
        1.17,
        0.95,
        "#bfa98f",
        "soft",
      );
    add(x + 0.8, z + 0.13, 2.4, 0.05, 0.025, 2.1, "#ffda94", "glow");
  }
  for (const x of [s + 0.15, s + 3.74])
    add(x, 1.68, 0.09, 6.93, 0.06, 2.83, "#ffe3b1", "glow");
  // A framed landscape above the dining area.
  add(s + 3.865, 7.3, 0.07, 1.35, 0.93, 1.23, walnut);
  add(s + 3.85, 7.34, 0.02, 1.27, 0.85, 1.27, "#e2dfd3");
  add(s + 3.82, 7.43, 0.03, 1.09, 0.66, 1.36, "#7a9995");
  add(s + 3.8, 7.63, 0.04, 0.27, 0.27, 1.67, "#ebb770", "oval");
  add(s + 3.79, 7.43, 0.05, 1.09, 0.16, 1.36, "#304e46");
  // Slender coves, wall trims and flush panels in the walkable rooms.
  for (const [x, z] of [[0, 0], [s + 4, 0], ...(large ? [[0, 4.5]] : [])]) {
    for (const start of z > 0 ? [0.11] : [0.11, 3.35]) {
      for (let j = 0; j < 10; j++)
        add(
          x + start + j * 0.053,
          z + 0.09,
          0.032,
          0.046,
          2.87,
          0,
          "#89644b",
          "timber",
        );
      add(x + start, z + 0.14, 0.5, 0.023, 0.032, 2.79, "#ffe8ae", "glow");
    }
    for (let j = 0; j < 22; j++)
      add(
        x + 0.22 + j * 0.16,
        z + 0.17,
        0.144,
        0.013,
        0.055,
        2.84,
        "#8e6e55",
        "timber",
      );
  }
  for (const x of [s + 0.12, s + 3.67]) {
    add(x, 1.69, 0.19, 6.95, 0.12, 2.88, "#d6c6b0");
    add(x + 0.03, 1.68, 0.035, 6.94, 0.032, 2.85, brass);
  }
  // Pantry detailing and a thin under-cabinet light.
  add(w - 0.53, 5, 0.06, 2.98, 0.026, 1.54, "#ffe6ad", "glow");
  for (let i = 0; i < 8; i++)
    add(
      w - 0.55,
      5.04 + i * 0.38,
      0.014,
      0.374,
      0.55,
      0.97,
      i % 2 ? "#d5c8b1" : "#e0d6c4",
    );
  const nav = navigation(parts, w);
  return { nav, plan, parts, w, s };
}
export function furnished(scene: T.Scene, large: boolean, mirror: boolean, duplex?:DuplexLevel) {
  const { nav, plan, parts, w, s } = walkLayout(large,duplex);
  const mesh = interiors(scene, [plan]);
  mesh.add(parts, 1);
  mesh.build();
  const room = new T.Group();
  for (const child of scene.children.slice())
    if (child instanceof T.InstancedMesh) room.add(child);
  if (mirror) {
    room.scale.x = -1;
    room.position.x = w;
  }
  const doors = duplex?{update:()=>false,dispose:()=>{}}:roomDoors(room, large);
  scene.add(room);
  // One movable fill light replaces a per-room set of point lights.
  const hemi = new T.HemisphereLight("#fff8ef", "#f2dcca", 2.05);
  const fill = new T.PointLight("#ffe2b9", 5.5, 5.5, 1.6);
  fill.position.set(s + 2, 2.49, 9.6);
  scene.add(hemi, fill);
  const sun = new T.DirectionalLight("#fff0cf", 2.4);
  sun.position.set(w / 2 + 2, 6, -7);
  sun.target.position.set(w / 2, 0, 5);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -10,
    right: 10,
    top: 6,
    bottom: -6,
    near: 0.1,
    far: 32,
  });
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.012;
  sun.shadow.bias = -0.0002;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  return {
    nav,
    doors,
    fill,
    w,
    dispose() {
      doors.dispose();
      mesh.dispose();
      sun.shadow.dispose();
    },
  };
}
