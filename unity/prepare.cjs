// Build an isolated web shell and fixed-width vertex streams for the Unity editor.
// No npm dependencies and no writes to web/.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { gunzipSync } = require("node:zlib");
const web = path.join(__dirname, "../web");
const read = (name) => fs.readFileSync(path.join(web, name));
const unzip = (name) => gunzipSync(read(name));

function unpack(buffer) {
  const end = 4 + buffer.readUInt32LE(0);
  return [JSON.parse(buffer.subarray(4, end)), buffer.subarray(end)];
}

function geometry(source) {
  const [tiles, packed] = unpack(unzip("campus.bin"));
  const [lights, light] = unpack(unzip("lights.bin"));
  const snow = unzip("snow.bin"),
    tags = unzip("seasons.bin");
  const count = tiles.reduce((s, t) => s + t[0], 0);
  if (
    packed.length !== 21 * count ||
    snow.length !== count ||
    tags.length !== count * 2 ||
    light.length !== count + lights.width * lights.height
  )
    throw Error("Mismatched geometry, lighting or seasonal data");
  const parts = [];
  // Unity vertex layout: Position Float32x3, Color UNorm8x4, TexCoord0 UNorm8x4.
  const out = Buffer.alloc(60 * count);
  let i = 0;
  for (const [n, x, y, , radius, kind, far = n, mid = n] of tiles) {
    if (
      ![0, 1, 2, 3, 4].includes(kind) ||
      !(0 <= far && far <= mid && mid <= n)
    )
      throw Error("Unknown campus tile or invalid detail ranges");
    // Partition the original prefixes. At close range all three pieces render.
    for (const [start, end, distance] of [
      [0, far, 510],
      [far, mid, 168],
      [mid, n, 84],
    ]) {
      if (start === end) continue;
      parts.push({
        x,
        y,
        kind,
        first: (i + start) * 3,
        size: (end - start) * 3,
        distance:
          kind === 0 || kind === 3
            ? distance + (distance === 510 ? radius : 0)
            : 0,
      });
    }
    const scale = kind === 2 ? 0.133 : kind >= 3 ? 1 / 32 : 1 / 64;
    for (let end = i + n; i < end; i++) {
      const t = i * 21;
      for (let j = 0; j < 3; j++) {
        const p = t + j * 6,
          v = 60 * i + j * 20;
        out.writeFloatLE(packed.readInt16LE(p) * scale, v);
        out.writeFloatLE(
          packed.readInt16LE(p + 4) * (kind === 2 ? 1 / 16 : 1 / 64),
          v + 4,
        );
        out.writeFloatLE(
          packed.readInt16LE(p + 2) * scale - (kind >= 3 ? 200 : 0),
          v + 8,
        );
        out.writeUInt32LE(
          packed.readUIntLE(t + 18, 3) + light[i] * 16777216,
          v + 12,
        );
        out[v + 16] = tags[i * 2];
        out[v + 17] = tags[i * 2 + 1];
        out[v + 18] = snow[i];
      }
    }
  }
  fs.writeFileSync(path.join(source, "vertices.bin"), out);
  fs.writeFileSync(path.join(source, "pools.bin"), light.subarray(count));
  const lamps = lights.lamps.map(([x, y, z]) => ({ x, y: z, z: y }));
  return { parts, lamps, width: lights.width, height: lights.height };
}

function section(code, start, stop) {
  const a = code.indexOf(start),
    b = code.indexOf(stop, a);
  if (a < 0 || b <= a) throw Error("Tour source changed near " + start);
  return code.slice(a, b);
}

function prepare(root = __dirname) {
  const source = path.join(root, "Source");
  const preview = path.join(root, "Preview");
  fs.mkdirSync(source, { recursive: true });
  fs.mkdirSync(preview, { recursive: true });
  const data = geometry(source);
  const game = read("game.js").toString(),
    world = read("world.js").toString();
  const places = vm.runInNewContext(
    section(game, "const places =", "const notes =") + ";places",
  );
  data.stops = places.map(([name, , , , x, y, yaw, pitch = 0.14]) => ({
    name,
    x,
    y,
    yaw,
    pitch,
  }));
  fs.writeFileSync(path.join(source, "info.json"), JSON.stringify(data));
  for (const name of ["shade.png", "south.png"])
    fs.copyFileSync(path.join(web, name), path.join(source, name));

  // Reuse the client's actual collision and projection functions. Fail loudly
  // if a future refactor moves the boundaries of the copied functions.
  const functions =
    section(world, "const cl =", "async function read") +
    section(world, "function projection(", "function visible(") +
    section(world, "const buckets =", "return { floor, can, draw");
  const navigation =
    "function navigation(walls) {\n" +
    functions +
    "return {floor,can,projection};\n}\n";
  new vm.Script(navigation);
  for (const name of fs.readdirSync(web)) {
    if (
      !/\.(js|css|woff2|webp|svg|txt|json)$/.test(name) ||
      name === "world.js"
    )
      continue;
    fs.copyFileSync(path.join(web, name), path.join(preview, name));
  }
  fs.writeFileSync(
    path.join(preview, "game.js"),
    game.replace('"WebGL + WASM"', '"Unity Web"'),
  );
  fs.writeFileSync(
    path.join(preview, "world.js"),
    navigation + fs.readFileSync(path.join(__dirname, "bridge.js"), "utf8"),
  );
  fs.writeFileSync(
    path.join(preview, "index.html"),
    read("index.html")
      .toString()
      .replace(
        '<script src="world.js">',
        '<script src="Build/Campus.loader.js"></script><script src="world.js">',
      ),
  );
  return data;
}

if (require.main === module) {
  const data = prepare();
  console.log(
    "Prepared",
    data.parts.length,
    "mesh sections and",
    data.stops.length,
    "stops",
  );
}
module.exports = { prepare, unpack };
