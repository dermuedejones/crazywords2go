import test from "node:test";
import assert from "node:assert/strict";
import { join, act, view, tick } from "./game.js";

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
        assert.equal(s.tiles.filter((c) => "AEIOU".includes(c)).length, 3);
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

function revealing() {
  const { r, host, send } = game();
  join(r, "P2");
  join(r, "P3");
  send("start");
  host.clip = "private clip";
  for (const p of r.players) send("word", 0, { word: p.tiles[0] }, p);
  const votes = r.players.map((p) => p.answer);
  for (const p of r.players) send("vote", 0, { votes }, p);
  return { r, host, send };
}

test("automatic reveal paces guesses and awards points only at the solution", () => {
  const { r, host, send } = revealing();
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
  assert.equal(r.nextAt, 26000);
  tick(r, 26000);
  assert.equal(r.step, 1);
  send("pause", 26000);
  assert.throws(() => send("next", 26000, {}, other));
  send("next", 26000);
  tick(r, 90000);
  assert.equal(r.step, 2);
  send("resume", 90000);
  assert.equal(r.nextAt, 92500);
  send("reset", 91000);
  tick(r, 92500);
  assert.equal(r.phase, "lobby");
  assert.equal(host.clip, undefined);
  assert.deepEqual(
    r.players.map((p) => p.score),
    [0, 0, 0],
  );
});

test("debug rooms are solo, opt-in and limited to 2–7 bots", () => {
  const regular = game();
  assert.throws(() =>
    regular.send("start", 0, { debug: true, bots: 2, auto: true }),
  );
  const { r, host, send } = game(true);
  assert.equal(view(r, host).debug, true);
  assert.throws(() => join(r, "Human"));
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

test("manual debug waits for the host, protects hands and allows recorded audio", () => {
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
  assert.equal(r.nextAt, 9000);
  tick(r, 9000);
  assert.equal(r.nextAt, 9400);
  for (let i = 0; i < 11; i++) tick(r, r.nextAt);
  assert.equal(r.phase, "scores");
  tick(r, 99999);
  assert.equal(r.phase, "scores");
});

for (const bots of [2, 7])
  test("automatic debug game with " + bots + " bots runs to completion", () => {
    const { r, host, send } = game(true);
    send("start", 0, { bots, auto: true });
    assert.equal(view(r, host).auto, true);
    const n = r.players.length;
    for (let round = 1; round <= 6; round++) {
      assert.equal(r.phase, "write");
      assert.equal(r.round, round);
      tick(r, r.nextAt);
      assert.equal(r.phase, "vote");
      tick(r, r.nextAt);
      assert.equal(r.phase, "reveal");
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
    send("reset");
    assert.equal(view(r, host).auto, false);
  });
