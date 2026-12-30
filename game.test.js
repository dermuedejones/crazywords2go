import test from "node:test";
import assert from "node:assert/strict";
import { join, act, view } from "./game.js";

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
