const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("web/motion.js", "utf8");

function phone(api = {}, secure = true, touch = 5) {
  const window = new EventTarget();
  window.DeviceOrientationEvent = api;
  window.isSecureContext = secure;
  let timeout;
  const create = vm.runInNewContext(source + "\nmotionLook", {
    window,
    navigator: { maxTouchPoints: touch },
    setTimeout: (fn) => (timeout = fn),
    clearTimeout: () => (timeout = null),
  });
  const button = {
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
    hasAttribute(name) { return name in this; },
  };
  const messages = [];
  const motion = create(button, (message) => messages.push(message));
  const view = { yaw: 1, pitch: 0.1 };
  return {
    button, motion, messages, view,
    expire: () => timeout?.(),
    sample(alpha, beta = 90, gamma = 0) {
      window.dispatchEvent(
        Object.assign(new Event("deviceorientation"), { alpha, beta, gamma }),
      );
    },
    settle() {
      for (let i = 0; i < 30; i++) motion.apply(view, 1 / 60);
    },
  };
}

test("opt in on a secure touchscreen and calibrate without moving the camera", async () => {
  assert.ok(phone(null).button.hidden);
  assert.ok(phone({}, false).button.hidden);
  assert.ok(phone({}, true, 0).button.hidden);
  let requests = 0;
  const p = phone({ requestPermission: async () => (++requests, "granted") });
  assert.equal(requests, 0);
  p.sample(60);
  await p.button.onclick();
  assert.equal(requests, 1);
  p.sample(null);
  p.sample(3);
  assert.equal(p.button["aria-pressed"], "true");
  assert.equal(p.motion.apply(p.view, 0.016), false);
  p.sample(357, 105);
  p.settle();
  assert.ok(Math.abs(p.view.yaw - 1 - Math.PI / 30) < 0.002);
  assert.ok(Math.abs(p.view.pitch - 0.1 - Math.PI / 12) < 0.002);
  p.expire();
  assert.equal(p.messages.length, 1);
});

test("landscape, manual adjustments, pitch limits and an unstable heading", async () => {
  const p = phone();
  await p.button.onclick();
  p.sample(0);
  p.sample(90, 0, -90);
  assert.equal(p.motion.apply(p.view, 0.016), false);
  p.view.yaw += 0.4;
  p.sample(120, 0, -60);
  p.settle();
  assert.ok(Math.abs(p.view.yaw - 1.4 + Math.PI / 6) < 0.002);
  assert.ok(Math.abs(p.view.pitch - 0.1 + Math.PI / 6) < 0.002);
  const yaw = p.view.yaw;
  p.sample(230, 0);
  p.settle();
  assert.equal(p.view.pitch, -1.27);
  p.sample(10, 180);
  p.settle();
  assert.equal(p.view.pitch, 1.25);
  assert.ok(Math.abs(p.view.yaw - yaw) < 0.002);
});

test("pause, resume and stop discard pending motion and preserve the view", async () => {
  const p = phone();
  await p.button.onclick();
  p.sample(0);
  p.sample(60);
  p.motion.pause(true);
  p.sample(90);
  p.sample(170);
  p.settle();
  p.motion.pause(false);
  p.sample(300);
  p.settle();
  p.sample(320);
  await p.button.onclick();
  p.sample(0);
  p.sample(40);
  p.settle();
  assert.deepEqual(p.view, { yaw: 1, pitch: 0.1 });
  assert.equal(p.button["aria-pressed"], "false");
});

test("denied, failed and silent sensors leave swiping available", async () => {
  for (const api of [
    { requestPermission: async () => "denied" },
    { requestPermission: async () => { throw Error(); } },
    {},
  ]) {
    const p = phone(api);
    await p.button.onclick();
    p.sample(null);
    p.sample(0, NaN);
    p.expire();
    assert.match(p.messages[0], /Swipe/);
    assert.equal(p.button.disabled, false);
    assert.equal(p.button["aria-pressed"], "false");
  }
});

test("leaving a walk cancels a pending permission request", async () => {
  const p = phone({ requestPermission: async () => "granted" });
  const pending = p.button.onclick();
  p.motion.stop();
  await pending;
  p.sample(0);
  p.sample(10);
  assert.equal(p.motion.apply(p.view, 0.016), false);
  assert.equal(p.messages.length, 0);
});
