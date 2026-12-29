const { chromium } = require("playwright"),
  sharp = require("sharp");
(async () => {
  const b = await chromium.launch({
    ...(process.env.BROWSER_PATH
      ? { executablePath: process.env.BROWSER_PATH }
      : { channel: "msedge" }),
  });
  try {
    const p = await b.newPage({
      ignoreHTTPSErrors: true,
      viewport: { width: 1440, height: 900 },
    });
    const assert = require("node:assert/strict"),
      s = await (
        await import("vite")
      ).preview({
        preview: { host: "127.0.0.1", port: 4288, strictPort: true },
      });
    try {
      p.setDefaultTimeout(5500);
      // No backend runs under the static preview: answer the AI guide's status call.
      await p.route("**/api/public/contact", (r) =>
        r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ demo: true, phone: "9000000001", phone2: "", whatsapp: "9000000001", email: "hello@avara-demo.example", address: "Visakhapatnam, India", hours: "", agents: [] }) }),
      );
      await p.route("**/api/public/chatbot/**", (r) =>
        r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, available: true, knowledgeVersion: 1 }) }),
      );
      let issues = [];
      p.on("pageerror", (e) => issues.push(e.message));
      p.on("console", (e) => {
        if (e.type() === "error") issues.push(e.text());
      });
      const base = "http://127.0.0.1:4288/#/";
      const pick = async (scope, name, value) => {
        await p
          .locator(scope + " .dd:has(input[name=" + name + "]) .ddButton")
          .click();
        await p
          .locator(".ddPanel [role=option]")
          .getByText(value, { exact: true })
          .click();
      };
      const click = async (sel) => {
        await p.locator(sel).first().click();
        await p.waitForTimeout(500);
      };
      const check = async (count) =>
        assert.equal(await p.locator(".catalog .homeCard").count(), count);
      await p.goto(base + "properties");
      await p.locator(".catalog .homeCard").first().waitFor();
      await check(3);
      const cards = p.locator(".catalog .homeCard");
      assert.deepEqual(
        await cards
          .locator(".cardTour")
          .evaluateAll((links) =>
            links.map((link) => link.getAttribute("href")),
          ),
        [
          "#/tour/horizon",
          "#/tour/horizon/photos",
          "#/tour/plots",
          "#/tour/sunset-community",
          "#/tour/indohouse",
        ],
      );
      for (const [index, type] of [
        "High-rise apartment",
        "Residential plots",
        "Independent villas",
      ].entries()) {
        assert.ok((await cards.nth(index).textContent()).includes(type));
      }
      await p
        .locator("input[type=search]")
        .pressSequentially("terrace", { delay: 75 });
      await p.waitForTimeout(400);
      console.log(p.url(), await p.inputValue("input[type=search]"));
      await check(1);
      await click(".chips button:last-child");
      await check(3);
      await pick(".desktopFilters", "type", "Residential plots");
      await p.waitForTimeout(580);
      await check(1);
      await click(".chips button:last-child");
      for (const [key, v] of [
        ["location", "Visakhapatnam"],
        ["status", "Upcoming"],
        ["project", "IndoHouse"],
      ]) {
        await pick(".desktopFilters", key, v);
        await p.waitForTimeout(530);
      }
      await check(1);
      await p.locator(".tools .sortDd .ddButton").click();
      await p.locator(".ddPanel [role=option]", { hasText: "Name A" }).click();
      await p.waitForTimeout(600);
      assert.match(
        await p.locator(".homeCard h3").first().innerText(),
        /Sunset/,
      );
      await click('[aria-label="List view"]');
      const list = p.url();
      await click(".cardImage");
      await click(".allPhotos");
      await p.keyboard.press("ArrowRight");
      await click('[aria-label="Toggle zoom"]');
      assert.equal(await p.locator(".zoom").count(), 1);
      await p.keyboard.press("Escape");
      await p.goBack();
      await p.waitForTimeout(700);
      assert.equal(p.url(), list);
      await check(1);
      await click('[aria-label="Grid view"]');
      await click(".cardLinks a:last-child");
      assert.equal(await p.inputValue("[name=Property]"), "The Sunset Home");
      await p.fill("[name=Name]", "Test");
      await p.fill("[name=Phone]", "9876543210");
      // The enquiry API is mocked: the test never writes to a real database.
      let sentBody = "";
      await p.route("**/api/public/enquiries", (r) => {
        sentBody = r.request().postData() || "";
        return r.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ok: true, reference: "abc12345" }) });
      });
      await click("form button.btn");
      await p.locator(".enqDone").waitFor();
      assert.match(await p.innerText(".enqDone"), /The Sunset Home/);
      assert.match(sentBody, /Property: The Sunset Home\\nProject: IndoHouse/);
      await p.setViewportSize({ width: 360, height: 800 });
      await click(".mobile");
      await click('.mobileMenu a[href="#/properties"]');
      await click(".filterToggle");
      await pick(".filterSheet", "project", "The Meadows");
      await click(".filterSheet .btn");
      await check(1);
      await click(".cardImage");
      await p.locator(".album").evaluate((target) => {
        for (const [type, x] of [
          ["touchstart", 290],
          ["touchend", 30],
        ]) {
          const t = new Touch({
            identifier: 1,
            target,
            clientX: x,
            clientY: 160,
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
      await p.waitForTimeout(200);
      assert.match(await p.innerText(".pagination"), /2 \/ 3/);
      await click(".unitActions .btn");
      assert.equal(await p.inputValue("[name=Interest]"), "Schedule a Visit");
      assert.equal(await p.inputValue("[name=Property]"), "The Meadows");
      await p.goto(base + "projects/plots");
      await p.locator('a.tourLaunch[href="#/tour/plots"]').first().click();
      await p.locator('[data-block="A"]').waitFor();
      assert.equal(await p.locator("[data-block]").count(), 4);
      await p.getByRole("button", { name: "2D plan", exact: true }).click();
      await p.locator('[data-block="A"]').click();
      await p.locator('[data-plot="A101"]').waitFor();
      assert.equal(await p.locator("[data-plot]").count(), 8);
      await p.locator('[data-plot="A101"]').click();
      await p.locator(".landLink").click();
      await p.locator(".unit h1").waitFor();
      assert.equal(await p.innerText(".unit h1"), "Plot A101");
      assert.equal(await p.locator(".detailTours a").count(), 1);
      await p.locator(".detailTours a").click();
      await p.waitForURL(base + "tour/plots/A/101");
      await p.locator('a.av-primary[href*="contact?property=plot-a-01"]').click();
      assert.equal(await p.inputValue("[name=Property]"), "Plot A101");
      assert.equal(await p.inputValue("[name=Project]"), "The Meadows");
      for (const [route, slug, photos] of [
        [
          "horizon/photos",
          "terrace-home",
          ["sky", "tower", "facade", "terrace"],
        ],
        [
          "indohouse",
          "sunset-home",
          [
            "sunset-arrival-gate",
            "sunset-arrival-open",
            "sunset-arrival-road",
            ...Array.from(
              { length: 10 },
              (_, i) => "sunset-villa-" + String(i + 1).padStart(2, "0"),
            ),
          ],
        ],
      ]) {
        await p.goto(base + "tour/" + route);
        await p
          .locator('.av-caption a[href*="property=' + slug + '"]')
          .waitFor();
        for (const photo of photos) {
          const image = p.locator('.av-photos img[src="./' + photo + '.webp"]');
          await image.evaluate((img) => img.decode());
          await p.locator('[aria-label="Next scene"]').click();
        }
      }
      await p.emulateMedia({ reducedMotion: "reduce" });
      await p.goto(base + "properties/sunset-home");
      await p.locator('.detailTours a[href="#/tour/sunset-community"]').click();
      await p.locator(".arrival-frame.active").evaluate((img) => img.decode());
      await p.locator(".arrival-primary").first().click();
      await p.locator(".arrival-step-1 .arrival-primary").first().click();
      await p.locator(".arrival-step-2").waitFor();
      await p
        .getByRole("button", { name: "View master plan", exact: true })
        .click();
      await p.locator(".community-plot").first().waitFor();
      assert.equal(await p.locator(".community-plot").count(), 10);
      await p.locator(".community-select select").selectOption("2");
      await p.locator(".house-entrance-photo").evaluate((img) => img.decode());
      await p.getByRole("button", { name: "Go to House" }).click();
      await p.getByRole("button", { name: "First floor", exact: true }).click();
      await p.setViewportSize({ width: 1440, height: 900 });
      await p.locator(".community-panel .av-walk-btn").first().click();
      await p.locator(".av-visit[open]").waitFor({ timeout: 15000 });
      await p.waitForTimeout(900);
      await p.locator('[aria-label="Close 3D view"]').click();
      await p.locator(".community-panel a.av-primary").click();
      assert.equal(await p.inputValue("[name=Property]"), "The Sunset Home");
      assert.equal(await p.inputValue("[name=Project]"), "IndoHouse");
      assert.match(await p.inputValue('[name="Tour selection"]'), /House 02/);
      for (const unit of [1, 2]) {
        await p.goto(base + "tour/horizon/B/8/" + unit);
        await p
          .locator('a.av-primary[href*="property=terrace-home"]')
          .waitFor({ state: "attached" });
      }
      console.log("Property tests passed", issues);
      assert.equal(issues.length, 0);
    } finally {
      s.httpServer.close();
    }
  } finally {
    await b.close();
  }
})();
