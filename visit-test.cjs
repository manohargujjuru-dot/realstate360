const assert = require("node:assert/strict");
const { chromium } = require("playwright");
(async () => {
  const server = await (
    await import("vite")
  ).preview({ preview: { host: "127.0.0.1", port: 4330, strictPort: true } });
  const browser = await chromium.launch(
    process.env.BROWSER_PATH
      ? { executablePath: process.env.BROWSER_PATH }
      : { channel: "msedge" },
  );
  try {
    const url = "http://127.0.0.1:4330/#/tour/horizon";
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(90000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text());
    });
    const tap = async (sel) => p.locator(sel).first().tap();
    const loaded = async () => {
      await p.locator(".av-controls").waitFor();
      assert.equal(
        await p
          .locator(".av-visit")
          .evaluate((el) => el.scrollWidth === el.clientWidth),
        true,
      );
    };
    await p.goto(url);
    await tap(".av-orbit-btn");
    await loaded();
    await tap(".av-play");
    await p.getByText("Pause", { exact: true }).waitFor();
    await tap(".av-play");
    await tap('[aria-label="Reset view"]');
    await p.waitForTimeout(900);
    await p.touchscreen.tap(195, 422);
    await p.waitForURL(url + "/B");
    console.log("Mobile orbit, controls and tower selection passed");
    await p.goto(url + "/B/8/2");
    await p.locator(".av-walk-btn").filter({ hasText: "Walk through this home" }).tap();
    await loaded();
    assert.equal(await p.locator(".av-destinations button").count(), 10);
    assert.equal(await p.getByText("Dressing", { exact: true }).count(), 0);
    assert.equal(await p.getByText("Utility", { exact: true }).count(), 0);
    assert.equal(await p.locator(".av-minimap").count(), 1);
    const visitRoom = async (name) => {
      await p.locator(".av-destinations").getByText(name, { exact: true }).tap();
      await p.locator(".av-minimap-title strong").getByText(name, { exact: true }).waitFor();
      await p.getByText("Guided walk", { exact: true }).waitFor();
    };
    await visitRoom("Master Bathroom");
    await visitRoom("Common Bathroom");
    await visitRoom("Kitchen");
    await visitRoom("Balcony");
    await tap(".av-play");
    await p.getByText("Pause", { exact: true }).waitFor();
    await tap(".av-play");
    await p.getByText("Resume", { exact: true }).waitFor();
    await tap(".av-play");
    await p.locator(".av-destinations").getByText("Third Bedroom").tap();
    assert.equal(
      await p.innerText('.av-destinations button[aria-pressed="true"]'),
      "Third Bedroom",
    );
    await p.keyboard.down("w");
    await p.waitForTimeout(240);
    await p.keyboard.up("w");
    await p.getByText("Guided walk", { exact: true }).waitFor();
    await tap('[aria-label="Close 3D view"]');
    assert.equal(p.url(), url + "/B/8/2");
    assert.equal(await p.locator(".av-visit").count(), 0);
    await p.goto(url + "/B/8/1");
    await p.locator(".av-walk-btn").filter({ hasText: "Walk through this home" }).tap();
    await loaded();
    assert.equal(await p.locator(".av-destinations button").count(), 9);
    await p.locator(".av-destinations").getByText("Master Bathroom", { exact: true }).tap();
    await p.locator(".av-minimap-title strong").getByText("Master Bathroom", { exact: true }).waitFor();
    await p.getByText("Guided walk", { exact: true }).waitFor();
    await p.locator(".av-destinations").getByText("Common Bathroom", { exact: true }).tap();
    await p.locator(".av-minimap-title strong").getByText("Common Bathroom", { exact: true }).waitFor();
    await p.getByText("Guided walk", { exact: true }).waitFor();
    await p.locator('[aria-label="Walk forward"]').tap();
    await tap('[aria-label="Close 3D view"]');
    assert.deepEqual(errors, []);
    console.log(
      "Walkthrough, room controls, pause/resume and return to plan passed",
    );
  } finally {
    await browser.close();
    server.httpServer.close();
  }
})();
