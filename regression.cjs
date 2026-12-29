const { chromium } = require("playwright"),
  sharp = require("sharp");
(async () => {
  const b = await chromium.launch({ ...(process.env.BROWSER_PATH ? {executablePath:process.env.BROWSER_PATH} : {channel:"msedge"}) });
  try {
    const p = await b.newPage({
      ignoreHTTPSErrors: true,
      viewport: { width: 1440, height: 900 },
    });
    const assert = require("node:assert/strict");
    const server = await (
      await import("vite")
    ).preview({ preview: { host: "127.0.0.1", port: 4263, strictPort: true } });
    try {
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (e) => {
        if (e.type() === "error") errors.push(e.text());
      });
      p.on("response", (r) => {
        if (r.status() >= 400) errors.push(r.url());
      });
      p.setDefaultTimeout(45000);
      // No backend runs under the static preview: answer the AI guide's status call.
      await p.route("**/api/public/contact", (r) =>
        r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ demo: true, phone: "9000000001", phone2: "", whatsapp: "9000000001", email: "hello@avara-demo.example", address: "Visakhapatnam, India", hours: "", agents: [] }) }),
      );
      await p.route("**/api/public/chatbot/**", (r) =>
        r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, available: true, knowledgeVersion: 1 }) }),
      );
      const base = "http://127.0.0.1:4263/#/";
      await p.emulateMedia({ reducedMotion: "reduce" });
      await p.goto(base);
      const click = async (selector) => {
        await p.locator(selector).first().click();
        await p.waitForTimeout(150);
      };
      const go = async (path) => {
        await p.goto(base + path);
        await p.waitForTimeout(100);
      };
      for (let width of [
        320, 360, 390, 430, 768, 1024, 1280, 1366, 1440, 1536, 1920,
      ]) {
        await p.setViewportSize({ width, height: width < 768 ? 844 : 900 });
        for (let path of [
          "",
          "projects",
          "projects/plots",
          "gallery",
          "about",
          "legacy",
          "contact",
          "privacy",
          "404",
        ]) {
          await go(path);
          let result = await p.evaluate(() => [
            document.documentElement.scrollWidth,
            document.querySelector("main")?.innerText.slice(0, 15),
          ]);
          if (result[0] > width || !result[1])
            errors.push([width, path, result]);
        }
        console.log("layout", width);
      }
      await go("");
      await p.mouse.move(2, 2);
      await click(".fold:nth-last-child(2) button");
      assert.equal(
        await p
          .locator(".fold:nth-last-child(2) button")
          .getAttribute("aria-expanded"),
        "true",
      );
      await p.hover('nav a[href="#/projects"]');
      await click('aside a[href*="status"]');
      await click(".choices button:last-child");
      // The Concept filter no longer lists The Meadows first; open it directly.
      await go("projects/plots");
      await p.waitForURL("**/projects/plots");
      await click("#overview .textlink");
      assert.equal(await p.inputValue("input[name=Project]"), "The Meadows");
      assert.equal(
        await p.inputValue("input[name=Interest]"),
        "Request Brochure",
      );
      await click("form button.btn");
      assert.equal(await p.locator(".enqDone").count(), 0);
      // The enquiry API is mocked: the test never writes to a real database.
      await p.route("**/api/public/enquiries", (r) =>
        r.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ok: true, reference: "abc12345" }) }),
      );
      await p.fill("input[name=Name]", "Test");
      await p.fill("input[name=Phone]", "9876543210");
      await click("form button.btn");
      await p.locator(".enqDone").waitFor();
      assert.match(await p.innerText(".enqDone"), /Meadows/);
      assert.match(await p.innerText(".enqDone"), /ABC12345/);
      await click('nav a[href="#/gallery"]');
      await click(".tabs button:nth-child(2)");
      assert.ok((await p.locator(".folio-grid button").count()) >= 2);
      await click(".folio-grid button");
      await p.keyboard.press("ArrowRight");
      await p.keyboard.press("Escape");
      assert.equal(await p.locator("dialog[open]").count(), 0);
      await go("");
      await p.evaluate(() => window.scrollTo(0, 1200));
      await click('header a[href="#/about"]');
      await p.goBack();
      await p.waitForTimeout(450);
      console.log("restore", await p.evaluate(() => scrollY));
      await p.goForward();
      await p.waitForURL("**/about");
      await p.setViewportSize({ width: 360, height: 800 });
      await click(".mobile");
      await click('.mobileMenu a[href="#/projects/horizon"]');
      await click("#overview .btn");
      assert.equal(
        await p.inputValue("input[name=Interest]"),
        "Schedule a Visit",
      );
      await p.emulateMedia({ reducedMotion: "no-preference" });
      await p.setViewportSize({ width: 1366, height: 768 });
      await go("");
      await p.waitForTimeout(1700);
      for (let path of [
        "about",
        "legacy",
        "gallery",
        "projects",
        "",
      ]) {
        await click('nav a[href="#/' + path + '"]');
        await p.waitForTimeout(500);
        assert.equal(p.url(), base + path);
      }
      await p.waitForTimeout(1500);
      await p.evaluate(() => scrollTo(0, 460));
      await p.waitForTimeout(800);
      assert.ok(
        await p
          .locator(".hcFront")
          .evaluate((el) => el.getBoundingClientRect().height > 0),
      );
      await p.evaluate(() => scrollTo(0, 0));
      await p.waitForTimeout(700);
      await click(".choices button:last-child");
      await click(".projectPhoto");
      await p.waitForURL("**/projects/*");
      await p.waitForTimeout(600);
      await p.goBack();
      await p.waitForTimeout(750);
      assert.ok((await p.innerText(".display h3")).length > 0);
      await p.setViewportSize({ width: 390, height: 844 });
      await go("gallery");
      await click(".folio-grid button");
      await p.locator(".folio-viewer").evaluate((target) => {
        for (const [type, x] of [
          ["touchstart", 300],
          ["touchend", 50],
        ]) {
          const t = new Touch({
            identifier: 1,
            target,
            clientX: x,
            clientY: 250,
          });
          target.dispatchEvent(
            new TouchEvent(type, {
              bubbles: true,
              touches: [t],
              changedTouches: [t],
            }),
          );
        }
      });
      // The gallery is grouped by category, and the viewer follows that order:
      // the photo after "Sunlight on planted balconies" is the next Architecture one.
      assert.match(
        await p.innerText(".folio-viewer"),
        /The Horizon overlooking the bay/,
      );
      console.log("errors", errors);
      assert.equal(errors.length, 0);
    } finally {
      server.httpServer.close();
    }
  } finally {
    await b.close();
  }
})();
