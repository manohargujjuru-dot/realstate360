const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const server = await (
    await import("vite")
  ).preview({ preview: { host: "127.0.0.1", port: 4368, strictPort: true } });
  const browser = await chromium.launch(
    process.env.BROWSER_PATH
      ? { executablePath: process.env.BROWSER_PATH }
      : { channel: "msedge" },
  );
  try {
    const p = await browser.newPage({ viewport: { width: 960, height: 680 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(60000);
    const url = "http://127.0.0.1:4368/#/tour/horizon/C";
    await p.goto(url);
    await p.locator(".av-facade").waitFor();
    assert.equal(await p.locator(".av-photo,.av-switch").count(), 0);
    await p.locator(".av-orbit-btn").click();
    await p.locator(".av-visit .av-controls").waitFor();
    assert.match(await p.innerText(".av-visit-head"), /Tower C/);
    await p.locator('[aria-label="Close 3D view"]').click();
    await p.locator('[aria-label="Floor 12"]').click();
    await p.waitForURL(url + "/12");
    await p.locator(".av-model canvas").waitFor();
    await p.locator(".av-options button").last().click();
    await p.waitForURL(url + "/12/4");
    await p.locator(".av-walk-btn").click();
    const dial = p.locator(".av-visit .av-bearing>div");
    await p.getByText("Pause", { exact: true }).waitFor();
    assert.ok(
      Math.abs(
        parseFloat(
          await dial.evaluate((d) => d.style.getPropertyValue("--yaw")),
        ) - Math.PI,
      ) < 1.6,
    );
    await p.evaluate(
      () =>
        new Promise((resolve) => {
          const observer = new MutationObserver(() => {
            const skip = [
              ...document.querySelectorAll(".av-controls button"),
            ].find((b) => b.textContent.includes("Skip entry"));
            if (skip) {
              observer.disconnect();
              skip.click();
              resolve(true);
            }
          });
          observer.observe(document.querySelector(".av-visit"), {
            subtree: true,
            childList: true,
            characterData: true,
          });
          document.querySelector('[aria-label="Replay entrance"]').click();
        }),
    );
    await p.getByText("Guided walk", { exact: true }).waitFor();
    await p.keyboard.down("ArrowRight");
    await p.waitForFunction(
      () =>
        parseFloat(
          document
            .querySelector(".av-visit .av-bearing>div")
            .style.getPropertyValue("--yaw"),
        ) < 3.1,
    );
    await p.keyboard.up("ArrowRight");
    await p.keyboard.press("Escape");
    await p.locator(".av-visit").waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
    console.log(
      "Single-tower orbit, floor and apartment approach, north-facing entrance, replay, skip, compass and return passed",
    );
  } finally {
    await browser.close();
    server.httpServer.close();
  }
})();
