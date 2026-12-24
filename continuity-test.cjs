const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const srv = process.env.PREVIEW
    ? null
    : await (
        await import("vite")
      ).preview({
        preview: { host: "127.0.0.1", port: 4380, strictPort: true },
      });
  const b = await chromium.launch(
    process.env.BROWSER_PATH
      ? { executablePath: process.env.BROWSER_PATH }
      : { channel: "msedge" },
  );
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 740 } });
    p.setDefaultTimeout(90000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const url =
      (process.env.PREVIEW || "http://127.0.0.1:4380/") + "#/tour/horizon/A";
    await p.goto(url);
    await p.waitForSelector(".av-facade");
    await p.evaluate(() => {
      window.records = [];
      const run = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        if (this.matches(".av-incoming")) {
          window.records.push({
            duration: options.duration,
            canvas: this.querySelector("canvas"),
          });
        }
        return run.call(this, frames, options);
      };
    });
    await p.waitForTimeout(800);
    for (const [selector, suffix] of [
      ['[aria-label="Floor 8"]', "/8"],
      [".av-options button", "/8/1"],
    ]) {
      await p.locator(selector).first().click();
      await p.waitForURL(url + suffix);
      await p.locator(".av-present canvas").waitFor();
      const result = await p.evaluate(() => {
        const active = window.records.at(-1);
        return [
          active.duration,
          active.canvas === document.querySelector(".av-present canvas"),
          document.querySelectorAll(".av-layer").length,
        ];
      });
      console.log(suffix, result);
      assert.ok(result[0] > 700 && result[1] && result[2] === 1);
    }
    assert.match(await p.innerText(".av-panel h1"), /801/);
    await p.locator(".av-walk-btn").click();
    await p.getByText("Pause", { exact: true }).waitFor();
    await p.locator(".av-destinations button[aria-pressed=true]").waitFor();
    console.log(
      "Guided destination",
      await p.innerText(".av-destinations button[aria-pressed=true]"),
    );
    await p.locator(".av-play").click();
    await p.getByText("Resume", { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log("A-801 continuity test passed");
  } finally {
    await b.close();
    srv?.httpServer.close();
  }
})();
