const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  sharp = require("sharp");
(async () => {
  const b = await chromium.launch({
    ...(process.env.BROWSER_PATH ? {executablePath:process.env.BROWSER_PATH} : {channel:"msedge"}),
    args: ["--enable-unsafe-swiftshader"],
  });
  const s = await (
    await import("vite")
  ).preview({ preview: { host: "127.0.0.1", port: 4273, strictPort: true } });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    const issues = [];
    p.on("pageerror", (e) => issues.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") issues.push(e.text());
    });
    p.on("response", (r) => {
      if (r.status() >= 400) issues.push(r.url());
    });
    await p.goto("http://127.0.0.1:4273/");
    await p.waitForTimeout(2200);
    assert.equal(await p.locator("canvas").count(), 0);
    await p.screenshot({ path: "motion-desktop.jpg", quality: 90 });
    const rect = await p.locator(".study").boundingBox();
    for (let t of [0, 0.36, 0.6, 1, 0.36, 0]) {
      await p.evaluate(
        (y) => scrollTo(0, y),
        rect.y - 900 * 0.82 + t * (rect.height + 90),
      );
      await p.locator(".rendered canvas").waitFor({ timeout: 15000 });
      await p.waitForTimeout(900);
      let label = await p.innerText(".phase");
      console.log(label);
      assert.match(
        label,
        t === 0
          ? /Outline/
          : t === 0.36
            ? /Structure/
            : t === 0.6
              ? /Materials/
              : /Finished/,
      );
      if (t === 0.6)
        await sharp(await p.screenshot())
          .resize(900)
          .toFile("study-review.jpg");
    }
    await p
      .locator("canvas")
      .evaluate((c) =>
        c.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext(),
      );
    await p.waitForTimeout(500);
    assert.equal(await p.locator(".rendered").count(), 0);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate(() => scrollTo(0, 0));
    await p.waitForTimeout(900);
    await p.screenshot({ path: "motion-mobile.jpg", quality: 90 });
    await p.locator(".study").scrollIntoViewIfNeeded();
    await p.waitForTimeout(700);
    assert.equal(await p.locator("canvas").count(), 0);
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.waitForTimeout(600);
    assert.match(await p.innerText(".phase"), /Finished/);
    console.log("Issues", issues);
    assert.equal(issues.length, 0);
  } finally {
    s.httpServer.close();
    await b.close();
  }
})();
