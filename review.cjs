const { chromium } = require("playwright"),
  sharp = require("sharp");
(async () => {
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const p = await b.newPage({
      ignoreHTTPSErrors: true,
      viewport: { width: 1440, height: 900 },
    });
    const server = await (
      await import("vite")
    ).preview({ preview: { host: "127.0.0.1", port: 4199 } });
    try {
      p.on("pageerror", console.error);
      p.on("console", (m) => {
        if (m.type() === "error") console.log(m.text());
      });
      for (let width of [1920, 1536, 1440, 1366, 1024, 768, 430, 390, 360]) {
        let height = width > 1000 ? 900 : 844;
        await p.setViewportSize({ width, height });
        await p.goto("http://127.0.0.1:4199");
        await p.waitForTimeout(1100);
        let shots = [];
        for (let el of await p.locator("main section").all()) {
          await el.evaluate((e) => e.scrollIntoView());
          await p.waitForTimeout(1050);
          shots.push(
            await sharp(await el.screenshot())
              .resize(210, 320, { fit: "contain", background: "#888" })
              .png()
              .toBuffer(),
          );
        }
        console.log(
          width,
          await p.evaluate(() => [
            document.documentElement.scrollWidth,
            Array.from(document.images).filter((i) => !i.naturalWidth).length,
          ]),
        );
        await sharp({
          create: {
            width: 210 * shots.length,
            height: 320,
            channels: 3,
            background: "white",
          },
        })
          .composite(
            shots.map((input, i) => ({ input, left: i * 210, top: 0 })),
          )
          .jpeg()
          .toFile(width + ".jpg");
      }
    } finally {
      server.httpServer.close();
    }
  } finally {
    await b.close();
  }
})();
