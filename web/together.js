"use strict";

// Only the invitation is read from the fragment. Never route sockets to a
// hostname supplied by an invite. Offline copies make no multiplayer requests.
function walkTogether({ getView, begin, meet, redraw, notify, position, show }) {
  const local = location.origin === "http://127.0.0.1:4397";
  const endpoint = local
    ? "ws://127.0.0.1:8787"
    : "wss://vt-walk-together.cysbc1999.workers.dev";
  const available = !window.files && (local || location.protocol === "https:") &&
    !!window.WebSocket && !!window.crypto?.getRandomValues;
  const $ = (id) => document.getElementById(id);
  const friends = new Map();
  const room = $("together");
  const message = $("roomStatus");
  const action = $("joinRoom");
  let invitation = null, socket = null, self = null, timeout, background;
  let lastSent = -Infinity, lastPose = "";
  if (!available) return { leave() {}, frame() {}, guests: () => [] };
  $("openRoom").hidden = $("manageRoom").hidden = false;

  function readInvite() {
    if (socket) return;
    invitation = /^#walk=([a-f0-9]{32})$/.exec(location.hash)?.[1] || null;
    action.textContent = invitation ? "Join walk" : "Create a walk";
    if (invitation) show("together");
  }

  function refresh() {
    const active = self !== null;
    $("roomSetup").hidden = active;
    $("roomActive").hidden = !active;
    $("roomBadge").hidden = !active;
    action.disabled = !!socket;
    $("manageRoom").textContent = active ? "Manage group" : "Walk Together";
    if (!active) return;
    const count = friends.size + 1;
    $("roomCount").textContent = count + "/4";
    $("roomSummary").textContent = "You’re " + Walkers.names[self] + " · " + count + " of 4";
    $("roster").replaceChildren();
    for (const friend of friends.values()) {
      const button = document.createElement("button");
      button.textContent = "Meet " + Walkers.names[friend.id];
      button.style.setProperty("--coat", friend.color);
      button.disabled = !friend.pose;
      button.onclick = () => {
        if (!meet(friend.pose)) message.textContent = "No clear spot nearby. Try again when your friend moves.";
      };
      $("roster").append(button);
    }
  }

  function leave(reason = "") {
    clearTimeout(timeout);
    clearTimeout(background);
    const old = socket;
    socket = self = null;
    old?.close();
    for (const friend of friends.values()) friend.pin.remove();
    friends.clear();
    lastSent = -Infinity;
    lastPose = $("inviteLink").value = "";
    message.textContent = reason;
    refresh();
    redraw();
    if (reason && (room.hidden || !$("panel").open)) notify(reason);
  }

  function update({ id, pose }) {
    let friend = friends.get(id);
    const ready = !!friend?.pose;
    if (!friend) {
      const pin = document.createElement("span");
      pin.className = "friendPin";
      pin.hidden = true;
      pin.title = pin.textContent = Walkers.names[id];
      const color = "rgb(" + Walkers.coats[id].join(",") + ")";
      pin.style.setProperty("--coat", color);
      $("paper").append(pin);
      friend = { id, pin, color, stride: 0, phase: 0 };
      friends.set(id, friend);
    }
    friend.pose = pose;
    if (pose) {
      const [x, y, yaw] = pose;
      position(friend.pin, x, y);
      friend.pin.hidden = false;
      if (!ready || Math.hypot(x - friend.x, y - friend.y) > 8)
        Object.assign(friend, { x, y, yaw, stride: 0 });
      redraw();
    }
    if (!ready) refresh();
  }

  function connect() {
    const key = invitation || Array.from(crypto.getRandomValues(new Uint8Array(16)),
      (b) => b.toString(16).padStart(2, "0")).join("");
    const mode = invitation ? "join" : "create";
    const color = $("preferOrange").checked ? "orange" : "maroon";
    const fallback = "Group unavailable. You can keep walking solo.";
    message.textContent = "Connecting…";
    try {
      socket = new WebSocket(endpoint + "/v1/" + mode + "/" + key + "/" + color);
    } catch {
      return leave(fallback);
    }
    const connection = socket;
    refresh();
    timeout = setTimeout(() => leave(fallback), 10000);
    connection.onclose = ({ code }) => {
      if (connection !== socket) return;
      leave(code === 4004 ? "This walk is full. Four people can join." :
        code === 4001 ? "This invitation has expired." : fallback);
    };
    connection.onmessage = ({ data }) => {
      if (connection !== socket) return;
      const event = JSON.parse(data);
      if (event.type === "welcome") {
        clearTimeout(timeout);
        self = event.id;
        for (const player of event.roster) update(player);
        $("inviteLink").value = location.origin + location.pathname + "#walk=" + key;
        message.textContent = "";
        refresh();
        publish(performance.now());
      } else if (event.type === "player") {
        update(event.player);
      } else if (event.type === "left") {
        friends.get(event.id)?.pin.remove();
        friends.delete(event.id);
        refresh();
        redraw();
      }
    };
  }

  function publish(t) {
    if (self === null || socket.readyState !== 1 || socket.bufferedAmount ||
        t - lastSent < 250 || document.hidden) return;
    const { x, y, yaw } = getView();
    const angle = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const pose = JSON.stringify([+x.toFixed(2), +y.toFixed(2), +angle.toFixed(2)]);
    if (pose === lastPose) return;
    socket.send(pose);
    lastPose = pose;
    lastSent = t;
  }

  action.onclick = async () => {
    if (socket || action.disabled) return;
    action.disabled = true;
    if (!(await begin())) {
      action.disabled = false;
      message.textContent = "Couldn’t load campus. Try again.";
      return;
    }
    if ($("panel").open && !room.hidden) connect();
    else action.disabled = false;
  };
  $("copyInvite").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("inviteLink").value);
      message.textContent = "Link copied. Share it with up to three friends.";
    } catch {
      $("inviteLink").select();
      message.textContent = "Copy the selected link to invite friends.";
    }
  };
  $("walkNow").onclick = () => $("panel").close();
  $("leaveRoom").onclick = () => {
    leave();
    if (invitation) history.replaceState(null, "", location.pathname + location.search);
    readInvite();
    $("panel").close();
  };
  $("panel").addEventListener("close", () => {
    if (self === null && socket) leave();
  });
  window.addEventListener("pagehide", () => leave());
  window.addEventListener("hashchange", readInvite);
  document.addEventListener("visibilitychange", () => {
    clearTimeout(background);
    if (document.hidden && socket)
      background = setTimeout(() => leave("Left the group while away."), 60000);
  });
  readInvite();
  return {
    leave,
    guests: () => [...friends.values()].filter((friend) => friend.pose),
    frame(t, dt) {
      if (!socket) return;
      publish(t);
      const blend = 1 - Math.exp(-dt * 14);
      for (const f of friends.values()) {
        if (!f.pose) continue;
        const [x, y, yaw] = f.pose;
        const d = yaw - f.yaw, turn = Math.atan2(Math.sin(d), Math.cos(d));
        const distance = Math.hypot(x - f.x, y - f.y);
        if (distance < 0.01 && Math.abs(turn) < 0.002 && !f.stride) continue;
        f.x += (x - f.x) * blend;
        f.y += (y - f.y) * blend;
        f.yaw += turn * blend;
        f.phase += distance * blend * 3;
        f.stride = distance < 0.04 ? 0 : Math.sin(f.phase) * 0.15;
        redraw();
      }
    },
  };
}
