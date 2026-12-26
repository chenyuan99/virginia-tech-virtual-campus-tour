// Exercise the packaged tour over HTTP so file: fallback cannot mask a live API request.
const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const config = require("../patch.json");
const root = path.resolve(__dirname, "..", config.files);
const files = new Set(fs.readdirSync(root));
assert.deepEqual(config.recipe.players, { min: 1, max: 1 });
assert.ok(!config.recipe.network && !files.has("together.js"));
for (const name of ["index.html", "LICENSE.txt", "NOTICE.txt", "dm-sans-license.txt", "fraunces-license.txt"])
  assert.ok(files.has(name), name);

const chrome = process.env.CHROME_BIN || (process.env.GITHUB_ACTIONS && "google-chrome");
if (!chrome) {
  console.log("Set CHROME_BIN to run the standalone browser check locally");
  process.exit(0);
}

// Run in a fresh browser profile, inside the same origin as the release.
async function smoke() {
  const frame = document.querySelector("iframe");
  const doc = frame.contentDocument;
  const get = (id) => doc.getElementById(id);
  const check = (value, message) => {
    if (!value) throw Error(message);
  };
  const select = (id, value) => {
    get(id).value = value;
    get(id).dispatchEvent(new Event("change"));
  };
  check(get("openRoom").hidden && get("manageRoom").hidden, "Group controls visible");
  get("start").click();
  while (get("hud").hidden) {
    check(!get("start").textContent.includes("Retry"), "Campus failed to load");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  get("clock").click();
  check(get("conditions").selectedOptions[0].textContent === "Default", "Live weather offered");
  select("conditions", "Snow");
  check(!get("precipitation").hidden, "No snow preview");
  select("conditions", "");
  check(get("precipitation").hidden, "Weather reset failed");
  select("seasonMode", "Spring");
  check(doc.body.dataset.season === "Spring", "Season selection failed");
  get("clock").click();
  get("progress").click();
  check(get("places").children.length === 12, "Map stops missing");
  get("places").children[10].click();
  get("visit").click();
  await new Promise((resolve) => setTimeout(resolve, 100));
  check(get("where").textContent === "Lane Stadium", "Map travel failed");
  get("pauseButton").click();
  get("exit").click();
  await new Promise((resolve) => {
    frame.onload = resolve;
    frame.contentWindow.location.reload();
  });
  check(frame.contentDocument.getElementById("start").textContent.includes("Continue walk"), "Walk not saved");
}

const missing = new Set();
const types = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", wasm: "application/wasm" };
const server = http.createServer((req, res) => {
  if (req.url === "/") {
    res.setHeader("Content-Type", "text/html");
    return res.end(`<!doctype html><iframe width="800" height="500" src="index.html?software=1"></iframe>
      <script>onload = () => (${smoke})().then(
        () => document.body.textContent = "passed",
        (error) => document.body.textContent = String(error)
      );</script>`);
  }
  const name = req.url.slice(1).split("?")[0];
  if (name === "favicon.ico") return res.writeHead(204).end();
  if (!files.has(name)) {
    missing.add(name);
    return res.writeHead(404).end();
  }
  res.setHeader("Content-Type", types[name.split(".").pop()] || "application/octet-stream");
  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:");
  fs.createReadStream(path.join(root, name)).pipe(res);
});

server.listen(0, "127.0.0.1", () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "tour-patch-"));
  execFile(chrome, [
    "--headless", "--disable-gpu", "--no-first-run", "--disable-background-networking",
    "--user-data-dir=" + profile, "--virtual-time-budget=10000", "--dump-dom",
    "http://127.0.0.1:" + server.address().port + "/",
  ], { timeout: 45000 }, (error, html) => {
    server.close();
    fs.rmSync(profile, { recursive: true, force: true });
    if (error) throw error;
    assert.deepEqual([...missing], []);
    assert.match(html, /<body>passed<\/body>/);
    console.log("Standalone campus, weather, season, map and saved walk passed");
  });
});
