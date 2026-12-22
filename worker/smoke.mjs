// Opt-in smoke test. Defaults to local Wrangler. --live uses one transient
// room, two connections and one synthetic movement on the deployed Worker.
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

const live = process.argv.includes("--live");
const server = live ? "wss://vt-walk-together.cysbc1999.workers.dev" : "ws://127.0.0.1:8787";
const origin = live ? "https://virginia-tech-virtual-campus-tour.vercel.app" : "http://127.0.0.1:4397";
const room = randomBytes(16).toString("hex");
const sockets = [];
function next(socket) {
  return once(socket, "message", { signal: AbortSignal.timeout(7000) })
    .then(([event]) => JSON.parse(event.data));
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
  if (live) await delay(5000);
  const a = await enter("create");
  const joined = next(a);
  const b = await enter("join");
  assert.equal((await joined).type, "player");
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
