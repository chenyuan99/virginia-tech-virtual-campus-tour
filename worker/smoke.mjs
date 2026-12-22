// Opt-in smoke test. Defaults to local Wrangler. --live uses one transient
// room, two connections and one synthetic movement on the deployed Worker.
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const live = process.argv.includes("--live");
const server = live ? "wss://vt-walk-together.cysbc1999.workers.dev" : "ws://127.0.0.1:8787";
const origin = live ? "https://virginia-tech-virtual-campus-tour.vercel.app" : "http://127.0.0.1:4397";
const room = randomBytes(16).toString("hex");
const sockets = [];
function next(socket) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => fail("No room response within 10 seconds"), 10000);
    function clear() {
      clearTimeout(timer);
      socket.onmessage = socket.onerror = socket.onclose = null;
    }
    function fail(reason) {
      clear();
      reject(new Error(reason));
    }
    socket.onmessage = ({ data }) => {
      clear();
      resolve(JSON.parse(data));
    };
    socket.onclose = ({ code }) => fail("Socket closed with code " + code);
    socket.onerror = (e) => fail(e.message || "WebSocket handshake failed");
  });
}
async function enter(mode) {
  const ws = new WebSocket(server + "/v1/" + mode + "/" + room + "/maroon",
    { headers: { Origin: origin } });
  sockets.push(ws);
  const welcome = await next(ws);
  assert.equal(welcome.type, "welcome");
  assert.equal(welcome.roster.length, mode === "create" ? 0 : 1);
  return ws;
}
try {
  if (live) {
    // A newly registered workers.dev hostname can take time to propagate.
    const url = server.replace("wss:", "https:") + "/v1/join/" + room + "/orange";
    for (let i = 0; i < 6; i++) {
      const probe = await fetch(url, {
        headers: { Origin: origin }, signal: AbortSignal.timeout(5000),
      }).catch(() => null);
      if (probe?.status === 426) break;
      if (i === 5) throw Error("Worker not ready: " + (probe?.status ?? "unreachable"));
      await delay(3000);
    }
  }
  const a = await enter("create");
  const [joined, b] = await Promise.all([next(a), enter("join")]);
  assert.equal(joined.type, "player");
  const update = next(a);
  b.send("[-2,15,0]");
  assert.deepEqual((await update).player.pose, [-2, 15, 0]);
  const left = next(a);
  b.close();
  assert.equal((await left).type, "left");
  console.log("Walk Together passed: created, joined, moved and left");
} finally {
  for (const ws of sockets) ws.close();
}
