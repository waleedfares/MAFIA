import { randomInt, randomUUID } from "node:crypto";
import { questions, stories } from "./writing.js";

const sample = (list) => list[randomInt(list.length)];
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const maxMafia = (n) => Math.max(1, Math.floor(n / 3));
const night = ["Mafia", "Queen", "King"];
const votingSeconds = 30;
const timings = {
  deal: 15,
  Mafia: votingSeconds,
  Queen: votingSeconds,
  King: votingSeconds,
  poll: 5,
  dawn: 10,
  debate: 90,
  vote: votingSeconds,
  runoff: votingSeconds,
  verdict: 10,
};
function counts(values) {
  const tally = {};
  for (const id of values) tally[id] = (tally[id] || 0) + 1;
  return tally;
}
function top(tally) {
  const max = Math.max(...Object.values(tally));
  return Object.keys(tally).filter((id) => tally[id] === max);
}
export class Game {
  constructor(code) {
    this.code = code;
    this.players = [];
    this.phase = "lobby";
    this.limit = 1;
    this.seq = 0;
    this.choices = new Map();
    this.intel = [];
    this.round = 0;
    this.recap = [];
  }
  get living() {
    return this.players.filter((p) => p.alive);
  }
  get threshold() {
    return Math.ceil((this.living.length * 2) / 3);
  }
  byId(id) {
    return this.players.find((p) => p.id === id);
  }
  add(name, avatar) {
    if (this.phase !== "lobby") throw Error("That game has already started.");
    if (this.players.length >= 20) throw Error("This room is full.");
    if (
      typeof name !== "string" ||
      !/^([\p{L}\p{N}_.’' -]){1,16}$/u.test(name.trim())
    )
      throw Error("Use 1–16 letters, numbers, spaces or basic punctuation.");
    name = name.trim();
    if (this.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      throw Error("That name is taken. Pick another.");
    if (!Number.isInteger(avatar) || avatar < 0 || avatar >= 48)
      throw Error("Choose an animal.");
    const p = {
      id: randomUUID(),
      name,
      avatar,
      online: true,
      host: !this.players.length,
      alive: true,
    };
    this.players.push(p);
    return p;
  }
  remove(p) {
    if (this.phase !== "lobby" || p.host) return;
    this.players = this.players.filter((x) => x !== p);
    this.limit = Math.min(this.limit, maxMafia(this.players.length));
  }
  start() {
    const n = this.players.length;
    if (this.phase !== "lobby" || n < 4 || this.players.some((p) => !p.online))
      throw Error("You need at least four players, all connected.");
    const roles = shuffle([
      ...Array(this.limit).fill("Mafia"),
      "King",
      "Queen",
      ...Array(n - this.limit - 2).fill("Civilian"),
    ]);
    this.players.forEach((p, i) => (p.role = roles[i]));
    this.round = 1;
    this.enter("deal");
  }
  enter(phase) {
    this.phase = phase;
    this.seq++;
    this.choices.clear();
    this.duration = timings[phase] || 0;
    this.ends = this.duration ? Date.now() + this.duration * 1000 : null;
    if (night.includes(phase)) {
      if (!this.deck?.length) this.deck = shuffle(questions);
      this.question = this.deck.pop();
    }
  }
  active(p) {
    return p.alive && p.role === this.phase && night.includes(this.phase);
  }
  choose(p, value, seq) {
    const phase = this.phase;
    if (seq !== this.seq || !this.ends || Date.now() >= this.ends)
      throw Error("That turn is over.");
    const target = this.byId(value);
    if (night.includes(phase)) {
      if (!target?.alive) throw Error("Choose a living player.");
      if (this.active(p)) {
        if (phase === "Mafia" && target.role === "Mafia")
          throw Error("Choose someone outside the Mafia.");
        if (
          phase === "King" &&
          (p === target || this.intel.some((i) => i.id === value))
        )
          throw Error("Choose a new suspect.");
      }
    } else if (p.alive && phase === "debate") {
      if (typeof value !== "boolean") throw Error("Invalid choice.");
      if (value) this.choices.set(p.id, true);
      else this.choices.delete(p.id);
      if (this.choices.size >= this.threshold) this.enter("vote");
      return;
    } else if (p.alive && ["vote", "runoff"].includes(phase)) {
      if (value !== "skip" && !target?.alive) throw Error("Invalid vote.");
      if (phase === "runoff" && !this.tied.includes(value))
        throw Error("Choose a tied option.");
    } else throw Error("You cannot vote now.");
    this.choices.set(p.id, value);
  }
  resolveAction() {
    const role = this.phase,
      actors = this.living.filter((p) => this.active(p));
    const [first] = actors,
      choice = this.choices.get(first?.id);
    if (role === "Mafia")
      this.hit =
        choice && actors.every((p) => this.choices.get(p.id) === choice)
          ? choice
          : null;
    if (role === "Queen") this.save = choice;
    if (role === "King" && choice)
      this.intel.push({
        round: this.round,
        id: choice,
        mafia: this.byId(choice).role === "Mafia",
      });
    const answers = this.players
      .filter((p) => !this.active(p))
      .map((p) => this.choices.get(p.id))
      .filter(Boolean);
    const best = top(counts(answers));
    this.poll = {
      role,
      question: this.question,
      winner: best.length ? sample(best) : null,
    };
    this.enter("poll");
  }
  finishNight() {
    const victim = this.byId(this.hit);
    const kind = !victim
      ? "miss"
      : this.hit === this.save
        ? "save"
        : this.living.some((p) => p.role === "Queen")
          ? "kill"
          : "unprotected";
    const died = victim && this.hit !== this.save;
    if (died) victim.alive = false;
    this.news = {
      text: sample(stories[kind]).replaceAll("@", victim?.name || ""),
      id: victim?.id,
      title: !victim
        ? "Nobody died"
        : died
          ? victim.name + " was killed"
          : victim.name + " was saved",
    };
    this.recap.push({
      round: this.round,
      hit: victim?.name,
      protected: this.byId(this.save)?.name,
      check: this.byId(this.intel.find((i) => i.round === this.round)?.id)
        ?.name,
      night: this.news.text,
    });
    this.evaluate("dawn");
  }
  ballot() {
    const tally = counts(this.choices.values()),
      leaders = top(tally);
    this.tally = tally;
    if (this.phase === "vote" && leaders.length > 1) {
      this.tied = leaders;
      this.enter("runoff");
      return;
    }
    const out = leaders.length === 1 && this.byId(leaders[0]);
    if (out) out.alive = false;
    this.news = {
      title: out ? out.name + " was exiled" : "Nobody was exiled",
      id: out?.id,
      text: out
        ? sample(stories.exile).replaceAll("@", out.name)
        : !leaders.length
          ? "Not a single ballot. The city locked its doors in silence."
          : leaders.length > 1
            ? "Another deadlock. The judge tore up the ballots and called it a night."
            : "The city voted to skip. Everyone walked free, including the guilty.",
    };
    this.recap.at(-1).day = this.news.text;
    this.evaluate("verdict");
  }
  evaluate(next) {
    const mafia = this.living.filter((p) => p.role === "Mafia").length;
    if (!this.living.some((p) => p.role === "King"))
      this.reason = "The King is dead.";
    else if (!mafia) this.reason = "The last Mafia member is out.";
    else if (mafia * 2 >= this.living.length)
      this.reason = "The Mafia now control at least half the city.";
    if (this.reason) {
      this.winner = mafia ? "Mafia" : "City";
      this.finalPhase = next;
      this.enter("over");
    } else this.enter(next);
  }
  advance() {
    switch (this.phase) {
      case "deal":
        this.enter("Mafia");
        break;
      case "Mafia":
      case "Queen":
      case "King":
        this.resolveAction();
        break;
      case "poll":
        if (this.poll.role === "King") this.finishNight();
        else this.enter(this.poll.role === "Mafia" ? "Queen" : "King");
        break;
      case "dawn":
        this.enter("debate");
        break;
      case "debate":
        this.enter("vote");
        break;
      case "vote":
      case "runoff":
        this.ballot();
        break;
      case "verdict":
        this.round++;
        this.enter("Mafia");
        break;
    }
  }
  // Explicit allowlist. Never serialize the Game, player tokens, or other people's ballots.
  view(p) {
    const phase = this.phase,
      end = phase === "over",
      reveal = end || !p.alive;
    const team = p.role === "Mafia";
    const roster = this.players.map(
      ({ id, name, avatar, online, alive, host, role }) => ({
        id,
        name,
        avatar,
        online,
        alive,
        host,
        ...(reveal || p.id === id || (team && role === "Mafia")
          ? { role }
          : {}),
      }),
    );
    return {
      code: this.code,
      me: p.id,
      players: roster,
      phase,
      seq: this.seq,
      ends: this.ends,
      now: Date.now(),
      duration: this.duration,
      limit: this.limit,
      max: maxMafia(this.players.length),
      round: this.round,
      choice: this.choices.get(p.id),
      active: this.active(p),
      ...(night.includes(phase) && !this.active(p)
        ? { question: this.question }
        : {}),
      ...(phase === "Mafia" && this.active(p)
        ? {
            partners: this.living
              .filter((x) => x !== p && x.role === "Mafia")
              .map((x) => ({ name: x.name, target: this.choices.get(x.id) })),
          }
        : {}),
      ...(p.role === "King" ? { intel: this.intel } : {}),
      ...(phase === "poll" ? { poll: this.poll } : {}),
      ...(["dawn", "debate", "verdict", "over"].includes(phase)
        ? { news: this.news }
        : {}),
      ...(phase === "debate"
        ? { skips: this.choices.size, threshold: this.threshold }
        : {}),
      ...(phase === "runoff" ? { tied: this.tied } : {}),
      ...(["runoff", "verdict"].includes(phase) ||
      (end && this.finalPhase === "verdict")
        ? { tally: this.tally }
        : {}),
      ...(end
        ? { winner: this.winner, reason: this.reason, recap: this.recap }
        : {}),
    };
  }
}
