// Exercise the same colliders and height changes as the client, without the rendering layer.
const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const world = fs.readFileSync("web/world.js", "utf8"),
  game = fs.readFileSync("web/game.js", "utf8");
const walls = JSON.parse(fs.readFileSync("web/walls.json"));
const { floor, can } = vm.runInNewContext(
  world.slice(
    world.indexOf("const cl ="),
    world.indexOf("async function read"),
  ) +
    world.slice(
      world.indexOf("const buckets ="),
      world.indexOf("return { floor, can, draw"),
    ) +
    ";({floor,can})",
  { walls, Math },
);
const places = vm.runInNewContext(
  game.slice(game.indexOf("const places ="), game.indexOf("const notes =")) +
    ";places",
);
const size = 1300,
  seen = new Uint8Array(size * size),
  queue = new Int32Array(seen.length);
const at = (x, y) => x + 970 + (y + 1080) * size;
const segments = [1, -1, size, -size];
let end = 1;
seen[(queue[0] = at(-2, 10))] = 1;
for (let n = 0; n < end; n++) {
  const id = queue[n],
    x = (id % size) - 970,
    y = Math.floor(id / size) - 1080,
    z = floor(x, y);
  for (const d of segments) {
    const p = id + d;
    if (seen[p]) continue;
    const u = (p % size) - 970,
      v = Math.floor(p / size) - 1080;
    if (!can(u, v, z) || !can((x + u) / 2, (y + v) / 2, z)) continue;
    queue[end++] = p;
    seen[p] = 1;
  }
}
for (const [name, x, y, r, a, b, yaw] of places) {
  assert(
    seen[at(Math.round(a), Math.round(b))],
    name + " approach from campus",
  );
  assert(can(a, b, floor(a, b)), name + " spawn");
  let i = 0,
    z = floor(a, b),
    X = a,
    Y = b;
  while (Math.hypot(x - X, y - Y) >= r && i++ < 400) {
    X += Math.sin(yaw) * 0.15;
    Y += Math.cos(yaw) * 0.15;
    assert(can(X, Y, z), name + " obstacle at " + [X, Y]);
    z = floor(X, Y);
  }
  assert(Math.hypot(x - X, y - Y) < r, name + " discovery");
  console.log(name, "reachable");
}
assert(seen[at(-166, -307)], "D2 dining room access");
