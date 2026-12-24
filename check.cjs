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
    ).preview({ preview: { host: "127.0.0.1", port: 4210 } });
    try {
      p.on("pageerror", console.error);
      p.on("response", (r) => {
        if (r.status() >= 400) console.log(r.url());
      });
      p.setDefaultTimeout(5000);
      for (let width of [1440, 390]) {
        await p.setViewportSize({ width, height: 844 });
        await p.goto("http://127.0.0.1:4210");
        await p.waitForTimeout(1700);
        console.log(
          await p.evaluate(() => [
            scrollY,
            getComputedStyle(document.querySelector("h1")).opacity,
            document.querySelector("h1").getBoundingClientRect(),
          ]),
        );
        await sharp(await p.screenshot())
          .resize(Math.min(width, 900))
          .jpeg()
          .toFile("hero" + width + ".jpg");
        if (width === 1440) {
          await p.evaluate(() => scrollTo(0, 950));
          await p.waitForTimeout(900);
          console.log(
            "Interior opacity",
            await p
              .locator(".inside")
              .evaluate((e) => getComputedStyle(e).opacity),
          );
          await p.evaluate(() => scrollTo(0, 0));
          await p.waitForTimeout(800);
        }
        let click = (s) => p.locator(s).first().click();
        await click(".menu");
        await p.keyboard.press("Escape");
        await click(".menu");
        await click("nav button");
        await click("aside a:last-child");
        await click(".portfolio .btn");
        await click(".portfolio .btn");
        await p.fill("input[name=Name]", "Test");
        await p.fill("input[name=Phone]", "1234567890");
        await click("form button");
        console.log(await p.innerText("pre"));
        await click(".menu");
        await click('nav a[href="#/gallery"]');
        await click(".photos button");
        await p.keyboard.press("ArrowRight");
        await p.keyboard.press("Escape");
        for (let href of [
          "about",
          "legacy",
          "contact",
          "privacy",
          "unknown",
          "projects/plots",
          "",
        ]) {
          await p.evaluate((h) => (location.hash = "/" + h), href);
          await p.waitForTimeout(300);
          console.log(href, (await p.innerText("main")).slice(0, 30));
        }
      }
    } finally {
      server.httpServer.close();
    }
  } finally {
    await b.close();
  }
})();
