"use strict";

// Track the direction out of the back of the phone (device -Z). Rolling
// between portrait and landscape leaves this vector unchanged.
function phoneDirection({ alpha, beta, gamma }) {
  if (![alpha, beta, gamma].every(Number.isFinite)) return null;
  const rad = Math.PI / 180,
    b = beta * rad,
    g = gamma * rad,
    up = -Math.cos(b) * Math.cos(g);
  return {
    // Looking straight up or down has no stable heading.
    yaw:
      Math.abs(up) > 0.985
        ? null
        : Math.atan2(-Math.sin(g), Math.sin(b) * Math.cos(g)) - alpha * rad,
    pitch: Math.asin(up),
  };
}

function motionLook(button, notify) {
  const api = window.DeviceOrientationEvent;
  button.hidden = !(window.isSecureContext && api && navigator.maxTouchPoints);
  let enabled = false,
    paused = false,
    previous = null,
    yaw = 0,
    pitch = 0,
    timer,
    request = 0;

  function reset() {
    previous = null;
    yaw = pitch = 0;
  }
  function sample(event) {
    const next = phoneDirection(event);
    if (!next) return;
    if (timer) {
      clearTimeout(timer);
      timer = null;
      button.removeAttribute("aria-busy");
      button.setAttribute("aria-pressed", "true");
      notify("Motion on · Turn or tilt to look");
    }
    if (previous) {
      if (next.yaw !== null && previous.yaw !== null) {
        const d = next.yaw - previous.yaw;
        yaw += Math.atan2(Math.sin(d), Math.cos(d));
      }
      pitch += next.pitch - previous.pitch;
    }
    previous = next;
  }
  function listen() {
    reset();
    window.removeEventListener("deviceorientation", sample);
    clearTimeout(timer);
    timer = null;
    if (!enabled || paused) return;
    window.addEventListener("deviceorientation", sample);
    if (button.hasAttribute("aria-busy"))
      timer = setTimeout(() => stop("Motion unavailable · Swipe to look"), 4000);
  }
  function stop(message) {
    request++;
    enabled = false;
    listen();
    button.disabled = false;
    button.removeAttribute("aria-busy");
    button.setAttribute("aria-pressed", "false");
    if (message) notify(message);
  }
  button.onclick = async () => {
    if (enabled) return stop("Motion off · Swipe to look");
    const id = ++request;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    try {
      if (typeof api.requestPermission === "function") {
        const permission = await api.requestPermission();
        if (id !== request) return;
        if (permission !== "granted")
          return stop("Motion blocked · Swipe to look");
      }
      enabled = true;
      button.disabled = false;
      listen();
    } catch {
      if (id === request) stop("Motion unavailable · Swipe to look");
    }
  };
  return {
    stop,
    reset,
    pause(value) {
      if (paused === value) return;
      paused = value;
      if (enabled) listen();
    },
    // Smooth relative changes in the existing frame loop. Keep small residuals
    // so slow turns accumulate without redrawing for tiny sensor fluctuations.
    apply(view, dt) {
      if (Math.abs(yaw) + Math.abs(pitch) < 0.002) return false;
      const fraction = 1 - Math.exp(-dt * 24);
      view.yaw += yaw * fraction;
      view.pitch = Math.max(-1.27, Math.min(1.25, view.pitch + pitch * fraction));
      yaw *= 1 - fraction;
      pitch *= 1 - fraction;
      return true;
    },
  };
}
