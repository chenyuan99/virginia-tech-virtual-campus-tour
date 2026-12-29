"use strict";

// Draw in a 180-unit dial on a high-resolution canvas. The full map and the
// minimap share one image, including in the single-file offline tour.
function campusMinimap(canvas, image, atlas, redraw) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  if (!image.complete) image.addEventListener("load", redraw, { once: true });
  const ink = "#281724", ivory = "#fff8e6", gold = "#ffc442";
  const scale = 84 / 145; // 145 meters from the player to the rim.
  const north = 42 * Math.PI / 180; // Rotation used by tools/data.py.
  const arrow = new Path2D("M0 -12 L9 9 L0 5 L-9 9 Z");
  const diamond = new Path2D("M0 -8 L7 0 L0 8 L-7 0 Z");
  const cone = ctx.createRadialGradient(0, 0, 3, 0, 0, 64);
  cone.addColorStop(0, "rgba(255,255,246,.65)");
  cone.addColorStop(1, "rgba(255,255,246,0)");
  ctx.setTransform(2, 0, 0, 2, 180, 180);
  ctx.lineJoin = "round";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 12px sans-serif";

  function disc(x, y, r, fill, stroke, width = 2) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  return function draw(view, places, visited, target, guests) {
    const { x, y, yaw } = view;
    disc(0, 0, 90, ink);
    ctx.save();
    disc(0, 0, 84, "#83865d", "#ffe7b8", 2);
    ctx.clip();
    ctx.rotate(-yaw);
    if (image.naturalWidth) {
      ctx.drawImage(image, (atlas.left - x) * scale, (y - atlas.top) * scale,
                    atlas.size * scale, atlas.size * scale);
    }
    ctx.fillStyle = "rgba(32,15,37,.16)";
    ctx.fillRect(-90, -90, 180, 180);
    for (let i = 0; i < places.length; i++) {
      if (i === target) continue;
      const dx = (places[i][1] - x) * scale, dy = (y - places[i][2]) * scale;
      if (dx * dx + dy * dy < 77 * 77)
        disc(dx, dy, 4, visited.has(i) ? "#58203a" : ivory, visited.has(i) ? ivory : ink);
    }
    for (const guest of guests)
      disc((guest.x - x) * scale, (y - guest.y) * scale, 5, guest.color, ivory);
    ctx.restore();

    // The map rotates while the player faces straight up. Keep the destination
    // on the inner edge for distant stops, on the same bearing as the guide.
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 64, -2.2, -.94);
    ctx.fillStyle = cone;
    ctx.fill();
    if (target >= 0) {
      const dx = places[target][1] - x, dy = places[target][2] - y;
      const angle = Math.atan2(dx, dy) - yaw;
      const r = Math.min(68, Math.hypot(dx, dy) * scale);
      const tx = r * Math.sin(angle), ty = -r * Math.cos(angle);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(tx, ty);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = gold;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.translate(tx, ty);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.setLineDash([]);
      ctx.stroke(diamond);
      ctx.fillStyle = gold;
      ctx.fill(diamond);
      disc(0, 0, 2, ink);
      ctx.restore();
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.stroke(arrow);
    ctx.fillStyle = "#fff";
    ctx.fill(arrow);
    const nx = 81 * Math.sin(north - yaw), ny = -81 * Math.cos(north - yaw);
    disc(nx, ny, 9, ink);
    ctx.fillStyle = ivory;
    ctx.fillText("N", nx, ny + .5);
  };
}
