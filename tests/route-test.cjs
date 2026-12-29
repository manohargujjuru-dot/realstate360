const assert = require("node:assert/strict");
(async () => {
  const server = await (
    await import("vite")
  ).createServer({
    server: { middlewareMode: true },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { walkLayout } = await server.ssrLoadModule("/src/tour/home.ts");
    let count = 0;
    for (const large of [false, true]) {
      const { nav, plan } = walkLayout(large);
      const apartmentPlan = plan.plan;
      assert.equal(
        nav.stops.length,
        apartmentPlan.rooms.filter((room) => room.zone !== "Service Shaft").length,
        (large ? "3" : "2") + " BHK room targets",
      );
      for (const room of apartmentPlan.rooms.filter((room) => room.zone !== "Service Shaft"))
        assert.ok(nav.stops.some((stop) => stop.id === room.id), room.id + " destination");
      for (const a of nav.stops)
        for (const b of nav.stops) {
          const [path] = nav.path(a.p, b.p);
          const name = (large ? "3" : "2") + " BHK " + a.name + " to " + b.name;
          assert.ok(path, name);
          assert.ok(
            path.at(path.length).distanceTo(b.p) <= 0.1,
            name + " destination",
          );
          let last = a.p;
          for (let d = 0; d < path.length; d += 0.03) {
            const p = path.at(d);
            assert.ok(nav.clear(p.x, p.y, 0.19), name + " body clearance");
            assert.ok(p.distanceTo(last) < 0.031, name + " step");
            last = p;
          }
          count++;
        }
      assert.equal(
        nav.path(nav.stops[0].p, new (await import("three")).Vector2(0.1, 1)).length,
        0,
        (large ? "3" : "2") + " BHK exterior wall blocks navigation",
      );
    }
    console.log(count + " routes passed clearance and continuity checks");
  } finally {
    await server.close();
  }
})();
