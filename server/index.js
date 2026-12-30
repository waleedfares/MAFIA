import express from "express";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { randomInt, randomUUID } from "node:crypto";
import { Server } from "socket.io";
import { Game, maxMafia } from "./game.js";
import { fileURLToPath } from "node:url";

const app = express();
app.disable("x-powered-by");
// In public mode Caddy is the only entry point and terminates TLS.
const publicOrigin = process.env.PUBLIC_ORIGIN
  ? new URL(process.env.PUBLIC_ORIGIN)
  : null;
if (publicOrigin && publicOrigin.protocol !== "https:")
  throw Error("PUBLIC_ORIGIN must use HTTPS.");
const allowedOrigins = publicOrigin ? [publicOrigin.origin] : [];
if (publicOrigin && process.env.FRONTEND_ORIGIN) {
  const frontend = new URL(process.env.FRONTEND_ORIGIN);
  if (frontend.protocol !== "https:")
    throw Error("FRONTEND_ORIGIN must use HTTPS.");
  allowedOrigins.push(frontend.origin);
}
const server = createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 4096,
  serveClient: false,
  // Polling needs CORS headers. Check WebSocket origins explicitly below as well.
  cors: publicOrigin ? { origin: allowedOrigins } : false,
  allowRequest: (req, cb) => {
    if (publicOrigin) {
      // Same-origin polling GETs may omit Origin.
      return cb(
        null,
        req.headers.host === publicOrigin.host &&
          (!req.headers.origin || allowedOrigins.includes(req.headers.origin)),
      );
    }
    try {
      cb(
        null,
        !req.headers.origin ||
          new URL(req.headers.origin).host === req.headers.host,
      );
    } catch {
      cb(null, false);
    }
  },
});
const port = Number(process.env.PORT || 3000);
let lan = [];
try {
  if (!publicOrigin) {
    lan = Object.values(networkInterfaces())
      .flat()
      .filter((i) => i.family === "IPv4" && !i.internal)
      .map((i) => "http://" + i.address + ":" + port);
  }
} catch {
  console.warn("Auto-detection of Wi-Fi address unavailable.");
}
app.get("/health", (_, res) => res.send("ok"));
app.get("/local-addresses", (req, res) =>
  res.json(
    ["localhost", "127.0.0.1", "[::1]"].includes(req.hostname) ? lan : [],
  ),
);
app.use(express.static(fileURLToPath(new URL("../dist", import.meta.url))));
const rooms = new Map();
// Share limits across reconnects, allowing a whole group on one Wi-Fi network.
const attempts = new Map();
setInterval(() => attempts.clear(), 60000).unref();
function checkRoomRequest(socket, action) {
  if (!publicOrigin) return;
  // The loopback proxy overwrites X-Real-IP on every request.
  const ip = socket.handshake.headers["x-real-ip"] || socket.handshake.address;
  const counts = attempts.get(ip) || { create: 0, join: 0, resume: 0 };
  attempts.set(ip, counts);
  if (++counts[action] > (action === "create" ? 12 : 120))
    throw Error("Too many room requests. Try again in a minute.");
}
function closeRoom(room, why) {
  rooms.delete(room.code);
  clearTimeout(room.timer);
  for (const p of room.players) {
    clearTimeout(p.cleanup);
    if (p.socket) {
      p.socket.data.room = null;
      p.socket.emit("closed", why);
    }
  }
}
function publish(room) {
  if (room.planned !== room.seq) {
    clearTimeout(room.timer);
    room.planned = room.seq;
    if (room.ends)
      room.timer = setTimeout(
        () => {
          room.advance();
          publish(room);
        },
        Math.max(0, room.ends - Date.now()),
      );
  }
  for (const p of room.players) p.socket?.emit("state", room.view(p));
}
function attach(socket, room, p) {
  clearTimeout(p.cleanup);
  if (p.socket && p.socket !== socket) {
    p.socket.data.room = null;
    p.socket.emit("closed", "Your seat is open in another tab.");
  }
  p.online = true;
  p.socket = socket;
  socket.data = { room, p };
}
function leave(socket, intentional) {
  const { room, p } = socket.data;
  if (!room || p.socket !== socket) return;
  p.socket = null;
  p.online = false;
  socket.data = {};
  if (room.phase === "lobby") {
    const expire = () => {
      if (!rooms.has(room.code) || room.phase !== "lobby" || p.online) return;
      if (p.host) closeRoom(room, "The host left the lobby.");
      else {
        room.remove(p);
        publish(room);
      }
    };
    if (intentional) return expire();
    p.cleanup = setTimeout(expire, p.host ? 120000 : 30000);
  }
  if (!room.players.some((x) => x.online)) room.emptySince = Date.now();
  publish(room);
}
setInterval(() => {
  for (const r of rooms.values())
    if (
      !r.players.some((p) => p.online) &&
      Date.now() - r.emptySince > 15 * 60 * 1000
    )
      closeRoom(r, "Room expired.");
}, 60000).unref();

io.on("connection", (socket) => {
  let budget = 40;
  const reset = setInterval(() => (budget = 40), 2000);
  socket.on("disconnect", () => {
    clearInterval(reset);
    leave(socket, false);
  });
  socket.on("play", (request, ack) => {
    if (typeof ack !== "function") return;
    try {
      if (--budget < 0) throw Error("Slow down for a moment.");
      const { action, code, name, avatar, value, token, seq } = request || {};
      let { room, p } = socket.data;
      if (action === "leave") {
        leave(socket, true);
        return ack({});
      }
      if (["create", "join", "resume"].includes(action)) {
        if (room) throw Error("You already have a seat.");
        checkRoomRequest(socket, action);
        if (action === "create") {
          if (rooms.size >= 1000) throw Error("Server full. Try later.");
          let key;
          do {
            key = String(randomInt(100000, 1000000));
          } while (rooms.has(key));
          room = new Game(key);
        } else room = rooms.get(code);
        if (!room) throw Error("Room not found. Check the six-digit code.");
        if (action === "resume") {
          p = room.players.find((x) => x.token === token);
          if (!p) throw Error("Your seat has expired.");
        } else {
          p = room.add(name, avatar);
          p.token = randomUUID();
        }
        rooms.set(room.code, room);
        attach(socket, room, p);
        ack({ code: room.code, token: p.token, host: p.host });
      } else {
        if (!room || p.socket !== socket)
          throw Error("Reconnect to your room.");
        if (action === "choose") room.choose(p, value, seq);
        else if (!p.host || room.phase !== "lobby")
          throw Error("Only the host can set up this room.");
        else if (action === "start") room.start();
        else if (
          action === "limit" &&
          Number.isInteger(value) &&
          value >= 1 &&
          value <= maxMafia(room.players.length)
        )
          room.limit = value;
        else throw Error("Invalid setting.");
        ack({});
      }
      publish(room);
    } catch (e) {
      ack({ error: e.message });
    }
  });
});
server.listen(port, publicOrigin ? "127.0.0.1" : "0.0.0.0", () =>
  console.log(
    "Tareqmafia ready. Open http://localhost:" +
      server.address().port +
      (lan.length ? " or join over Wi-Fi at " + lan.join(" or ") : ""),
  ),
);
