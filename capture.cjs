const { chromium } = require("playwright"),
  sharp = require("sharp");
(async () => {
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const p = await b.newPage({
      ignoreHTTPSErrors: true,
      viewport: { width: 1440, height: 900 },
    });
    const s = await (
      await import("vite")
    ).preview({ preview: { host: "127.0.0.1", port: 4262, strictPort: true } });
    try {
      const stage = process.argv[2] || "after",
        fs = require("fs");
      fs.mkdirSync(stage, { recursive: true });
      p.on("pageerror", (e) => console.log("ERROR", e.message));
      p.on("console", (e) => {
        if (e.type() === "error") console.log(e.text());
      });
      let base = "http://127.0.0.1:4262/#/";
      let sheets = [];
      for (let width of [1440, 390]) {
        await p.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await p.goto(base);
        for (let path of [
          "",
          "about",
          "projects",
          "projects/horizon",
          "projects/plots",
          "legacy",
          "gallery",
          "contact",
          "privacy",
          "404",
        ]) {
          await p.goto(base + path);
          await p.waitForTimeout(1600);
          await p.evaluate(async () => {
            await document.fonts.ready;
            await Promise.all(
              [...document.images].map((i) => {
                i.loading = "eager";
                return i.decode().catch(() => {});
              }),
            );
          });
          let file =
            stage + "/" + (path.replace("/", "-") || "home") + width + ".jpg";
          let shot = await p.screenshot({
            type: "jpeg",
            quality: 85,
            fullPage: true,
          });
          fs.writeFileSync(file, shot);
          sheets.push(
            await sharp(shot)
              .extract({
                left: 0,
                top: 0,
                width,
                height: width === 390 ? 844 : 900,
              })
              .resize(265, 200, { fit: "contain", background: "#ddd" })
              .png()
              .toBuffer(),
          );
          if (!path)
            await p.screenshot({
              path: stage + "/hero" + width + ".jpg",
              quality: 90,
            });
        }
      }
      await sharp({
        create: { width: 1325, height: 800, channels: 3, background: "white" },
      })
        .composite(
          sheets.map((input, i) => ({
            input,
            left: (i % 5) * 265,
            top: Math.floor(i / 5) * 200,
          })),
        )
        .jpeg()
        .toFile(stage + "/pages.jpg");
    } finally {
      s.httpServer.close();
    }
  } finally {
    await b.close();
  }
})();
