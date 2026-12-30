import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";

function wav(samples) {
  const b = Buffer.alloc(44 + samples * 2);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24);
  b.writeUInt32LE(32000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(samples * 2, 40);
  return "data:audio/wav;base64," + b.toString("base64");
}

test(
  "HTTP room gates optional recordings by membership, phase, word and round",
  { timeout: 15000 },
  async (t) => {
    const child = spawn(process.execPath, ["server.js"], {
      env: { ...process.env, PORT: "0" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    t.after(() => child.kill());
    const [out] = await once(child.stdout, "data");
    const port = out.toString().match(/localhost:(\d+)/)[1];
    const base = "http://127.0.0.1:" + port;
    let code;
    const post = async (type, params = {}, expected = 200) => {
      const res = await fetch(base + "/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, type, ...params }),
      });
      assert.equal(res.status, expected, type);
      return res.json();
    };
    await post("create", { name: "Tom", debug: true }, 400);
    const a = await post("create", { name: "Tom" });
    code = a.code;
    const b = await post("join", { name: "Jana" });
    const c = await post("join", { name: "Pia" });
    const host = { token: a.token };
    const players = [a, b, c];
    const word = { phase: "write", round: 1, word: "" };
    const clip = wav(80000);
    const play = { round: 1, author: 0, token: b.token };
    await post("start", { phase: "lobby", round: 0, ...host });
    for (const invalid of [
      "data:audio/wav;base64,abc",
      wav(0),
      wav(80001),
      wav(100).replace("UklG", "QUFB"),
    ]) {
      await post("word", { ...host, ...word, clip: invalid }, 400);
    }
    await post("word", { ...host, ...word, clip });
    await post("playback", play, 400);
    await post("word", { ...word, token: b.token, clip: wav(32) });
    await post("word", { ...word, token: c.token });
    await post("playback", play, 400);
    const votes = [];
    for (const { token } of players) {
      const s = await post("poll", { token });
      assert(!JSON.stringify(s).includes("hasClip"));
      votes.push(s.answer);
    }
    for (const { token } of players)
      await post("vote", { phase: "vote", round: 1, token, votes });
    const reveal = { phase: "reveal", round: 1, ...host };
    const s = await post("pause", reveal);
    assert.deepEqual(
      s.players.map((p) => !!p.hasClip),
      [true, false, false],
    );
    assert(!JSON.stringify(s).includes("base64"));
    await post("playback", { ...play, token: "invalid" }, 400);
    await post("playback", { ...play, author: 1 }, 400);
    assert.equal((await post("playback", play)).clip, clip);
    for (let step = 0; step < 12; step++)
      await post("next", { ...reveal, step });
    assert.equal((await post("playback", play)).clip, clip);
    assert.equal(
      (await post("playback", { ...play, author: 1 })).clip,
      wav(32),
    );
    await post("next", { phase: "scores", round: 1, ...host });
    await post("playback", play, 400);
  },
);
