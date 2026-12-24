const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const server = await (
    await import("vite")
  ).preview({ preview: { host: "127.0.0.1", port: 4308, strictPort: true } });
  const browser = await chromium.launch(
    process.env.BROWSER_PATH
      ? { executablePath: process.env.BROWSER_PATH }
      : { channel: "msedge" },
  );
  try {
    const url = "http://127.0.0.1:4308/#/",
      p = await browser.newPage({ viewport: { width: 1366, height: 820 } });
    p.setDefaultTimeout(60000);
    const issues = [];
    p.on("pageerror", (e) => issues.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") issues.push(m.text());
    });
    const click = async (s) => p.locator(s).first().click();
    const path = async (path) => p.waitForURL(url + path);
    await p.goto(url + "properties?q=terrace&view=list");
    await click(".allTour");
    await path("tour/horizon");
    await p
      .locator(".av-photo polygon")
      .nth(1)
      .hover({ position: { x: 80, y: 110 } });
    assert.equal(await p.locator(".av-photo polygon.lit").count(), 1);
    await click(".av-photo polygon:nth-of-type(2)");
    await path("tour/horizon/B");
    await p.locator("select[aria-label=Tower]").selectOption("A");
    await path("tour/horizon/A");
    await p.locator("select[aria-label=Tower]").selectOption("C");
    await path("tour/horizon/C");
    await p.locator("select[aria-label=Tower]").selectOption("B");
    await path("tour/horizon/B");
    await p.locator(".av-facade .av-band").nth(5).hover();
    assert.match(await p.textContent(".av-facade"), /Floor 8/);
    await p.locator(".av-facade .av-band").nth(5).click();
    await path("tour/horizon/B/8");
    await p.locator(".av-model canvas").waitFor();
    await p.waitForTimeout(650);
    const r = await p.locator("canvas").boundingBox();
    await p.mouse.move(r.x + 0.65 * r.width, r.y + 0.38 * r.height);
    await p.locator(".av-tooltip").waitFor();
    assert.match(await p.innerText(".av-tooltip"), /802/);
    await p.mouse.click(r.x + 0.65 * r.width, r.y + 0.38 * r.height);
    await path("tour/horizon/B/8/2");
    await click('[aria-label="Zoom in"]');
    await click('[aria-label="Reset camera"]');
    await click(".av-modelbar button");
    await p.locator(".av-drawing").waitFor();
    await p
      .locator(".av-drawing")
      .getByText("Balcony", { exact: true })
      .click();
    await p.locator("dialog img").waitFor();
    await p.keyboard.press("Escape");
    await click(".av-actions button:last-child");
    await click('[aria-label="Next home"]');
    await path("tour/horizon/B/8/3");
    await click(".av-actions button:last-child");
    await click(".av-compare");
    assert.equal(await p.locator(".av-comparisons>div").count(), 2);
    await click(".av-comparisons button");
    await path("tour/horizon/B/8/2");
    await click('[aria-label="Close tour"]');
    await path("properties?q=terrace&view=list");
    assert.equal(await p.inputValue("input[type=search]"), "terrace");
    await click(".cardTour");
    await path("tour/horizon");
    await click(".av-photo polygon:nth-of-type(2)");
    await path("tour/horizon/B");
    await click('.av-levels button[aria-label="Floor 8"]');
    await path("tour/horizon/B/8");
    await click(".av-options button");
    await path("tour/horizon/B/8/1");
    await click(".av-primary");
    assert.match(await p.inputValue('[name="Tour selection"]'), /B–801/);
    await p.fill("[name=Name]", "Tour Test");
    await p.fill("[name=Phone]", "1234567890");
    await click("form button");
    assert.match(await p.innerText("pre"), /B–801/);
    console.log(
      "Desktop tour, ray casting, comparison, 2D, balcony, filters, enquiry passed",
    );
    await p.goto(url + "tour/indohouse");
    await click('[aria-label="Next scene"]');
    assert.match(await p.innerText("h1"), /terrace/i);
    await click('[aria-label="Play tour"]');
    await click('[aria-label="Pause tour"]');
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.addInitScript(() => {
      const old = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (t, ...a) {
        return t === "webgl2" ? null : old.call(this, t, ...a);
      };
    });
    await p.reload();
    for (const width of [320, 360, 390, 430, 768, 820, 960, 1024, 1440, 1920]) {
      await p.setViewportSize({ width, height: width <= 430 ? 780 : 900 });
      for (const route of [
        "tour/horizon",
        "tour/horizon/C",
        "tour/horizon/C/13",
        "tour/horizon/C/13/4",
        "tour/indohouse",
      ]) {
        await p.goto(url + route);
        await p.waitForTimeout(85);
        assert.ok(
          await p
            .locator(".av-tour")
            .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
          width + " " + route,
        );
        if (route.endsWith("/C")) {
          const visible = await p.locator(".av-visual").evaluate((el) => {
            const r = el.getBoundingClientRect();
            return [...el.querySelectorAll(".av-band")].filter((t) => {
              const b = t.getBoundingClientRect();
              return (
                b.left >= r.left &&
                b.right <= r.right &&
                b.top >= r.top &&
                b.bottom <= r.bottom
              );
            }).length;
          });
          assert.equal(visible, 13, "Tower framing at " + width);
        }
        if (route.endsWith("/4")) await p.locator("svg.av-drawing").waitFor();
      }
    }
    console.log("Responsive and fallback layouts passed");
    assert.deepEqual(issues, []);
    const mobile = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: "reduce",
    });
    mobile.setDefaultTimeout(60000);
    await mobile.goto(url);
    await mobile.locator(".heroTour").tap();
    await mobile.locator(".av-photo polygon").first().tap();
    await mobile.locator(".av-levels button").last().tap();
    await mobile.locator(".av-options button").last().tap();
    await mobile.waitForURL(url + "tour/horizon/A/1/4");
    await mobile.locator(".av-actions button").first().tap();
    await mobile.locator("dialog img").waitFor();
    await mobile.locator("dialog button").tap();
    await mobile.locator('[aria-label="Close tour"]').tap();
    await mobile.locator(".hero").waitFor();
    console.log("Mobile touch passed");
  } finally {
    await browser.close();
    server.httpServer.close();
  }
})();
