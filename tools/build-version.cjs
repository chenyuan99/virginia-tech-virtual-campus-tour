// Stamp the shared start screen so static, Patch and offline copies agree.
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { version } = require("../package.json");

const web = path.resolve(__dirname, "../web");
const page = path.join(web, "index.html");
const html = fs.readFileSync(page, "utf8");
const label = /(<small id="buildVersion"[^>]*>)[^<]*(<\/small>)/;
if (!label.test(html)) throw Error("Missing start screen build label");

const hash = createHash("sha256");
for (const name of fs.readdirSync(web).sort()) {
  if (!/\.(html|css|js|json|svg|wasm|bin|webp|png|woff2)$/.test(name)) continue;
  // Ignore the previous stamp and OS-specific line endings.
  let data = fs.readFileSync(path.join(web, name));
  if (name === "index.html") data = html.replace(label, "$1$2");
  if (/\.(html|css|js|json|svg)$/.test(name)) data = data.toString().replace(/\r\n/g, "\n");
  hash.update(name).update("\0").update(data);
}
const build = "v" + version + " · Build " + hash.digest("hex").slice(0, 8);
const stamped = html.replace(label, "$1" + build + "$2");
if (html !== stamped) fs.writeFileSync(page, stamped);
console.log(build);
