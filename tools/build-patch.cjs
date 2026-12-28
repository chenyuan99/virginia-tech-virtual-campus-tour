// Build only the browser files. Patch serves the contents of this directory.
const fs = require("node:fs");
const path = require("node:path");
const stamp = require("./build-version.cjs");
const root = path.resolve(__dirname, "..");
const web = path.join(root, "web");
const output = path.join(root, "dist", "patch");

const assets = [
  "style.css", "leaf.svg", "map.webp", "hero.webp", "spring.webp", "summer.webp", "winter.webp",
  "title.woff2", "dm-sans-latin-500-normal.woff2", "dm-sans-latin-700-normal.woff2",
  "fraunces-license.txt", "dm-sans-license.txt",
  "campus.bin", "lights.bin", "seasons.bin", "snow.bin", "walls.json",
  "shade.png", "south.png", "raster.wasm",
  "sky.js", "world.js", "seasons.js", "progress.js", "snow.js", "weather.js",
  "motion.js", "walkers.js", "minimap.js", "game.js",
];

const html = fs.readFileSync(path.join(web, "index.html"), "utf8")
  .replace('<body class="home">', '<body class="home" data-standalone>')
  .replace('<script src="together.js"></script>', "");
if (!html.includes("data-standalone") || html.includes("together.js"))
  throw Error("Check the standalone entry point against web/index.html");

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const name of assets)
  fs.copyFileSync(path.join(web, name), path.join(output, name));
for (const name of ["LICENSE", "NOTICE.md"])
  fs.copyFileSync(path.join(root, name), path.join(output, path.parse(name).name + ".txt"));
fs.writeFileSync(path.join(output, "index.html"), stamp(html));
console.log("Built standalone tour in dist/patch");
