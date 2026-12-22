import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import worker, { WalkRoom } from "../worker/rooms.mjs";

const local = "http://127.0.0.1:4397";
const path = "http://127.0.0.1:8787/v1/";
const key = "a".repeat(32);
const route = (mode, color = "maroon") => path + mode + "/" + key + "/" + color;

test("only valid WebSocket routes from approved sites reach a room", () => {
  const env = { ROOMS: { idFromName: (id) => id, get: (id) => ({ fetch: () => id }) } };
  function check(url, origin, upgrade = "websocket") {
    return worker.fetch(new Request(url, { headers: { origin, upgrade } }), env);
  }
  assert.equal(check(route("create"), local), key);
  assert.equal(check(route("join"), "https://example.org").status, 403);
  assert.equal(check(route("join"), local, "other").status, 426);
  assert.equal(check(route("join").replace(key, "short"), local).status, 404);
  const deployed = route("join").replace(path, "https://example.workers.dev/v1/");
  const origin = "https://virginia-tech-virtual-campus-tour.vercel.app";
  assert.equal(check(deployed, origin).status, 403);
  env.FREE_PLAN_CONFIRMED = "yes";
  assert.equal(check(deployed, origin), key);
  assert.equal(check(deployed, local).status, 403);
});

class Socket {
  readyState = 1;
  messages = [];
  send(data) { this.messages.push(JSON.parse(data)); }
  close(code) { this.readyState = 3; this.code = code; }
  serializeAttachment(value) { this.state = structuredClone(value); }
  deserializeAttachment() { return structuredClone(this.state); }
}
function setup(t) {
  const sockets = [];
  const ctx = {
    getWebSockets: () => sockets,
    acceptWebSocket: (ws) => sockets.push(ws),
  };
  const original = globalThis.Response;
  globalThis.WebSocketPair = class {
    constructor() { return [{}, new Socket()]; }
  };
  globalThis.Response = class {
    constructor(_, options) { assert.equal(options.status, 101); }
  };
  t.after(() => {
    globalThis.Response = original;
    delete globalThis.WebSocketPair;
  });
  return {
    connect(mode, color) {
      new WalkRoom(ctx).fetch({ url: route(mode, color) });
      return sockets.at(-1);
    },
    // Recreate the object on every event to exercise hibernation recovery.
    move: (ws, pose) => new WalkRoom(ctx).webSocketMessage(ws, pose),
    leave(ws) {
      ws.close(1000);
      new WalkRoom(ctx).webSocketClose(ws);
    },
  };
}

test("capacity, position snapshots, hibernation, departure and expiry", (t) => {
  const { connect, move, leave } = setup(t);
  assert.equal(connect("join").code, 4001);
  const host = connect("create", "orange");
  assert.equal(host.messages[0].id, 1);
  assert.equal(connect("create").code, 4001);
  move(host, "[-2,10,0]");
  const guest = connect("join", "orange");
  assert.deepEqual(guest.messages[0].roster, [{ id: 1, pose: [-2, 10, 0] }]);
  move(guest, "[-3,11,1]");
  assert.deepEqual(host.messages.at(-1).player, { id: 0, pose: [-3, 11, 1] });
  const a = connect("join"), b = connect("join");
  assert.equal(a.messages[0].id, 2);
  assert.equal(b.messages[0].id, 3);
  assert.equal(connect("join").code, 4004);
  leave(host);
  assert.deepEqual(a.messages.at(-1), { type: "left", id: 1 });
  const next = connect("join");
  assert.equal(next.messages[0].id, 1);
  for (const ws of [a, b, guest, next]) leave(ws);
  assert.equal(connect("join").code, 4001);
});

test("invalid and excessive updates are closed before broadcast", (t) => {
  const { connect, move } = setup(t);
  const host = connect("create");
  for (const bad of ["{}", "[]", "invalid", "[0,0,1e999]", "[900,1,0]",
    "[2,-1200,0]", "[1,1,9]", new ArrayBuffer(2), "x".repeat(97)]) {
    const ws = connect("join");
    const before = host.messages.length;
    move(ws, bad);
    assert.equal(ws.code, 1008);
    assert.equal(host.messages.length, before);
  }
  const ws = connect("join");
  for (let i = 0; i < 5; i++) move(ws, "[1,1,0]");
  assert.equal(ws.code, 1008);
});

const source = (name) => fs.readFileSync("web/" + name + ".js", "utf8");
const Walkers = vm.runInNewContext(source("walkers") + "\nWalkers");

test("three walkers fit the shared WebGL and WASM format and render at depth", () => {
  const guests = [0, 1, 2].map((id) => ({ id, x: id - 1, y: 3, yaw: 0, stride: 0 }));
  const mesh = Walkers.mesh(guests, { x: 0, y: 0 }, () => 0.17);
  assert.ok(mesh.length <= Walkers.capacity && mesh.length > 0);
  const asm = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync("web/raster.wasm")),
    { env: { abort() { throw Error(); } } }).exports;
  asm.memory.grow(6);
  new Uint8Array(asm.memory.buffer, 65536, mesh.length).set(mesh);
  asm.frame(160, 120, 131072, 0, 0, 1, 1, 0, 0, 1, 1.4);
  asm.draw(65536, mesh.length / 10, 3);
  const pixels = new Uint32Array(asm.memory.buffer, 131072, 160 * 120);
  for (const x of [43, 80, 117]) assert.ok(pixels[60 * 160 + x]);
  assert.equal(Walkers.mesh(guests, { x: 0, y: -900 }, () => 0).length, 0);
});

test("client waits for consent, throttles movement and returns to solo", async () => {
  const nodes = {}, calls = [], view = { x: -2, y: 10, yaw: 0 };
  const element = () => ({
    style: { setProperty() {} }, append() {}, addEventListener() {}, remove() {}, replaceChildren() {},
  });
  const get = (id) => (nodes[id] ??= element());
  const document = { getElementById: get, createElement: element, addEventListener() {} };
  class WebSocket {
    readyState = 1;
    constructor(url) { this.url = url; calls.push(this); }
    sent = [];
    send(data) { this.sent.push(data); }
    close() { this.readyState = 3; }
    receive(event) { this.onmessage({ data: JSON.stringify(event) }); }
  }
  const window = { crypto, WebSocket, addEventListener() {} };
  const make = vm.runInNewContext(source("together") + "\nwalkTogether", {
    location: { origin: local, pathname: "/", hash: "#walk=" + key },
    performance: { now: () => 0 }, crypto, window, document, Walkers, WebSocket,
    setTimeout, clearTimeout,
  });
  const session = make({
    getView: () => view, begin: async () => true, position() {}, redraw() {}, notify() {},
    show() { get("panel").open = true; },
  });
  assert.equal(calls.length, 0);
  await get("joinRoom").onclick();
  const ws = calls[0];
  assert.equal(ws.url, route("join").replace("http:", "ws:"));
  ws.receive({ type: "welcome", id: 1, roster: [{ id: 0, pose: [3, 4, 1] }] });
  assert.equal(session.guests().length, 1);
  session.frame(500, 0.02);
  assert.equal(ws.sent.length, 1);
  for (let t = 501; t <= 1500; t++) {
    view.x += 0.01;
    session.frame(t, 0.001);
  }
  assert.equal(ws.sent.length, 5);
  ws.receive({ type: "player", player: { id: 0, pose: [4, 4, 1] } });
  session.frame(1501, 0.02);
  assert.ok(session.guests()[0].x > 3 && session.guests()[0].x < 4);
  ws.onclose({ code: 1006 });
  assert.equal(session.guests().length, 0);
  assert.equal(get("roomBadge").hidden, true);
  assert.match(get("roomStatus").textContent, /solo/);
});
