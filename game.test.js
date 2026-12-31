import test from "node:test";
import assert from "node:assert/strict";
import { join, act, view, tick, vowels, consonants } from "./game.js";

test("the shared bag has the specified frequency of each letter", () => {
  const frequency = (bag) => {
    const counts = {};
    for (const tile of bag) counts[tile] = (counts[tile] ?? 0) + 1;
    return counts;
  };
  assert.deepEqual(frequency(vowels), {
    A: 5, Ä: 2, E: 5, I: 3, O: 4, Ö: 2, U: 4, Ü: 2,
  });
  assert.deepEqual(frequency(consonants), {
    B: 3, C: 3, D: 2, F: 3, G: 2, H: 3, J: 2, K: 2, L: 3, M: 3,
    N: 3, P: 2, Q: 3, R: 3, S: 3, T: 3, V: 2, W: 2, X: 2, Y: 3, Z: 2,
  });
});

for (let n = 3; n <= 8; n++)
  test(n + " players, six rounds", () => {
    const r = { players: [], round: 0, phase: "lobby" };
    const ps = Array.from({ length: n }, (_, i) => join(r, "P" + i));
    const run = (type, p = ps[0], args = {}) =>
      act(r, p, {
        type,
        phase: r.phase,
        round: r.round,
        step: r.step,
        ...args,
      });
    assert.throws(() => run("start", ps[1]));
    run("start");
    const seen = new Set();
    for (let round = 1; round <= 6; round++) {
      assert.equal(r.round, round);
      assert.equal(r.cards.length, [6, 6, 6, 7, 7, 8][n - 3]);
      for (const c of r.cards) {
        assert(!seen.has(c));
        seen.add(c);
      }
      assert.throws(() => run("word", ps[0], { word: "XXXXXXXXX" }));
      for (const p of ps) {
        const s = view(r, p);
        assert.equal(s.tiles.length, 9);
        assert.equal(s.tiles.filter((c) => "AÄEIOÖUÜ".includes(c)).length, 3);
        assert(
          !s.cards &&
            s.players.every(
              (x) => !x.tiles && !x.token && x.word === undefined,
            ),
        );
        run("word", p, {
          word: p === ps[0] ? "" : p.tiles.slice(0, 2).join(" "),
        });
      }
      assert.throws(() => run("vote", ps[0], { votes: Array(n).fill(0) }));
      for (const p of ps) {
        assert.equal(view(r, p).votes, undefined);
        run("vote", p, { votes: ps.map((x) => x.answer) });
      }
      for (let i = 0; i < n; i++) {
        assert.equal(r.author, (round - 1 + i) % n);
        for (let j = 0; j < n; j++) {
          assert.equal(view(r, ps[0]).solution, undefined);
          run("next");
        }
        assert.equal(view(r, ps[0]).solution, ps[r.author].answer);
        run("next");
      }
      for (const p of ps)
        assert.equal(p.score, round * (n - 1 + Math.min(n - 1, 5)));
      if (round < 6) run("next");
    }
    assert.equal(r.phase, "end");
  });

function game(debug = false) {
  const r = { players: [], phase: "lobby", round: 0, debug };
  const host = join(r, "Bot 1");
  const send = (type, now = 0, data = {}, player = host) =>
    act(
      r,
      player,
      { type, phase: r.phase, round: r.round, step: r.step, ...data },
      now,
    );
  return { r, host, send };
}

function finalScore(bots = 0) {
  const { r, host, send } = game(bots > 0);
  const guest = join(r, "Jo");
  const third = join(r, "Sam");
  r.code = "ABCDE";
  r.public = true;
  send("sets", 0, { sets: ["base"], excludeRed: true });
  send("start", 0, { bots, pace: "manual" });
  r.round = 6;
  host.clip = "last clip";
  for (const p of r.players) send("word", 0, { word: p.tiles[0] }, p);
  const votes = r.players.map((p) => p.answer);
  for (const p of r.players) send("vote", 0, { votes }, p);
  for (let i = 0; i < votes.length * (votes.length + 1); i++) send("next");
  assert.equal(r.phase, "end");
  const agree = (p, ready = true) => send("rematch", 100, { ready }, p);
  return { r, host, guest, third, send, agree };
}

test("a rematch needs each human's consent and starts exactly once", () => {
  const { r, host, guest, third, agree } = finalScore(1);
  const seats = () =>
    r.players.map(({ name, token, avatar, bot }) => ({
      name, token, avatar: { ...avatar }, bot,
    }));
  const original = seats();
  for (const invalid of ["yes", 1, null])
    assert.throws(() => agree(host, invalid));
  assert.throws(() => agree(r.players[3]));
  agree(guest);
  assert.equal(view(r, host).players[1].rematch, true);
  agree(guest, false);
  agree(host);
  agree(third);
  assert.equal(r.phase, "end");
  assert.equal(view(r, third).players[1].rematch, false);
  assert(host.score > 0 && host.clip);
  agree(guest);
  assert.equal(r.phase, "write");
  assert.equal(r.round, 1);
  assert.deepEqual(seats(), original);
  assert.equal(r.code, "ABCDE");
  assert.equal(r.public, true);
  assert.equal(r.pace, "manual");
  assert.equal(r.cards.length + r.deck.length, 105);
  for (const p of r.players) {
    assert.equal(p.score, 0);
    assert(!p.word && !p.clip && !p.votes && !p.rematch);
  }
  assert.throws(() => agree(host));
  assert.throws(() =>
    act(r, guest, { type: "rematch", phase: "end", round: 6, ready: true }),
  );
});

test("an exiting host stays on the scoreboard but loses the seat and token", () => {
  const { r, host, guest, third, send, agree } = finalScore(1);
  const { token, score } = host;
  agree(guest);
  send("leave");
  const s = view(r, guest);
  assert.equal(s.players[0].left, true);
  assert.equal(s.players[0].score, score);
  assert.equal(s.host, 1);
  assert(!r.players.some((p) => p.token === token));
  assert.throws(() => agree(host));
  assert.throws(() => send("reset", 0, {}, third));
  send("reset", 0, {}, guest);
  assert.equal(r.phase, "lobby");
  assert.deepEqual(r.players, [guest, third]);
  assert(!guest.rematch);
});

for (const bots of [0, 1])
  test(`a departure leaves ${bots ? "enough" : "too few"} for a rematch`, () => {
    const { r, host, guest, third, send, agree } = finalScore(bots);
    agree(host);
    agree(guest);
    send("leave", 0, {}, third);
    assert.equal(r.phase, bots ? "write" : "lobby");
    assert.equal(r.round, bots ? 1 : 0);
    assert.equal(r.players.length, 2 + bots);
    assert(!r.players.includes(third));
  });

test("a finished room cannot be left with only bots", () => {
  const { r, host, guest, third, send } = finalScore(2);
  for (const p of [host, guest, third]) send("leave", 0, {}, p);
  assert.equal(r.players.length, 0);
});

test("players and bots can use umlauts, but only from their own tiles", () => {
  const { r, host, send } = game(true);
  send("start");
  host.tiles = [..."ÄÖÜYBZCDL"];
  r.players[1].tiles = [..."ÄÖÜYBZCDL"];
  assert.throws(() => send("word", 0, { word: "ÄÄ" }));
  assert.throws(() => send("word", 0, { word: "AE" }));
  send("word", 0, { word: "BÄ ÖYÜ" });
  tick(r, r.nextAt);
  assert.equal(r.phase, "vote");
  const players = view(r, host).players;
  assert.equal(players[0].word, "BÄ ÖYÜ");
  assert.equal(players[1].word, "YÄBÖZ");
});

test("the deck contains only the chosen sets, without duplicate prompts", () => {
  function deck(sets, excludeRed = false) {
    const { r, send } = game(true);
    if (sets) send("sets", 0, { sets, excludeRed });
    send("start");
    const cards = new Set([...r.cards, ...r.deck]);
    assert.equal(cards.size, r.cards.length + r.deck.length);
    return cards;
  }
  const base = deck();
  assert.equal(base.size, 127);
  assert.deepEqual(base, deck(["base"]));
  assert(base.has("Planet"));
  assert(base.has("Italienische Weinsorte"));
  const filtered = deck(["base"], true);
  assert.equal(filtered.size, 105);
  assert(!filtered.has("Italienische Weinsorte"));
  assert([...filtered].every((card) => base.has(card)));

  const samples = {
    mix: "Ein Wecker für Tiefschläfer",
    fantasie: "Passwort zur Schatzkammer",
    weltraum: "Notruf aus einer fernen Galaxie",
    kueche: "Ein Brötchen mit Geheimfach",
  };
  const ids = Object.keys(samples);
  const extras = new Set();
  for (const id of ids) {
    const cards = deck([id]);
    assert.equal(cards.size, id === "mix" ? 72 : 60);
    assert(cards.has(samples[id]));
    for (const card of cards) extras.add(card);
  }
  const all = deck(["base", ...ids]);
  assert.equal(all.size, 379);
  assert.deepEqual(all, new Set([...base, ...extras]));
  assert.deepEqual(
    deck(["base", ...ids], true),
    new Set([...filtered, ...extras]),
  );
});

test("profiles persist across rounds and bots take distinct free defaults", () => {
  const { r, host, send } = game(true);
  const avatar = { animal: 7, color: 2, accessory: 3 };
  for (const invalid of [
    { animal: 8 },
    { color: -1 },
    { animal: "1" },
    { accessory: 4 },
    { accessory: 1.1 },
    { photoId: "abc" },
  ])
    assert.throws(() => join(r, "Guest", { ...avatar, ...invalid }));
  assert.equal(r.players.length, 1);
  send("profile", 0, { avatar });
  send("start", 0, { bots: 7 });
  const players = view(r, host).players;
  assert.equal(new Set(players.map((p) => p.avatar.animal)).size, 8);
  assert.equal(new Set(players.map((p) => p.avatar.color)).size, 8);
  assert.deepEqual(players[0].avatar, avatar);
  const changed = { ...avatar, animal: 0 };
  send("profile", 0, { avatar: changed, phase: "lobby", round: 0 });
  assert.deepEqual(view(r, host).players[0].avatar, changed);
  assert.equal(r.phase, "write");
  assert.equal(host.word, undefined);
  send("reset");
  assert.deepEqual(view(r, host).players[0].avatar, changed);
});

function revealing(pace) {
  const { r, host, send } = game();
  join(r, "P2");
  join(r, "P3");
  send("start", 0, { pace });
  host.clip = "private clip";
  for (const p of r.players) send("word", 0, { word: p.tiles[0] }, p);
  const votes = r.players.map((p) => p.answer);
  for (const p of r.players) send("vote", 0, { votes }, p);
  return { r, host, send };
}

test("normal pace awards points only at the solution", () => {
  const { r, host, send } = revealing("normal");
  assert.equal(view(r, host).pace, "normal");
  const snapshot = () => view(r, r.players[1]);
  const start = snapshot();
  assert.equal(start.nextAt, 7000);
  assert.deepEqual(start.guesses, []);
  assert.equal(start.solution, undefined);
  assert(!JSON.stringify(start).includes("private clip"));
  tick(r, 6999);
  assert.equal(r.step, 0);
  tick(r, 7000);
  assert.equal(snapshot().guesses.length, 1);
  assert.equal(snapshot().nextAt, 9500);
  tick(r, 9500);
  assert.equal(snapshot().solution, undefined);
  assert.deepEqual(
    r.players.map((p) => p.score),
    [0, 0, 0],
  );
  tick(r, 12000);
  assert.equal(snapshot().solution, host.answer);
  assert.equal(snapshot().nextAt, 17000);
  assert.deepEqual(
    r.players.map((p) => p.score),
    [2, 1, 1],
  );
  tick(r, 12000);
  assert.throws(() => send("next", 12000, { step: 2 }));
  assert.deepEqual(
    r.players.map((p) => p.score),
    [2, 1, 1],
  );
  tick(r, 30000);
  assert.equal(r.author, 1);
  assert.equal(snapshot().nextAt, 37000);
  for (let i = 0; i < 8; i++) tick(r, r.nextAt);
  assert.equal(r.phase, "scores");
  tick(r, 200000);
  assert.equal(r.phase, "scores");
  assert.deepEqual(
    r.players.map((p) => p.score),
    [4, 4, 4],
  );
  send("next", 200000);
  assert.equal(r.phase, "write");
  assert.equal(host.clip, undefined);
});

test("relaxed is the default pace for reading, guesses and solution", () => {
  const { r, host } = revealing();
  assert.equal(view(r, host).pace, "relaxed");
  for (const due of [10000, 15000, 20000, 30000, 40000]) {
    assert.equal(r.nextAt, due);
    tick(r, due);
  }
});

test("manual waits on every step, then resumes relaxed until the next round", () => {
  const { r, host, send } = revealing("manual");
  assert.equal(view(r, host).pace, "manual");
  for (let i = 0; i < 5; i++) {
    assert.equal(r.nextAt, null);
    assert.equal(r.paused, true);
    tick(r, 50000);
    assert.equal(r.step, i);
    send("next", 50000);
  }
  assert.equal(r.author, 1);
  assert.equal(r.paused, true);
  send("resume", 50000);
  assert.equal(r.nextAt, 55000);
  for (const due of [55000, 60000, 70000, 80000, 85000, 90000, 100000]) {
    assert.equal(r.nextAt, due);
    tick(r, due);
  }
  assert.equal(r.phase, "scores");
  send("next", 100000);
  for (const p of r.players) send("word", 100000, { word: "" }, p);
  const votes = r.players.map((p) => p.answer);
  for (const p of r.players) send("vote", 100000, { votes }, p);
  assert.equal(r.round, 2);
  assert.equal(r.phase, "reveal");
  assert.equal(r.paused, true);
  assert.equal(r.nextAt, null);
});

test("host can pause, resume, or advance one step during pause", () => {
  const { r, host, send } = revealing();
  const other = r.players[1];
  assert.throws(() => send("pause", 1000, {}, other));
  send("pause", 1000);
  assert.equal(view(r, host).paused, true);
  assert.equal(view(r, other).nextAt, null);
  tick(r, 20000);
  assert.equal(r.step, 0);
  assert.throws(() => send("resume", 20000, {}, other));
  send("resume", 20000);
  assert.equal(r.nextAt, 29000);
  tick(r, 29000);
  assert.equal(r.step, 1);
  send("pause", 29000);
  assert.throws(() => send("next", 29000, {}, other));
  send("next", 29000);
  tick(r, 90000);
  assert.equal(r.step, 2);
  send("resume", 90000);
  assert.equal(r.nextAt, 95000);
  send("reset", 91000);
  tick(r, 95000);
  assert.equal(r.phase, "lobby");
  assert.equal(host.clip, undefined);
  assert.deepEqual(
    r.players.map((p) => p.score),
    [0, 0, 0],
  );
});

test("settings are validated before adding bots or dealing", () => {
  const regular = game();
  join(regular.r, "P2");
  join(regular.r, "P3");
  assert.throws(() =>
    regular.send("start", 0, { debug: true, bots: 2, auto: true }),
  );
  assert.throws(() => regular.send("start", 0, { bots: 1 }));
  assert.throws(() => regular.send("start", 0, { auto: true }));
  assert.equal(regular.r.phase, "lobby");
  const { r, host, send } = game(true);
  assert.equal(view(r, host).debug, true);
  for (const pace of ["fast", "", ["normal"], false, null])
    assert.throws(() => send("start", 0, { pace }));
  for (const bots of [-1, 0, 1, 2.1, 8, "7", null])
    assert.throws(() => send("start", 0, { bots }));
  assert.throws(() => send("start", 0, { auto: "true" }));
  assert.equal(r.players.length, 1);
  send("start", 0, { bots: 7 });
  assert.equal(r.players.length, 8);
  assert.equal(new Set(r.players.map((p) => p.name)).size, 8);
  send("reset");
  tick(r, 600);
  assert.deepEqual(r.players, [host]);
  assert.equal(r.phase, "lobby");
});

test("mixed rooms wait for every human and keep all human sessions on reset", () => {
  const { r, host, send } = game(true);
  const other = join(r, "boT 2");
  assert.throws(() => send("start", 0, { bots: 1 }, other));
  assert.throws(() => send("start", 0, { bots: 1, auto: true }));
  assert.throws(() => send("start", 0, { bots: 0 }));
  assert.throws(() => send("start", 0, { bots: 7 }));
  assert.deepEqual(r.players, [host, other]);
  send("start", 0, { bots: 1, pace: "normal" });
  const bot = r.players[2];
  assert.equal(bot.name, "Bot 3");
  assert.throws(() => join(r, "Late"));
  send("word", 100, { word: host.tiles[0] });
  tick(r, 600);
  assert.equal(r.phase, "write");
  assert.deepEqual(
    view(r, other).players.map((p) => p.ready),
    [true, false, true],
  );
  send("word", 800, { word: other.tiles[0] }, other);
  const votes = r.players.map((p) => p.answer);
  send("vote", 900, { votes }, other);
  tick(r, 1400);
  assert.equal(r.phase, "vote");
  assert.deepEqual(
    view(r, host).players.map((p) => p.ready),
    [false, true, true],
  );
  send("vote", 1600, { votes });
  assert.equal(r.phase, "reveal");
  assert.equal(view(r, other).pace, "normal");
  assert.equal(r.nextAt, 8600);
  for (let i = 0; i < 12; i++) tick(r, r.nextAt);
  assert.equal(r.phase, "scores");
  assert(host.score > 0 && other.score > 0);
  send("reset", 100000);
  assert.deepEqual(r.players, [host, other]);
  for (const p of r.players) {
    assert.equal(p.score, 0);
    assert.equal(p.votes, undefined);
  }
  join(r, "Bot 3");
  send("start", 110000, { bots: 0, pace: "manual" });
  assert.equal(r.nextAt, null);
  assert.equal(r.players.length, 3);
  assert(r.players.every((p) => !p.bot));
});

test("solo debug waits for the host, protects hands and uses relaxed timing", () => {
  const { r, host, send } = game(true);
  send("start");
  tick(r, 600);
  const write = view(r, host);
  assert.deepEqual(
    write.players.map((p) => p.ready),
    [false, true, true],
  );
  assert.deepEqual(
    write.players.map((p) => p.bot),
    [false, true, true],
  );
  for (const p of write.players) {
    for (const prop of [
      "word",
      "answer",
      "votes",
      "prompt",
      "tiles",
      "token",
      "clip",
    ])
      assert.equal(p[prop], undefined);
  }
  host.clip = "private clip";
  send("word", 1200, { word: host.tiles[0] });
  tick(r, 1800);
  const vote = view(r, host);
  assert.equal(vote.phase, "vote");
  assert.deepEqual(
    vote.players.map((p) => p.ready),
    [false, true, true],
  );
  assert(!JSON.stringify(vote).includes("private clip"));
  assert(vote.players.every((p) => !p.votes && p.answer === undefined));
  send("vote", 2000, { votes: r.players.map((p) => p.answer) });
  assert.equal(r.nextAt, 12000);
  tick(r, 12000);
  assert.equal(r.nextAt, 17000);
  for (let i = 0; i < 11; i++) tick(r, r.nextAt);
  assert.equal(r.phase, "scores");
  tick(r, 99999);
  assert.equal(r.phase, "scores");
});

for (const bots of [2, 7])
  test("automatic debug game with " + bots + " bots runs to completion", () => {
    const { r, host, send } = game(true);
    const sets = ["weltraum"];
    send("sets", 0, { sets, excludeRed: false });
    send("start", 0, { bots, auto: true });
    assert.equal(view(r, host).auto, true);
    const seen = new Set();
    const n = r.players.length;
    for (let round = 1; round <= 6; round++) {
      assert.equal(r.phase, "write");
      assert.equal(r.round, round);
      for (const card of r.cards) seen.add(card);
      assert.equal(seen.size, round * (bots === 2 ? 6 : 8));
      assert.equal(seen.size + r.deck.length, 60);
      tick(r, r.nextAt);
      assert.equal(r.phase, "vote");
      const started = r.nextAt;
      tick(r, r.nextAt);
      assert.equal(r.phase, "reveal");
      assert.equal(r.nextAt, started + 400);
      for (let i = 0; i < n * (n + 1); i++) {
        assert.equal(r.step, i);
        if (bots === 2) assert(r.nextAt <= 40000);
        tick(r, r.nextAt);
      }
      if (round < 6) {
        assert.equal(r.phase, "scores");
        tick(r, r.nextAt);
      }
    }
    assert.equal(r.phase, "end");
    assert.equal(r.nextAt, null);
    send("rematch", 50000, { ready: true });
    assert.equal(r.phase, "write");
    assert.equal(r.auto, true);
    assert.equal(r.players.length, n);
    tick(r, r.nextAt);
    assert.equal(r.phase, "vote");
    send("reset");
    assert.equal(view(r, host).auto, false);
    assert.deepEqual(view(r, host).sets, sets);
  });
