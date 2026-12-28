const { chromium } = require("playwright"),
  sharp = require("sharp");
(async () => {
  const b = await chromium.launch({
    channel: "msedge",
    args: ["--enable-unsafe-swiftshader"],
  });
  const server = await (
    await import("vite")
  ).preview({ preview: { host: "127.0.0.1", port: 4268, strictPort: true } });
  try {
    const p = await b.newPage({ viewport: { width: 1660, height: 1080 } });
    p.on("pageerror", (e) => console.log(e.message));
    p.on("console", (e) => {
      if (e.type() !== "log") console.log(e.text().slice(0, 190));
    });
    await p.goto("http://127.0.0.1:4268/");
    await p.waitForTimeout(1900);
    await sharp(await p.screenshot())
      .resize(860)
      .jpeg()
      .toFile("motionHero.jpg");
    const seq = await p.evaluate(() => { const e = document.querySelector(".visionSequence"); const r = e.getBoundingClientRect(); return { top: r.top + scrollY, h: r.height }; });
    const frames = [];
    for (let [i, t] of [0, 0.38, 0.66, 1].entries()) {
      await p.evaluate(
        (y) => scrollTo(0, y),
        seq.top + t * (seq.h - 1080) * 0.85 + (t === 1 ? 40 : 2),
      );
      await p.locator(".rendered canvas").waitFor({ timeout: 18000 });
      await p.waitForTimeout(1350);
      console.log(i, await p.innerText(".phase"));
      const rect = await p.locator(".study").boundingBox();
      const capture = await p
        .locator("canvas")
        .evaluate((c) => {
          const data = c.toDataURL();
          return data.split(",")[1];
        })
        .then((s) => Buffer.from(s, "base64"));
      await sharp(capture)
        .webp({ quality: 90 })
        .toFile("public/study-" + i + ".webp");
      frames.push({
        input: await sharp(capture).resize(350, 350).png().toBuffer(),
        left: (i % 2) * 350,
        top: Math.floor(i / 2) * 350,
      });
    }
    await sharp({
      create: { width: 700, height: 700, channels: 3, background: "white" },
    })
      .composite(frames)
      .jpeg()
      .toFile("render.jpg");
  } finally {
    server.httpServer.close();
    await b.close();
  }
})();
