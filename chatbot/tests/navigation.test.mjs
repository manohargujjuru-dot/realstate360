import { once } from "node:events";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { migrate } from "../../server/migrate.mjs";
import { query, close } from "../../server/db.mjs";
import { createApp } from "../../server/app.mjs";
import { syncChatbotKnowledge } from "../backend/chatbot/sync.mjs";
import { retrievePublicContext } from "../backend/chatbot/retrieval.mjs";
import { destination, imagePath } from "../catalog.mjs";
Object.assign(process.env, {
  DATABASE_URL: "",
  CRM_LOCAL_DB: "memory",
  CHATBOT_API_KEY: "",
  GEMINI_API_KEY: "",
  OPENAI_API_KEY: "",
});
await migrate({ log: () => {} });
await query("UPDATE plots SET price_per_sqft=1450 WHERE code='A101'");
await query(
  "INSERT INTO projects(code,name,location,type,status) VALUES ('SKYLINE','Skyline Residences','Visakhapatnam','Apartments','Active')",
);
await syncChatbotKnowledge({ reason: "navigation-test" });
const server = createApp().listen(0, "127.0.0.1");
await once(server, "listening");
const images = new Set(),
  routes = new Set();
async function ask(q, ctx = {}) {
  const result = await retrievePublicContext(q, [], ctx);
  assert.ok(result.records.length, q);
  for (const a of result.actions || []) {
    assert.ok(a.to && a.to === destination(a.to), q + " " + a.to);
    routes.add(a.to);
  }
  for (const obj of [
    result.card,
    ...(result.cards || []),
    ...(result.galleryImages || []),
    ...(result.options?.items || []),
  ]) {
    const image = obj?.image || obj?.src;
    if (image) {
      assert.equal(imagePath(image), image);
      assert.ok(
        existsSync(new URL("../../public" + image, import.meta.url)),
        image,
      );
      images.add(image);
    }
  }
  return result;
}
try {
  const projects = await ask("Explore our projects");
  assert.equal(projects.options.items.length, 3);
  for (const item of projects.options.items) {
    const r = await ask(item.query);
    assert.equal(r.card.title, item.label);
    assert.ok(r.card.image);
  }
  assert.doesNotMatch(JSON.stringify(projects), /skyline/i);
  assert.equal(
    (await query("SELECT id FROM projects WHERE code='SKYLINE'")).rows.length,
    1,
  );
  for (const q of [
    "floor 8 in meadow",
    "block A in Horizon",
    "plot A in horizon",
    "tower C at the Meadows",
    "plot A109",
    "flat A105",
    "Tower B flat A401",
    "floor 8 flat A401",
    "Skyline Residences",
    "tower D",
    "floor 14",
  ]) {
    const result = await ask(q);
    assert.equal(result.intent, "clarify_request", q);
    assert.ok(
      !result.card && !result.cards && !result.actions && !result.options,
      q,
    );
  }
  for (const q of [
    "plots",
    "plot",
    "blocks",
    "block",
    "Meadow",
    "plot prices",
    "price of plot C105",
  ]) {
    const r = await ask(q, { project: "horizon", tower: "B", floor: 8 });
    assert.equal(r.nextContext.project, "meadows", q);
    assert.doesNotMatch(JSON.stringify(r), /horizon|skyline|₹|price range/i);
  }
  for (const q of [
    "floor",
    "floors",
    "flats",
    "floor 8",
    "floor plans",
    "flat prices",
    "apartment A401",
  ]) {
    const r = await ask(q, { project: "meadows", block: "B", plot: "B101" });
    assert.equal(r.nextContext.project, "horizon", q);
    assert.doesNotMatch(
      JSON.stringify(r),
      /meadow|skyline|villa|₹|price range/i,
    );
  }
  const meadows = await ask("Tell me about The Meadows");
  assert.equal(meadows.card.image, "/meadows-card.webp");
  assert.ok(meadows.card.fields.some((f) => f.label === "Area"));
  assert.doesNotMatch(JSON.stringify(meadows), /₹|price range/i);
  assert.ok(meadows.actions.some((a) => a.to === "/projects/plots"));
  for (const b of meadows.options.items) {
    const block = await ask(b.query, meadows.nextContext);
    assert.equal(block.options.items.length, 8);
    for (const item of block.options.items) {
      const code = item.label;
      const plot = await ask(item.query, block.nextContext);
      assert.equal(plot.card.plot, code);
      const tour = "/tour/plots/" + code[0] + "/" + code.slice(1);
      assert.equal(plot.actions[0].to, tour);
      assert.equal(
        plot.actions[1].to,
        "/properties/plot-" + code[0].toLowerCase() + "-" + code.slice(2),
      );
      assert.equal(
        (await ask("open it", plot.nextContext)).actions[0].to,
        tour,
      );
      assert.equal(
        (await ask("Plot " + code[0] + "-" + code.slice(2))).actions[0].to,
        tour,
      );
    }
  }
  for (const t of ["A", "B", "C"]) {
    const tower = await ask("Tower " + t);
    const floors = await ask(tower.options.items[0].query, tower.nextContext);
    assert.equal(floors.options.items.length, 13);
    for (const [i, f] of floors.options.items.entries()) {
      const floor = await ask(f.query, floors.nextContext);
      assert.equal(floor.cards.length, 4);
      for (const [j, card] of floor.cards.entries()) {
        const path = "/tour/horizon/" + t + "/" + (i + 1) + "/" + (j + 1);
        const flat = await ask(card.query, floor.nextContext);
        assert.equal(flat.actions[0].to, path);
        assert.equal(
          flat.card.image,
          j % 2 ? "/3bhk_floor_plan.png" : "/2bhk_floor_plan.png",
        );
        const dims = await ask(flat.options.items[0].query, flat.nextContext);
        assert.equal(dims.actions[0].to, path);
        assert.equal(
          (await ask("open it", dims.nextContext)).actions[0].to,
          path,
        );
      }
    }
  }
  for (const kind of ["Duplex", "Single-storey"]) {
    const homes = await ask(kind + " villas");
    assert.equal(homes.options.items.length, kind === "Duplex" ? 4 : 6);
    for (const item of homes.options.items) {
      const h = await ask(item.query);
      const n = +item.label.slice(-2);
      assert.equal(h.actions[0].to, "/tour/sunset-community/" + n);
      assert.equal(
        h.card.image,
        "/sunset-villa-" + item.label.slice(-2) + ".webp",
      );
      assert.equal(
        (await ask("open it", h.nextContext)).actions[0].to,
        h.actions[0].to,
      );
    }
  }
  const gallery = await ask("Explore our gallery");
  assert.ok(!gallery.actions && !gallery.options);
  for (const project of ["The Meadows", "The Horizon", "IndoHouse"])
    assert.ok((await ask(project + " photos")).galleryImages.length);
  for (const q of [
    "Tell me about AG Builders",
    "Floor Plans",
    "Amenities",
    "Contact AG Builders",
    "Interactive Location Map",
    "Explore our gallery",
    "About AG Builders",
    "The Horizon",
    "Show Block A plots",
    "Show 2BHK room dimensions",
    "The Meadows photos",
    "Available",
    "Our legacy",
  ]) {
    const r = await ask(q, {
      project: "horizon",
      tower: "B",
      floor: 4,
      apartmentId: "B–404",
      apartment: "3BHK",
    });
    for (const o of r.options?.items || []) await ask(o.query, r.nextContext);
  }
  assert.equal((await ask("A101")).intent, "clarify_code");
  assert.equal(
    (await ask("Plot A101", { project: "horizon", tower: "A" })).actions[0].to,
    "/tour/plots/A/101",
  );
  assert.equal(
    (await ask("Apartment A101", { project: "meadows", plot: "C104" }))
      .actions[0].to,
    "/tour/horizon/A/1/1",
  );
  for (const path of [
    "//invalid",
    "/tour/plots/C/109",
    "/tour/horizon/C/14/1",
    "/tour/sunset-community/11",
    "/projects/oops",
    "/crm",
  ])
    assert.equal(destination(path), "");
  const visitorId = randomUUID();
  const base =
    "http://127.0.0.1:" + server.address().port + "/api/public/chatbot";
  const chat = await fetch(base, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visitorId, message: "Show The Meadows photos" }),
  }).then((r) => r.json());
  const saved = await fetch(base + "/conversations/" + chat.conversationId, {
    headers: { "x-visitor-id": visitorId },
  }).then((r) => r.json());
  assert.ok(chat.galleryImages?.length);
  assert.deepEqual(saved.messages[1].galleryImages, chat.galleryImages);
  // Old sessions can include photos without URLs, removed listings and financial fields.
  const oldCards = [
    {
      title: "Apartment 1 — A–401",
      subtitle: "Tower A · Floor 4",
      fields: [
        { label: "Configuration", value: "2BHK" },
        { label: "Price", value: "₹50,00,000" },
      ],
    },
  ];
  await query(
    "UPDATE chat_messages SET content='Old answer', cards=$1::jsonb, gallery_images=null, options=$2::jsonb WHERE conversation_id=$3 AND role='assistant'",
    [
      JSON.stringify(oldCards),
      JSON.stringify({
        items: [{ label: "Skyline Residences", query: "Skyline Residences" }],
      }),
      chat.conversationId,
    ],
  );
  const restored = await fetch(base + "/conversations/" + chat.conversationId, {
    headers: { "x-visitor-id": visitorId },
  }).then((r) => r.json());
  const reply = restored.messages[1];
  assert.equal(reply.cards[0].image, "/2bhk_floor_plan.png");
  assert.doesNotMatch(JSON.stringify(reply), /skyline|price|₹/i);
  const visit = async (message, routePath) =>
    fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitorId,
        conversationId: chat.conversationId,
        message,
        routePath,
      }),
    }).then((r) => r.json());
  assert.equal((await visit("area", "/tour/plots/C/105")).card.plot, "C105");
  assert.match((await visit("area", "/tour/horizon/A/4/2")).answer, /1,356/);
  assert.equal(
    (await visit("plot", "/tour/horizon/A/4/2")).card.title,
    "The Meadows",
  );
  assert.equal((await visit("floor 8", "/properties")).options.items.length, 3);
  assert.equal(
    (await visit("Tower B", "/properties")).actions[0].to,
    "/tour/horizon/B/8",
  );
  assert.equal(
    (await visit("plot A in horizon", "/properties")).context.project,
    null,
  );
  assert.ok(!(await visit("floor 8 in meadow", "/properties")).card);
  console.log(
    "PASS: 32 plots, 156 apartments, 10 houses, saved gallery,",
    images.size,
    "assets,",
    routes.size,
    "routes",
  );
} finally {
  server.close();
  await close();
}
