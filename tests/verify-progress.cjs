const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const code = fs.readFileSync("web/progress.js", "utf8");
const places = [["Library"], ["D2"], ["Stadium"]];
let data = null,
  writes = 0;
const localStorage = {
  getItem() {
    return data;
  },
  setItem(key, value) {
    data = value;
    writes++;
  },
  removeItem() {
    data = null;
  },
};
const open = () =>
  vm.runInNewContext(code + "\nwalkProgress(places)", { places, localStorage });
const walk = open();
assert.equal(walk.load(), null);
const view = { x: -166, y: -307, z: 9, yaw: 0, pitch: 0.1 };
assert.ok(walk.save(view, new Set([0, 1]), 2));
walk.save(view, new Set([0, 1]), 2);
assert.equal(writes, 1);
places.reverse();
const saved = open().load();
assert.deepEqual([...saved.visited], [2, 1]);
assert.equal(saved.target, 0);
assert.equal(saved.view.y, -307);
assert.equal(saved.view.z, undefined);
assert.ok(walk.clear());
assert.equal(open().load(), null);
data = "broken";
assert.equal(open().load(), null);
data = JSON.stringify({ view: { ...view, x: null }, visited: [] });
assert.equal(open().load(), null);
const disabled = vm.runInNewContext(code + "\nwalkProgress(places)", {
  places,
});
assert.equal(disabled.load(), null);
assert.equal(disabled.save(view, new Set(), -1), false);
console.log(
  "Progress restore, reordered stops, reset and unavailable storage passed",
);
