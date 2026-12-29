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
  const bitmaps: (ImageBitmap | undefined)[] = [];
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
  // each structure / finished photo is masked once and reused on every frame
  const masked: (HTMLCanvasElement | undefined)[] = [];
  const maskedCopy = (i: number) => {
    if (masked[i]) return masked[i]!;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const x = c.getContext("2d")!;
    x.drawImage(bitmaps[i]!, 0, 0, W, H);
    x.globalCompositeOperation = "destination-in";
    x.drawImage(mask, 0, 0);
    return (masked[i] = c);
  };
  // Smooth 8 x 1 colour strips taken from the top / bottom edge of a photo. Stretched across the screen they
  // give a clean sky / road colour (no vertical streaks) to fill the padding above and below on phones.
  const strips = new Map<string, HTMLCanvasElement>();
  const edge = (i: number, top: boolean) => {
    const key = i + (top ? "t" : "b");
    let c = strips.get(key);
    if (!c) {
      c = document.createElement("canvas");
      c.width = 8;
      c.height = 1;
      const x = c.getContext("2d")!;
      x.imageSmoothingQuality = "high";
      x.drawImage(bitmaps[i]!, 0, top ? 0 : 929, 1672, 12, 0, 0, 8, 1);
      strips.set(key, c);
    }
    return c;
  };
  const fillBands = (i: number, topH: number, botY: number, w: number, h: number) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if (topH > 0) ctx.drawImage(edge(i, true), 0, 0, 8, 1, 0, 0, w, topH + 1);
    if (botY < h) ctx.drawImage(edge(i, false), 0, 0, 8, 1, 0, botY - 1, w, h - botY + 1);
  };
  const coarse = matchMedia("(pointer: coarse)").matches || innerWidth < 860;
  let idle = 0;
  let lastT = -1;
  let lastDraw = 0;
  function render(t: number, sharp: boolean) {
    current = t;
    // While scrolling: a light canvas (about 1.2 MP on phones, 1.9 MP on desktop) so every frame is fast.
    // When scrolling stops: one crisp redraw at up to ~3.5 MP.
    const budget = sharp ? 2600000 : coarse ? 800000 : 1300000;
    const ratio = Math.min(
      devicePixelRatio,
      sharp ? 1.75 : 1.5,
      Math.sqrt(budget / Math.max(1, canvas.clientWidth * canvas.clientHeight)),
    );
    const w = Math.round(canvas.clientWidth * ratio),
      h = Math.round(canvas.clientHeight * ratio);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.imageSmoothingQuality = sharp ? "medium" : "low";
    const ready = (i: number) =>
      !!bitmaps[i];
    const layer = (i: number, alpha = 1) => {
      if (!ready(i) || alpha <= 0) return;
      if (i === 1 || i === 2) {
        ctx.globalAlpha = alpha;
        ctx.drawImage(maskedCopy(i), 0, 0, W, H);
        ctx.globalAlpha = 1;
        return;
      }
      ctx.globalAlpha = alpha;
      ctx.drawImage(bitmaps[i]!, 0, 0, 1672, 941);
      ctx.globalAlpha = 1;
    };
    const cover = Math.max(w / 1672, h / 941);
    const portrait = w < h;
    const travel = ease(t, 6.9, 9.54);
    // Phones: fit the whole building in the width with a little padding (instead of cropping it),
    // and let the sky above / the road below continue to the screen edges.
    const base = portrait ? (w * 0.94) / 1020 : cover;
    const scale =
      base * (1 + 0.14 * (1 - ease(t, 1.1, 5.25))) * Math.pow(10, travel);
    const x = Math.max(
      w - 1672 * scale,
      Math.min(
        0,
        w * 0.5 -
          1040 * scale +
          (portrait ? 0 : 204 * cover * (1 - ease(t, 6.9, 8.38))),
      ),
    );
    let y = Math.max(
      h - 941 * scale,
      Math.min(
        0,
        h * 0.5 -
          (470 + 120 * ease(t, 6.9, 8.45) + 231 * (1 - ease(t, 1.12, 5.32))) *
            scale,
      ),
    );
    if (portrait && 941 * scale < h) y = (h - 941 * scale) * 0.5;
    if (!ready(0)) return;
    if (portrait && 941 * scale < h) {
      fillBands(0, y, y + 941 * scale, w, h);
    }
    ctx.setTransform(scale, 0, 0, scale, x, y);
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
      ctx.drawImage(bitmaps[6]!, 688, 392, 704, 396);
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
        (portrait ? Math.max((0.66 * h) / 941, w / 1672) : cover) *
        (1.08 - 0.08 * ease(t, 9.08, 10.17) + 0.075 * ease(t, 10.17, 12.5));
      if (portrait && 941 * k < h) {
        const top = h / 2 - 470 * k;
        fillBands(4, top, top + 941 * k, w, h);
      }
      ctx.setTransform(k, 0, 0, k, w / 2 - 836 * k, h / 2 - 470 * k);
      layer(4, ease(t, 9.08, 9.54));
      layer(5, ease(t, 9.87, 10.92));
    }
  }
  function draw(t: number, force = false) {
    current = t;
    clearTimeout(idle);
    if (force || t !== lastT) {
      lastT = t;
      render(t, false);
    }
    // crisp redraw only once scrolling has really stopped (never while the page is still moving)
    const y0 = scrollY;
    const settle = () => {
      if (scrollY !== y0 || performance.now() - lastDraw < 300) {
        idle = window.setTimeout(settle, 220);
        return;
      }
      render(current, true);
    };
    lastDraw = performance.now();
    idle = window.setTimeout(settle, 380);
  }
  // A 16px canvas used only to push each photo to the GPU while the browser is idle, so the first
  // time a photo appears on screen it does not cost a frame.
  const warm = document.createElement("canvas");
  warm.width = warm.height = 320; // large enough to be GPU-accelerated
  warm.setAttribute("aria-hidden", "true");
  warm.style.cssText = "position:absolute;left:0;top:0;width:16px;height:16px;opacity:0.01;pointer-events:none";
  canvas.parentElement?.appendChild(warm);
  const wctx = warm.getContext("2d")!;
  const queue: number[] = [];
  const pump = () => {
    const i = queue.shift();
    if (i === undefined || !alive) return;
    if (bitmaps[i]) wctx.drawImage(bitmaps[i]!, 0, 0, 320, 180);
    (window.requestIdleCallback || ((f: () => void) => setTimeout(f, 60)))(pump);
  };
  // Once every photo is decoded, rasterise a few frames from each part of the film while the browser is
  // idle (a 1-pixel read forces the GPU to really draw them). Shaders and textures are then ready, so the
  // first scroll through the film never stalls.
  let warmed = false;
  const prewarm = () => {
    if (warmed || bitmaps.filter(Boolean).length < images.length) return;
    warmed = true;
    const keep = () => current;
    const stops = [0.9, 2.6, 4.6, 6.0, 7.6, 8.9, 9.4, 10.5, 12.3];
    const next = () => {
      const t = stops.shift();
      if (!alive) return;
      if (t === undefined) return void render(keep(), false);
      const before = current;
      render(t, false);
      current = before; // a warm-up frame must never change where the film is
      try {
        ctx.getImageData(0, 0, 1, 1);
      } catch {}
      render(before, false); // put the real frame straight back (same task, so it is never shown)
      current = before;
      (window.requestIdleCallback || ((f: () => void) => setTimeout(f, 50)))(next);
    };
    (window.requestIdleCallback || ((f: () => void) => setTimeout(f, 50)))(next);
  };
  // Decode every photo once, off the scroll path, so no frame ever waits on a big image.
  let alive = true;
  images.forEach((img, i) => {
    img.onload = () => {
      createImageBitmap(img)
        .then((bmp) => {
          if (!alive) return bmp.close();
          bitmaps[i] = bmp;
          if (i === 1 || i === 2) maskedCopy(i); // warm the masked copies too
          queue.push(i);
          if (queue.length === 1) pump();
          draw(current, true);
          prewarm();
        })
        .catch(() => {});
    };
  });
  return {
    draw,
    dispose() {
      alive = false;
      warm.remove();
      clearTimeout(idle);
      for (const img of images) img.onload = null;
    },
  };
}
