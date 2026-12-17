// The sky shares the mesh projection so stars, sun and moon stay anchored as you turn.
const Sky = (() => {
  const clamp = (x) => Math.max(0, Math.min(1, x));
  function ramp(a, b, x) {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  }
  function light(hour, { clouds, storm, mist = 0 }) {
    const overcast = Math.max(ramp(0.25, 1, clouds), mist);
    const noon = Math.abs(hour - 12);
    return {
      hour,
      clouds,
      overcast,
      mist,
      storm: storm ? 1 : 0,
      night: ramp(5.5, 7.6, noon),
      amber:
        ramp(4.5, 6.25, noon) *
        (1 - ramp(6.25, 7.6, noon)) *
        (1 - overcast * 0.91),
      on: Math.max(ramp(5.7, 6.9, noon), storm ? 0.56 : 0.18 * overcast),
    };
  }
  const canvas = document.getElementById("heavens"),
    ctx = canvas.getContext("2d");
  let seed = 1225;
  function rnd() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const stars = Array.from({ length: 1400 }, () => [
    rnd() * Math.PI * 2,
    Math.asin(rnd()),
    0.38 + 1.13 * rnd(),
    0.28 + 0.68 * rnd(),
  ]);
  const clouds = Array.from({ length: 26 }, (_, i) => [
    i * 0.24,
    rnd() * 0.35 + 0.09,
    0.065 + rnd() * 0.15,
  ]);
  function draw(v, l, w, h) {
    const scale = Math.min(1, 1400 / w, 1000 / h),
      width = Math.round(w * scale),
      height = Math.round(h * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    w = width;
    h = height;
    const f =
      w * 0.5 * Math.max((0.98 * h) / w, Math.min(1.42, (1.15 * w) / h));
    const u = Math.sin(v.pitch),
      c = Math.cos(v.pitch);
    const horizon = h * 0.5 + f * Math.tan(v.pitch),
      arc = ((l.hour - 6) * Math.PI) / 12;
    const { night, amber } = l;
    function mix(day, dusk, dark) {
      return (
        "rgb(" +
        day
          .map((a, i) =>
            Math.round(
              (a * (1 - amber) + dusk[i] * amber) * (1 - night) +
                dark[i] * night,
            ),
          )
          .join(",") +
        ")"
      );
    }
    const grad = ctx.createLinearGradient(
      0,
      horizon - f * 0.84,
      0,
      horizon + f * 0.04,
    );
    grad.addColorStop(0, mix([56, 147, 213], [75, 74, 157], [5, 11, 34]));
    grad.addColorStop(0.44, mix([115, 184, 224], [184, 99, 154], [18, 33, 78]));
    grad.addColorStop(
      0.76,
      mix([190, 224, 237], [252, 134, 87], [44, 63, 116]),
    );
    grad.addColorStop(1, mix([255, 237, 204], [255, 216, 128], [88, 95, 151]));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    if (l.overcast > 0) {
      const haze = ctx.createLinearGradient(0, horizon - f * 0.7, 0, horizon);
      haze.addColorStop(
        0,
        mix(
          l.storm ? [47, 55, 76] : [107, 127, 149],
          [93, 91, 115],
          [15, 19, 36],
        ),
      );
      haze.addColorStop(
        1,
        mix(
          l.storm ? [130, 146, 163] : [214, 220, 222],
          [172, 151, 155],
          [51, 62, 83],
        ),
      );
      ctx.globalAlpha = l.overcast;
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    function project(az, el) {
      const a = az - v.yaw,
        d = Math.cos(a) * Math.cos(el),
        z = Math.sin(el),
        t = c * d + u * z;
      if (t < 0.16) return null;
      return [
        w * 0.5 + (f * Math.sin(a) * Math.cos(el)) / t,
        h * 0.5 + ((d * u - c * z) * f) / t,
        f / t,
      ];
    }
    if (night > 0.04) {
      ctx.fillStyle = "#fff8e4";
      for (const [az, el, r, b] of stars) {
        const p = project(az + 0.24 * Math.sin((l.hour * Math.PI) / 12), el);
        if (!p || p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h) continue;
        ctx.globalAlpha = night * b * (1 - l.overcast) * ramp(0.035, 0.27, el);
        ctx.beginPath();
        ctx.arc(p[0], p[1], r * Math.min(1, w / 900 + 0.33), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    function body(moon) {
      // One complete arc from east to west during each half-day.
      const a = arc - (moon ? Math.PI : 0),
        el = Math.sin(a) * (moon ? 0.43 : 0.89);
      if (el < -0.12) return;
      const p = project(
        (moon ? -0.9 : 1.15) * Math.cos(a) + (moon ? 0.47 : -0.68),
        el,
      );
      if (!p) return;
      const [x, y, s] = p,
        r = s * (moon ? 0.035 : 0.048);
      ctx.globalAlpha =
        ramp(-0.1, 0.05, el) * (1 - l.overcast) * (moon ? night : 1 - night);
      const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 6.7);
      halo.addColorStop(0, moon ? "#d5eaffb8" : "#fff7bf");
      halo.addColorStop(0.28, moon ? "#9ac4ff46" : "#ffca756e");
      halo.addColorStop(1, moon ? "#93bdff00" : "#ff9f4600");
      ctx.fillStyle = halo;
      ctx.fillRect(x - 7 * r, y - 7 * r, 14 * r, 14 * r);
      const circle = (x, y, r) => {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 2 * Math.PI);
        ctx.fill();
      };
      ctx.fillStyle = moon ? "#fff9de" : "#fff9c8";
      circle(x, y, r);
      if (moon) {
        ctx.fillStyle = "#dddecbb0";
        for (const [i, j, k] of [
          [-0.43, -0.32, 0.24],
          [0.18, 0.38, 0.3],
          [0.49, -0.26, 0.14],
          [-0.49, 0.11, 0.105],
        ])
          circle(x + i * r, y + j * r, k * r);
      }
    }
    body(false);
    body(true);
    ctx.fillStyle = mix([255, 246, 223], [255, 180, 147], [67, 80, 139]);
    ctx.globalAlpha = (0.71 - 0.5 * night) * (1 - l.overcast * 0.89);
    for (const [az, el, size] of clouds.slice(
      0,
      Math.round(clouds.length * Math.min(1, l.clouds * 2)),
    )) {
      const p = project(az, el);
      if (!p) continue;
      const [x, y, s] = p,
        r = size * s;
      if (x + 2 * r < 0 || x - 2 * r > w || y - r > h || y + r < 0) continue;
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.bezierCurveTo(
        x - r,
        y - 0.16 * r,
        x - 0.79 * r,
        y - 0.17 * r,
        x - 0.6 * r,
        y - 0.17 * r,
      );
      ctx.bezierCurveTo(
        x - 0.5 * r,
        y - 0.54 * r,
        x - 0.15 * r,
        y - 0.53 * r,
        x + 0.03 * r,
        y - 0.28 * r,
      );
      ctx.bezierCurveTo(
        x + 0.18 * r,
        y - 0.37 * r,
        x + 0.39 * r,
        y - 0.3 * r,
        x + 0.52 * r,
        y - 0.14 * r,
      );
      ctx.quadraticCurveTo(x + r, y - 0.12 * r, x + r, y);
      ctx.quadraticCurveTo(x, y + 0.065 * r, x - r, y);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  return { draw, light };
})();
