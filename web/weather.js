function campusWeather(redraw) {
  const el = (id) => document.getElementById(id);
  const picker = el("conditions");
  const offline =
    !!window.files ||
    location.protocol === "file:" ||
    document.body.hasAttribute("data-standalone");
  if (offline) {
    el("defaultWeather").textContent = "Default";
    el("weatherSource").hidden = el("weatherCredit").hidden = true;
    el("weatherReset").textContent = "Choose Default to reset the weather.";
  }
  const snow = Snow.create();
  let pack = snow.sample();
  function updateSnow() {
    const next = snow.sample();
    const percent = Math.round(next.ground * 100);
    const changing =
      next.trend > 0 ? "Building up" : next.trend < 0 ? "Melting" : "Settled";
    const visible =
      next.ground > 0 || next.roofs > 0 || next.trees > 0 || current.snow;
    el("snowStatus").hidden = !visible;
    if (visible) {
      el("snowLabel").textContent =
        (next.preview ? "Preview" : "Snow cover") + " · " + changing;
      el("snowValue").textContent = percent + "%";
      el("snowMeter").value = percent;
    }
    const changed =
      pack.ground !== next.ground ||
      pack.roofs !== next.roofs ||
      pack.trees !== next.trees;
    pack = next;
    return changed;
  }
  const precipitation = el("precipitation");
  const welcomeSnow = el("welcomeSnow");
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
  });
  const previews = {
    Clear: { clouds: 0 },
    Overcast: { clouds: 1 },
    Rain: { rain: true, clouds: 1, wind: 9, direction: 245, mist: 0.2 },
    Snow: { snow: true, clouds: 1, wind: 6, direction: 50, mist: 0.44, intensity: 1 },
    Fog: { clouds: 0.9, mist: 1 },
    Thunderstorm: {
      storm: true,
      rain: true,
      clouds: 1,
      wind: 17,
      direction: 300,
      mist: 0.36,
      intensity: 1,
    },
  };
  const titleSnow = { ...previews.Snow, wind: 3, intensity: 0.8 };
  const fallback = { clouds: 0.35 };
  let report = null,
    current = fallback,
    active = false;
  let nextCheck = 0,
    pending = false,
    lastFrame = 0;
  function recent(r) {
    return (
      r?.station === "KBCB" &&
      Number.isFinite(r.at) &&
      Number.isFinite(r.clouds) &&
      r.clouds >= 0 &&
      r.clouds <= 1 &&
      r.at <= Date.now() + 300000 &&
      Date.now() - r.at < 90 * 60000
    );
  }
  function update(preview = false) {
    const mode = picker.value;
    if (!recent(report)) report = null;
    current = previews[mode] || report || fallback;
    const temp = report?.degrees != null ? report.degrees + "°F" : "";
    const wind = report?.wind != null ? report.wind + " mph wind" : "";
    el("temperature").textContent = mode ? "" : temp;
    const sky = offline
      ? "Partly cloudy"
      : report?.kind || (pending ? "Checking weather…" : "Weather unavailable");
    el("weatherName").textContent = mode ? mode + " preview" : sky;
    const observation = el("observation");
    if (offline) observation.textContent = "Simulated weather";
    else if (mode) observation.textContent = "Select Live to follow campus weather.";
    else if (report) {
      observation.textContent = [temp, wind, "KBCB · " + clock.format(report.at) + " ET"]
        .filter(Boolean)
        .join(" · ");
    } else {
      observation.textContent = pending ? "Virginia Tech Airport" : "Using the default sky";
    }
    updateSnow();
    precipitation.hidden = !(active && (current.rain || current.snow));
    lastFrame = 0;
    redraw(preview);
  }
  async function refresh() {
    if (!active || pending || document.hidden) return;
    const now = Date.now();
    if (report && !recent(report)) update();
    if (now < nextCheck) return;
    pending = true;
    nextCheck = now + 5 * 60000;
    if (!report) update();
    try {
      const response = await fetch("/api/weather", {
        signal: AbortSignal.timeout(11000),
      });
      if (!response.ok) throw Error("Weather unavailable");
      const value = await response.json();
      if (recent(value) && (!report || value.at >= report.at)) {
        snow.receive(value);
        report = value;
      }
    } catch {
      // Preserve a recent, timestamped observation through brief outages.
    } finally {
      pending = false;
      if (!report) nextCheck = now + 60000;
      update();
    }
  }
  picker.onchange = () => {
    snow.select(picker.value);
    update(true);
  };
  setInterval(() => {
    if (active && !document.hidden && updateSnow()) redraw(false);
  }, 1000);
  if (!offline) {
    setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", () => {
      if (!report) {
        nextCheck = 0;
        refresh();
      }
    });
  }
  function enable(on) {
    active = on;
    picker.value = "";
    snow.select("");
    update();
    if (on && !offline) refresh();
  }
  function icon(defaultIcon) {
    return current.storm
      ? "storm"
      : current.snow
        ? "snow"
        : current.rain
          ? "rain"
          : current.mist > 0.4
            ? "mist"
            : current.clouds >= 0.4
              ? "cloud"
              : defaultIcon;
  }

  // A separate transparent canvas keeps snow and rain moving without drawing
  // the entire campus on every animation frame while the walker stands still.
  const drops = Array.from({ length: 1800 }, () => ({
    x: Math.random(),
    y: Math.random(),
    z: Math.random(),
    size: Math.random(),
    phase: Math.random() * Math.PI * 2,
  }));
  // Bake a soft edge once. Most flakes are distant specks, with occasional
  // out-of-focus aggregates crossing the foreground.
  function sprite(core) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 32;
    const paint = tile.getContext("2d");
    const gradient = paint.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, "white");
    gradient.addColorStop(core, "rgba(249,253,255,.92)");
    gradient.addColorStop(1, "rgba(229,242,255,0)");
    paint.fillStyle = gradient;
    paint.fillRect(0, 0, 32, 32);
    return tile;
  }
  let sharp, soft, lastYaw, lastPitch;
  function drawParticles(canvas, conditions, t, yaw, reduced, pitch = 0) {
    if (canvas.hidden) return;
    const w = Math.min(innerWidth, 1440),
      h = Math.round((w * innerHeight) / innerWidth);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      lastFrame = 0;
    }
    if (lastFrame && (reduced || t - lastFrame < 32)) return;
    const dt = lastFrame ? Math.min(0.08, (t - lastFrame) / 1000) : 0;
    const pan = dt ? Math.sin(yaw - lastYaw) * w * .64 : 0;
    const tilt = dt ? (pitch - lastPitch) * h * .82 : 0;
    lastYaw = yaw;
    lastPitch = pitch;
    lastFrame = t;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    const { wind = 0, direction = 0, snow, rain, intensity = 0.65 } = conditions;
    // The campus mesh is rotated 42 degrees clockwise from geographic north.
    const crosswind =
      -Math.sin(((direction + 42) * Math.PI) / 180 - yaw) * Math.min(25, wind);
    if (snow && !sharp) {
      sharp = sprite(.51);
      soft = sprite(.09);
    }
    const count = snow
      ? Math.min(drops.length, Math.max(240, (w * h) / 820) * (intensity + .08))
      : Math.min(700, Math.max(90, (w * h) / 1800) * (intensity + .2));
    const gust = 1 + .24 * Math.sin(t / 1860) + .13 * Math.sin(t / 611);
    ctx.strokeStyle = "#dbedff";
    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      const flake = snow && (!rain || i % 2 === 0);
      const close = flake ? .16 + .84 * d.z ** 3 : .28 + .72 * d.z;
      const wave = d.phase + t * (.00085 + d.size * .0011);
      const speed = flake ? (119 + 71 * d.size + 13 * Math.cos(wave)) * close : 850 * close;
      const drift = flake
        ? (crosswind * 12 * gust + 47 * Math.sin(wave)) * close
        : crosswind * 11 * close;
      d.x += (drift * dt - (flake ? pan : 0)) / w;
      d.y += (speed * dt + (flake ? tilt : 0)) / h;
      d.x -= Math.floor(d.x);
      d.y -= Math.floor(d.y);
      const x = d.x * w,
        y = d.y * h;
      if (flake) {
        const diameter = 1.2 + close * (3.1 + 7 * d.size * intensity);
        const width = diameter * (.81 + .15 * Math.sin(wave));
        ctx.globalAlpha = (.23 + .55 * d.z) * (diameter > 7 ? .76 : 1);
        ctx.drawImage(diameter > 7 ? soft : sharp, x - width / 2, y - diameter / 2, width, diameter);
      } else {
        ctx.globalAlpha = .46 * close;
        ctx.beginPath();
        ctx.lineWidth = 0.4 + close;
        ctx.moveTo(x, y);
        ctx.lineTo(x + drift * 0.022, y + speed * 0.022);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  return {
    enable,
    icon,
    draw(t, yaw, reduced, pitch) {
      drawParticles(precipitation, current, t, yaw, reduced, pitch);
    },
    drawWelcomeSnow(t, reduced) {
      drawParticles(welcomeSnow, titleSnow, t, 0, reduced);
    },
    get snow() {
      return pack;
    },
    get current() {
      return current;
    },
  };
}
