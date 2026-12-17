const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { gunzipSync } = require("node:zlib");
process.env.TZ = "Asia/Tokyo";
const Seasons = vm.runInNewContext(
  fs.readFileSync("web/seasons.js", "utf8") + "\nSeasons",
);
const at = (stamp, mode = "", snow = false) =>
  Seasons.at(Date.parse(stamp), mode, snow);
for (const [stamp, before, after] of [
  ["2028-03-01T05:00:00Z", "Winter", "Spring"],
  ["2026-06-01T04:00:00Z", "Spring", "Summer"],
  ["2026-09-01T04:00:00Z", "Summer", "Autumn"],
  ["2026-12-01T05:00:00Z", "Autumn", "Winter"],
]) {
  assert.equal(Seasons.at(Date.parse(stamp) - 1).name, before);
  assert.equal(at(stamp).name, after);
}
const date = "2026-12-17T12:00:00Z";
const winter = at(date);
assert.equal(winter.leafLoss, 1);
assert.equal(at(date, "Summer").leafLoss, 0);
for (const month of ["03", "11"]) {
  const { leafLoss } = at("2026-" + month + "-16T17:00:00Z");
  assert.ok(leafLoss > 0 && leafLoss < 1);
}

const read = (name) => gunzipSync(fs.readFileSync("web/" + name + ".bin"));
const campus = read("campus");
const packed = campus.subarray(4 + campus.readUInt32LE());
const tags = read("seasons");
const count = packed.length / 21;
assert.equal(tags.length, count * 2);
const mesh = Buffer.alloc(count * 30);
const samples = new Map();
for (let i = 0; i < count; i++) {
  const tag = tags[2 * i];
  if (!samples.has(tag)) samples.set(tag, i);
  for (let j = 0; j < 3; j++) {
    const v = i * 30 + j * 10;
    packed.copy(mesh, v, i * 21 + j * 6, i * 21 + j * 6 + 6);
    packed.copy(mesh, v + 6, i * 21 + 18, i * 21 + 21);
    mesh[v + 9] = 89;
  }
}
function triangle(tag) {
  assert.ok(samples.has(tag), "Missing material " + tag);
  const start = samples.get(tag) * 30;
  return mesh.subarray(start, start + 30);
}
const rgb = (tag) => triangle(tag).subarray(6, 9).toString("hex");
const collapsed = (tag) =>
  triangle(tag).subarray(0, 6).equals(triangle(tag).subarray(10, 16)) &&
  triangle(tag).subarray(0, 6).equals(triangle(tag).subarray(20, 26));
const base = triangle(0).toString("hex");
const fallColor = rgb(12);
const paint = (state) => Seasons.paint(mesh, packed, tags, state);
const fields = new Set();
for (const mode of ["Spring", "Summer", "Autumn", "Winter"]) {
  paint(at(date, mode));
  fields.add(rgb(1));
  assert.equal(collapsed(12), mode === "Winter");
  assert.equal(collapsed(5), mode === "Summer" || mode === "Winter");
  assert.equal(collapsed(6), false);
  assert.equal(triangle(0).toString("hex"), base);
  assert.equal(triangle(12)[9], 89);
  if (mode === "Autumn") assert.equal(rgb(12), fallColor);
}
assert.equal(fields.size, 4);
const mask = read("snow");
assert.equal(mask.length, count);
const roof = mask.indexOf(2),
  twig = mask.findIndex((v, i) => v > 100 && tags[i * 2] === 0);
assert.ok(roof >= 0 && twig >= 0 && mask[samples.get(1)] === 1);
const colorAt = (i) => mesh.subarray(i * 30 + 6, i * 30 + 9).toString("hex");
const grass = rgb(1),
  dryRoof = colorAt(roof),
  dryTwig = colorAt(twig);
const snowy = (ground, trees, roofs) =>
  Seasons.paint(mesh, packed, tags, winter, mask, { ground, trees, roofs });
snowy(0.5, 1, 0);
assert.notEqual(rgb(1), grass);
assert.notEqual(colorAt(twig), dryTwig);
assert.equal(colorAt(roof), dryRoof);
snowy(0, 0, 1);
assert.equal(rgb(1), grass);
assert.equal(colorAt(twig), dryTwig);
assert.notEqual(colorAt(roof), dryRoof);
snowy(0, 0, 0);
assert.equal(colorAt(roof), dryRoof);
paint(at(date, "Autumn"));
assert.equal(collapsed(12), false);
assert.equal(rgb(12), fallColor);
assert.equal(collapsed(5), false);
assert.throws(
  () => Seasons.paint(mesh, packed, tags.subarray(2), winter),
  /geometry/,
);
console.log(
  "Season boundaries, deciduous and evergreen trees, ground cover, snow and preview restoration passed",
);
