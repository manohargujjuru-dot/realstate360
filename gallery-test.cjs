const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const server = await (
    await import("vite")
  ).preview({ preview: { host: "127.0.0.1", port: 4491, strictPort: true } });
  const b = await chromium.launch(
    process.env.BROWSER_PATH
      ? { executablePath: process.env.BROWSER_PATH }
      : { channel: "msedge" },
  );
  const base = "http://127.0.0.1:4491/#/";
  try {
    for (const width of [390, 768, 1280, 1440]) {
      const mobile = width < 900;
      const p = await b.newPage({
        viewport: { width, height: mobile ? 844 : 850 },
        isMobile: mobile,
        hasTouch: mobile,
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (e) => {
        if (e.type() === "error") errors.push(e.text());
      });
      p.on("response", (r) => {
        if (r.status() >= 400) errors.push(r.url());
      });
      p.setDefaultTimeout(45000);
      const click = (loc) => (mobile ? loc.tap() : loc.click());
      const shot = async (name) => {
        if (process.env.REVIEW)
          await p.screenshot({
            path: process.env.REVIEW + "/" + name + width + ".jpg",
          });
      };
      await p.goto(base + "gallery");
      await p.waitForSelector(".folio-intro");
      await p.waitForTimeout(1450);
      await shot("cover");
      await click(p.locator(".folio-cover"));
      await p.waitForSelector(".folio-viewer[open]");
      await p.keyboard.press("Escape");
      if (!mobile) {
        await p
          .locator(".folio-story")
          .evaluate((el) => scrollTo(0, el.offsetTop + el.offsetHeight * 0.29));
        await p.waitForTimeout(550);
        assert(
          (
            await p
              .locator(".folio-steps button[aria-pressed=true]")
              .innerText()
          ).includes("Exterior"),
        );
      }
      await click(p.locator(".folio-steps button").nth(5));
      await click(p.locator(".folio-drawing button"));
      await p.waitForSelector(".folio-viewer[open]");
      await p.keyboard.press("Escape");
      await p.locator(".folio img").evaluateAll((images) =>
        Promise.all(
          images.map((i) => {
            i.loading = "eager";
            return i.decode();
          }),
        ),
      );
      for (const [category, ids] of Object.entries({
        Gardens: ["walk", "garden"],
        Interiors: ["room", "terrace"],
        Architecture: ["facade", "sky"],
        All: ["facade", "sky", "walk", "garden", "room", "terrace"],
      })) {
        await click(p.getByRole("button", { name: category, exact: true }));
        await p.waitForTimeout(570);
        assert.deepEqual(
          await p
            .locator(".folio-grid .folio-image")
            .evaluateAll((nodes) => nodes.map((n) => n.dataset.image)),
          ids,
        );
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
      // Verify native card overlap and the visible card on desktop.
      if (!mobile) {
        const sheets = p.locator(".folio-sheet");
        const overlap = await sheets.evaluateAll(nodes => {
          const first = nodes[0], second = nodes[1];
          const top = parseFloat(getComputedStyle(first).top);
          const y = scrollY + second.getBoundingClientRect().top - top - 45;
          scrollTo(0,y);
          const a = first.getBoundingClientRect(), b = second.getBoundingClientRect();
          return {a:a.top,b:b.top,target:top,hit:document.elementFromPoint(b.x+15,b.top+15)?.closest(".folio-sheet")?.className};
        });
        assert.ok(Math.abs(overlap.a-overlap.target)<3 && overlap.b>overlap.a && overlap.hit.includes("sheet-gardens"),JSON.stringify(overlap));
        await shot("stack");
      }
      await p.locator(".folio-head").scrollIntoViewIfNeeded();
      await click(p.locator(".folio-grid button").first());
      const title = p.locator(".folio-viewer h3");
      await p.keyboard.press("ArrowRight");
      assert.match(await title.innerText(), /overlooking/);
      await p.keyboard.press("ArrowLeft");
      assert.match(await title.innerText(), /Sunlight/);
      if (mobile) {
        const c = await p.context().newCDPSession(p);
        for (const [type, x] of [
          ["touchStart", 280],
          ["touchMove", 120],
          ["touchEnd", 0],
        ])
          await c.send("Input.dispatchTouchEvent", {
            type,
            touchPoints: x ? [{ x, y: 312 }] : [],
          });
        assert.match(await title.innerText(), /overlooking/);
      }
      await p.waitForTimeout(510);
      await shot("viewer");
      await click(p.locator('[aria-label="Close gallery"]'));
      await p.waitForSelector(".folio-viewer", { state: "detached" });
      assert.equal(
        await p.locator(".folio-project a").getAttribute("href"),
        "#/projects/horizon",
      );
      assert.equal(
        await p.locator(".folio-close a").getAttribute("href"),
        "#/contact",
      );
      if (width === 390 || width === 1440) {
        for (const path of ["", "properties"]) {
          await p.goto(base + path);
          const tours = p
            .locator(".homeCard .cardTour")
            .filter({ hasText: "Virtual tour" });
          await tours.first().waitFor();
          assert.equal(await tours.count(), 2);
          for (let i = 0; i < 2; i++) {
            await click(tours.nth(i));
            await p.waitForURL(base + "tour/horizon");
            await p.waitForSelector(".av-photo polygon");
            assert.equal(await p.locator(".av-photo polygon").count(), 3);
            await p.goBack();
            await p.waitForURL(base + path);
          }
          await click(
            p
              .locator(".homeCard .cardTour")
              .filter({ hasText: "Photo tour" })
              .first(),
          );
          await p.waitForURL(base + "tour/horizon/photos");
        }
      }
      assert.deepEqual(errors, []);
      console.log(width, "passed");
      await p.close();
    }
  } finally {
    await b.close();
    server.httpServer.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
