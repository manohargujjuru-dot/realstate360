// Slab elevations and the double-height window in the 1672 x 941 exterior.
const floors = [
  941, 765, 700, 641, 587, 534, 481, 428, 376, 322, 269, 213, 151, 0,
];
const ease = (n: number, a: number, b: number) => {
  const u = Math.max(0, Math.min(1, (n - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
export function architecturalFilm(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const images = [
    "film-plot",
    "film-structure",
    "film-towerpath",
    "film-window",
    "film-empty",
    "opening-room",
    "film-facade",
  ].map((name) => {
    const img = new Image();
    img.src = "./" + name + ".webp";
    return img;
  });
  let current = 0;
  // The structure / finished passes are only allowed to paint the building and the
  // foreground. The sky, sea and skyline always come from the first photograph, so the
  // sky never changes colour while the tower rises (and no seams cross the sky).
  const W = 1672,
    H = 941;
  const mask = document.createElement("canvas");
  mask.width = W;
  mask.height = H;
  {
    const m = mask.getContext("2d")!;
    try {
      m.filter = "blur(5px)";
    } catch {}
    m.fillStyle = "#fff";
    for (const [x, y, w, h] of [
      [748, 70, 580, 900],
      [640, 570, 790, 400],
      [598, 622, 902, 340],
      [-20, 628, W + 40, 340],
      [1496, 566, 200, 100],
    ])
      m.fillRect(x, y, w, h);
  }
  const scratch = document.createElement("canvas");
  scratch.width = W;
  scratch.height = H;
  const sctx = scratch.getContext("2d")!;
  function draw(t: number) {
    current = t;
    const ratio = Math.min(
      devicePixelRatio,
      3,
      Math.sqrt(
        8294400 / Math.max(1, canvas.clientWidth * canvas.clientHeight),
      ),
    );
    const w = Math.round(canvas.clientWidth * ratio),
      h = Math.round(canvas.clientHeight * ratio);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.imageSmoothingQuality = "high";
    const ready = (i: number) =>
      images[i].complete && images[i].naturalWidth > 0;
    const layer = (i: number, alpha = 1) => {
      if (!ready(i) || alpha <= 0) return;
      if (i === 1 || i === 2) {
        sctx.globalCompositeOperation = "source-over";
        sctx.clearRect(0, 0, W, H);
        sctx.drawImage(images[i], 0, 0, W, H);
        sctx.globalCompositeOperation = "destination-in";
        sctx.drawImage(mask, 0, 0);
        ctx.globalAlpha = alpha;
        ctx.drawImage(scratch, 0, 0, W, H);
        ctx.globalAlpha = 1;
        return;
      }
      ctx.globalAlpha = alpha;
      ctx.drawImage(images[i], 0, 0, 1672, 941);
      ctx.globalAlpha = 1;
    };
    const cover = Math.max(w / 1672, h / 941);
    const portrait = w < h;
    const travel = ease(t, 6.9, 9.54);
    const scale =
      cover * (1 + 0.14 * (1 - ease(t, 1.1, 5.25))) * Math.pow(10, travel);
    const x = Math.max(
      w - 1672 * scale,
      Math.min(
        0,
        w * 0.5 -
          1040 * scale +
          (portrait ? 0 : 204 * cover * (1 - ease(t, 6.9, 8.38))),
      ),
    );
    const y = Math.max(
      h - 941 * scale,
      Math.min(
        0,
        h * 0.5 -
          (470 + 120 * ease(t, 6.9, 8.45) + 231 * (1 - ease(t, 1.12, 5.32))) *
            scale,
      ),
    );
    ctx.setTransform(scale, 0, 0, scale, x, y);
    if (!ready(0)) return;
    layer(0);
    // Alternate the direction of the pour as the camera tracks upward.
    for (const [pass, start, interval] of [
      [1, 0.74, 0.31],
      [2, 3.38, 0.22],
    ]) {
      if (t < start || (pass === 1 && t >= 6.65 && ready(2))) continue;
      if (t > start + 12 * interval + 0.62) {
        layer(pass);
        continue;
      }
      const done = Math.max(0, Math.floor((t - start - 0.61) / interval) + 1);
      if (done) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, floors[done], 1672, 941 - floors[done]);
        ctx.clip();
        layer(pass);
        ctx.restore();
      }
      for (let f = done; f < 13; f++) {
        const p = ease(t, start + f * interval, start + f * interval + 0.61);
        if (!p) break;
        const low = floors[f],
          high = floors[f + 1];
        ctx.save();
        ctx.beginPath();
        const depth = (low - high) * p;
        const edge = low - depth;
        const skew = (f % 2 ? 1 : -1) * Math.sin(p * Math.PI) * 14;
        ctx.moveTo(0, low + 1);
        ctx.lineTo(0, edge + skew);
        ctx.lineTo(1672, edge - skew);
        ctx.lineTo(1672, low + 1);
        ctx.clip();
        layer(pass, ease(p, 0, 0.28));
        ctx.restore();
      }
    }
    // Register the intermediate facade crop to the same window centre.
    // Keep the wide layer underneath until the higher detail image is decoded.
    const facade = ease(t, 8.04, 8.13);
    if (facade && ready(6) && (t < 8.96 || !ready(3))) {
      ctx.globalAlpha = facade;
      ctx.drawImage(images[6], 688, 392, 704, 396);
      ctx.globalAlpha = 1;
    }
    // Switch to the full-resolution close-up at the same projected window size.
    const detail = ease(t, 8.88, 8.96);
    if (detail && ready(3)) {
      const k = scale * 0.154;
      ctx.setTransform(
        k,
        0,
        0,
        k,
        x + 1040 * scale - 836 * k,
        y + 590 * scale - 470 * k,
      );
      layer(3, detail);
    }
    if (t > 9.08 && ready(4)) {
      const k =
        cover *
        (1.08 - 0.08 * ease(t, 9.08, 10.17) + 0.075 * ease(t, 10.17, 12.5));
      ctx.setTransform(k, 0, 0, k, w / 2 - 836 * k, h / 2 - 470 * k);
      layer(4, ease(t, 9.08, 9.54));
      layer(5, ease(t, 9.87, 10.92));
    }
  }
  for (const img of images) img.onload = () => draw(current);
  return {
    draw,
    dispose() {
      for (const img of images) img.onload = null;
    },
  };
}
