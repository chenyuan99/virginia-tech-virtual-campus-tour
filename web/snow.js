// Snow is simulated from KBCB weather, never from a player's location.
// Each surface holds a separate depth (model cm). Full visual cover requires
// less snow on branches than on roofs, and more on the rough grass.
const Snow = (() => {
  const hour = 3600000;
  const key = "vt-campus-tour:snow:v1";
  const empty = () => ({ ground: 0, trees: 0, roofs: 0 });
  const surfaces = ["ground", "trees", "roofs"];
  const limit = (x, max = 1) => Math.max(0, Math.min(max, x));

  function advance(depth, weather, hours) {
    if (hours <= 0) return { ...depth };
    const temp = weather.degrees;
    const warmth = Number.isFinite(temp) ? Math.max(0, temp - 32) : 0;
    const intensity = weather.intensity ?? 0.65;
    const fall = weather.snow
      ? 2.4 * intensity * (weather.rain ? 0.45 : 1) * limit(1 - warmth / 7)
      : 0;
    const thaw =
      0.045 * warmth + (weather.rain && warmth > 0 ? intensity * 0.65 : 0);
    return {
      ground: limit(depth.ground + hours * (fall - thaw), 35),
      trees: limit(
        depth.trees + hours * (fall * 0.55 - thaw * 1.45 - 0.025),
        2.5,
      ),
      roofs: limit(
        depth.roofs + hours * (fall * 0.82 - thaw * 1.22 - 0.008),
        14,
      ),
    };
  }

  // Never turn an old snow report into days of unobserved snowfall.
  function project(state, at) {
    if (!state) return empty();
    const elapsed = Math.max(0, (at - state.at) / hour);
    const depth = advance(state.depth, state, Math.min(elapsed, 1));
    if (elapsed > 1) {
      // Weather gaps hold the last pack briefly, then age it out over 72 hours.
      const retention = limit(1 - (elapsed - 1) / 72);
      for (const surface of surfaces) depth[surface] *= retention;
    }
    return depth;
  }
  function validSample(s, now) {
    return (
      s &&
      Number.isFinite(s.at) &&
      s.at <= now + 300000 &&
      s.at >= now - 73 * hour &&
      typeof s.snow === "boolean" &&
      typeof s.rain === "boolean" &&
      (s.degrees === null || Number.isFinite(s.degrees)) &&
      Number.isFinite(s.intensity) &&
      s.intensity >= 0 &&
      s.intensity <= 1
    );
  }
  function load(now) {
    try {
      const state = JSON.parse(localStorage.getItem(key));
      if (
        validSample(state, now) &&
        surfaces.every(
          (k) =>
            Number.isFinite(state.depth?.[k]) &&
            state.depth[k] >= 0 &&
            state.depth[k] <= 35,
        )
      )
        return state;
    } catch {}
    return null;
  }

  // Checkpoints are anchored to observation timestamps. Display-only time
  // between reports is projected from the checkpoint, never counted twice.
  function ingest(state, report, now) {
    if (report?.station !== "KBCB" || !validSample(report, now)) return state;
    const records = [
      ...(Array.isArray(report.history) ? report.history : []),
      report,
    ]
      .filter((r) => validSample(r, now) && r.at <= report.at)
      .sort((a, b) => a.at - b.at);
    for (const { at, degrees, intensity, rain, snow } of records) {
      if (state && at <= state.at) continue;
      state = { at, degrees, intensity, rain, snow, depth: project(state, at) };
    }
    return state;
  }

  function cover(depth) {
    return {
      ground: limit(depth.ground / 3.2),
      trees: limit(depth.trees / 1.1),
      roofs: limit(depth.roofs / 2.4),
    };
  }
  function create() {
    let state = load(Date.now());
    let preview = null;
    function receive(report) {
      const now = Date.now();
      const latest = load(now);
      if (latest && (!state || latest.at > state.at)) state = latest;
      const next = ingest(state, report, now);
      if (next === state) return;
      state = next;
      try {
        localStorage.setItem(key, JSON.stringify(state));
      } catch {}
    }
    function depthAt(now) {
      if (!preview) return project(state, now);
      // One second in the weather preview represents four minutes of weather.
      const d = advance(preview.depth, preview, (now - preview.at) / 15000);
      return {
        ground: Math.min(3.2, d.ground),
        trees: Math.min(1.1, d.trees),
        roofs: Math.min(2.4, d.roofs),
      };
    }
    function select(mode, now = Date.now()) {
      if (!mode) {
        preview = null;
        return;
      }

      const depth = depthAt(now);
      const snow = mode === "Snow",
        rain = mode === "Rain" || mode === "Thunderstorm";
      // Bound the preview so even a deep midwinter pack can visibly thaw.
      if (!preview) {
        depth.ground = Math.min(3.2, depth.ground);
        depth.trees = Math.min(1.1, depth.trees);
        depth.roofs = Math.min(2.4, depth.roofs);
      }
      preview = {
        at: now,
        depth,
        snow,
        rain,
        intensity: 0.85,
        degrees: snow ? 26 : rain ? 52 : mode === "Clear" ? 54 : 34,
      };
    }
    function sample(now = Date.now()) {
      const depth = depthAt(now);
      const amounts = cover(depth);
      const future = depthAt(now + 1000);
      return {
        ...amounts,
        preview: !!preview,
        trend: Math.sign(future.ground - depth.ground),
      };
    }
    return { receive, select, sample };
  }
  return { create, advance, ingest, project, cover };
})();
