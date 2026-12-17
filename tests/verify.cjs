const fs = require("node:fs"),
  zlib = require("node:zlib"),
  assert = require("node:assert");
const a = new WebAssembly.Instance(
  new WebAssembly.Module(fs.readFileSync("web/raster.wasm")),
  {
    env: {
      abort() {
        throw Error();
      },
    },
  },
).exports;
const b = zlib.gunzipSync(fs.readFileSync("web/campus.bin")),
  len = b.readUInt32LE(),
  entries = JSON.parse(b.subarray(4, len + 4)),
  t = b.subarray(len + 4);
const n = t.length / 21,
  base = 65536,
  src = base + 30 * n;
a.memory.grow(Math.ceil((src + t.length) / 65536));
new Uint8Array(a.memory.buffer, src, t.length).set(t);
const out = new Uint8Array(a.memory.buffer, base, n * 30);
function js() {
  for (let i = 0, d = 0; i < t.length; i += 21)
    for (let j = 0; j < 18; j += 6, d += 10) {
      for (let k = 0; k < 6; k++) out[d + k] = t[i + j + k];
      for (let k = 0; k < 3; k++) out[d + 6 + k] = t[i + 18 + k];
    }
}
function bench(fn) {
  const v = [];
  for (let i = 0; i < 11; i++) {
    const ts = performance.now();
    fn();
    v.push(performance.now() - ts);
  }
  return v.slice(2).sort((a, b) => a - b)[4];
}
console.log("JS ms", bench(js));
const cp = out.slice();
out.fill(0);
console.log(
  "WASM ms",
  bench(() => a.expand(src, base, n)),
);
assert.ok(Buffer.from(cp).equals(Buffer.from(out)));
const total = entries.reduce((s, v) => s + v[0], 0);
assert.equal(total, n);
const fromStart = entries.reduce((s, [num, x, y, z, r, k, far, mid]) => {
  let d = Math.hypot(x + 2, y - 10);
  return (
    s +
    (k === 0 || k === 3
      ? d > 510 + r
        ? 0
        : d > 168
          ? far
          : d > 84
            ? mid
            : num
      : num)
  );
}, 0);
console.log({ total, fromStart });
const draw = () => {
  a.frame(720, 405, src, -2, 10, 2, 1, 0, 0, 1, 1.4);
  let i = 0;
  for (const [num, x, y, z, r, k, far, mid] of entries) {
    const d = Math.hypot(x + 2, y - 10);
    if ((k !== 0 && k !== 3) || (y + r >= 10 && d <= 510 + r))
      a.draw(
        base + 30 * i,
        k === 0 || k === 3
          ? d > 168
            ? far * 3
            : d > 84
              ? mid * 3
              : num * 3
          : num * 3,
        k,
      );
    i += num;
  }
};
console.log("WASM full software frame ms", bench(draw));
