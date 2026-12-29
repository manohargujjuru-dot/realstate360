import * as T from "three";
// CPU z-buffer with an orthographic sun pass for browsers without WebGL2.
export function softwareOrbit(
  canvas: HTMLCanvasElement,
  model: T.Group,
  env: T.Texture,
) {
  const ctx = canvas.getContext("2d")!;
  const sun = new T.OrthographicCamera(-16, 16, 16, -16, 0.2, 90);
  sun.position.set(-28, 22, 16);
  sun.lookAt(0, 0, 0);
  sun.updateMatrixWorld();
  const light = sun.position.clone().normalize(),
    side = 1024;
  const shadow = new Float32Array(side * side).fill(Infinity);
  const sm = new T.Matrix4().multiplyMatrices(
    sun.projectionMatrix,
    sun.matrixWorldInverse,
  );
  let reflection: Uint8ClampedArray | undefined;
  const batches = model.children.map((obj) => {
    const m = obj as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>,
      g = m.geometry,
      n = g.attributes.normal;
    const colors = new Uint32Array(n.count);
    const image = m.material.map?.image as
      HTMLCanvasElement | HTMLImageElement | undefined;
    const horizon = m.name === "horizon",
      leaves = m.name === "foliage",
      grass = m.name === "grass",
      windows = m.name === "windows";
    let texture: Uint8ClampedArray | undefined;
    const tw = grass ? 160 : (image?.width ?? 0),
      th = grass ? 160 : (image?.height ?? 0),
      repeat = m.material.map?.repeat.x ?? 1;
    if (image) {
      const sample = document.createElement("canvas");
      sample.width = tw;
      sample.height = th;
      const brush = sample.getContext("2d")!;
      brush.drawImage(image, 0, 0, tw, th);
      texture = brush.getImageData(0, 0, tw, th).data;
    }
    const sp = new Float32Array(n.count * 3);
    const p = g.attributes.position;
    const vec = new T.Vector3();
    for (let i = 0; i < n.count; i++) {
      const normal = vec.fromBufferAttribute(n, i);
      const col = m.material.color
        .clone()
        .multiplyScalar(0.55 + 0.79 * Math.max(0, normal.dot(light)))
        .convertLinearToSRGB();
      colors[i] =
        0xff000000 |
        (Math.min(255, col.b * 255) << 16) |
        (Math.min(255, col.g * 255) << 8) |
        Math.min(255, col.r * 255);
      vec.fromBufferAttribute(p, i).applyMatrix4(sm);
      sp[i * 3] = (1 + vec.x) * side * 0.5;
      sp[i * 3 + 1] = (1 - vec.y) * side * 0.5;
      sp[i * 3 + 2] = vec.z;
    }
    return {
      p,
      index: g.index!.array,
      colors,
      sp,
      texture,
      tw,
      th,
      repeat,
      horizon,
      leaves,
      grass,
      windows,
      uv: g.attributes.uv.array,
      shiny: m.material.metalness > 0,
      cast: m.castShadow,
    };
  });
  function raster(camera: T.Camera, w: number, h: number, out?: Uint32Array) {
    const depth = out ? new Float32Array(w * h).fill(Infinity) : shadow;
    const matrix = new T.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    const a = new T.Vector3(),
      b = a.clone(),
      c = a.clone();
    for (const {
      p,
      index,
      colors,
      sp,
      texture,
      tw,
      th,
      repeat,
      horizon,
      leaves,
      grass,
      windows,
      uv,
      shiny,
      cast,
    } of batches) {
      if (!out && !cast) continue;
      function v(q: T.Vector3, i: number) {
        q.fromBufferAttribute(p, i).applyMatrix4(matrix);
        q.x = (1 + q.x) * w * 0.5;
        q.y = (1 - q.y) * h * 0.5;
      }
      for (let k = 0; k < index.length; k += 3) {
        const A = index[k],
          B = index[k + 1],
          C = index[k + 2];
        v(a, A);
        v(b, B);
        v(c, C);
        if (Math.max(a.z, b.z, c.z) > 1) continue;
        const x1 = b.x - a.x,
          y1 = b.y - a.y,
          x2 = c.x - a.x,
          y2 = c.y - a.y,
          d = x1 * y2 - y1 * x2;
        if (d === 0 || (d > 0 && !leaves)) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))),
          xe = Math.min(w - 1, Math.max(a.x, b.x, c.x)),
          ye = Math.min(h - 1, Math.max(a.y, b.y, c.y));
        if (xe < x0) continue;
        const color = colors[A];
        for (
          let y = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y)));
          y <= ye;
          y++
        ) {
          for (let x = x0; x <= xe; x++) {
            let u = ((x - a.x) * y2 - (y - a.y) * x2) / d,
              t = ((y - a.y) * x1 - (x - a.x) * y1) / d;
            if (u < 0 || t < 0 || u + t > 1) continue;
            const z = a.z + u * (b.z - a.z) + t * (c.z - a.z),
              j = y * w + x;
            if (z >= depth[j]) continue;
            depth[j] = z;
            if (!out) continue;
            // Reciprocal clip W preserves straight roof courses and window lines.
            const zBase = -camera.projectionMatrix.elements[10];
            const inv = 1 / (zBase - z);
            u *= (zBase - b.z) * inv;
            t *= (zBase - c.z) * inv;
            const f = 1 - u - t;
            const sx = Math.floor(
                sp[3 * A] * f + sp[3 * B] * u + sp[3 * C] * t,
              ),
              sy = Math.floor(
                sp[3 * A + 1] * f + sp[3 * B + 1] * u + sp[3 * C + 1] * t,
              );
            const sz =
              sp[3 * A + 2] * f + sp[3 * B + 2] * u + sp[3 * C + 2] * t;
            let factor =
              sx >= 0 &&
              sx < side &&
              sy >= 0 &&
              sy < side &&
              shadow[sy * side + sx] < sz - 0.002
                ? 0.72
                : 1;
            let red = color & 255,
              gr = (color >> 8) & 255,
              blue = (color >> 16) & 255;
            if (texture) {
              const U =
                  (uv[2 * A] * f + uv[2 * B] * u + uv[2 * C] * t) * repeat,
                V =
                  (uv[2 * A + 1] * f + uv[2 * B + 1] * u + uv[2 * C + 1] * t) *
                  repeat;
              const texel =
                4 *
                (Math.floor((U - Math.floor(U)) * tw) +
                  tw * Math.floor((1 - V - Math.floor(1 - V)) * th));
              if (horizon) {
                out[j] =
                  0xff000000 |
                  (texture[texel + 2] << 16) |
                  (texture[texel + 1] << 8) |
                  texture[texel];
                continue;
              }
              if (grass)
                factor *=
                  0.83 +
                  0.07 * Math.cos(U * 2.4 + V * 2.7) +
                  0.075 * Math.sin(U * 4 - V * 1.83);
              if (windows) {
                red = 204;
                gr = 180;
                blue = 147;
                factor = 0.87;
              }
              red *= texture[texel] / 255;
              gr *= texture[texel + 1] / 255;
              blue *= texture[texel + 2] / 255;
            }
            if (shiny && reflection) {
              const i =
                4 *
                ((Math.floor((512 * x) / w + camera.rotation.y * 123) & 1023) +
                  1024 * Math.min(511, Math.floor(120 + (300 * y) / h)));
              const mix = windows ? 0.28 : 0.51;
              red = red * 0.72 + reflection[i] * mix;
              gr = gr * 0.72 + reflection[i + 1] * mix;
              blue = blue * 0.72 + reflection[i + 2] * mix;
            }
            out[j] =
              0xff000000 |
              (Math.min(255, blue * factor) << 16) |
              (Math.min(255, gr * factor) << 8) |
              Math.min(255, red * factor);
          }
        }
      }
    }
  }
  raster(sun, side, side);
  return (camera: T.PerspectiveCamera, moving: boolean) => {
    if (!reflection && env.image) {
      const c = document.createElement("canvas");
      c.width = 1024;
      c.height = 512;
      const r = c.getContext("2d")!;
      r.drawImage(env.image as HTMLImageElement, 0, 0, 1024, 512);
      reflection = r.getImageData(0, 0, 1024, 512).data;
    }
    const scale = Math.min(
      1.5,
      (moving ? 650 : 1450) / Math.max(canvas.clientWidth, canvas.clientHeight),
    );
    const w = (canvas.width = Math.max(
        1,
        Math.floor(canvas.clientWidth * scale),
      )),
      h = (canvas.height = Math.max(
        1,
        Math.floor(canvas.clientHeight * scale),
      ));
    const data = ctx.createImageData(w, h);
    raster(camera, w, h, new Uint32Array(data.data.buffer));
    ctx.putImageData(data, 0, 0);
  };
}
