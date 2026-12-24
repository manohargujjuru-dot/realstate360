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
    ).preview({ preview: { host: "127.0.0.1", port: 4284, strictPort: true } });
    try {
      const fs = require("fs"),
        dir = process.argv[2],
        baseline = dir === "density-before",
        all = {},
        errors = [];
      fs.mkdirSync(dir, { recursive: true });
      p.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      p.on("pageerror", (e) => errors.push(e.message));
      await p.emulateMedia({ reducedMotion: "reduce" });
      const base = "http://127.0.0.1:4284/#/";
      await p.goto(base);
      for (const width of [
        1440, 390, 360, 430, 768, 1024, 1280, 1366, 1536, 1920,
      ]) {
        await p.setViewportSize({ width, height: width < 600 ? 844 : 900 });
        let shots = [];
        all[width] = {};
        for (const path of [
          "",
          "about",
          "projects",
          "projects/horizon",
          "projects/plots",
          "gallery",
          "legacy",
          "contact",
          "privacy",
          "404",
          ...(baseline
            ? []
            : [
                "properties",
                "properties/terrace-home",
                "properties/meadows",
                "properties/sunset-home",
              ]),
        ]) {
          await p.goto(base + path);
          await p.waitForTimeout(120);
          let [h, w, bad] = await p.evaluate(async () => {
            await document.fonts.ready;
            await Promise.all(
              [...document.images].map((i) => {
                i.loading = "eager";
                return i.decode().catch(() => {});
              }),
            );
            return [
              document.documentElement.scrollHeight,
              document.documentElement.scrollWidth,
              Array.from(document.images)
                .filter((i) => !i.naturalWidth)
                .map((i) => i.src),
            ];
          });
          all[width][path || "home"] = h;
          if (w > width || bad.length) errors.push([width, path, w, bad]);
          if ([1440, 390].includes(width)) {
            const shot = await p.screenshot({
              type: "jpeg",
              fullPage: true,
              quality: 80,
            });
            fs.writeFileSync(
              dir + "/" + (path.replace("/", "-") || "home") + width + ".jpg",
              shot,
            );
            shots.push({
              input: await sharp(shot)
                .resize(220, 360, { fit: "contain", background: "#ddd" })
                .png()
                .toBuffer(),
              left: (shots.length % 5) * 220,
              top: Math.floor(shots.length / 5) * 360,
            });
          }
        }
        if (shots.length)
          await sharp({
            create: {
              width: 1100,
              height: 360 * Math.ceil(shots.length / 5),
              channels: 3,
              background: "white",
            },
          })
            .composite(shots)
            .jpeg()
            .toFile(dir + "/sheet" + width + ".jpg");
        fs.writeFileSync(dir + "/heights.json", JSON.stringify(all, null, 2));
      }
      console.log("issues", errors);
      if (errors.length) process.exitCode = 1;
    } finally {
      server.httpServer.close();
    }
  } finally {
    await b.close();
  }
})();
