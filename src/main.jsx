import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Crown,
  Eye,
  LogIn,
  LogOut,
  Maximize,
  Minimize,
  Minus,
  Plus,
  Shuffle,
  UsersRound,
  Volume2,
  VolumeX,
  X,
  Spade,
  Diamond,
  Heart,
  Club,
  Clock3,
  Skull,
  Shield,
  UserRound,
  FastForward,
  Share2,
} from "lucide-react";
import "@fontsource/anton/latin.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "./style.css";

// The Vercel build serves static files. Both public sites share the VPS rooms.
const gameServer =
  location.origin === "https://mafia-neon-six.vercel.app"
    ? "https://mafia.51-20-12-89.sslip.io"
    : location.origin;
const socket = io(gameServer, { autoConnect: false });
const read = (key, def = null) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? def;
  } catch {
    return def;
  }
};
function remember(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
const invited = new URLSearchParams(location.search)
  .get("room")
  ?.match(/^\d{6}$/)?.[0];
const animals =
  "Wolf,Lion,Fox,Panther,Owl,Bear,Raccoon,Tiger,Raven,Rabbit,Crocodile,Deer,Bulldog,Panda,Cat,Polar bear,Red panda,Koala,Doberman,Eagle,Badger,Moose,Chimp,White tiger,Boar,Shark,Squirrel,Leopard,Blue jay,Gorilla,Hare,Retriever,Bat,Frog,Zebra,Penguin,Bison,Toucan,Camel,Seal,Otter,Lynx,Chihuahua,Horse,Hedgehog,Falcon,Elephant,Goat".split(
    ",",
  );
const descriptions = {
  Mafia:
    "Agree on one victim in 15 seconds. If any living Mafia member disagrees or misses the deadline, nobody dies.",
  Queen:
    "Protect one person each night. You can save yourself or pick the same person again.",
  King: "Investigate one new player each night to learn if they are Mafia. If you die, the Mafia win immediately.",
  Civilian:
    "Watch the table, catch lies and vote out the Mafia. Keep the King alive.",
};
const roles = { Mafia: Skull, Queen: Shield, King: Crown, Civilian: UserRound };
const labels = {
  deal: "Secret roles",
  Mafia: "Mafia",
  Queen: "Queen",
  King: "King",
  poll: "Table verdict",
  dawn: "Daybreak",
  debate: "Discussion",
  vote: "Voting",
  runoff: "Runoff",
  verdict: "Verdict",
  over: "Game over",
};
const bell = new Audio("/bell.mp3");
const narrator = window.speechSynthesis;
function soundOn() {
  bell.currentTime = 0;
  bell.play().catch(() => {});
  if (narrator) {
    narrator.cancel();
    narrator.speak(new SpeechSynthesisUtterance(" "));
  }
}
function speak(text) {
  if (!narrator) return;
  narrator.cancel();
  const line = new SpeechSynthesisUtterance(text);
  line.lang = "en-US";
  line.pitch = 0.74;
  line.rate = 0.96;
  narrator.speak(line);
}
// Only public narration. Never speak a role card, a private action or a King result.
function announce(s) {
  const script = {
    deal: "Keep your role secret.",
    Mafia: "The city falls asleep. The Mafia awakens.",
    Queen: "The Queen chooses whom to protect.",
    King: "The King investigates.",
    debate: "Discuss your suspects.",
    vote: "Cast your votes.",
    runoff: "A tie. Vote again.",
    dawn: s.news?.text,
    verdict: s.news?.text,
    over: s.news?.text + " " + s.reason + " The " + s.winner + " win.",
  };
  if (script[s.phase]) {
    bell.currentTime = 0;
    bell.play().catch(() => {});
    speak(script[s.phase]);
  }
}
function Avatar({ i, size = 38 }) {
  return (
    <span
      role="img"
      aria-label={animals[i]}
      className="avatar"
      style={{
        width: size,
        height: size,
        backgroundImage: "url(/animals" + Math.floor(i / 16) + ".webp)",
        backgroundPosition:
          ((i % 4) * 100) / 3 +
          "% " +
          ((Math.floor(i / 4) % 4) * 100) / 3 +
          "%",
      }}
    />
  );
}
function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-label={title}
    >
      <article>
        <div className="top">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </article>
    </dialog>
  );
}
function Guide() {
  return (
    <div className="guide">
      <p>
        Gather 4–20 players in person, one phone each. Create a room, share the
        code and let the host pick the Mafia count.
      </p>
      {Object.entries(roles).map(([role, Icon]) => (
        <section key={role}>
          <Icon />
          <div>
            <strong>{role}</strong>
            <p>{descriptions[role]}</p>
          </div>
        </section>
      ))}
      <h3>Night falls</h3>
      <p>
        Mafia, Queen, then King each get 15 seconds. Everyone else answers a
        roast question. Tap to change your pick until time runs out. Only the
        winner of each roast is shown. Ties are broken at random.
      </p>
      <h3>Day breaks</h3>
      <p>
        Discuss the news out loud for 90 seconds. Two-thirds of living players
        can end discussion early. Vote anonymously for a player or skip. The
        highest total wins. A tie triggers one runoff, then a second tie means
        no exile.
      </p>
      <h3>Win the city</h3>
      <p>
        The city wins by eliminating every Mafia member. Mafia win if the King
        dies or they control at least half of the living players. Dead players
        can see every role. Stay quiet and keep the screen hidden.
      </p>
      <p>
        Use sound on one device for narration. Keep all phones unlocked. If
        disconnected, reopen the same browser to rejoin.
      </p>
    </div>
  );
}
function Home({ open }) {
  return (
    <main className="home">
      <div className="hero">
        <h1 aria-label="Tareqmafia">
          <span>TAREQ</span>
          <span>MAFIA</span>
        </h1>
        <div className="tag">
          <i />
          TRUST NO ONE
          <i />
        </div>
        <div className="actions">
          <button className="primary action" onClick={() => open("create")}>
            <Plus />
            Create room
          </button>
          <button className="action" onClick={() => open("join")}>
            <LogIn />
            Join room
          </button>
        </div>
        <div className="meta">
          <UsersRound size={17} />
          4–20 players
          <b /> <Clock3 size={16} />
          15–30 min
        </div>
      </div>
      <div className="suits" aria-hidden="true">
        <Spade />
        <Heart />
        <Club />
        <Diamond />
      </div>
    </main>
  );
}
function Identity({ mode, send, busy, back }) {
  const [code, setCode] = useState(invited || ""),
    [name, setName] = useState(read("name", "")),
    [avatar, setAvatar] = useState(read("avatar", 0));
  const [page, setPage] = useState(Math.floor(avatar / 16));
  const create = mode === "create";
  return (
    <main className="panel entry">
      <div className="top">
        <button className="icon" onClick={back} aria-label="Back">
          <ArrowLeft />
        </button>
        <h2>{create ? "Create room" : "Join room"}</h2>
        <span className="spacer" />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          remember("name", name.trim());
          remember("avatar", avatar);
          send({ action: mode, code, name, avatar });
        }}
      >
        {!create && (
          <label>
            Room code
            <input
              className="digits"
              placeholder="000000"
              autoComplete="off"
              inputMode="numeric"
              required
              pattern="[0-9]{6}"
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
            />
          </label>
        )}
        <label>
          Your name
          <input
            value={name}
            placeholder="Enter your nickname"
            required
            maxLength={16}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="top">
          <label>Choose your animal</label>
          <button
            type="button"
            className="link"
            onClick={() => {
              const v = (avatar + 1 + Math.floor(Math.random() * 47)) % 48;
              setAvatar(v);
              setPage(Math.floor(v / 16));
            }}
          >
            <Shuffle size={15} />
            Random
          </button>
        </div>
        <div className="animals">
          {animals.slice(page * 16, page * 16 + 16).map((a, j) => {
            const i = j + page * 16;
            return (
              <button
                type="button"
                title={a}
                aria-pressed={avatar === i}
                key={a}
                onClick={() => setAvatar(i)}
              >
                <Avatar i={i} size="100%" />
              </button>
            );
          })}
        </div>
        <div className="pages">
          {[0, 1, 2].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={"Animal page " + (n + 1)}
              aria-pressed={n === page}
              onClick={() => setPage(n)}
            >
              <i />
            </button>
          ))}
        </div>
        <button
          className="primary action"
          disabled={!name.trim() || (!create && code.length !== 6) || busy}
        >
          {busy ? "Connecting…" : create ? "Create room" : "Join room"}
          <ArrowRight />
        </button>
      </form>
    </main>
  );
}
function Roster({ s }) {
  return (
    <div className="roster">
      {s.players.map((p) => (
        <div className="person" key={p.id}>
          <Avatar i={p.avatar} />
          <div>
            <strong>
              {p.name}
              {p.id === s.me ? " (you)" : ""}
            </strong>
            <small>
              {[
                !p.alive && "Out",
                !p.online && "Offline",
                p.host && s.phase === "lobby" && "Host",
                p.role,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </div>
        </div>
      ))}
    </div>
  );
}
function Lobby({ s, me, send, leave }) {
  const [lan, setLan] = useState([]),
    [index, setIndex] = useState(0),
    [copied, setCopied] = useState("");
  useEffect(() => {
    if (!["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return;
    fetch("/local-addresses")
      .then((r) => r.json())
      .then(setLan)
      .catch(() => {});
  }, []);
  const url = (lan[index] || location.origin) + "/?room=" + s.code;
  const enough = s.players.length >= 4,
    ready = enough && s.players.every((p) => p.online);
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: "Tareqmafia", url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied("Copied!");
        setTimeout(() => setCopied(""), 1800);
      }
    } catch (e) {
      if (e.name !== "AbortError") setCopied(url);
    }
  }
  return (
    <main className="panel">
      <div className="top">
        <h2>Waiting room</h2>
        <button className="link" onClick={leave}>
          <LogOut size={16} />
          Leave
        </button>
      </div>
      <div className="invite">
        <div>
          <label>Room code</label>
          <div className="number">{s.code}</div>
          <button className="link" onClick={share}>
            {navigator.share ? <Share2 size={16} /> : <Copy size={16} />}
            {copied || "Share invite"}
          </button>
        </div>
        <QRCodeSVG value={url} size={104} marginSize={3} title="Scan to join" />
      </div>
      {lan.length > 1 && (
        <label>
          Wi-Fi address
          <select
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
          >
            {lan.map((address, i) => (
              <option value={i} key={address}>
                {address}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="top setting">
        <div>
          <h3>Mafia members</h3>
          <small>
            1 Queen · 1 King ·{" "}
            {s.players.length >= 4 ? s.players.length - s.limit - 2 : "…"}{" "}
            {s.players.length - s.limit === 3 ? "civilian" : "civilians"}
          </small>
        </div>
        <div className="step">
          {me.host && (
            <button
              className="icon"
              aria-label="Fewer Mafia"
              disabled={s.limit <= 1}
              onClick={() => send({ action: "limit", value: s.limit - 1 })}
            >
              <Minus />
            </button>
          )}
          {s.limit}
          {me.host && (
            <button
              className="icon"
              aria-label="More Mafia"
              disabled={s.limit >= s.max}
              onClick={() => send({ action: "limit", value: s.limit + 1 })}
            >
              <Plus />
            </button>
          )}
        </div>
      </div>
      <div className="top">
        <h3>Players</h3>
        <small>{s.players.length} / 20</small>
      </div>
      <Roster s={s} />
      {me.host ? (
        <button
          className="primary action"
          disabled={!ready}
          onClick={() => send({ action: "start" })}
        >
          {!enough
            ? "Need " + (4 - s.players.length) + " more"
            : ready
              ? "Start game"
              : "Waiting for reconnection"}
        </button>
      ) : (
        <p>Waiting for the host to start…</p>
      )}
    </main>
  );
}
function Card({ s, me }) {
  const partners = s.players.filter(
    (p) => p.role === "Mafia" && p.id !== me.id,
  );
  return (
    <div className="scene secret">
      <Spade size={42} fill="currentColor" />
      <label>Your secret role</label>
      <h2>{me.role}</h2>
      <p>{descriptions[me.role]}</p>
      {me.role === "Mafia" && (
        <strong>
          {partners.length
            ? "Your crew · " + partners.map((p) => p.name).join(", ")
            : "You work alone."}
        </strong>
      )}
      {s.intel?.map((i) => (
        <strong key={i.id}>
          {s.players.find((p) => p.id === i.id)?.name} ·{" "}
          {i.mafia ? "Mafia" : "Not Mafia"}
        </strong>
      ))}
    </div>
  );
}
function Clock({ s }) {
  const [offset, setOffset] = useState(() => s.now - Date.now());
  const [time, tick] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 150);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    setOffset(s.now - Date.now());
    tick(Date.now());
  }, [s.seq]);
  const ms = Math.max(0, s.ends - time - offset),
    secs = Math.ceil(ms / 1000);
  return (
    <>
      <div className="clock">
        {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
      </div>
      <div className="progress">
        <i style={{ width: Math.min(100, ms / 10 / s.duration) + "%" }} />
      </div>
    </>
  );
}
function Choices({ s, choose }) {
  const night = ["King", "Queen", "Mafia"].includes(s.phase);
  const options = s.players.filter((p) => p.alive);
  if (!night) options.push({ id: "skip", name: "Skip exile" });
  const blocked = (p) =>
    s.active &&
    ((s.phase === "King" &&
      (p.id === s.me || s.intel.some((i) => i.id === p.id))) ||
      (s.phase === "Mafia" && p.role === "Mafia"));
  const done = options.every(blocked);
  return (
    <>
      <div className="prompt">
        <label>{night ? "Night " + s.round : "Anonymous ballot"}</label>
        <h3>
          {s.question ||
            {
              King: done ? "All suspects checked" : "Who will you investigate?",
              Queen: "Who will you protect?",
              Mafia: "Who will you attack?",
              vote: "Who should be exiled?",
              runoff: "Break the tie",
            }[s.phase]}
        </h3>
        <small>
          {done
            ? "Open your role card for past results."
            : s.phase === "runoff"
              ? "Vote again. Another tie means nobody leaves."
              : s.active && s.phase === "Mafia"
                ? "All living Mafia must agree."
                : "Tap a choice. Change it until time runs out."}
        </small>
      </div>
      <div className="choices">
        {options
          .filter((p) => !s.tied || s.tied.includes(p.id))
          .map((p) => {
            const crew = s.partners
              ?.filter((c) => c.target === p.id)
              .map((c) => c.name);
            return (
              <button
                key={p.id}
                disabled={blocked(p)}
                aria-pressed={s.choice === p.id}
                onClick={() => choose(p.id)}
              >
                {p.id === "skip" ? (
                  <FastForward />
                ) : (
                  <Avatar i={p.avatar} size={34} />
                )}
                <span>
                  {p.name}
                  {p.id === s.me ? " (you)" : ""}
                  {!!crew?.length && <small>{crew.join(", ")}</small>}
                </span>
                {s.choice === p.id && <Check size={16} />}
              </button>
            );
          })}
      </div>
      {!!s.partners?.length && (
        <p>
          {s.partners
            .map(
              (c) =>
                c.name +
                " → " +
                (s.players.find((p) => p.id === c.target)?.name || "deciding"),
            )
            .join(" · ")}
        </p>
      )}
    </>
  );
}
function Result({ s }) {
  const win = s.players.find((p) => p.id === s.poll.winner),
    check = s.intel?.find((i) => i.round === s.round);
  return (
    <div className="scene">
      <label>Table verdict</label>
      <h3>{s.poll.question}</h3>
      {win && <Avatar i={win.avatar} size={100} />}
      <h2>{win?.name || "No picks"}</h2>
      {s.poll.role === "King" && s.intel && (
        <p>
          {check
            ? s.players.find((p) => p.id === check.id).name +
              (check.mafia ? " is Mafia." : " is not Mafia.")
            : "No investigation."}
        </p>
      )}
    </div>
  );
}
function News({ s }) {
  const player = s.players.find((p) => p.id === s.news.id);
  return (
    <div className="scene">
      {player && <Avatar i={player.avatar} size={78} />}
      <h3>{s.news.title}</h3>
      <p>{s.news.text}</p>
    </div>
  );
}
function Tally({ s }) {
  return (
    <div className="tally">
      <label>{s.phase === "runoff" ? "First vote" : "Vote totals"}</label>
      {s.players
        .concat({ id: "skip", name: "Skip exile" })
        .filter((p) => s.tally[p.id])
        .map((p) => (
          <div className="top" key={p.id}>
            <span>{p.name}</span>
            <b>{s.tally[p.id]}</b>
          </div>
        ))}
      {!Object.keys(s.tally).length && <p>No votes.</p>}
    </div>
  );
}
function Match({ s, me, send, leave }) {
  const [privateView, show] = useState(false);
  const choose = (value) => send({ action: "choose", seq: s.seq, value });
  const ph = s.phase,
    night = ["Mafia", "Queen", "King"].includes(ph),
    end = ph === "over";
  useEffect(() => {
    show(false);
    window.scrollTo(0, 0);
  }, [s.seq]);
  if (end)
    return (
      <main className="panel">
        <div className="scene">
          <Crown size={41} />
          <h2>{s.winner} wins</h2>
          <strong>{s.reason}</strong>
        </div>
        <News s={s} />
        {s.tally && <Tally s={s} />}
        <h3>Final roles</h3>
        <Roster s={s} />
        <details>
          <summary>Case history</summary>
          {s.recap.map((r) => (
            <section key={r.round}>
              <h3>Round {r.round}</h3>
              <p>
                Attack · {r.hit || "None"}
                <br />
                Protection · {r.protected || "None"}
                <br />
                Investigation · {r.check || "None"}
              </p>
              <p>
                {r.night} {r.day}
              </p>
            </section>
          ))}
        </details>
        <button className="action primary" onClick={() => leave(true)}>
          Back to menu
        </button>
      </main>
    );
  return (
    <main className="panel match">
      <div className="top stage">
        <div>
          <label>Round {s.round}</label>
          <h2>{labels[ph]}</h2>
        </div>
        <Clock s={s} />
      </div>
      {!me.alive && (
        <div className="note">Spectating · Keep the roles secret</div>
      )}
      {ph === "deal" && <Card s={s} me={me} />}
      {(night || (me.alive && ["vote", "runoff"].includes(ph))) && (
        <Choices s={s} choose={choose} />
      )}
      {ph === "poll" && <Result s={s} />}
      {s.news && <News s={s} />}
      {s.tally && <Tally s={s} />}
      {ph === "debate" && (
        <>
          <p>Discuss your suspects out loud.</p>
          {me.alive && (
            <button
              className="action"
              aria-pressed={!!s.choice}
              onClick={() => choose(!s.choice)}
            >
              <FastForward />
              {s.choice ? "Undo skip" : "Skip discussion"} · {s.skips}/
              {s.threshold}
            </button>
          )}
        </>
      )}
      {!me.alive && ["vote", "runoff"].includes(ph) && (
        <p>The city is voting.</p>
      )}
      {ph !== "deal" && (
        <div className="top tools">
          <button className="link" onClick={() => show(true)}>
            <Eye size={17} />
            {me.alive ? "My role" : "See roles"}
          </button>
          <button className="link" onClick={() => leave(false)}>
            <LogOut size={16} />
            Leave
          </button>
        </div>
      )}
      {privateView && (
        <Modal
          title={me.alive ? "For your eyes only" : "Spectator"}
          close={() => show(false)}
        >
          {me.alive ? <Card s={s} me={me} /> : <Roster s={s} />}
        </Modal>
      )}
    </main>
  );
}

function App() {
  const [mode, open] = useState(invited ? "join" : "home"),
    [s, set] = useState(null),
    [busy, pending] = useState(false);
  const [error, report] = useState(""),
    [online, connect] = useState(false),
    [modal, dialog] = useState(null);
  const [sound, toggle] = useState(read("sound", true)),
    [full, fullscreen] = useState(false);
  const session = useRef(read("seat")),
    last = useRef(""),
    muted = useRef(!sound),
    toast = useRef();
  function warn(msg) {
    report(msg);
    clearTimeout(toast.current);
    toast.current = setTimeout(() => report(""), 4500);
  }
  function clear() {
    if (read("seat")?.token === session.current?.token) remember("seat", null);
    session.current = null;
    set(null);
    dialog(null);
    open("home");
    pending(false);
    last.current = "";
    narrator?.cancel();
    history.replaceState(null, "", location.pathname);
  }
  function send(req) {
    if (!socket.connected)
      return warn("Connecting to the game server. Try again shortly.");
    const entering = ["create", "join", "resume"].includes(req.action);
    if (entering) pending(true);
    socket.timeout(8000).emit("play", req, (err, r) => {
      if (entering) pending(false);
      if (err) return warn("Connection interrupted. Refresh to reconnect.");
      if (r.error) {
        if (req.action === "resume") {
          clear();
          if (invited) open("join");
        }
        warn(r.error);
        return;
      }
      if (entering) {
        session.current = { token: r.token, code: r.code };
        remember("seat", session.current);
        if (req.action !== "resume" && !r.host) {
          muted.current = true;
          toggle(false);
          remember("sound", false);
        }
        history.replaceState(null, "", location.pathname);
      }
      if (req.action === "leave") clear();
    });
  }
  useEffect(() => {
    socket.on("connect", () => {
      connect(true);
      report("");
      if (session.current) send({ action: "resume", ...session.current });
    });
    socket.on("connect_error", () => {
      warn("Can’t reach the game server. Retrying…");
    });
    socket.on("disconnect", () => connect(false));
    socket.on("closed", (reason) => {
      clear();
      warn(reason);
    });
    socket.on("state", (v) => {
      const k = v.code + "-" + v.seq;
      if (last.current !== k) {
        last.current = k;
        dialog(null);
        if (!muted.current) announce(v);
      }
      set(v);
    });
    socket.connect();
    const sync = () => fullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => {
      socket.off();
      socket.disconnect();
      document.removeEventListener("fullscreenchange", sync);
    };
  }, []);
  function volume() {
    muted.current = sound;
    toggle(!sound);
    remember("sound", !sound);
    if (sound) {
      narrator?.cancel();
      bell.pause();
    } else {
      soundOn();
      speak("Sound on.");
    }
  }
  const me = s?.players.find((p) => p.id === s.me);
  const home = !s && mode === "home";
  return (
    <div className={home ? "app" : "app inside"}>
      <div className="city" />
      <header>
        <button className="help" onClick={() => dialog("guide")}>
          <BookOpen size={19} />
          How to play
        </button>
        <div className="settings">
          <button
            className="icon"
            aria-label={sound ? "Mute sound" : "Enable sound"}
            title={sound ? "Mute sound" : "Enable sound"}
            onClick={volume}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          {document.fullscreenEnabled && (
            <button
              className="icon"
              aria-label={full ? "Exit fullscreen" : "Fullscreen"}
              onClick={() => {
                (full
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
                ).catch(() => warn("Fullscreen unavailable."));
              }}
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          )}
        </div>
      </header>
      {s ? (
        s.phase === "lobby" ? (
          <Lobby
            s={s}
            me={me}
            send={(req) => {
              if (req.action === "start" && sound) soundOn();
              send(req);
            }}
            leave={() => dialog("leave")}
          />
        ) : (
          <Match
            s={s}
            me={me}
            send={send}
            leave={(end) => (end ? send({ action: "leave" }) : dialog("leave"))}
          />
        )
      ) : home ? (
        <Home
          open={(v) => {
            if (sound) soundOn();
            open(v);
          }}
        />
      ) : (
        <Identity
          mode={mode}
          send={send}
          busy={busy}
          back={() => {
            open("home");
            history.replaceState(null, "", location.pathname);
          }}
        />
      )}
      {modal === "guide" && (
        <Modal title="How to play" close={() => dialog(null)}>
          <Guide />
        </Modal>
      )}
      {modal === "leave" && s && (
        <Modal title="Leave room?" close={() => dialog(null)}>
          <p>
            {s.phase !== "lobby"
              ? "You won’t be able to return to this game. Your character stays in play."
              : me.host
                ? "Leaving closes the lobby for everyone."
                : "You can rejoin before the game starts."}
          </p>
          <button
            className="action primary"
            onClick={() => send({ action: "leave" })}
          >
            Leave room
          </button>
        </Modal>
      )}
      {((!online && s) || error) && (
        <div role="alert" className="toast">
          {!online && s ? "Reconnecting…" : error}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
