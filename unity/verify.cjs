// Contract tests independent of the editor. The WebGL player is tested separately.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const zlib = require("node:zlib");
const { prepare, unpack } = require("./prepare.cjs");
const server = require("./preview.cjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tour-parity-"));
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));
const bytes = (file) =>
  fs.readFileSync(
    path.join(/^(Preview|Source)\//.test(file) ? tmp : __dirname, file),
  );
const code = (file) => bytes(file).toString();
const input = (file) => zlib.gunzipSync(bytes("../web/" + file + ".bin"));
const data = prepare(tmp);
const stream = bytes("Source/vertices.bin");
const [tiles, original] = unpack(input("campus"));
const [lights, energy] = unpack(input("lights"));
const tags = input("seasons"),
  surfaces = input("snow");
const count = original.length / 21;
assert.equal(stream.length, count * 60);
assert(bytes("Source/pools.bin").equals(energy.subarray(count)));
assert.equal(data.lamps.length, lights.lamps.length);
let index = 0;
for (const [n, , , , , kind] of tiles) {
  for (const end = index + n; index < end; index++) {
    for (let j = 0; j < 3; j++) {
      const p = index * 21,
        a = p + j * 6,
        b = index * 60 + j * 20;
      const x = original.readInt16LE(a),
        y = original.readInt16LE(a + 2),
        z = original.readInt16LE(a + 4);
      assert.equal(
        stream.readFloatLE(b),
        Math.fround(kind === 2 ? x * 0.133 : kind > 2 ? x / 32 : x / 64),
      );
      assert.equal(stream.readFloatLE(b + 4), kind === 2 ? z / 16 : z / 64);
      assert.equal(
        stream.readFloatLE(b + 8),
        Math.fround(kind === 2 ? y * 0.133 : kind > 2 ? y / 32 - 200 : y / 64),
      );
      assert.equal(
        stream.readUIntLE(b + 12, 3),
        original.readUIntLE(p + 18, 3),
      );
      assert.equal(stream[b + 15], energy[index]);
      assert.equal(stream.readUInt16LE(b + 16), tags.readUInt16LE(index * 2));
      assert.equal(stream[b + 18], surfaces[index]);
    }
  }
}
assert.equal(index, count);
let next = 0;
for (const part of data.parts) {
  assert.equal(part.first, next);
  next += part.size;
}
assert.equal(next, count * 3);
const context = vm.createContext({
  window: {},
  Math,
  Intl,
  Date,
  console,
  fetch: async () => ({
    ok: true,
    json: async () => JSON.parse(code("Preview/walls.json")),
  }),
  HEAPU8: new Uint8Array(20000),
  LibraryManager: { library: {} },
  mergeInto: Object.assign,
  createUnityInstance: async (canvas, config) => {
    assert.equal(config.codeUrl, "Build/Campus.wasm");
    assert.equal(config.webglContextAttributes.alpha, true);
    return {};
  },
});
context.HEAPF32 = new Float32Array(context.HEAPU8.buffer);
const run = (script) => vm.runInContext(script, context);
for (const file of [
  "Preview/walkers.js",
  "Preview/seasons.js",
  "Preview/world.js",
  "Assets/Plugins/WebGL/Tour.jslib",
])
  run(code(file));
const api = context.LibraryManager.library;
function testCanvas() {
  const clears = [];
  const gl = {
    COLOR_BUFFER_BIT: 0x4000,
    DEPTH_BUFFER_BIT: 0x0100,
    DRAW_FRAMEBUFFER_BINDING: 0x8ca6,
    COLOR_WRITEMASK: 0x0c23,
    COLOR_CLEAR_VALUE: 0x0c22,
    getParameter(key) {
      return this[key];
    },
    clear(mask) {
      assert.equal(this, gl);
      clears.push(mask);
    },
  };
  const canvas = {
    width: 1440,
    height: 900,
    getContext(type) {
      assert.equal(type, "webgl2");
      return gl;
    },
  };
  function checkSky() {
    const color = gl.COLOR_BUFFER_BIT;
    gl[gl.DRAW_FRAMEBUFFER_BINDING] = null;
    gl[gl.COLOR_WRITEMASK] = [false, false, false, true];
    gl[gl.COLOR_CLEAR_VALUE] = [1, 0, 0, 1];
    gl.clear(color);
    assert.deepEqual(clears, [], "Unity must not cover the browser sky");

    gl.clear(color | gl.DEPTH_BUFFER_BIT);
    gl[gl.DRAW_FRAMEBUFFER_BINDING] = {};
    gl.clear(color);
    gl[gl.DRAW_FRAMEBUFFER_BINDING] = null;
    gl[gl.COLOR_WRITEMASK] = [true, true, true, true];
    gl.clear(color);
    gl[gl.COLOR_WRITEMASK] = [false, false, false, true];
    gl[gl.COLOR_CLEAR_VALUE] = [0, 0, 0, 0];
    gl.clear(color);
    assert.deepEqual(clears, [color | gl.DEPTH_BUFFER_BIT, color, color, color]);
    gl[gl.COLOR_WRITEMASK] = null;
    assert.doesNotThrow(() => gl.clear(color), "context loss during clear");
    console.log("Unity sky transparency and normal WebGL clears passed");
  }
  return { canvas, checkSky };
}
async function check() {
  const { canvas, checkSky } = testCanvas();
  const world = await run("World").load(canvas);
  checkSky();
  assert.equal(data.stops.length, 12);
  const game = code("Preview/game.js");
  const places = run(
    game.slice(game.indexOf("const places ="), game.indexOf("const notes =")) +
      ";places",
  );
  for (const [i, stop] of data.stops.entries()) {
    let { x, y, yaw, pitch } = stop;
    const [name, tx, ty, r] = places[i];
    assert.equal(stop.name, name);
    const expected = tiles.reduce(
      (total, [n, a, b, , radius, k, far = n, mid = n]) => {
        const d = Math.hypot(a - x, b - y);
        return (
          total +
          (k === 0 || k === 3
            ? d > 510 + radius
              ? 0
              : d > 168
                ? far
                : d > 84
                  ? mid
                  : n
            : n)
        );
      },
      0,
    );
    const actual = data.parts.reduce(
      (s, p) =>
        s +
        (!p.distance || Math.hypot(p.x - x, p.y - y) <= p.distance
          ? p.size / 3
          : 0),
      0,
    );
    assert.equal(actual, expected, name);
    const season = run('Seasons.at(new Date(),"Winter")');
    const light = {
      season,
      snow: { ground: 0.5, trees: 0.8, roofs: 0.4 },
      night: 1,
      amber: 0,
      on: 1,
      overcast: 0.6,
      mist: 0.4,
      storm: 1,
    };
    const view = { x, y, z: 2.04, yaw, pitch };
    const guest = { x: x + 3, y, id: 1, yaw, stride: 0.1 };
    world.draw(view, light, [guest]);
    const size = api.VT_ReadFrame(0, 104, 1024, 17280, -1);
    assert(size > 0 && size % 30 === 0);
    assert.equal(
      api.VT_ReadFrame(0, 104, 1024, 17280, api.VT_FrameVersion()),
      -1,
    );
    assert.equal(api.VT_ReadFrame(0, 104, 1024, 0, -1), -2);
    assert(context.HEAPU8.slice(1024, 1024 + size).some(Boolean));
    const state = context.HEAPF32.slice(0, 104);
    assert(state.every(Number.isFinite));
    assert.deepEqual(
      [...state.slice(0, 6)],
      [x, 2.04, y, yaw, pitch, 1.42 * 1.6].map(Math.fround),
    );
    assert.equal(state[19 + 10 * 4], -1);
    light.season = run('Seasons.at(new Date(),"Summer")');
    world.draw(view, light, []);
    assert.equal(api.VT_ReadFrame(0, 104, 1024, 17280, -1), 0);
    assert.equal(context.HEAPF32[19 + 10 * 4], 0);
    assert(world.can(x, y, world.floor(x, y)), name);
    for (let j = 0; j < 400 && Math.hypot(tx - x, ty - y) >= r; j++) {
      const floor = world.floor(x, y);
      x += Math.sin(yaw) * 0.15;
      y += Math.cos(yaw) * 0.15;
      assert(world.can(x, y, floor), name);
    }
    assert(Math.hypot(tx - x, ty - y) < r, name);
  }
  console.log(
    count,
    "triangles,",
    data.parts.length,
    "sections, all 12 walks, LOD and JS frame contract passed",
  );

  // Exercise the actual handlers without requiring a loopback listener.
  fs.mkdirSync(path.join(tmp, "Builds/Campus/Build"), { recursive: true });
  for (const ext of ["loader.js", "framework.js", "wasm", "data"])
    fs.writeFileSync(
      path.join(tmp, "Builds/Campus/Build/Campus." + ext),
      "fixture",
    );
  const http = server(tmp);
  async function request(url) {
    const { PassThrough } = require("node:stream");
    const res = new PassThrough();
    res.setHeader = (name, value) => {
      res[name] = value;
    };
    res.writeHead = (status) => {
      res.status = status;
      return res;
    };
    http.emit("request", { url }, res);
    let body = "";
    for await (const chunk of res) body += chunk;
    return { body, status: res.status, type: res["Content-Type"] };
  }
  assert.match((await request("/")).body, /Build\/Campus.loader.js/);
  assert.equal((await request("/Build/Campus.wasm")).type, "application/wasm");
  assert.equal((await request("/Source/info.json")).status, 404);
  console.log("Preview routing fixture passed");
}
check().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
