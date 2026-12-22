"use strict";

// Dynamic campus geometry. Layer 3 uses 32 units per meter horizontally,
// an offset of 200 m south and 64 units per meter vertically.
const Walkers = (() => {
  const names = ["Maroon", "Orange", "Spruce", "Blue"];
  const coats = [[145, 23, 66], [248, 93, 19], [21, 137, 116], [50, 103, 201]];
  const faces = [
    [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2],
    [1, 3, 7, 5], [0, 2, 3, 1], [4, 5, 7, 6],
  ];
  // 3 visitors, up to 16 boxes each, 12 triangles per box.
  const buffer = new Uint8Array(3 * 16 * 36 * 10);
  const data = new DataView(buffer.buffer);
  function mesh(guests, eye, floor) {
    let offset = 0;
    for (const { id, x, y, yaw, stride } of guests) {
      const distance = Math.hypot(x - eye.x, y - eye.y);
      if (distance < 0.55 || distance > 180) continue;
      const c = Math.cos(yaw), s = Math.sin(yaw), ground = floor(x, y);
      function box(right, forward, z, width, length, height, color) {
        const corners = Array.from({ length: 8 }, (_, i) => {
          const a = right + (i & 1 ? 0.5 : -0.5) * width;
          const b = forward + (i & 2 ? 0.5 : -0.5) * length;
          return [
            Math.round((x + a * c + b * s) * 32),
            Math.round((y + 200 - a * s + b * c) * 32),
            Math.round((ground + z + (i & 4 ? 0.5 : -0.5) * height) * 64),
          ];
        });
        for (const [i, face] of faces.entries()) {
          const tint = [0.8, 0.94, 0.72, 0.87, 0.62, 1][i];
          for (const index of [0, 1, 2, 0, 2, 3]) {
            const vertex = corners[face[index]];
            for (let k = 0; k < 3; k++) {
              data.setInt16(offset + k * 2, vertex[k], true);
              buffer[offset + 6 + k] = color[k] * tint;
            }
            buffer[offset + 9] = 150;
            offset += 10;
          }
        }
      }
      const coat = coats[id], boots = [51, 36, 49], cream = [255, 232, 180];
      for (const side of [-1, 1]) {
        const swing = side * stride;
        box(side * 0.115, swing / 2, 0.43, 0.18, 0.21, 0.67, [53, 60, 86]);
        box(side * 0.115, swing + 0.04, 0.09, 0.2, 0.34, 0.16, boots);
        box(side * 0.317, -swing * 0.6, 1.06, 0.14, 0.2, 0.54, coat);
        box(side * 0.317, -swing, 0.77, 0.14, 0.17, 0.15, cream);
      }
      box(0, 0, 1.06, 0.5, 0.34, 0.72, coat);
      box(0, -0.21, 1.1, 0.36, 0.16, 0.46, boots);
      box(0, -0.3, 1.14, 0.26, 0.03, 0.06, cream);
      box(0, 0, 1.57, 0.36, 0.34, 0.35, cream);
      box(0, -0.11, 1.63, 0.38, 0.19, 0.25, boots);
      box(0, 0, 1.79, 0.41, 0.4, 0.16, coat);
      box(0, 0.19, 1.72, 0.42, 0.24, 0.055, coat);
    }
    return buffer.subarray(0, offset);
  }
  return { mesh, names, coats, capacity: buffer.byteLength };
})();
