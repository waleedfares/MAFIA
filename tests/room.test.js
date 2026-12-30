import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { get } from "node:http";
import { io } from "socket.io-client";

test("public proxy origin, LAN privacy and room limits", { timeout: 10000 }, async (t) => {
  const origin = "https://mafia.example";
  const frontend = "https://tareqmafia.vercel.app";
  const server = spawn(process.execPath, ["server/index.js"], {
    env: { ...process.env, PORT: 0, PUBLIC_ORIGIN: origin, FRONTEND_ORIGIN: frontend },
  });
  t.after(() => server.kill());
  const [data] = await once(server.stdout, "data");
  const port = data.toString().match(/localhost:(\d+)/)[1];
  const url = "http://127.0.0.1:" + port;
  assert.deepEqual(await (await fetch(url + "/local-addresses")).json(), []);
  function client(Origin, ip) {
    const s = io(url, {
      transports: ["websocket"],
      extraHeaders: { Host: "mafia.example", Origin, "X-Real-IP": ip },
      reconnection: false,
      forceNew: true,
    });
    t.after(() => s.close());
    return s;
  }
  const ip = "192.0.2.1";
  await once(client("http://mafia.example", ip), "connect_error");
  const unrelated = "https://mafia-neon-six.vercel.app";
  await once(client(unrelated, ip), "connect_error");
  async function poll(Origin) {
    const req = get(url + "/socket.io/?transport=polling&EIO=4", {
      headers: { Host: "mafia.example", Origin },
    });
    const [response] = await once(req, "response");
    response.resume();
    return response;
  }
  const allowed = await poll(frontend);
  assert.equal(allowed.statusCode, 200);
  assert.equal(allowed.headers["access-control-allow-origin"], frontend);
  const blocked = await poll(unrelated);
  assert.equal(blocked.statusCode, 403);
  assert.equal(blocked.headers["access-control-allow-origin"], undefined);
  const host = client(origin, ip);
  await once(host, "connect");
  const create = (s) =>
    s.timeout(1000).emitWithAck("play", { action: "create", name: "Host", avatar: 1 });
  for (let i = 0; i < 12; i++) {
    assert.ok((await create(host)).code);
    await host.timeout(1000).emitWithAck("play", { action: "leave" });
  }
  const retry = client(origin, ip);
  await once(retry, "connect");
  assert.match((await create(retry)).error, /Too many/);
  const other = client(frontend, "192.0.2.2");
  await once(other, "connect");
  assert.ok((await create(other)).code);
});

test(
  "20 seats, session recovery, capacity, permissions and personalized views",
  { timeout: 25000 },
  async (t) => {
    const server = spawn(process.execPath, ["server/index.js"], {
      env: { ...process.env, PORT: 0, PUBLIC_ORIGIN: "" },
    });
    const sockets = [];
    t.after(() => {
      for (const s of sockets) s.close();
      server.kill();
    });
    const [data] = await once(server.stdout, "data");
    const address = data.toString().match(/http:\/\/localhost:\d+/)[0];
    async function connect() {
      const socket = io(address, {
        transports: ["websocket"],
        reconnection: false,
        forceNew: true,
      });
      sockets.push(socket);
      socket.on("state", (s) => {
        socket.view = s;
      });
      await Promise.race([
        once(socket, "connect"),
        once(socket, "connect_error").then(([e]) => {
          throw e;
        }),
      ]);
      return socket;
    }
    const send = (s, req) => s.timeout(3000).emitWithAck("play", req);
    const host = await connect();
    const { code } = await send(host, {
      action: "create",
      name: "Host",
      avatar: 0,
    });
    assert.match(code, /^\d{6}$/);
    assert.ok((await send(host, { action: "start" })).error);
    const seats = [];
    for (let i = 1; i < 20; i++) {
      const peer = await connect();
      const seat = await send(peer, {
        action: "join",
        code,
        name: "Guest " + i,
        avatar: i,
      });
      assert.ok(seat.token);
      seats.push(seat);
    }
    const extra = await connect();
    assert.match(
      (await send(extra, { action: "join", name: "Extra", avatar: 0, code }))
        .error,
      /full/,
    );
    assert.ok(
      (await send(extra, { action: "resume", code, token: "wrong" })).error,
    );
    assert.ok((await send(sockets[1], { action: "start" })).error);
    assert.ok((await send(host, { action: "limit", value: 7 })).error);
    assert.deepEqual(await send(host, { action: "limit", value: 6 }), {});
    const oldId = sockets[1].view.me;
    sockets[1].close();
    await send(extra, { action: "resume", ...seats[0] });
    const connected = sockets.filter((s) => s.connected);
    assert.equal(connected.length, 20);
    const deals = connected.map(
      (s) =>
        new Promise((resolve) =>
          s.on("state", (state) => {
            if (state.phase === "deal") resolve(state);
          }),
        ),
    );
    assert.deepEqual(await send(host, { action: "start" }), {});
    const views = await Promise.all(deals);
    assert.equal(extra.view.me, oldId);
    assert.equal(
      views.filter((s) => s.players.find((p) => p.id === s.me).role === "Mafia")
        .length,
      6,
    );
    for (const s of views) {
      const own = s.players.find((p) => p.id === s.me);
      assert.equal(
        s.players.filter((p) => p.role).length,
        own.role === "Mafia" ? 6 : 1,
      );
      assert.ok(s.players.every((p) => !p.token && !p.socket));
    }
  },
);
