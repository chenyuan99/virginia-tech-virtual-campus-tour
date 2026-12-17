// Dates use the campus calendar even for visitors on the other side of the world.
const Seasons = (() => {
  const dateFormat = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const preview = { Spring: 4.25, Summer: 7.5, Autumn: 10.8, Winter: 1.5 };
  const spring = [
    "f7c4cc",
    "89b649",
    "b5d058",
    "c1db66",
    "ffead8",
    "e38ea5",
    "77ad4a",
    "91be54",
    "468853",
    "629e55",
    "538952",
    "aac954",
  ];
  const summer = [
    "48853f",
    "638e35",
    "87a940",
    "538632",
    "8ead4d",
    "2e7043",
    "52843a",
    "689540",
    "3f7c4c",
    "41825a",
    "417240",
    "95b64d",
  ];
  const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((c, i) => Math.round(c + (b[i] - c) * t));
  function ramp(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
  function at(now, mode = "", buried = false) {
    const parts = dateFormat.formatToParts(now);
    const part = (type) => Number(parts.find((p) => p.type === type).value);
    const month = part("month"),
      day = part("day");
    const days = new Date(Date.UTC(part("year"), month, 0)).getUTCDate();
    const m = preview[mode] ?? month + (day - 1) / days;
    const name =
      m < 3 || m >= 12
        ? "Winter"
        : m < 6
          ? "Spring"
          : m < 9
            ? "Summer"
            : "Autumn";
    const key = m + (buried ? 20 : 0);
    const green = ramp(3, 4.4, m) * (1 - ramp(10.8, 12, m));
    const mature = ramp(4.4, 6.2, m);
    const autumn = ramp(9, 10.7, m);
    // Match each material across the northern and southern geometry batches.
    const grass = [
      ["bea97a", "9cc65d", "65a34b", "93a849"],
      ["c9b685", "acd16a", "75af59", "9cb04c"],
      ["ad996d", "88b25a", "558d46", "829547"],
    ];
    const palette = [];
    grass.forEach(([dry, bud, lush, fall], i) => {
      const growing = mix(mix(rgb(bud), rgb(lush), mature), rgb(fall), autumn);
      palette[i + 1] = mix(rgb(dry), growing, green);
    });
    palette[4] = mix(rgb("47614a"), rgb("658537"), green);
    palette[6] = mix(rgb("2a5648"), rgb("406837"), green);
    // Blooming petals and autumn litter use the small scattered leaf meshes.
    const litter = !buried && ((m >= 3.65 && m < 5) || (m >= 10 && m < 12));
    palette[5] = m < 5 ? rgb("ffced6") : null;
    const bare = new Set();
    const fade = [];
    for (let i = 0; i < 12; i++) {
      // Stagger leaf-out and leaf fall by species rather than changing the whole
      // landscape at once. Preserve the original baked amber and crimson in fall.
      const phase = ((i * 7) % 12) / 12;
      if (m < 3.15 + phase * 0.95 || m >= 11.03 + phase * 0.98)
        bare.add(i + 10);
      palette[i + 10] = mix(rgb(spring[i]), rgb(summer[i]), mature);
      fade[i + 10] = ramp(9.05 + phase * 0.72, 10.38 + phase * 0.58, m);
    }
    return { name, key, palette, fade, bare, litter, leafLoss: bare.size / 12 };
  }

  // Apply once on a date, snow or preview change. A collapsed triangle is
  // invisible in both renderers and retains its place in every LOD range.
  function paint(mesh, packed, tags, state, surface, snow) {
    if (
      tags.length * 15 !== mesh.length ||
      packed.length !== (tags.length / 2) * 21
    )
      throw Error("Season data does not match campus geometry");
    for (
      let i = 0, src = 0, dst = 0;
      i < tags.length;
      i += 2, src += 21, dst += 30
    ) {
      const tag = tags[i];
      // The software renderer uses the same snow mask as the WebGL shader.
      const code = surface ? surface[i / 2] : 0;
      if (!tag && !code) continue;
      const coverage = !code
        ? 0
        : code === 1
          ? snow.ground
          : code === 2
            ? snow.roofs
            : (snow.trees * code) / 255;
      const hide = tag === 5 ? !state.litter : tag >= 10 && state.bare.has(tag);
      const color = state.palette[tag];
      const light = tag <= 3 ? 1 : tags[i + 1] / 192;
      const blend = state.fade[tag] || 0;
      for (let j = 0; j < 3; j++) {
        const v = dst + j * 10;
        if (j && (tag === 5 || tag >= 10)) {
          const origin = src + (hide ? 0 : j * 6);
          for (let k = 0; k < 6; k++) mesh[v + k] = packed[origin + k];
        }
        if (hide) continue;
        for (let k = 0; k < 3; k++) {
          const baked = packed[src + 18 + k];
          const dry = color
            ? Math.min(
                255,
                Math.round(color[k] * light * (1 - blend) + baked * blend),
              )
            : baked;
          mesh[v + 6 + k] = Math.round(dry + (222 + 10 * k - dry) * coverage);
        }
      }
    }
  }
  return { at, paint };
})();
