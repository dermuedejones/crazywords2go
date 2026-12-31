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

async function server(t) {
  const child = spawn(
    process.execPath,
    ["server.js", "--local", "--no-update"],
    {
      env: { ...process.env, PORT: "0" },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  t.after(() => child.kill());
  const [out] = await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(([code]) => {
      throw new Error(`Game server exited before listening (code ${code}).`);
    }),
  ]);
  const port = out.toString().match(/localhost:(\d+)/)[1];
  return async (type, params = {}, expected = 200) => {
    const res = await fetch("http://127.0.0.1:" + port + "/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, ...params }),
    });
    assert.equal(res.status, expected, type);
    return res.json();
  };
}

test("only the lobby host can change the room's prompt sets", async (t) => {
  const post = await server(t);
  const invalid = [
    { sets: [] },
    { sets: null },
    { sets: "mix" },
    { sets: [["mix"]] },
    { sets: ["mix", "unknown"] },
    { sets: ["mix", "mix"] },
    { sets: ["mix"], excludeRed: 1 },
  ];
  for (const options of invalid)
    await post("create", { name: "Anna", ...options }, 400);

  const other = await post("create", { name: "Anna" });
  assert.deepEqual(other.sets, ["base"]);
  assert.equal(other.excludeRed, false);
  const initial = { sets: ["base", "mix"], excludeRed: true };
  const host = await post("create", { name: "Ben", ...initial });
  const { code, token } = host;
  const guest = await post("join", { code, name: "Clara", sets: ["kueche"] });
  assert.deepEqual(guest.sets, initial.sets);
  assert.equal(guest.excludeRed, true);
  assert(!JSON.stringify(guest).includes("Planet"));

  const lobby = { code, token, phase: "lobby", round: 0 };
  const choice = { sets: ["fantasie"], excludeRed: false };
  const poll = () => post("poll", { code, token: guest.token });
  const before = await poll();
  for (const options of invalid)
    await post("sets", { ...lobby, ...options }, 400);
  await post("sets", { ...lobby, ...choice, token: guest.token }, 400);
  assert.deepEqual(await poll(), before);
  const changed = await post("sets", { ...lobby, ...choice });
  assert.deepEqual(changed.sets, choice.sets);
  assert.equal(changed.excludeRed, false);
  assert.deepEqual((await poll()).sets, choice.sets);

  await post("join", { code, name: "Dani" });
  const write = await post("start", { ...lobby, ...initial });
  assert.equal(write.phase, "write");
  assert.equal(write.deck, undefined);
  const playing = { code, token, phase: "write", round: 1 };
  await post("sets", { ...playing, ...initial }, 400);
  const reset = await post("reset", playing);
  assert.deepEqual(reset.sets, choice.sets);
  assert.equal(reset.excludeRed, false);
  const unchanged = await post("poll", {
    code: other.code,
    token: other.token,
  });
  assert.deepEqual(unchanged.sets, ["base"]);
});

test(
  "HTTP room gates optional recordings by membership, phase, word and round",
  { timeout: 15000 },
  async (t) => {
    const request = await server(t);
    let code;
    const post = (type, params, expected) =>
      request(type, { code, ...params }, expected);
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

// 160 x 160 solid black JPEG, generated via canvas.toDataURL in Chromium.
const prefix = "data:image/jpeg;base64,";
const photo =
  prefix +
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUEBAQEAwUEBAQGBQUGCA0ICAcHCBALDAkNExAUExIQEhIUFx0ZFBYcFhISGiMaHB4fISEhFBkkJyQgJh0gISD/2wBDAQUGBggHCA8ICA8gFRIVICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICD/wAARCACgAKADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AIyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//9k=";

test(
  "profile photos stay in their room and out of poll responses",
  { timeout: 15000 },
  async (t) => {
    const post = await server(t);
    const avatar = { animal: 7, color: 3, accessory: 1 };
    await post("create", { name: "Alice", avatar: null }, 400);
    const alice = await post("create", {
      name: "Alice",
      avatar: { ...avatar, photo },
    });
    const { code, token } = alice;
    const id = alice.players[0].avatar.photoId;
    assert.ok(id);
    assert.deepEqual(alice.players[0].avatar, { ...avatar, photoId: id });
    assert(!JSON.stringify(alice).includes("base64"));
    await post(
      "join",
      { code, name: "Bob", avatar: { ...avatar, photo: "not-an-image" } },
      400,
    );
    const bob = await post("join", { code, name: "Bob", avatar });
    assert.deepEqual(bob.players[1].avatar, avatar);
    const access = { code, token: bob.token, photoId: id };
    assert.deepEqual(await post("photo", access), { photo });
    await post("photo", { ...access, token: "no" }, 400);
    await post("profile", { code, token: "no", avatar }, 400);
    const other = await post("create", { name: "Charlie" });
    await post(
      "photo",
      { code: other.code, token: other.token, photoId: id },
      400,
    );
    const bytes = Buffer.from(photo.slice(prefix.length), "base64");
    const wrongSize = Buffer.from(bytes);
    wrongSize.writeUInt16BE(159, bytes.indexOf(Buffer.from([0xff, 0xc0])) + 5);
    for (const bad of [
      photo.replace("jpeg", "png"),
      photo + " ",
      photo.slice(0, -4),
      prefix + Buffer.concat([bytes, bytes]).toString("base64"),
      prefix + wrongSize.toString("base64"),
      prefix + Buffer.alloc(65537).toString("base64"),
      "https://example.org/avatar.jpg",
    ])
      await post(
        "profile",
        { code, token, avatar: { ...avatar, photo: bad } },
        400,
      );
    const state = await post("poll", { code, token: bob.token });
    assert(!JSON.stringify(state).includes("base64"));
    assert.equal(state.players[0].avatar.photoId, id);
    const withMetadata = Buffer.concat([
      bytes.subarray(0, 2),
      Buffer.from([0xff, 0xe1, 0, 6, 1, 2, 3, 4]),
      bytes.subarray(2),
    ]);
    const updated = await post("profile", {
      code,
      token,
      avatar: { ...avatar, photo: prefix + withMetadata.toString("base64") },
    });
    await post("photo", access, 400);
    access.photoId = updated.players[0].avatar.photoId;
    assert.deepEqual(await post("photo", access), { photo });
    await post("profile", { code, token, avatar });
    await post("photo", access, 400);
    const s = await post("profile", {
      code,
      token: bob.token,
      avatar: { ...avatar, photo },
    });
    assert(!s.players[0].avatar.photoId);
    await post("leave", { code, token: bob.token, phase: "lobby", round: 0 });
    await post(
      "photo",
      { code, token, photoId: s.players[1].avatar.photoId },
      400,
    );
  },
);
