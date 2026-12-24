const { chromium } = require("playwright"),
  sharp = require("sharp");
(async () => {
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const p = await b.newPage({
      ignoreHTTPSErrors: true,
      viewport: { width: 1440, height: 900 },
    });
    let url = "https://mvvbuilders.com/";
    await p.goto(url, { waitUntil: "domcontentloaded", timeout: 40000 });
    await p.waitForTimeout(3500);
    let shots = [];
    async function snap() {
      shots.push(
        await sharp(await p.screenshot({ timeout: 6000 }))
          .resize(320, 200)
          .png()
          .toBuffer(),
      );
    }
    await snap();
    await p
      .getByText("Menu", { exact: true })
      .first()
      .click({ timeout: 2000 })
      .catch(() => {});
    await p.waitForTimeout(800);
    await snap();
    await p.keyboard.press("Escape");
    let links = await p
      .locator("a")
      .evaluateAll((ls) => [...new Set(ls.map((a) => a.href))]);
    console.log(links.slice(0, 22));
    for (let i = 1; i <= 16; i++) {
      await p.evaluate(
        (i) =>
          scrollTo(0, ((document.body.scrollHeight - innerHeight) * i) / 16),
        i,
      );
      await p.waitForTimeout(450);
      await snap();
    }
    for (let l of links
      .filter((l) => /about|all-project|gallery|contact|grand/i.test(l))
      .slice(0, 6)) {
      await p
        .goto(l, { waitUntil: "domcontentloaded", timeout: 15000 })
        .catch(() => {});
      await p.waitForTimeout(1500);
      await snap();
    }
    await sharp({
      create: {
        width: 1280,
        height: 200 * Math.ceil(shots.length / 4),
        channels: 3,
        background: "white",
      },
    })
      .composite(
        shots.map((input, i) => ({
          input,
          left: (i % 4) * 320,
          top: Math.floor(i / 4) * 200,
        })),
      )
      .jpeg()
      .toFile("reference.jpg");
  } finally {
    await b.close();
  }
})();
