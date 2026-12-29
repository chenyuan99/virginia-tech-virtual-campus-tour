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
  const waitFor = async (ready, message) => {
    const deadline = performance.now() + 15000;
    while (!ready()) {
      check(performance.now() < deadline, message);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };
  const select = (id, value) => {
    get(id).value = value;
    get(id).dispatchEvent(new Event("change"));
  };
  check(get("openRoom").hidden && get("manageRoom").hidden, "Group controls visible");
  const label = get("buildVersion");
  check(label.offsetWidth && /^\d{4}\.\d{2}\.\d{2}\.[a-f0-9]{4}$/.test(label.textContent), "Build label missing");
  const box = label.getBoundingClientRect();
  check(Math.abs(box.left + box.right - frame.clientWidth) < 2 && frame.clientHeight - box.bottom <= 10,
    "Build label should be at the bottom center");
  check(get("start").textContent.trim() === "Start walking", "Incorrect first visit label");
  get("start").click();
  await waitFor(() => {
    check(!get("start").textContent.includes("Retry"), "Campus failed to load");
    return !get("hud").hidden;
  }, "Timed out loading campus");
  check(!label.offsetWidth, "Build label visible during walk");
  get("clock").click();
  check(get("conditions").selectedOptions[0].textContent === "Default", "Live weather offered");
  select("conditions", "Snow");
  check(!get("precipitation").hidden, "No snow preview");
  select("conditions", "");
  check(get("precipitation").hidden, "Weather reset failed");
  select("seasonMode", "Spring");
  check(doc.body.dataset.season === "Spring", "Season selection failed");
  get("clock").click();
  const mini = get("minimap");
  check(mini.offsetWidth > 0, "No minimap while walking");
  mini.click();
  check(get("panel").open && !get("map").hidden, "Minimap did not open campus map");
  check(get("places").children.length === 12, "Map stops missing");
  get("places").children[1].click();
  check(!get("mapCam").hidden, "Burruss webcam action missing");
  get("mapCam").click();
  check(!get("webcam").hidden && !get("camPlayer").querySelector("iframe"), "Standalone embedded a remote player");
  get("camReturn").click();
  check(!get("map").hidden && get("placeName").textContent === "Burruss Hall", "Map selection lost");
  get("places").children[10].click();
  check(get("mapCam").hidden, "Webcam offered at Lane Stadium");
  get("visit").click();
  await waitFor(() => get("where").textContent === "Lane Stadium", "Map travel failed");
  get("pauseButton").click();
  get("exit").click();
  check(get("start").textContent.trim() === "Resume walking", "Resume label missing on exit");
  check(!mini.offsetWidth, "Minimap remained on start screen");
  await new Promise((resolve) => {
    frame.onload = resolve;
    frame.contentWindow.location.reload();
  });
  check(frame.contentDocument.getElementById("start").textContent.trim() === "Resume walking", "Walk not saved");
}

const missing = new Set();
let browser, result;
const types = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", wasm: "application/wasm" };
const server = http.createServer((req, res) => {
  if (req.url === "/") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.end(`<!doctype html><iframe width="800" height="500" src="index.html?software=1"></iframe>
      <script>
        const report = (body) => fetch("/result", { method: "POST", body });
        onload = () => (${smoke})().then(
          () => report("passed"),
          (error) => report(error.stack || String(error))
        );
      </script>`);
  }
  // Chrome's virtual clock can outrun mesh decoding and WebAssembly compilation.
  // Keep the browser alive until the test explicitly reports its result.
  if (req.method === "POST" && req.url === "/result") {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      result = body;
      res.writeHead(204).end();
      browser.kill();
    });
    return;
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
  browser = execFile(chrome, [
    "--headless", "--disable-gpu", "--no-first-run", "--disable-background-networking",
    "--user-data-dir=" + profile,
    "http://127.0.0.1:" + server.address().port + "/",
  ], { timeout: 45000 }, (error) => {
    server.close();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
    if (result === undefined)
      throw error || Error("Chrome exited before reporting the standalone test result");
    assert.deepEqual([...missing], []);
    assert.equal(result, "passed", result);
    console.log("Standalone campus, weather, season, map and saved walk passed");
  });
});
