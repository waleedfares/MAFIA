import { test } from "node:test";
import assert from "node:assert/strict";
import { Game, maxMafia } from "../server/game.js";
import { questions } from "../server/writing.js";

function table(n = 6) {
  const g = new Game("123456");
  for (let i = 0; i < n; i++) g.add("Player " + i, i);
  g.limit = maxMafia(n);
  g.start();
  g.players.sort(
    (a, b) =>
      ["Mafia", "King", "Queen", "Civilian"].indexOf(a.role) -
      ["Mafia", "King", "Queen", "Civilian"].indexOf(b.role),
  );
  g.advance();
  return g;
}
function advance(g, n = 1) {
  for (let j = 0; j < n; j++) g.advance();
}
function pick(g, p, target) {
  g.choose(p, target?.id ?? target, g.seq);
}
test("question bank has at least 200 unique questions", () =>
  assert.ok(new Set(questions).size >= 200));
test("roles, cap, lobby limits and names", () => {
  for (let n = 4; n <= 20; n++) {
    const g = table(n);
    assert.equal(
      g.players.filter((p) => p.role === "Mafia").length,
      Math.floor(n / 3),
    );
    for (const role of ["King", "Queen"])
      assert.equal(g.players.filter((p) => p.role === role).length, 1);
    assert.throws(() => g.add("Late", 1));
  }
  const g = new Game("123456");
  g.add("Tareq", 1);
  assert.throws(() => g.add(" tareq ", 2));
  assert.throws(() => g.start());
  for (let i = 1; i < 20; i++) g.add("P" + i, i);
  assert.throws(() => g.add("Extra", 0));
});
test("night actions and roast votes share a 30-second timer", () => {
  const g = table();
  for (const phase of ["Mafia", "Queen", "King"]) {
    assert.equal(g.phase, phase);
    for (const player of g.players) assert.equal(g.view(player).duration, 30);
    advance(g);
    assert.equal(g.phase, "poll");
    assert.equal(g.duration, 5);
    advance(g);
  }
});
test("only teammates see live picks and a divided vote misses", () => {
  const g = table(),
    [a, b, k, q, c, d] = g.players;
  pick(g, a, c);
  pick(g, b, d);
  pick(g, k, a);
  assert.equal(g.view(b).partners[0].target, c.id);
  assert.equal(g.view(q).partners, undefined);
  assert.equal(g.view(c).players.filter((p) => p.role).length, 1);
  assert.equal(g.view(a).players.filter((p) => p.role).length, 2);
  assert.throws(() => pick(g, a, b));
  advance(g);
  assert.equal(g.view(a).poll.winner, a.id);
  assert.equal(g.hit, null);
  advance(g, 5);
  assert.match(g.news.text, /trash teamwork/i);
  assert.equal(g.living.length, 6);
});
test("changes count, Queen can save herself repeatedly and King cannot repeat", () => {
  const g = table(),
    [a, b, k, q, c] = g.players;
  for (let i = 0; i < 2; i++) {
    pick(g, a, c);
    pick(g, a, q);
    pick(g, b, q);
    advance(g, 2);
    pick(g, q, q);
    advance(g, 2);
    assert.throws(() => pick(g, k, k));
    if (i === 0) pick(g, k, b);
    else assert.throws(() => pick(g, k, b));
    advance(g, 2);
    assert.equal(g.view(k).intel[0].mafia, true);
    assert.equal(g.view(q).intel, undefined);
    assert.ok(q.alive);
    assert.match(g.news.title, /saved/);
    advance(g, 4);
  }
});
test("Queen death preserves all three timed phases, spectators see roles but cannot vote", () => {
  const g = table(),
    [a, b, k, q] = g.players;
  pick(g, a, q);
  pick(g, b, q);
  advance(g, 6);
  assert.equal(g.view(q).players.filter((p) => p.role).length, 6);
  assert.equal(g.view(k).players.find((p) => p.id === q.id).role, undefined);
  advance(g);
  assert.throws(() => pick(g, q, true));
  advance(g);
  assert.throws(() => pick(g, q, k));
  advance(g, 4);
  assert.equal(g.phase, "Queen");
  assert.equal(g.duration, 30);
  assert.ok(g.players.every((p) => g.view(p).question));
});
test("King death ends the game even without parity", () => {
  const g = table(),
    [a, b, k] = g.players;
  pick(g, a, k);
  pick(g, b, k);
  advance(g, 6);
  assert.equal(g.phase, "over");
  assert.equal(g.reason, "The King is dead.");
  assert.equal(g.winner, "Mafia");
});
test("two-thirds, hidden votes, tied runoff, stale requests, skip", () => {
  const g = table(),
    [a, b, k, q, c, d] = g.players;
  advance(g, 7);
  assert.equal(g.duration, 90);
  const seq = g.seq;
  for (const p of [a, b, k]) pick(g, p, true);
  assert.equal(g.phase, "debate");
  pick(g, q, true);
  assert.equal(g.phase, "vote");
  assert.equal(g.duration, 30);
  assert.throws(() => g.choose(q, c.id, seq));
  pick(g, b, c);
  pick(g, a, d);
  assert.equal(g.view(k).tally, undefined);
  advance(g);
  assert.equal(g.phase, "runoff");
  assert.equal(g.duration, 30);
  assert.throws(() => pick(g, k, a));
  pick(g, q, d);
  pick(g, a, c);
  advance(g);
  assert.equal(g.living.length, 6);
  assert.equal(g.phase, "verdict");
  advance(g, 9);
  pick(g, q, "skip");
  advance(g);
  assert.equal(g.living.length, 6);
  assert.match(g.news.text, /skip/);
});
test("City wins and Mafia parity win", () => {
  const g = table(4),
    [a, k, q, c] = g.players;
  advance(g, 8);
  pick(g, k, a);
  advance(g);
  assert.equal(g.winner, "City");
  const h = table(4),
    [m, king, queen, civ] = h.players;
  pick(h, m, civ);
  advance(h, 8);
  pick(h, m, queen);
  advance(h);
  assert.equal(h.winner, "Mafia");
});
