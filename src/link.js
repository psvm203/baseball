import { Peer } from "peerjs";
// The two browsers talk to each other directly. A PeerJS server only introduces
// them by room code, and VITE_PEER_SERVER can point to one of your own.
const server = import.meta.env.VITE_PEER_SERVER;
const room = (code) => "d82-" + code;
const patience = 20000;
// How long one try to join may take, as an offer can get lost on its way.
const tryTime = 8000;

function options() {
  if (!server) return {};
  const { protocol, hostname, port, pathname } = new URL(server);
  const secure = protocol === "https:";
  return {
    host: hostname,
    port: Number(port) || (secure ? 443 : 80),
    path: pathname,
    secure,
  };
}
const newCode = () =>
  String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, "0");

// Join the room with a code, or open a new one without. The handlers in `on`
// may be replaced at any time: listed(code), open(), message(data), closed(why).
export function openLink(code, on) {
  const hosting = !code;
  let peer,
    conn,
    timer,
    attempt,
    failure = "timeout",
    done = false;
  const link = { on, hosting, send, close };

  function send(data) {
    if (conn?.open) conn.send(data);
  }
  function close(why) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    clearTimeout(attempt);
    window.removeEventListener("pagehide", leave);
    document.removeEventListener("visibilitychange", refresh);
    peer.destroy();
    if (why) link.on.closed(why);
  }
  const leave = () => close();
  // A phone can wake up with a dead socket that still looks open.
  function refresh() {
    if (!document.hidden && !conn && peer.open) peer.disconnect();
  }
  function use(next) {
    next.on("open", () => {
      if (conn || done) return next.close();
      conn = next;
      clearTimeout(timer);
      clearTimeout(attempt);
      // Two players are enough, so take the room off the server.
      peer.disconnect();
      link.on.open();
    });
    next.on("data", (data) => {
      if (next === conn && !done) link.on.message(data);
    });
    next.on("close", () => {
      if (next === conn) close("left");
    });
  }
  function start() {
    let listed = false;
    const id = code ?? newCode();
    let call;
    const self = (peer = hosting
      ? new Peer(room(id), options())
      : new Peer(options()));
    // The host may be away from the server for a moment, so keep trying.
    function retry(why) {
      if (conn || done || self !== peer) return;
      failure = why;
      clearTimeout(attempt);
      self.destroy();
      attempt = setTimeout(start, 1000);
    }
    if (!hosting) attempt = setTimeout(retry, tryTime, "timeout");
    self.on("open", () => {
      if (hosting) {
        if (!listed) link.on.listed(id);
        listed = true;
      } else {
        call = self.connect(room(id), {
          reliable: true,
          serialization: "json",
        });
        call.on("error", () => retry("timeout"));
        use(call);
      }
    });
    self.on("connection", use);
    self.on("error", ({ type }) => {
      if (conn || done) return;
      if (hosting && !listed && type === "unavailable-id") return start();
      if (!hosting && type !== "browser-incompatible") {
        // A host that has answered leaves the server once connected.
        if (
          type === "peer-unavailable" &&
          call?.peerConnection?.remoteDescription
        )
          return;
        return retry(type);
      }
      // A phone may drop the server while its owner sends the code to a friend.
      if (!listed) close(type);
    });
    self.on("disconnected", () => {
      if (!listed) return;
      setTimeout(() => {
        if (!conn && !done && self.disconnected) self.reconnect();
      }, 1000);
    });
  }
  window.addEventListener("pagehide", leave);
  if (hosting) document.addEventListener("visibilitychange", refresh);
  else timer = setTimeout(() => close(failure), patience);
  start();
  return link;
}
