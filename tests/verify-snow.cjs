const assert = require("node:assert/strict");
const { test } = require("node:test");
const vm = require("node:vm");
const fs = require("node:fs");
const code = fs.readFileSync("web/snow.js", "utf8") + "\nSnow";
const hour = 3600000;
const now = Date.parse("2026-12-17T18:00:00Z");
const Snow = vm.runInNewContext(code);
const snow = {
  station: "KBCB",
  at: now,
  degrees: 26,
  rain: false,
  snow: true,
  intensity: 0.65,
};
const cold = { ...snow, snow: false };
const warm = { ...cold, degrees: 42 };
const empty = { ground: 0, trees: 0, roofs: 0 };

test("snow settles, stays after the flakes stop, and thaws differently on each surface", () => {
  const light = Snow.advance(empty, { ...snow, intensity: 0.35 }, 1);
  const pack = Snow.advance(empty, snow, 1);
  assert.ok(light.ground > 0 && pack.ground > light.ground);
  const settled = Snow.advance(pack, cold, 2);
  assert.equal(settled.ground, pack.ground);
  assert.ok(settled.trees > 0 && settled.roofs > 0);
  const melting = Snow.advance(settled, warm, 1.4);
  assert.equal(melting.trees, 0);
  assert.ok(melting.ground > melting.roofs && melting.roofs > 0);
  assert.ok(
    Snow.advance(settled, { ...warm, rain: true }, 1.4).ground < melting.ground,
  );
  assert.equal(Snow.advance(melting, warm, 5).ground, 0);
  assert.ok(
    Snow.advance(pack, { ...cold, degrees: null }, 1).ground === pack.ground,
  );
});

test("replay while away is identical to watching and reloading, even with duplicate or unordered reports", () => {
  const first = { ...snow, at: now - 2 * hour };
  const second = { ...cold, at: now - hour };
  const end = { ...warm, history: [second, first, first] };
  const together = Snow.ingest(null, end, now);
  const start = Snow.ingest(null, first, now);
  const middle = Snow.ingest(start, second, now);
  const reload = Snow.ingest(JSON.parse(JSON.stringify(middle)), end, now);
  assert.equal(together.depth.ground, 1.56);
  assert.deepEqual(together, reload);
  assert.equal(Snow.ingest(together, end, now), together);
  assert.equal(Snow.ingest(together, first, now), together);
  assert.equal(
    Snow.ingest(together, { ...end, at: now + hour }, now),
    together,
  );
  assert.ok(
    Snow.project(together, now + hour / 2).ground < together.depth.ground,
  );
});

test("old snowfall cannot keep piling up during an outage", () => {
  const state = Snow.ingest(null, snow, now);
  const one = Snow.project(state, now + hour);
  assert.ok(Snow.project(state, now + 2 * hour).ground <= one.ground);
  assert.equal(Snow.project(state, now + 74 * hour).ground, 0);
  assert.equal(Snow.ingest(null, { ...snow, at: now - 75 * hour }, now), null);
});

test("live state persists independently from previews and survives storage failure", () => {
  let saved = "invalid";
  const open = () =>
    vm
      .runInNewContext(code, {
        Date: { now: () => now },
        localStorage: {
          getItem() {
            return saved;
          },
          setItem(k, v) {
            assert.equal(k, "vt-campus-tour:snow:v1");
            saved = v;
          },
        },
      })
      .create();
  const first = open();
  assert.equal(first.sample().ground, 0);
  first.receive({ ...cold, history: [{ ...snow, at: now - hour }] });
  const live = first.sample().ground;
  assert.ok(live > 0 && live < 1);
  const persisted = saved;
  first.select("Snow");
  assert.ok(first.sample(now + 10000).ground > live);
  first.select("Clear", now + 10000);
  const after = first.sample(now + 10000).ground;
  assert.ok(after > live && first.sample(now + 20000).ground < after);
  assert.equal(saved, persisted);
  first.select("");
  assert.equal(first.sample().ground, live);
  assert.equal(open().sample().ground, live);
  saved = JSON.stringify({ ...snow, depth: { ...empty, ground: -90 } });
  assert.equal(open().sample().ground, 0);
  const disabled = vm
    .runInNewContext(code, { Date: { now: () => now } })
    .create();
  disabled.receive({ ...cold, history: [{ ...snow, at: now - hour }] });
  assert.equal(disabled.sample().ground, live);
});
