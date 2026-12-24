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
    ).createServer({
      server: { port: 4266, host: "127.0.0.1", strictPort: true },
      plugins: [
        {
          name: "local-test-fixture",
          enforce: "pre",
          transform(code, id) {
            if (!id.endsWith("/main.tsx")) return;
            return code.replace(
              "function Plans(",
              `
supplements.horizon={plans:{"Floor plan":"./room.webp","Master plan":"./garden.webp"}}
projects[0].brochure="./sky.webp"
Object.assign(contact,{phone:"+10000000000",email:"preview@example.invalid",whatsapp:"10000000000",map:"https://example.invalid/map"})
function Plans(`,
            );
          },
        },
      ],
    });
    try {
      await server.listen();
      p.setDefaultTimeout(12000);
      p.on("pageerror", console.log);
      await p.goto("http://127.0.0.1:4266/#/projects/horizon");
      await p.getByText("Master plan", { exact: true }).click();
      assert.equal(
        await p.locator("#plans img").getAttribute("src"),
        "./garden.webp",
      );
      const download = p.waitForEvent("download");
      await p.getByText("Download Brochure").click();
      assert.equal((await download).suggestedFilename(), "sky.webp");
      await p.locator("#overview .btn").click();
      await p.locator("main form").waitFor();
      for (let prefix of [
        "tel:",
        "mailto:",
        "https://wa.me/",
        "https://example.invalid/map",
      ])
        assert.equal(
          await p.locator('main a[href^="' + prefix + '"]').count(),
          1,
        );
      await p.fill("input[name=Name]", "Test");
      await p.fill("input[name=Phone]", "1234567890");
      let captured = "";
      await p.route("https://wa.me/**", async (route) => {
        captured = decodeURIComponent(route.request().url());
        await route.abort();
      });
      await p.locator("form button").click();
      await p.waitForTimeout(500);
      assert.match(captured, /Schedule a Visit/);
      console.log("Local fixture checks passed");
    } finally {
      await server.close();
    }
  } finally {
    await b.close();
  }
})();
