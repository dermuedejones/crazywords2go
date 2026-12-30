import { randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const prompts = readFileSync(new URL("prompts.txt", import.meta.url), "utf8")
  .trim()
  .split(/\r?\n/);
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
export function join(room, name) {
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
  const player = { name, token: randomUUID(), score: 0 };
  room.players.push(player);
  return player;
}
function deal(r) {
  const n = r.players.length;
  r.round++;
  r.phase = "write";
  r.cards = r.deck.splice(0, n <= 5 ? 6 : Math.max(n, 7));
  const ids = shuffle(r.cards.keys());
  const vowels = shuffle("AAAAAAEEEEEEEEIIIIIOOOOUUUU");
  const consonants = shuffle(
    "BBCCDDDFFGGGHHHJKKKLLLMMMNNNNNPPQRRRRSSSSTTTTVWWXYZZR",
  );
  for (const p of r.players) {
    p.answer = ids.pop();
    p.tiles = shuffle([...vowels.splice(0, 3), ...consonants.splice(0, 6)]);
    p.word = p.votes = undefined;
  }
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
export function act(r, p, a) {
  const all = r.players,
    n = all.length,
    i = all.indexOf(p);
  check(a.phase === r.phase && a.round === r.round);
  if (a.type === "leave" && r.phase === "lobby") {
    all.splice(i, 1);
  } else if (a.type === "start" && r.phase === "lobby" && i === 0) {
    check(n >= 3, "Ihr braucht mindestens drei Personen.");
    r.deck = shuffle(prompts);
    deal(r);
  } else if (a.type === "word" && r.phase === "write" && p.word === undefined) {
    check(typeof a.word === "string" && /^[A-Z]?( ?[A-Z]){0,9}$/.test(a.word));
    const bag = p.tiles.slice();
    for (const c of a.word.replaceAll(" ", "")) {
      check(bag.includes(c), "Dieser Buchstabe fehlt.");
      bag.splice(bag.indexOf(c), 1);
    }
    p.word = a.word.trim();
    if (all.every((x) => x.word !== undefined)) r.phase = "vote";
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
    }
  } else if (
    a.type === "next" &&
    r.phase === "reveal" &&
    i === 0 &&
    a.step === r.step
  ) {
    r.step++;
    if (r.step % (n + 1) === n) score(r);
    else if (r.step % (n + 1) === 0) {
      if (r.count === n) r.phase = r.round === 6 ? "end" : "scores";
      else {
        r.count++;
        r.author = (r.author + 1) % n;
      }
    }
  } else if (a.type === "next" && r.phase === "scores" && i === 0) deal(r);
  else if (a.type === "reset" && i === 0) {
    r.phase = "lobby";
    r.round = 0;
    all.forEach((x) => (x.score = 0));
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
    players: players.map((x) => ({
      name: x.name,
      score: x.score,
      ready: phase === "write" ? x.word !== undefined : !!x.votes,
      word: ["vote", "reveal", "scores", "end"].includes(phase)
        ? x.word
        : undefined,
    })),
  };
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
