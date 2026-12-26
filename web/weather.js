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
  const canvas = el("precipitation");
  const ctx = canvas.getContext("2d");
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
  });
  const previews = {
    Clear: { clouds: 0 },
    Overcast: { clouds: 1 },
    Rain: { rain: true, clouds: 1, wind: 9, direction: 245, mist: 0.2 },
    Snow: { snow: true, clouds: 1, wind: 4, direction: 50, mist: 0.34 },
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
    canvas.hidden = !(active && (current.rain || current.snow));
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
  const drops = Array.from({ length: 700 }, () => ({
    x: Math.random(),
    y: Math.random(),
    z: Math.random(),
    phase: Math.random() * Math.PI * 2,
  }));
  function draw(t, yaw, reduced) {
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
    lastFrame = t;
    ctx.clearRect(0, 0, w, h);
    const { wind = 0, direction = 0, snow, rain, intensity = 0.65 } = current;
    // The campus mesh is rotated 42 degrees clockwise from geographic north.
    const crosswind =
      -Math.sin(((direction + 42) * Math.PI) / 180 - yaw) * Math.min(25, wind);
    const count = Math.min(
      drops.length,
      Math.max(90, (w * h) / 1800) * (intensity + 0.2),
    );
    ctx.fillStyle = "#fffaff";
    ctx.strokeStyle = "#dbedff";
    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const d = drops[i],
        close = 0.28 + d.z * 0.72;
      const flake = snow && (!rain || i % 2 === 0);
      const speed = (flake ? 95 : 850) * close;
      const drift =
        close *
        (crosswind * 11 + (flake ? 36 * Math.sin(d.phase + t / 800) : 0));
      d.x = (d.x + (drift * dt) / w + 1) % 1;
      d.y = (d.y + (speed * dt) / h) % 1;
      const x = d.x * w,
        y = d.y * h;
      ctx.globalAlpha = (flake ? 0.83 : 0.46) * close;
      ctx.beginPath();
      if (flake) {
        ctx.arc(x, y, 2.75 * close, 0, Math.PI * 2);
        ctx.fill();
      } else {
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
    draw,
    get snow() {
      return pack;
    },
    get current() {
      return current;
    },
  };
}
