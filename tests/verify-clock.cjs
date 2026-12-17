// Run the client clock in a different host time zone, without a browser or network.
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
process.env.TZ = "Asia/Tokyo";
let now = Date.parse("2026-01-01T05:00:00Z");
const elements = {};
function $(id) {
  return (elements[id] ??= {
    children: [],
    querySelector: (name) => $(id + " " + name),
    setAttribute(name, value) {
      this[name] = value;
    },
  });
}
const code = fs.readFileSync("web/game.js", "utf8");
const { syncClock, setTime, read } = vm.runInNewContext(
  code.slice(
    code.indexOf("const campusTime ="),
    code.indexOf('document.addEventListener("pointerdown"'),
  ) + "\n;({syncClock, setTime, read: () => minutes})",
  {
    $,
    Date: { now: () => now },
    dirty: false,
    weather: { icon: (name) => name },
    start: (minute) => setTime(minute),
  },
);
function check(timestamp, expected, label) {
  now = Date.parse(timestamp);
  syncClock();
  assert.equal(read(), expected);
  assert.equal($("clock span").textContent, label);
}
setTime();
check("2026-01-01T05:00:00Z", 0, "12:00 AM");
check("2026-03-08T06:59:59Z", 119 + 59 / 60, "1:59 AM");
check("2026-03-08T07:00:00Z", 180, "3:00 AM");
check("2026-07-04T16:00:00Z", 720, "12:00 PM");
check("2026-11-01T05:59:59Z", 119 + 59 / 60, "1:59 AM");
check("2026-11-01T06:00:00Z", 60, "1:00 AM");
$("cycle").onclick();
check("2026-11-01T19:42:00Z", 60, "1:00 AM");
$("cycle").onclick();
assert.equal(read(), 882);
$("nightStart").onclick();
check("2026-11-01T20:00:00Z", 1320, "10:00 PM");
$("timeRange").oninput({ target: { value: "0" } });
check("2026-11-01T20:00:01Z", 0, "12:00 AM");
$("cycle").onclick();
assert.equal($("clock span").textContent, "3:00 PM");
console.log("Blacksburg time, DST, manual previews and live resync passed");
