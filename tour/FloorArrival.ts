import * as T from "three";

const smooth = T.MathUtils.smootherstep;
// World coordinates are in metres. The front balcony sits at x=6, z=10.5.
// Enter through its open sliding doors, then lift over the cutaway walls.
// Reduce perspective as we climb to match the plan's orthographic projection.
export function floorCamera(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  plan: T.OrthographicCamera,
) {
  const eye = new T.PerspectiveCamera(58, 1, 0.045, 5000);
  const aim = new T.Vector3();
  return (t: number) => {
    if (t >= 1) {
      renderer.render(scene, plan);
      return;
    }
    const enter = smooth(t, 0.36, 0.72),
      ascend = smooth(t, 0.64, 1);
    const bank = smooth(t, 0.665, 0.965);
    const tilt = T.MathUtils.lerp(
      0.12 + 0.31 * enter,
      Math.atan2(50.4, 22),
      ascend,
    );
    const height = plan.top / plan.zoom;
    const half = T.MathUtils.lerp(3.15 - 1.98 * enter, height, ascend);
    const spread = 0.565 * (1 - smooth(t, 0.73, 1)) + 0.006;
    const radius = half / spread;
    eye.aspect = plan.right / plan.top;
    eye.fov = T.MathUtils.radToDeg(2 * Math.atan(spread));
    eye.near = Math.max(0.035, radius - 28);
    eye.far = radius + 60;
    eye.updateProjectionMatrix();
    aim.set(
      6 - 5 * bank,
      0.79 - 0.19 * ascend,
      7.32 - 1.4 * enter - 5.92 * bank,
    );
    eye.position.set(
      aim.x,
      aim.y + radius * Math.sin(tilt),
      aim.z + radius * Math.cos(tilt),
    );
    eye.lookAt(aim);
    renderer.render(scene, eye);
  };
}
