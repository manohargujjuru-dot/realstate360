import { useMemo, useEffect, useLayoutEffect, useRef } from "react";
import { Canvas, useThree, useFrame, useLoader } from "@react-three/fiber";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildStudy } from "./studyModel";
import type { Driver } from "./Motion";

function Study({ driver }: { driver: Driver }) {
  const study = useMemo(buildStudy, []);
  useFrame(() => study.update(driver.progress));
  useEffect(
    () => () => {
      study.group.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          o.geometry.dispose();
          o.material.dispose();
          if (o instanceof T.InstancedMesh) o.dispose();
        }
      });
    },
    [study],
  );
  return <primitive object={study.group} />;
}
function Asset({ url }: { url: string }) {
  const { scene } = useLoader(GLTFLoader, url);
  const object = useMemo(() => {
    const clone = scene.clone(),
      bounds = new T.Box3().setFromObject(clone),
      size = bounds.getSize(new T.Vector3()),
      center = bounds.getCenter(new T.Vector3());
    const scale = 42 / Math.max(size.x, size.y, size.z);
    clone.position.sub(center);
    clone.position.multiplyScalar(scale);
    clone.position.y += 18;
    clone.scale.multiplyScalar(scale);
    return clone;
  }, [scene]);
  return <primitive object={object} />;
}
type Props = {
  driver: Driver;
  url?: string;
  ready: () => void;
  fail: () => void;
};
function Rig({ driver, url, ready, fail }: Props) {
  const { gl, scene, invalidate, size, setDpr } = useThree();
  const first = useRef(true),
    slow = useRef(0);
  useLayoutEffect(() => {
    const room = new RoomEnvironment(),
      generator = new T.PMREMGenerator(gl),
      texture = generator.fromScene(room, 0.06);
    scene.environment = texture.texture;
    scene.environmentIntensity = 0.46;
    room.dispose();
    generator.dispose();
    gl.localClippingEnabled = true;
    gl.domElement.addEventListener("webglcontextlost", fail);
    driver.draw = () => invalidate();
    invalidate();
    return () => {
      driver.draw = undefined;
      gl.domElement.removeEventListener("webglcontextlost", fail);
      scene.environment = null;
      texture.dispose();
    };
  }, [driver, gl, scene, invalidate, fail]);
  useFrame(({ camera }, dt) => {
    if (!driver.active) return;
    const t = driver.progress,
      angle = url ? 0.42 + driver.x * 0.05 : 0.75 - 0.29 * t;
    const r =
      (url ? 90 - 6 * t : 100 - 6 * t) *
      Math.max(1, (1.05 * size.height) / size.width);
    camera.position.set(
      Math.sin(angle) * r,
      url ? 22 + driver.y * 3 : 52 - 12 * t,
      Math.cos(angle) * r,
    );
    camera.lookAt(0, 16, 0);
    if (first.current) {
      first.current = false;
      requestAnimationFrame(ready);
    }
    if (dt > 0.042 && dt < 0.12 && ++slow.current === 10) setDpr(1);
  });
  return (
    <>
      <hemisphereLight args={[0xfff7e5, 0xb2aca6, 0.95]} />
      <directionalLight
        castShadow
        position={[42, 63, 24]}
        intensity={2.15}
        color="#ffe1ba"
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={44}
        shadow-camera-bottom={-34}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
      />
      {url ? <Asset url={url} /> : <Study driver={driver} />}
    </>
  );
}
export default function Scene(props: Props) {
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.4]}
      shadows="percentage"
      camera={{ fov: 34, near: 1, far: 500 }}
      gl={{
        preserveDrawingBuffer: import.meta.env.VITE_BAKE === "1",
        antialias: true,
        alpha: true,
        toneMapping: T.ACESFilmicToneMapping,
      }}
      fallback={null}
    >
      <Rig {...props} />
    </Canvas>
  );
}
