// Landmark names survive changes to the order of stops. Elevation is always
// recalculated from the current terrain when the saved walk is resumed.
function walkProgress(places) {
  const key = "vt-campus-tour:walk:v1";
  const names = places.map(([name]) => name);
  let previous = "";
  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(key));
      if (!Array.isArray(data?.visited) || !data.view) return null;
      const { x, y, yaw, pitch } = data.view;
      if (
        ![x, y, yaw, pitch].every(Number.isFinite) ||
        Math.abs(yaw) > 1e8 ||
        pitch < -1.27 ||
        pitch > 1.25
      )
        return null;
      const visited = new Set(
        data.visited.map((name) => names.indexOf(name)).filter((i) => i >= 0),
      );
      return {
        view: { x, y, yaw, pitch },
        visited,
        target: names.indexOf(data.target),
      };
    } catch {
      return null;
    }
  }
  function save({ x, y, yaw, pitch }, visited, target) {
    const json = JSON.stringify({
      view: { x, y, yaw, pitch },
      visited: Array.from(visited, (i) => names[i]),
      target: names[target] ?? null,
    });
    if (json === previous) return true;
    try {
      localStorage.setItem(key, json);
      previous = json;
      return true;
    } catch {
      return false;
    }
  }
  function clear() {
    previous = "";
    try {
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }
  return { load, save, clear };
}
