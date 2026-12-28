// Measure the actual tour markup and CSS in Chrome, without a live room or network.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");

const chrome = process.env.CHROME_BIN || (process.env.GITHUB_ACTIONS && "google-chrome");
if (!chrome) {
  console.log("Set CHROME_BIN to run the browser layout checks locally");
  process.exit(0);
}

const html = fs.readFileSync("web/index.html", "utf8");
const hud = html.slice(html.indexOf('<section id="hud"'), html.indexOf('<article id="together"')) + "</dialog>";
const game = fs.readFileSync("web/game.js", "utf8");
const stops = game.slice(game.indexOf("const places ="), game.indexOf("const home ="));
const map = game.slice(game.indexOf("const atlas ="), game.indexOf('$("track").onclick'));
const minimap = fs.readFileSync("web/minimap.js", "utf8");
const sizes = [[390, 844], [470, 674], [568, 320], [844, 390], [1080, 500], [1280, 800]];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tour-hud-"));
try {
  const file = path.join(dir, "test.html");
  const css = pathToFileURL(path.resolve("web/style.css")).href;
  fs.writeFileSync(file, `<!doctype html><body><script>
    const sizes = ${JSON.stringify(sizes)};
    const frames = sizes.map(([width, height]) => {
      const frame = document.createElement("iframe");
      frame.width = width;
      frame.height = height;
      frame.srcdoc = '<!doctype html><link rel="stylesheet" href="${css}">' + ${JSON.stringify(hud)};
      document.body.append(frame);
      return frame;
    });
    function checkMap(document) {
      const $ = id => document.getElementById(id);
      const visited = new Set(), view = { x: -2, y: 10, yaw: 0 };
      const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      const target = 0, playing = false;
      let current = 0;
      ${stops}
      ${minimap}
      ${map}
      $("map").hidden = false;
      $("panel").showModal();
      const errors = [];
      for (const name of ["Patton Hall", "Pamplin Hall"]) {
        const dot = document.querySelector('.dot[title="' + name + '"]');
        dot.click();
        const label = $("places").querySelector(".selected");
        if (!label.textContent.includes(name) || $("placeName").textContent !== name)
          errors.push(name + " selection");
        for (const mode of ["overview", "zoom"]) {
          const a = dot.getBoundingClientRect(), paper = $("mapView").getBoundingClientRect();
          if (a.top < paper.top || a.right > paper.right || !a.width)
            errors.push(name + " clipped in " + mode);
          for (const other of document.querySelectorAll(".dot")) {
            if (dot === other) continue;
            const b = other.getBoundingClientRect();
            if (Math.hypot(a.x - b.x, a.y - b.y) < a.width - 0.1)
              errors.push(name + " overlaps " + other.title + " in " + mode);
          }
          $("zoomMap").click();
        }
      }
      return errors;
    }
    window.onload = async () => {
      const results = [];
      for (const frame of frames) {
        const doc = frame.contentDocument;
        const el = id => doc.getElementById(id);
        for (const id of ["hud", "clock", "pauseButton", "motion"]) el(id).hidden = false;
        el("found").textContent = el("found").textContent.replace("landmarks", "discovered");
        el("destination").textContent = "April 16 Memorial · 84 m";
        el("roomCount").textContent = "2/4";
        for (const group of [false, true]) {
          el("roomBadge").hidden = !group;
          el("where").textContent = group ? "War Memorial Pylons" : "The Drillfield";
          doc.body.offsetWidth;
          await doc.fonts.ready;
          const rect = id => el(id).getBoundingClientRect();
          results.push([+frame.width, +frame.height, group, rect("progress"),
            rect("roomBadge"), rect("guide"), rect("clock"), rect("pad"), rect("minimap")]);
        }
        results.at(-1).push(checkMap(doc));
      }
      document.body.textContent = JSON.stringify(results);
    };
  </script>`);
  const output = execFileSync(chrome, [
    "--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run",
    "--user-data-dir=" + dir, "--virtual-time-budget=3000", "--dump-dom", pathToFileURL(file).href,
  ], { encoding: "utf8", timeout: 30000 });
  const results = JSON.parse(output.match(/<body>(\[.*\])<\/body>/)[1]);
  assert.equal(results.length, sizes.length * 2);
  for (const [w, h, group, card, badge, guide, clock, pad, dial, errors] of results) {
    const label = w + "x" + h + (group ? " group" : " solo");
    assert.ok(dial.width >= 64 && Math.abs(dial.width - dial.height) < 1, label + " round minimap");
    assert.ok(dial.left >= 0 && dial.bottom <= h, label + " minimap on screen");
    for (const other of [card, badge, guide, pad]) {
      assert.ok(dial.left >= other.right || dial.right <= other.left ||
        dial.top >= other.bottom || dial.bottom <= other.top, label + " minimap clearance");
    }
    assert.ok(guide.height > 0 && guide.height < 60, label + " compact guide");
    assert.ok(Math.abs(guide.left + guide.right - w) < 2, label + " centered");
    if (group) {
      assert.deepEqual(errors, [], label + " map " + errors);
      assert.ok(badge.top >= card.bottom + 7, label + " badge clears location");
      assert.ok(badge.left === card.left && badge.width > 0, label + " aligned badge");
    } else assert.equal(badge.width, 0);
    if (h <= 560 && w > h) {
      assert.ok(Math.abs(h - guide.bottom - 12) < 1, label + " bottom anchor");
      assert.ok(guide.left > pad.right, label + " joystick clearance");
    } else if (w <= 640) {
      assert.ok(guide.top > Math.max(clock.bottom, badge.bottom, card.bottom), label + " guide clearance");
    }
    console.log(label, "guide height", guide.height, "badge gap", group ? badge.top - card.bottom : "-");
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
