import { randomInt, randomUUID } from "node:crypto";
import { defaultAvatar, readProfile } from "./profiles.js";
import { promptSettings, promptsFor } from "./sets/index.js";

// One shared bag per round. Y is a consonant, Ä, Ö and Ü are vowels.
export const vowels = "AAAAAÄÄEEEEEIIIOOOOÖÖUUUUÜÜ";
export const consonants =
  "BBBCCCDDFFFGGHHHJJKKLLLMMMNNNPPQQQRRRSSSTTTVVWWXXYYYZZ";

function shuffle(items) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function check(ok, msg = "Aktion nicht möglich. Bitte aktualisieren.") {
  if (!ok) throw new Error(msg);
}
function newPlayer(room, name, avatar = defaultAvatar(room.players)) {
  return { name, token: randomUUID(), score: 0, ...readProfile(avatar) };
}
export function join(room, name, avatar) {
  check(room.phase === "lobby", "Spiel läuft bereits.");
  check(room.players.length < 8, "Raum ist voll.");
  check(
    typeof name === "string" && name.trim() && name.length <= 18,
    "Bitte gib einen Namen ein.",
  );
  name = name.trim();
  check(
    !room.players.some((p) => p.name.toLowerCase() === name.toLowerCase()),
    "Name schon vergeben.",
  );
  const player = newPlayer(room, name, avatar);
  room.players.push(player);
  return player;
}
function configure(r, settings) {
  const humans = r.players.length;
  const {
    bots = r.debug ? Math.max(0, 3 - humans) : 0,
    auto = false,
    pace = "relaxed",
  } = settings;
  check(
    ["relaxed", "normal", "manual"].includes(pace),
    "Ungültiges Spieltempo.",
  );
  check(Number.isInteger(bots) && bots >= 0 && bots <= 7);
  check(typeof auto === "boolean" && (r.debug || (!auto && !bots)));
  check(!auto || humans === 1, "Der Schnelltest ist nur allein möglich.");
  check(humans + bots >= 3, "Ihr braucht mindestens drei Personen.");
  check(
    humans + bots <= 8,
    "Mit Bots dürfen höchstens acht Personen mitspielen.",
  );

  r.pace = pace;
  r.auto = auto;
  for (let i = 1; r.players.length < humans + bots; i++) {
    const name = "Bot " + i;
    if (!r.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      r.players.push({ ...newPlayer(r, name), bot: true });
  }
}
function start(r, now) {
  r.deck = shuffle(promptsFor(r));
  deal(r, now);
}

function reset(r, rematch = false) {
  r.players = r.players.filter((p) => !p.left && (rematch || !p.bot));
  r.phase = "lobby";
  r.round = 0;
  r.nextAt = null;
  r.deck = r.cards = undefined;
  r.author = r.count = r.step = r.remaining = undefined;
  r.paused = false;
  if (!rematch) r.auto = false;
  for (const p of r.players) {
    p.score = 0;
    p.rematch = p.word = p.votes = p.clip = p.tiles = p.answer = undefined;
  }
}

// Keep the final rankings and audio indices stable until everyone has decided.
function finishVote(r, now) {
  const staying = r.players.filter((p) => !p.left);
  if (staying.some((p) => !p.bot && !p.rematch)) return;
  const again = staying.length >= 3 && staying.some((p) => !p.bot);
  reset(r, again);
  if (again) start(r, now);
}

function hostIndex(r) {
  return r.players.findIndex((p) => !p.left && !p.bot);
}

function deal(r, now) {
  const n = r.players.length;
  r.round++;
  r.phase = "write";
  r.cards = r.deck.splice(0, n <= 5 ? 6 : Math.max(n, 7));
  const ids = shuffle(r.cards.keys());
  const vowelBag = shuffle(vowels);
  const consonantBag = shuffle(consonants);
  for (const p of r.players) {
    p.answer = ids.pop();
    p.tiles = shuffle([...vowelBag.splice(0, 3), ...consonantBag.splice(0, 6)]);
    p.word = p.votes = p.clip = undefined;
  }
  r.nextAt = r.players.some((p) => p.bot) ? now + 600 : null;
}
function score(r) {
  const author = r.players[r.author];
  let hits = 0;
  for (const p of r.players) {
    if (p !== author && p.votes[r.author] === author.answer) {
      p.score++;
      hits++;
    }
  }
  author.score += Math.min(hits, 5);
}

function scheduleReveal(r, now) {
  const n = r.players.length;
  const shown = r.step % (n + 1);
  // Resuming a manual round uses relaxed timing. Only a solo simulation
  // skips the time for reading the word aloud and discussing each answer.
  const [word, guess, solution] =
    r.pace === "normal" ? [7000, 2500, 5000] : [10000, 5000, 10000];
  const delay = r.auto
    ? 400
    : shown === 0
      ? word
      : shown === n
        ? solution
        : guess;
  r.remaining = delay;
  r.nextAt = r.paused ? null : now + delay;
}

function advanceReveal(r, now) {
  const n = r.players.length;
  r.step++;
  const shown = r.step % (n + 1);
  if (shown === n) score(r);
  if (shown === 0) {
    if (r.count === n) {
      r.phase = r.round === 6 ? "end" : "scores";
      r.nextAt = r.auto && r.phase === "scores" ? now + 600 : null;
      return;
    }
    r.count++;
    r.author = (r.author + 1) % n;
  }
  scheduleReveal(r, now);
}

// Test players use the same submission checks as people. Their guesses use
// only their own prompt and the publicly visible card numbers.
function playBots(r, now) {
  for (const [i, p] of r.players.entries()) {
    if (!(p.bot || r.auto)) continue;
    const action = { phase: r.phase, round: r.round };
    if (r.phase === "write" && p.word === undefined) {
      const [v1, v2] = p.tiles.filter((c) => vowels.includes(c));
      const [c1, c2, c3] = p.tiles.filter((c) => consonants.includes(c));
      const word = c1 + v1 + c2 + v2 + c3;
      act(r, p, { ...action, type: "word", word }, now);
    } else if (r.phase === "vote" && !p.votes) {
      const ids = shuffle(r.cards.keys()).filter((id) => id !== p.answer);
      const votes = r.players.map((_, j) => (i === j ? p.answer : ids.pop()));
      act(r, p, { ...action, type: "vote", votes }, now);
    }
  }
}

// The server advances a room independently of connected clients. Schedule
// from now so a delayed tick never skips a word or reveals two guesses at once.
export function tick(r, now = Date.now()) {
  if (r.nextAt == null || now < r.nextAt) return;
  r.nextAt = null;
  if (r.phase === "reveal") advanceReveal(r, now);
  else if (r.debug && r.phase === "scores" && r.auto) deal(r, now);
  else if (r.debug && (r.phase === "write" || r.phase === "vote"))
    playBots(r, now);
}

export function act(r, p, a, now = Date.now()) {
  const all = r.players,
    n = all.length,
    i = all.indexOf(p);
  check(i >= 0 && !p.left);
  // An edit can span a phase change without affecting the current round.
  if (a.type === "profile") {
    Object.assign(p, readProfile(a.avatar));
    return;
  }
  check(a.phase === r.phase && a.round === r.round);
  if (a.type === "leave" && r.phase === "lobby") {
    all.splice(i, 1);
  } else if (a.type === "visibility" && r.phase === "lobby" && i === 0) {
    check(typeof a.public === "boolean", "Ungültige Sichtbarkeit.");
    r.public = a.public;
  } else if (a.type === "sets" && r.phase === "lobby" && i === 0) {
    check(a.sets !== undefined, "Wähle mindestens ein Aufgabenset.");
    Object.assign(r, promptSettings(a));
  } else if (a.type === "start" && r.phase === "lobby" && i === 0) {
    configure(r, a);
    start(r, now);
  } else if (a.type === "word" && r.phase === "write" && p.word === undefined) {
    check(
      typeof a.word === "string" &&
        /^(?:[A-ZÄÖÜ](?: ?[A-ZÄÖÜ]){0,8})?$/.test(a.word),
    );
    const bag = p.tiles.slice();
    for (const c of a.word.replaceAll(" ", "")) {
      check(bag.includes(c), "Dieser Buchstabe fehlt.");
      bag.splice(bag.indexOf(c), 1);
    }
    p.word = a.word.trim();
    if (all.every((x) => x.word !== undefined)) {
      r.phase = "vote";
      r.nextAt = all.some((x) => x.bot) ? now + 600 : null;
    }
  } else if (a.type === "vote" && r.phase === "vote" && !p.votes) {
    const v = a.votes;
    check(
      Array.isArray(v) &&
        v.length === n &&
        v[i] === p.answer &&
        new Set(v).size === n &&
        v.every((x) => Number.isInteger(x) && x >= 0 && x < r.cards.length),
      "Jede Nummer nur einmal verwenden.",
    );
    p.votes = v;
    if (all.every((x) => x.votes)) {
      r.phase = "reveal";
      r.step = 0;
      r.author = (r.round - 1) % n;
      r.count = 1;
      r.paused = !r.auto && r.pace === "manual";
      scheduleReveal(r, now);
    }
  } else if (a.type === "rematch" && r.phase === "end" && !p.bot) {
    check(typeof a.ready === "boolean");
    p.rematch = a.ready;
    finishVote(r, now);
  } else if (a.type === "leave" && r.phase === "end" && !p.bot) {
    p.left = true;
    p.token = p.rematch = p.clip = p.photo = undefined;
    delete p.avatar.photoId;
    finishVote(r, now);
  } else if (a.type === "reset" && i === hostIndex(r)) {
    reset(r);
  } else if (a.type === "next" && r.phase === "scores" && i === 0) {
    deal(r, now);
  } else if (r.phase === "reveal" && i === 0) {
    if (a.type === "next" && a.step === r.step) advanceReveal(r, now);
    else if (a.type === "pause" && !r.paused) {
      r.paused = true;
      r.remaining = Math.max(0, r.nextAt - now);
      r.nextAt = null;
    } else if (a.type === "resume" && r.paused) {
      r.paused = false;
      r.nextAt = now + r.remaining;
    } else check(false);
  } else check(false);
}
export function view(r, p) {
  const { players, phase, round, code } = r,
    me = players.indexOf(p);
  const s = {
    phase,
    round,
    code,
    me,
    debug: !!r.debug,
    auto: !!r.auto,
    pace: r.pace ?? "relaxed",
    players: players.map((x) => ({
      name: x.name,
      avatar: x.avatar,
      bot: !!x.bot,
      score: x.score,
      ready: phase === "write" ? x.word !== undefined : !!x.votes,
      word: ["vote", "reveal", "scores", "end"].includes(phase)
        ? x.word
        : undefined,
    })),
  };
  if (phase === "lobby") {
    s.public = !!r.public;
    s.sets = r.sets ?? ["base"];
    s.excludeRed = r.excludeRed ?? false;
  }
  if (phase === "end") {
    s.host = hostIndex(r);
    s.players.forEach((player, index) => {
      player.left = !!players[index].left;
      player.rematch = !!players[index].rematch;
    });
  }
  if (phase === "write")
    Object.assign(s, {
      prompt: r.cards[p.answer],
      tiles: p.tiles,
      word: p.word,
    });
  if (phase === "vote")
    Object.assign(s, { cards: r.cards, answer: p.answer, votes: p.votes });
  if (phase === "reveal") {
    const n = players.length,
      shown = r.step % (n + 1);
    Object.assign(s, {
      cards: r.cards,
      author: r.author,
      step: r.step,
      count: r.count,
      paused: r.paused,
      nextAt: r.nextAt,
      guesses: players
        .flatMap((x, i) =>
          i === r.author ? [] : [{ name: x.name, id: x.votes[r.author] }],
        )
        .slice(0, shown),
      solution: shown === n ? players[r.author].answer : undefined,
    });
  }
  return s;
}
