// Each invitation is a bearer capability. Never use a player-supplied ID,
// display name, elevation or destination URL.
const local = "http://127.0.0.1:4397";
const tourSites = new Set([
  "https://virginia-tech-virtual-campus-tour.vercel.app",
  "https://virginia-tech-virtual-campus-tour-git-feat-wal-eef864-riseworks.vercel.app",
]);

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const dev = url.hostname === "127.0.0.1" && origin === local;
    if (!dev && (env.FREE_PLAN_CONFIRMED !== "yes" || !tourSites.has(origin)))
      return new Response("Rooms disabled", { status: 403 });
    const match = /^\/v1\/(create|join)\/([a-f0-9]{32})\/(maroon|orange)$/.exec(url.pathname);
    if (!match || url.search || request.method !== "GET")
      return new Response("Unknown room", { status: 404 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("WebSocket required", { status: 426 });
    return env.ROOMS.get(env.ROOMS.idFromName(match[2])).fetch(request);
  },
};

function send(socket, data) {
  try {
    socket.send(JSON.stringify(data));
  } catch {
    socket.close(1011, "Disconnected");
  }
}

export class WalkRoom {
  constructor(ctx) {
    this.ctx = ctx;
  }

  // Attachments survive hibernation and disappear with the last connection.
  members(except) {
    return this.ctx.getWebSockets()
      .filter((ws) => ws !== except && ws.readyState === 1);
  }

  fetch(request) {
    const creating = new URL(request.url).pathname.startsWith("/v1/create/");
    const peers = this.members();
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    if (creating !== (peers.length === 0) || peers.length >= 4) {
      if (peers.length >= 4) server.close(4004, "Room full");
      else server.close(4001, "Invalid or expired invitation");
    } else {
      const roster = peers.map((ws) => ws.deserializeAttachment().player);
      const preferred = Number(new URL(request.url).pathname.endsWith("/orange"));
      const id = [preferred, 1 - preferred, 2, 3].find(
        (slot) => !roster.some((player) => player.id === slot),
      );
      const player = { id, pose: null };
      server.serializeAttachment({ player, last: 0 });
      send(server, { type: "welcome", id, roster });
      for (const peer of peers) send(peer, { type: "player", player });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    const state = ws.deserializeAttachment();
    if (!state || typeof message !== "string" || message.length > 96)
      return ws.close(1008, "Invalid update");
    let pose;
    try {
      pose = JSON.parse(message);
    } catch {
      return ws.close(1008, "Invalid update");
    }
    if (!Array.isArray(pose) || pose.length !== 3 || !pose.every(Number.isFinite))
      return ws.close(1008, "Invalid pose");
    const [x, y, yaw] = pose;
    if (x < (y > -211 ? -311 : -965) || x > 311 || y < -1074 || y > 201 || Math.abs(yaw) > 3.15)
      return ws.close(1008, "Off campus");
    const now = Date.now();
    // A small burst allowance absorbs network jitter. Reject sustained floods.
    const tokens = Math.min(4, (state.tokens ?? 4) + (now - state.last) / 250);
    if (tokens < 1) return ws.close(1008, "Too many updates");
    state.tokens = tokens - 1;
    state.last = now;
    state.player.pose = pose;
    ws.serializeAttachment(state);
    for (const peer of this.members(ws))
      send(peer, { type: "player", player: state.player });
  }

  webSocketClose(ws) {
    const state = ws.deserializeAttachment();
    if (!state) return;
    const peers = this.members(ws);
    const id = state.player.id;
    // A replacement may have claimed this slot while the socket was closing.
    if (peers.some((peer) => peer.deserializeAttachment().player.id === id)) return;
    for (const peer of peers) send(peer, { type: "left", id });
  }

  webSocketError(ws) {
    ws.close(1011, "Disconnected");
    this.webSocketClose(ws);
  }
}
