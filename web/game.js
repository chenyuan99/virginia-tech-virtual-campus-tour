"use strict";
const $ = (s) => document.getElementById(s),
  canvas = $("scene"),
  panel = $("panel");
const places = [
  ["April 16 Memorial", -2, 94, 10, -2, 75, 0],
  ["Burruss Hall", -2, 133, 13, 7, 68, -0.137, 0.222],
  ["Patton Hall", 110, 124, 13, 109, 92, 0.031, 0.18],
  ["War Memorial Pylons", 181, -1, 15, 156, -1, 1.571],
  ["Newman Library", 241, -80, 18, 223, -80, 1.57],
  ["War Memorial Hall", 1, -129, 16, 0, -103, 3.142],
  ["Williams Hall", -128, 132, 18, -126, 104, 0],
  ["Pamplin Hall", -68, 193, 9, -68, 176, 0, 0.19],
  ["D2 · Dietrick Hall", -166, -293, 10, -166, -256, Math.PI, 0.108],
  ["Cassell Coliseum", -172, -548, 14, -172, -503, Math.PI, 0.185],
  ["Lane Stadium", -299, -873, 23, -323.43, -902.1, 0.698, 0.099],
  ["English Field", -814, -669, 13, -814, -697, 0, 0.08],
];
const notes = [
  "Remembrance on the Drillfield",
  "The bell tower and front steps",
  "Civil and Environmental Engineering",
  "The overlook above the field",
  "Campus library",
  "The southern edge of the Drillfield",
  "West of Burruss Hall",
  "Pamplin College of Business",
  "Climb the steps to the dining room",
  "Basketball arena and entrance plaza",
  "Walk across Worsham Field",
  "Baseball diamond and grandstand",
];
const burruss = places.find(([name]) => name === "Burruss Hall");
const home = () => ({ x: -2, y: 10, z: 2.04, yaw: 0, pitch: 0.132 });
let view = home(),
  world,
  playing = false,
  current = 0,
  target = 0,
  dirty = true,
  last = 0,
  step = 0,
  prev = 0,
  tick = 0,
  scale = 1;
const progress = walkProgress(places);
const saved = progress.load();
const resumeLabel = "Resume walking";
if (saved) {
  view = { ...saved.view, z: 2.04 };
  target = saved.target;
  $("start").lastElementChild.textContent = resumeLabel;
}
const visited = saved?.visited ?? new Set(),
  keys = new Set(),
  cl = (n, l, h) => Math.max(l, Math.min(h, n));
const seasonIcons = { Spring: "#blossom", Summer: "#sun", Autumn: "#maple", Winter: "#snow" };
let season;
const weather = campusWeather((preview) => {
  refreshSeason();
  dirty = true;
  if (!playing) return;
  syncClock();
  refreshTime();
  // Paint the selected preview immediately, even if Chrome throttles the next frame.
  if (preview) {
    weather.draw(performance.now(), view.yaw, softMotion, view.pitch);
    paintScene();
  }
});
function refreshSeason() {
  const mode = $("seasonMode").value;
  const next = Seasons.at(Date.now(), mode, weather.snow.ground > 0.45);
  if (!season || next.key !== season.key) dirty = true;
  if (season?.name !== next.name) {
    document.body.dataset.season = next.name;
    for (const icon of $("school").querySelectorAll("use"))
      icon.setAttribute("href", seasonIcons[next.name]);
  }
  season = next;
  $("seasonName").textContent = season.name + (mode ? " preview" : "");
}
$("seasonMode").onchange = () => {
  refreshSeason();
  if (playing) paintScene();
};
$("seasonMode").value = "";
refreshSeason();
// The date stays live even with the time slider held at a specific hour.
setInterval(refreshSeason, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshSeason();
});
const softMotion = matchMedia("(prefers-reduced-motion:reduce)").matches;
const mobile = matchMedia("(pointer:coarse),(max-width:700px)");
for (let i = 0; i < 19; i++) {
  const el = document.createElement("img");
  el.src = "leaf.svg";
  el.style.cssText =
    "left:" +
    ((i * 71 + 6) % 98) +
    "%;width:" +
    (12 + ((i * 7) % 24)) +
    "px;animation-duration:" +
    (11 + (i % 9)) +
    "s;animation-delay:-" +
    ((i * 7.379) % 18) +
    "s;filter:hue-rotate(" +
    ((i % 3) * 16 - 24) +
    "deg) saturate(1.3);opacity:" +
    (i % 2 ? 0.78 : 0.95);
  $("leaves").appendChild(el);
}
let audio,
  muted = true,
  volume,
  noise;
function tone(f, len = 0.34, loud = 0.07, delay = 0) {
  if (muted) return;
  const o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime + delay;
  o.frequency.value = f;
  o.connect(g).connect(volume);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(loud, t + 0.022);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.start(t);
  o.stop(t + len + 0.02);
}
function foot() {
  if (muted) return;
  const s = audio.createBufferSource(),
    f = audio.createBiquadFilter(),
    g = audio.createGain(),
    t = audio.currentTime;
  s.buffer = noise;
  f.frequency.value = 400 + Math.random() * 170;
  g.gain.setValueAtTime(0.28, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  s.connect(f).connect(g).connect(volume);
  s.start(t, Math.random());
  s.stop(t + 0.18);
}
$("sound").onclick = () => {
  if (!audio) {
    audio = new AudioContext();
    volume = audio.createGain();
    volume.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate);
    const a = noise.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    const wind = audio.createBufferSource(),
      f = audio.createBiquadFilter(),
      g = audio.createGain();
    wind.buffer = noise;
    wind.loop = true;
    f.frequency.value = 480;
    g.gain.value = 0.07;
    wind.connect(f).connect(g).connect(volume);
    wind.start();
    setInterval(() => {
      if (!document.hidden && !muted && Math.random() < 0.55) {
        const n = 1650 + Math.random() * 700;
        tone(n, 0.14, 0.009);
        tone(n * 1.17, 0.15, 0.01, 0.13);
      }
    }, 3600);
  }
  muted = !muted;
  audio.resume();
  volume.gain.setTargetAtTime(muted ? 0 : 0.63, audio.currentTime, 0.03);
  $("sound")
    .querySelector("use")
    .setAttribute("href", muted ? "#mute" : "#audio");
  $("sound").setAttribute("aria-label", muted ? "Turn on sound" : "Mute sound");
  tone(494);
  tone(660, 0.36, 0.06, 0.11);
};
if (!document.fullscreenEnabled) $("screen").hidden = true;
$("screen").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
let ready,
  loading = false,
  noticeTimer,
  tipTimer,
  run = false,
  drag = null,
  stick = null,
  dx = 0,
  dy = 0;
function notifyWalk(message) {
  clearTimeout(tipTimer);
  $("tip").textContent = "";
  clearTimeout(noticeTimer);
  $("toast").textContent = message;
  noticeTimer = setTimeout(() => ($("toast").textContent = ""), 2600);
}
const motion = motionLook($("motion"), notifyWalk);
function syncMotion() {
  motion.pause(document.hidden || panel.open || !$("timePanel").hidden || !!drag);
}
function clearInput() {
  motion.reset();
  keys.clear();
  dx = dy = 0;
  drag = stick = null;
  $("pad").firstElementChild.style.transform = "";
}
function saveWalk() {
  if (!playing) return;
  const ok = progress.save(view, visited, target);
  $("saveStatus").textContent = ok
    ? "Saved on this device · " +
      visited.size +
      " of " +
      places.length +
      " discovered"
    : "Storage unavailable · This walk is temporary";
}
window.addEventListener("pagehide", saveWalk);
setInterval(() => {
  if (playing && !document.hidden && !panel.open) saveWalk();
}, 2000);
// Load the player only after a deliberate visit. Removing the iframe stops
// playback even when the visitor switches directly to another dialog panel.
function openWebcam() {
  const fromMap = panel.open && !$("map").hidden;
  const back = $("camReturn");
  back.textContent = fromMap ? "Back to map" : "Back to walk";
  back.onclick = () => {
    if (!fromMap) return panel.close();
    show("map", true);
    $("mapCam").focus();
  };
  if (document.body.hasAttribute("data-standalone") || location.protocol === "file:" || !navigator.onLine) {
    $("camPlayer").textContent = "Open either link with an internet connection to watch the webcam.";
    return;
  }
  const player = document.createElement("iframe");
  player.title = "Virginia Tech live webcam at Burruss Hall";
  player.referrerPolicy = "strict-origin-when-cross-origin";
  player.allowFullscreen = true;
  player.src = "https://www.youtube-nocookie.com/embed/0nHBtKyTYSc?playsinline=1&cc_load_policy=1";
  $("camPlayer").replaceChildren(player);
}
function show(name, keepSelection = false) {
  if (name === "pausePanel") saveWalk();
  toggleTime(false);
  clearInput();
  if (name === "webcam") openWebcam();
  else $("camPlayer").replaceChildren();
  if (name === "map") {
    if (!keepSelection) current = target >= 0 ? target : 0;
    updateMap();
  }
  for (const el of panel.querySelectorAll("article"))
    el.hidden = el.id !== name;
  if (!panel.open) panel.showModal();
  if (name === "webcam") $("close").focus();
  panel.scrollTop = 0;
  syncMotion();
}
document
  .querySelectorAll("[data-show]")
  .forEach((b) => (b.onclick = () => show(b.dataset.show)));
$("close").onclick = $("resume").onclick = () => panel.close();
panel.onclick = (e) => {
  if (e.target === panel) {
    const r = panel.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      panel.close();
  }
};
panel.onclose = () => {
  $("camPlayer").replaceChildren();
  syncMotion();
  prev = 0;
  dirty = true;
};
const atlas = { left: -990, top: 231, size: 1350 };
const drawMinimap = campusMinimap(
  $("minimap").querySelector("canvas"), $("paper").querySelector("img"), atlas,
  () => { dirty = true; },
);
function position(el, x, y) {
  el.style.left = (100 * (x - atlas.left)) / atlas.size + "%";
  el.style.top = (100 * (atlas.top - y)) / atlas.size + "%";
}
// Offset crowded overview pins only. Zoom, guidance and discovery always use
// the actual entrance coordinates.
const overviewPins = {
  "April 16 Memorial": [-2, 54],
  "Burruss Hall": [-2, 166],
  "Pamplin Hall": [-114, 166],
  "Williams Hall": [-178, 69],
};
places.forEach(([name], i) => {
  const dot = document.createElement("button"),
    label = document.createElement("button");
  dot.className = "dot";
  dot.title = name;
  dot.setAttribute("aria-label", name);
  label.innerHTML = "<b></b><span>" + name + "</span>";
  label.onclick = dot.onclick = () => {
    current = i;
    updateMap();
  };
  $("places").append(label);
  $("paper").append(dot);
});
let zoomed = false;
$("zoomMap").onclick = () => {
  zoomed = !zoomed;
  updateMap();
};
function updateMap() {
  const [, x, y] = places[current];
  const left = cl((100 * (x - atlas.left)) / atlas.size, 25, 75),
    top = cl((100 * (atlas.top - y)) / atlas.size, 25, 75);
  $("paper").style.transform = zoomed
    ? "translate(" + (50 - 2 * left) + "%," + (50 - 2 * top) + "%) scale(2)"
    : "";
  $("counter").textContent =
    visited.size + " of " + places.length + " discovered";
  $("placeName").textContent = places[current][0];
  $("description").textContent = notes[current];
  $("mapCam").hidden = places[current] !== burruss;
  $("mapView").classList.toggle("closeup", zoomed);
  $("zoomMap").textContent = zoomed ? "Full campus" : "Zoom in";
  $("zoomMap").setAttribute("aria-pressed", zoomed);
  position($("you"), view.x, view.y);
  $("you").style.rotate = view.yaw + "rad";
  places.forEach((pl, i) => {
    let sym = visited.has(i) ? "✓" : String(i + 1),
      dot = document.querySelectorAll(".dot")[i],
      label = $("places").children[i];
    dot.textContent = sym;
    label.firstChild.textContent = sym;
    const [name, x, y] = pl;
    const pin = !zoomed && overviewPins[name];
    position(dot, ...(pin || [x, y]));
    for (const el of [dot, label]) {
      el.classList.toggle("selected", current === i);
      el.setAttribute("aria-pressed", current === i);
    }
  });
  $("track").textContent =
    playing && current === target ? "Stop guidance" : "Guide me";
}
$("track").onclick = () => {
  target = playing && current === target ? -1 : current;
  panel.close();
  start();
};
$("visit").onclick = () => {
  const [, x, y, r, a, b, yaw, pitch = 0.14] = places[current];
  view = { x: a, y: b, z: 2.04, yaw, pitch };
  target = current;
  panel.close();
  start();
};
// Read wall time instead of accumulating frames. The next frame after sleep,
// a paused walk or a background tab picks up the current time in Blacksburg.
const campusTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
function campusMinutes(now) {
  const parts = campusTime.formatToParts(now);
  const value = (type) => Number(parts.find((p) => p.type === type).value);
  return value("hour") * 60 + value("minute") + value("second") / 60;
}
let minutes = campusMinutes(Date.now()),
  live = true,
  lastSecond = -1;
function syncClock() {
  if (!live) return;
  const now = Date.now();
  const second = Math.floor(now / 1000);
  if (second === lastSecond) return;
  lastSecond = second;
  const previous = Math.floor(minutes);
  minutes = campusMinutes(now);
  if (Math.floor(minutes) !== previous) refreshTime();
  dirty = true;
}
function refreshTime() {
  const m = Math.floor(minutes),
    h = Math.floor(m / 60);
  const text =
    (h % 12 || 12) +
    ":" +
    String(m % 60).padStart(2, "0") +
    (h >= 12 ? " PM" : " AM");
  const icon =
    m < 330 || m >= 1150 ? "moon" : m < 425 || m >= 1020 ? "dusk" : "sun";
  $("clock")
    .querySelector("use")
    .setAttribute("href", "#" + weather.icon(icon));
  $("clock").querySelector("span").textContent = text;
  $("clock").setAttribute(
    "aria-label",
    (live ? "Blacksburg time, " : "Preview time, ") + text,
  );
  $("timeRange").value = m;
  $("timeRange").setAttribute("aria-valuetext", text);
  $("timeMode").textContent = live ? "Blacksburg · ET" : "Preview";
  $("cycle")
    .querySelector("use")
    .setAttribute("href", live ? "#pause" : "#play");
  $("cycle").querySelector("span").textContent = live
    ? "Hold time"
    : "Back to live";
  for (const b of $("times").children)
    b.setAttribute("aria-pressed", !live && m === +b.dataset.minute);
}
function toggleTime(open) {
  $("timePanel").hidden = !open;
  $("clock").setAttribute("aria-expanded", String(open));
  if (open) {
    clearInput();
    syncClock();
    refreshTime();
  }
  syncMotion();
}
function setTime(override = null) {
  live = override === null;
  minutes = override ?? campusMinutes(Date.now());
  lastSecond = -1;
  refreshTime();
  dirty = true;
}
$("clock").onclick = () => toggleTime($("timePanel").hidden);
$("cycle").onclick = () => setTime(live ? minutes : null);
$("timeRange").oninput = (e) => setTime(+e.target.value);
for (const b of $("times").children)
  b.onclick = () => setTime(+b.dataset.minute);
$("nightStart").onclick = () => {
  start(1320);
};
document.addEventListener("pointerdown", (e) => {
  if (!$("timePanel").hidden && !e.target.closest("#timePanel,#clock"))
    toggleTime(false);
});

function reset() {
  visited.clear();
  view = home();
  target = 0;
  run = false;
  $("run").classList.remove("on");
  $("toast").textContent = "";
  dirty = true;
  clearInput();
  step = 0;
  tick = 0;
}
$("reset").onclick = () => show("confirmReset");
$("startOver").onclick = () => {
  progress.clear();
  reset();
  panel.close();
  status();
};
$("exit").onclick = () => {
  saveWalk();
  playing = false;
  together.leave();
  motion.stop();
  $("seasonMode").value = "";
  weather.enable(false);
  panel.close();
  clearInput();
  $("toast").textContent = "";
  $("start").lastElementChild.textContent = resumeLabel;
  $("clock").hidden = true;
  $("welcome").hidden = false;
  document.body.classList.add("home");
  $("hud").hidden = $("pauseButton").hidden = true;
};
function load() {
  return (ready ??= World.load(canvas)
    .then((w) => (world = w))
    .catch((err) => {
      console.error(err);
      ready = null;
      return null;
    }));
}
async function start(override = null) {
  if (loading) return;
  loading = true;
  $("start").lastElementChild.textContent = "Loading campus…";
  const w = await load();
  loading = false;
  if (!w) {
    $("start").lastElementChild.textContent = "Retry loading";
    return;
  }
  $("welcome").hidden = true;
  document.body.classList.remove("home");
  $("hud").hidden = $("pauseButton").hidden = false;
  if (!playing) {
    const floor = w.floor(view.x, view.y);
    if (!w.can(view.x, view.y, floor)) view = home();
    else view.z = floor + 1.87;
    playing = true;
    setTime(override);
    weather.enable(true);
    $("clock").hidden = false;
    scale = w.gl ? 1 : 0.72;
    resize();
    tone(392);
    tone(523, 0.6, 0.08, 0.16);
    $("tip").textContent = mobile.matches
      ? "Left stick to walk · Swipe to look"
      : "WASD to walk · Drag to look · M for map";
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => ($("tip").textContent = ""), 5800);
  }
  dirty = true;
  prev = 0;
  status();
  saveWalk();
}
$("start").onclick = () => start();
// Anchor the interaction to the tower, using the same projection as both
// renderers. At the steps the tower can be above the visitor's field of view.
function positionWebcam() {
  const button = $("burrussCam");
  const x = burruss[1] - view.x,
    y = burruss[2] - view.y;
  const distance = Math.hypot(x, y);
  if (distance > 76 || (y < 0 && distance >= 14)) {
    button.hidden = true;
    return;
  }
  const { c, s, u, v, f, aspect } = world.projection(view, innerWidth, innerHeight);
  const forward = x * s + y * c,
    height = 10 - view.z;
  const depth = forward * v + height * u;
  const dx = ((x * c - y * s) * f) / depth;
  const dy = ((height * v - forward * u) * f * aspect) / depth;
  const visible = depth > 0 && Math.abs(dx) < 1 && Math.abs(dy) < 1;
  button.hidden = !visible && distance >= 14;
  if (button.hidden) return;
  // Leave the stone inscription clear. On phones there is room above the
  // building, while wider screens have space beside the tower.
  const portrait = innerHeight > innerWidth * 1.2;
  const side = !visible || dx < .22 ? 1 : -1;
  const offset = portrait ? 0 : side * Math.min(300, innerWidth * .25);
  const center = (visible ? 1 + dx : 1) * innerWidth / 2;
  button.style.left = cl(center + offset, 88, innerWidth - 88) + "px";
  button.style.top = portrait
    ? "max(186px, 28%)"
    : cl(visible ? 25 - dy * 50 : 40, 32, 53) + "%";
}
function status() {
  positionWebcam();
  const count = visited.size;
  let near = 1e3,
    loc =
      view.y < -502
        ? "Athletics district"
        : view.y < -210
          ? "South Campus"
          : "The Drillfield";
  if (Math.abs(view.x + 166) < 12 && view.y < -293 && view.y > -320)
    loc = "D2 · Dietrick Hall";
  if (Math.hypot(view.x + 299, view.y + 873) < 76) loc = "Lane Stadium";
  if (Math.hypot(view.x + 814, view.y + 710) < 71) loc = "English Field";
  for (const [i, [name, x, y, r]] of places.entries()) {
    let dist = Math.hypot(x - view.x, y - view.y);
    if (dist < near && dist < 1.8 * r) {
      loc = name;
      near = dist;
    }
    if (dist < r && !visited.has(i)) {
      visited.add(i);
      $("tip").textContent = "";
      $("toast").textContent =
        visited.size === places.length
          ? "All " + places.length + " landmarks discovered!"
          : name + " discovered";
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => ($("toast").textContent = ""), 3400);
      tone(523);
      tone(659, 0.38, 0.07, 0.105);
      tone(784, 0.6, 0.09, 0.22);
    }
  }
  if (target >= 0 && visited.has(target)) {
    const [, x, y, r] = places[target];
    if (Math.hypot(view.x - x, view.y - y) < r) {
      let next = -1;
      for (let offset = 1; offset < places.length; offset++) {
        const id = (target + offset) % places.length;
        if (!visited.has(id)) {
          next = id;
          break;
        }
      }
      target = next;
    }
  }
  if (visited.size !== count) saveWalk();
  $("where").textContent = loc;
  $("found").textContent = visited.size + " / " + places.length + " discovered";
  $("guide").hidden = target < 0;
  if (target >= 0) {
    const [name, x, y] = places[target],
      a = Math.atan2(x - view.x, y - view.y) - view.yaw;
    $("needle").style.transform = "rotate(" + a + "rad)";
    $("destination").textContent =
      name + " · " + Math.round(Math.hypot(x - view.x, y - view.y)) + " m";
  }
}
function resize() {
  if (!world) return;
  const dpr =
    Math.min(
      devicePixelRatio || 1,
      1.65,
      Math.sqrt((world.gl ? 2150000 : 880000) / (innerWidth * innerHeight)),
    ) * scale;
  canvas.width = Math.ceil(innerWidth * dpr);
  canvas.height = Math.ceil(innerHeight * dpr);
  dirty = true;
}
window.addEventListener("resize", resize);
window.addEventListener("blur", () => {
  clearInput();
  motion.pause(true);
});
window.addEventListener("focus", syncMotion);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    saveWalk();
    prev = 0;
    clearInput();
    audio?.suspend();
  } else if (!muted) audio?.resume();
  syncMotion();
});
window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (
    (e.target === $("conditions") || e.target === $("seasonMode")) &&
    e.code !== "Escape"
  )
    return;
  if (playing && !panel.open && e.code === "KeyT") {
    toggleTime($("timePanel").hidden);
    return;
  }
  if (!$("timePanel").hidden) {
    if (e.code === "Escape") {
      toggleTime(false);
      $("clock").focus();
      return;
    }
    if (e.target === $("timeRange") && e.code.startsWith("Arrow")) return;
    if (["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"].includes(e.code))
      toggleTime(false);
  }
  if (e.code === "KeyM") {
    panel.open && !$("map").hidden ? panel.close() : show("map");
    return;
  }
  if (panel.open) {
    if (e.code === "KeyP") panel.close();
    if (e.code === "KeyC" && !$("map").hidden && !$("mapCam").hidden)
      show("webcam");
    return;
  }
  if (!playing) {
    if (e.code === "Enter" && document.activeElement === document.body) start();
    return;
  }
  if (e.code === "KeyC" && !$("burrussCam").hidden && $("timePanel").hidden) {
    show("webcam");
    return;
  }
  if (e.code === "Escape" || e.code === "KeyP") {
    e.preventDefault();
    show("pausePanel");
    return;
  }
  if (e.code.startsWith("Arrow")) e.preventDefault();
  keys.add(e.code);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
canvas.onpointerdown = (e) => {
  if (!playing || drag) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  syncMotion();
};
canvas.onpointermove = (e) => {
  if (drag?.id !== e.pointerId) return;
  view.yaw -= ((e.clientX - drag.x) * 3.35) / innerWidth;
  view.pitch = cl(
    view.pitch + ((e.clientY - drag.y) * 2.27) / innerHeight,
    -1.27,
    1.25,
  );
  drag.x = e.clientX;
  drag.y = e.clientY;
  dirty = true;
};
canvas.onlostpointercapture = () => {
  drag = null;
  syncMotion();
};
$("pad").onpointerdown = (e) => {
  stick = e.pointerId;
  $("pad").setPointerCapture(stick);
  joystick(e);
};
function joystick(e) {
  if (e.pointerId !== stick) return;
  let b = $("pad").getBoundingClientRect(),
    x = e.clientX - b.left - b.width / 2,
    y = e.clientY - b.top - b.height / 2,
    f = Math.max(32, Math.hypot(x, y));
  dx = x / f;
  dy = -y / f;
  $("pad").firstElementChild.style.transform =
    "translate(" + dx * 32 + "px," + -dy * 32 + "px)";
}
$("pad").onpointermove = joystick;
$("pad").onlostpointercapture = () => {
  stick = null;
  dx = dy = 0;
  $("pad").firstElementChild.style.transform = "";
};
$("run").onclick = () => {
  run = !run;
  $("run").classList.toggle("on", run);
};
const k = (a) => +keys.has(a);
let slow = 0,
  fast = 0,
  frames = 0,
  sampleMs = 0;
function paintScene() {
  const light = Sky.light(minutes / 60, weather.current);
  light.season = season;
  light.snow = weather.snow;
  if (!world.gl) canvas.style.opacity = String(1 - light.mist * 0.43);
  if (!world.gl)
    canvas.style.filter =
      "brightness(" +
      (1 - light.overcast * 0.24) +
      ") saturate(" +
      (1 - light.overcast * 0.35) +
      ")";
  const guests = together.guests();
  world.draw(view, light, guests);
  drawMinimap(view, places, visited, target, guests);
  Sky.draw(view, light, canvas.width, canvas.height);
}
function frame(t) {
  requestAnimationFrame(frame);
  if (panel.open || document.hidden) return;
  if (!playing) {
    if (season.name === "Winter") weather.drawWelcomeSnow(t, softMotion);
    return;
  }
  syncClock();
  weather.draw(t, view.yaw, softMotion, view.pitch);
  const delta = prev ? t - prev : 16;
  prev = t;
  const dt = Math.min(0.085, delta * 0.001);
  if (motion.apply(view, dt)) dirty = true;
  const fw = k("KeyW") + k("ArrowUp") - k("KeyS") - k("ArrowDown") + dy;
  const side = k("KeyD") - k("KeyA") + dx,
    turn = k("KeyE") - k("KeyQ") + k("ArrowRight") - k("ArrowLeft");
  if (turn) {
    view.yaw += turn * 1.98 * dt;
    dirty = true;
  }
  if (fw || side) {
    const speed = run || k("ShiftLeft") || k("ShiftRight") ? 12 : 5.75;
    const d = (dt * speed) / Math.max(1, Math.hypot(fw, side)),
      s = Math.sin(view.yaw),
      c = Math.cos(view.yaw);
    const a = (c * side + s * fw) * d,
      b = (c * fw - s * side) * d,
      num = Math.ceil(Math.hypot(a, b) / 0.19) || 1;
    const x = view.x,
      y = view.y;
    for (let i = 0; i < num; i++) {
      if (world.can(view.x + a / num, view.y, world.floor(view.x, view.y)))
        view.x += a / num;
      if (world.can(view.x, view.y + b / num, world.floor(view.x, view.y)))
        view.y += b / num;
    }
    step += Math.hypot(x - view.x, y - view.y);
    if (step - tick > 2.1) {
      foot();
      tick = step;
    }
    dirty = true;
  }
  together.frame(t, dt);
  const height =
    world.floor(view.x, view.y) +
    1.87 +
    (softMotion ? 0 : 0.042 * Math.sin(step * 3));
  if (Math.abs(view.z - height) > 0.002) {
    view.z += (height - view.z) * Math.min(1, dt * 16);
    dirty = true;
  }
  if (dirty) {
    if (delta > 33) {
      slow++;
      fast = 0;
    } else if (delta < 20) {
      fast++;
      slow = Math.max(0, slow - 1);
    }
    if (world.gl && slow > 7 && scale > 0.55) {
      scale = Math.max(0.54, scale * 0.82);
      resize();
      slow = 0;
    }
    if (world.gl && fast > 140 && scale < 1) {
      scale = Math.min(1, scale + 0.08);
      resize();
      fast = 0;
    }
    if (t - last > 75 || (!fw && !side && !turn)) {
      status();
      last = t;
    }
    paintScene();
    if (delta < 150) {
      frames++;
      sampleMs += delta;
    }
    if (sampleMs > 500 || !$("stats").textContent) {
      $("stats").textContent =
        (world.gl ? "WebGL + WASM" : "WASM") +
        " · " +
        Math.round((1000 * frames) / Math.max(sampleMs, 1)) +
        " fps · " +
        canvas.width +
        " × " +
        canvas.height;
      frames = sampleMs = 0;
    }
    dirty = false;
  }
}
requestAnimationFrame(frame);
window.addEventListener("load", load);
window.addEventListener("keydown", (e) => {
  if (
    e.code === "KeyF" &&
    playing &&
    !panel.open &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.repeat
  ) {
    const el = $("stats");
    el.hidden = !el.hidden;
  }
});

function meetFriend([x, y, yaw]) {
  // Prefer an approach behind the friend, facing them. Check the same
  // terrain and obstacles as walking, including the steps at Dietrick.
  for (let i = 0; i < 12; i++) {
    const angle = yaw + (i * Math.PI) / 6;
    const a = x - Math.sin(angle) * 3, b = y - Math.cos(angle) * 3;
    const floor = world.floor(a, b);
    if (!world.can(a, b, world.floor(x, y))) continue;
    view = { x: a, y: b, z: floor + 1.87, yaw: angle, pitch: -0.12 };
    clearInput();
    panel.close();
    status();
    saveWalk();
    dirty = true;
    return true;
  }
  return false;
}

// The standalone build omits the room client entirely.
const together = window.walkTogether?.({
  getView: () => view,
  begin: async () => {
    if (!playing) await start();
    return playing;
  },
  meet: meetFriend,
  redraw: () => (dirty = true),
  notify: notifyWalk,
  show,
  position,
}) ?? { leave() {}, frame() {}, guests: () => [] };
