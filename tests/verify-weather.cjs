const assert = require("node:assert/strict");
const handler = require("../api/weather.js");
const { test } = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");
const now = Date.now();
const report = (rawOb) => [
  {
    icaoId: "KBCB",
    obsTime: now / 1000,
    rawOb,
    temp: 0,
    wspd: 10,
    wdir: 320,
    visib: "10+",
  },
];
async function check(responses) {
  const original = global.fetch;
  const res = {
    setHeader() {},
    status(n) {
      this.code = n;
      return this;
    },
    json(body) {
      this.body = body;
    },
  };
  try {
    global.fetch = async (url) => {
      assert.match(url, /KBCB/);
      const data = responses.shift();
      if (!data) throw Error("Offline");
      return { ok: true, json: async () => data };
    };
    await handler({}, res);
    return res;
  } finally {
    global.fetch = original;
  }
}
test("KBCB weather, units and METAR codes", async () => {
  for (const [raw, kind] of [
    ["CLR RMK RA", "Clear"],
    ["10SM SCT075", "Partly cloudy"],
    ["BKN045", "Mostly cloudy"],
    ["OVC100", "Overcast"],
    ["-RA BR OVC010", "Rain"],
    ["-FZRA OVC", "Freezing rain"],
    ["+TSRA BKN040CB", "Thunderstorm"],
    ["1/4SM FG VV001", "Fog"],
    ["-SN OVC010", "Snow"],
    ["RASN", "Wintry mix"],
  ]) {
    const { code, body } = await check([report(raw)]);
    assert.equal(code, 200);
    assert.equal(body.kind, kind, raw);
    assert.equal(body.degrees, 32);
    assert.equal(body.wind, 12);
    if (kind === "Thunderstorm")
      assert.ok(body.rain && body.storm && body.intensity === 1);
    if (kind === "Wintry mix") assert.ok(body.snow && body.rain);
  }
});
test("reject stale or mismatched data, try NWS, then fail safely", async () => {
  const stale = report("CLR");
  stale[0].obsTime -= 7200;
  const nws = {
    properties: {
      stationId: "KBCB",
      timestamp: new Date(now).toISOString(),
      rawMessage: "KBCB 171735Z AUTO -SN OVC010",
      windSpeed: { value: 16 },
      visibility: { value: 800 },
    },
  };
  const fallback = await check([stale, { features: [nws] }]);
  assert.equal(fallback.body.kind, "Snow");
  assert.equal(fallback.body.wind, 10);
  assert.ok(fallback.body.mist > 0.85);
  assert.equal(fallback.body.degrees, null);
  nws.properties.stationId = "KJFK";
  assert.equal((await check([stale, nws])).code, 503);
  assert.equal((await check([])).code, 503);
});
test("offline weather previews reset to the default sky without live controls", () => {
  const nodes = {};
  let strokes = 0,
    flakes = 0;
  const ctx = {
    clearRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    createRadialGradient() {
      return { addColorStop() {} };
    },
    fillRect() {},
    drawImage(tile, x, y, width, height) {
      assert.ok(Number.isFinite(x + y) && width > 0 && height > 0);
      sizes.add(Math.round(height));
      flakes++;
    },
    stroke() {
      strokes++;
    },
  };
  const sizes = new Set();
  const getElementById = (id) =>
    (nodes[id] ??= {
      getContext() {
        return ctx;
      },
    });
  const weather = vm.runInNewContext(
    fs.readFileSync("web/snow.js", "utf8") +
      "\n" +
      fs.readFileSync("web/weather.js", "utf8") +
      "\ncampusWeather(()=>{})",
    {
      innerWidth: 1200,
      innerHeight: 800,
      document: { getElementById, createElement: () => ({ getContext: () => ctx }), addEventListener() {} },
      window: { files: {}, addEventListener() {} },
      setInterval() {},
    },
  );
  weather.enable(false);
  weather.drawWelcomeSnow(40, true);
  assert.ok(flakes > 0 && nodes.precipitation.hidden && !weather.current.snow);
  assert.equal(weather.snow.ground, 0);
  const titleFlakes = flakes;
  weather.drawWelcomeSnow(80, true);
  assert.equal(flakes, titleFlakes);
  flakes = 0;
  sizes.clear();
  weather.enable(true);
  assert.equal(nodes.weatherName.textContent, "Partly cloudy");
  assert.equal(nodes.defaultWeather.textContent, "Default");
  assert.equal(nodes.weatherCredit.hidden, true);
  nodes.conditions.value = "Rain";
  nodes.conditions.onchange();
  assert.ok(weather.current.rain && !nodes.precipitation.hidden);
  weather.draw(100, 0, false);
  assert.ok(strokes > 0 && flakes === 0);
  nodes.conditions.value = "Snow";
  nodes.conditions.onchange();
  weather.draw(200, 0, true);
  assert.ok(flakes > 900 && flakes <= 1800);
  assert.ok(sizes.size > 4);
  const still = flakes;
  weather.draw(400, 0, true);
  assert.equal(flakes, still);
  weather.draw(600, 1.4, false, .22);
  assert.equal(flakes, 2 * still);
  nodes.conditions.value = "";
  nodes.conditions.onchange();
  assert.ok(nodes.precipitation.hidden);
});

test("history is chronological, station-specific and separate from current conditions", async () => {
  const prior = { ...report("-SN OVC010")[0], obsTime: now / 1000 - 9000 };
  const current = report("CLR")[0];
  const stale = { ...prior, obsTime: now / 1000 - 80 * 3600 };
  const other = { ...prior, icaoId: "KJFK" };
  const { body } = await check([[current, stale, prior, other]]);
  assert.equal(body.kind, "Clear");
  assert.equal(body.history.length, 1);
  assert.equal(body.history[0].snow, true);
  assert.equal(body.history[0].at, now - 9000000);
  assert.equal(body.history[0].rawOb, undefined);
});
