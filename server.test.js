import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { invitations } from "./public/invitations.js";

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

async function server(t, hubPort = "0") {
  const child = spawn(
    process.execPath,
    ["server.js", "--local", "--no-update"],
    {
      env: { ...process.env, PORT: "0", PI2HELP_PORT: String(hubPort) },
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
  const endpoint = "http://127.0.0.1:" + port + "/api";
  const post = async (type, params = {}, expected = 200) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, ...params }),
    });
    assert.equal(res.status, expected, type);
    return res.json();
  };
  post.health = (options) => fetch(endpoint + "/health", options);
  post.page = () => fetch(new URL("/", endpoint));
  post.share = (options) => fetch(endpoint + "/share-addresses", options);
  post.qr = (url) => fetch(new URL("/qr?link=" + encodeURIComponent(url), endpoint));
  return post;
}

async function hub(t, handler) {
  const local = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    handler(req, res);
  });
  local.listen(0, "127.0.0.1");
  await once(local, "listening");
  t.after(() => local.close());
  return local.address().port;
}

test("share discovery reads the game origins only, including via the proxy", async (t) => {
  const links = {
    lan: "http://pi2helpthisman.local:3000/",
    shared: "http://words.home.arpa/",
    https: "https://words.home.arpa/",
    dns: "http://words.home.arpa/",
    ip: "http://10.77.0.1:18081/",
  };
  let hits = 0;
  const port = await hub(t, (req, res) => {
    hits++;
    assert.equal(req.method, "GET");
    assert.equal(req.url, "/api/vpn-links");
    assert.equal(req.headers.cookie, undefined);
    assert.equal(req.headers["x-forwarded-host"], undefined);
    res.end(JSON.stringify({
      enabled: true,
      crazywords2go: { ...links, token: "secret" },
      kickerboard: { ip: "http://10.77.0.1:18080/" },
    }));
  });
  const post = await server(t, port);
  const response = await post.share({
    headers: { Cookie: "token=abc", "X-Forwarded-Host": "words.home.arpa" },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), links);
  assert.deepEqual(await (await post.share()).json(), links);
  assert.equal(hits, 1);
  assert.equal((await post.share({ method: "POST" })).status, 405);
  for (const url of Object.values(links)) {
    const qr = await post.qr(url + "?room=ABCDE");
    assert.equal(qr.headers.get("content-type"), "image/svg+xml");
    assert.match(await qr.text(), /<svg/);
  }
  for (const invalid of [
    links.ip + "?room=ABCDE&token=secret",
    links.dns + "admin/?room=ABCDE",
    "https://guest:secret@words.local/?room=ABCDE",
  ]) assert.equal((await post.qr(invalid)).status, 400);
});

test("a guest joins a private lobby using the shared room link without the host session", async (t) => {
  const shared = "http://worte.home.arpa/";
  const port = await hub(t, (_, res) => res.end(JSON.stringify({
    enabled: true,
    crazywords2go: { shared, dns: shared, ip: "http://10.77.0.1:18081/" },
  })));
  const post = await server(t, port);
  const host = await post("create", { name: "Anna" });
  const links = await (await post.share()).json();
  const [auto, common] = invitations(host, "http://words.local:3000/?secret=hidden", links);
  assert.equal(common.id, "shared");
  assert.equal(common.link, auto.link);
  assert.equal(auto.link, shared + "?room=" + host.code);
  assert.equal((await post.qr(auto.link)).status, 200);
  const guest = await post("join", { code: new URL(auto.link).searchParams.get("room"), name: "Max" });
  assert.equal(guest.code, host.code);
  assert.equal(guest.players.length, 2);
  assert.notEqual(guest.token, host.token);
});

test("disabled VPN keeps the configured LAN and shared origins", async (t) => {
  const lan = "https://words.local:3001/";
  const shared = "http://words.home.arpa/";
  const port = await hub(t, (_, res) => res.end(JSON.stringify({
    enabled: false,
    crazywords2go: { lan, shared, dns: shared, ip: "http://10.77.0.1:18081/" },
  })));
  const post = await server(t, port);
  assert.deepEqual(await (await post.share()).json(), { lan, shared, https: null, dns: null, ip: null });
});

test("an older hub never advertises a shared route based on DNS alone", async (t) => {
  const dns = "http://words.home.arpa/";
  const port = await hub(t, (_, res) => res.end(JSON.stringify({
    enabled: true,
    crazywords2go: { dns },
    kickerboard: { shared: "http://kickerboard.home.arpa/" },
  })));
  const post = await server(t, port);
  assert.deepEqual(await (await post.share()).json(), { lan: null, shared: null, https: null, dns, ip: null });
});

test("no redirects, slow or oversized responses, or invalid Pi2help port", async (t) => {
  let redirected = false;
  const redirect = await hub(t, (req, res) => {
    if (req.url === "/follow") redirected = true;
    res.writeHead(302, { Location: "/follow" }).end();
  });
  const oversized = await hub(t, (_, res) => res.end(" ".repeat(8192) +
    JSON.stringify({ enabled: true, crazywords2go: { lan: "http://test.local/" } })));
  const timeout = await hub(t, () => {});
  for (const port of [redirect, oversized, timeout, "8088@other.example", "65536"]) {
    const post = await server(t, port);
    const res = await post.share({ signal: AbortSignal.timeout(5000) });
    assert.deepEqual(await res.json(), { lan: null, shared: null, https: null, dns: null, ip: null });
    assert.ok((await post("create", { name: "Anna" })).code);
  }
  assert.equal(redirected, false);
});

test("the game page includes its own version and release notes without a GitHub request", async (t) => {
  const post = await server(t);
  const { version } = await (await post.health()).json();
  const page = await (await post.page()).text();
  assert.ok(page.includes('<dialog id="about"'));
  assert.ok(page.includes(`id="about-version">Version ${version}</span>`));
  assert.ok(page.includes(`/releases/tag/v${version}"`));
  assert.ok(page.includes('/releases/tag/v1.0.0"'));
  assert.doesNotMatch(page, /\{\{version\}\}|<!-- release-history -->|data-debug/);
});

test("local health reports only service details, even with an open room", async (t) => {
  const post = await server(t);
  const { version } = JSON.parse(
    readFileSync(new URL("./package.json", import.meta.url), "utf8"),
  );
  async function checkHealth() {
    const res = await post.health();
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /^application\/json\b/);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("connection"), "close");
    const health = await res.json();
    const { uptimeSeconds } = health;
    assert.ok(Number.isSafeInteger(uptimeSeconds) && uptimeSeconds >= 0);
    assert.deepEqual(health, {
      app: "crazywords2go",
      status: "ok",
      version,
      uptimeSeconds,
    });
  }
  await checkHealth();
  await post("create", { name: "Anna" });
  await checkHealth();
  const rejected = await post.health({ method: "POST" });
  assert.equal(rejected.status, 405);
  assert.equal(rejected.headers.get("allow"), "GET");
  for (const header of ["Forwarded", "X-Forwarded-For", "X-Real-IP", "Via"]) {
    const res = await post.health({ headers: { [header]: "192.168.1.20" } });
    assert.equal(res.status, 403);
    assert.equal(await res.text(), "");
  }
});

test("room chat is private to the seats present when a message was sent", async (t) => {
  const post = await server(t);
  const host = await post("create", { name: "Anna", public: true });
  const { code, token } = host;
  assert.deepEqual(host.chat, []);
  await post("chat", { code, token, text: "Nur für mich" });
  const guest = await post("join", { code, name: "Max", fromList: true });
  const seat = { code, token: guest.token };
  assert.deepEqual(guest.chat, []);
  assert.deepEqual((await post("poll", seat)).chat, []);
  const { chat } = await post("chat", {
    ...seat,
    name: "Anna",
    at: -1,
    id: 8,
    text: "  Grüße 👋  ",
  });
  assert.equal(chat.length, 1);
  assert.ok(Number.isSafeInteger(chat[0].at) && chat[0].at > 0);
  assert.deepEqual(chat[0], {
    id: 2,
    name: "Max",
    text: "Grüße 👋",
    at: chat[0].at,
  });
  const poll = (since) => post("poll", { code, token, since });
  assert.equal((await poll()).chat.length, 2);
  assert.deepEqual((await poll(1)).chat, chat);
  assert.deepEqual((await poll(2)).chat, []);
  assert.deepEqual((await post("poll", seat)).chat, chat);
  assert(!JSON.stringify(await post("list")).includes("chat"));
  const other = await post("create", { name: "Max" });
  for (const bad of [undefined, other.token]) {
    await post("chat", { code, token: bad, text: "No" }, 400);
    const invalid = await post("poll", { code, token: bad }, 400);
    assert.equal(invalid.sessionEnded, true);
  }
  const outside = await post("poll", { code: other.code, token: other.token });
  assert.deepEqual(outside.chat, []);
  await post("leave", { ...seat, phase: "lobby", round: 0 });
  await post("chat", { ...seat, text: "No" }, 400);
  await post("poll", seat, 400);
  const back = await post("join", { code, name: "Max" });
  const fresh = await post("poll", { code, token: back.token, since: 0 });
  assert.deepEqual(fresh.chat, []);
  assert.equal((await poll()).chat.length, 2);
});

test("chat works across rounds and resets without changing the game", async (t) => {
  const post = await server(t);
  const { code, token } = await post("create", { name: "Anna" });
  const guest = await post("join", { code, name: "Leo" });
  await post("join", { code, name: "Jo" });
  const lobby = { code, token, phase: "lobby", round: 0 };
  await post("chat", { ...lobby, text: "Bereit" });
  const start = await post("start", lobby);
  assert.equal(start.chat[0].text, "Bereit");
  const after = await post("chat", { ...lobby, since: 1, text: "Los!" });
  assert.equal(after.chat.length, 1);
  assert.equal(after.chat[0].id, 2);
  assert.deepEqual({ ...after, chat: start.chat }, start);
  const reset = await post("reset", { code, token, phase: "write", round: 1 });
  assert.deepEqual(reset.chat, [...start.chat, ...after.chat]);
  const reloaded = await post("poll", { code, token: guest.token });
  assert.deepEqual(reloaded.chat, reset.chat);
  const later = await post("join", { code, name: "Tim" });
  assert.deepEqual(later.chat, []);
});

test("chat validates input and limits each player's burst and room history", async (t) => {
  const post = await server(t);
  const { code, token } = await post("create", { name: "Anna" });
  for (const text of [
    null, {}, 42, "", "  ", "\u200b", "a\u0000", "a\n", "a\u202e", "x".repeat(301),
  ])
    await post("chat", { code, token, text }, 400);
  for (const since of [-1, "1", null, 0.5])
    await post("chat", { code, token, text: "Nein", since }, 400);
  const send = (token, text, status) =>
    post("chat", { code, token, text }, status);
  for (let i = 0; i < 6; i++) await send(token, "x".repeat(300));
  assert.equal((await send(token, "Warte", 400)).sessionEnded, undefined);
  for (let i = 0; i < 13; i++) {
    const guest = await post("join", { code, name: "Gast " + i });
    for (let j = 0; j < 6; j++) await send(guest.token, "Hallo!");
    await post("leave", { code, token: guest.token, phase: "lobby", round: 0 });
  }
  const { chat } = await post("poll", { code, token });
  assert.equal(chat.length, 80);
  assert.equal(chat[0].id, 5);
  assert.equal(chat.at(-1).id, 84);
});

test("the directory lists only public lobbies and exposes no player data", async (t) => {
  const post = await server(t);
  for (const value of [null, 1, "true", {}])
    await post("create", { name: "Tom", public: value }, 400);
  const hidden = await post("create", { name: "Tom" });
  assert.equal(hidden.public, false);
  const guest = await post("join", { code: hidden.code, name: "Lea" });
  const lobby = {
    code: hidden.code,
    token: hidden.token,
    phase: "lobby",
    round: 0,
  };
  await post("visibility", { ...lobby, public: "true" }, 400);
  await post("visibility", { ...lobby, public: true, token: guest.token }, 400);
  assert.deepEqual(await post("list"), { rooms: [] });

  const published = await post("visibility", { ...lobby, public: true });
  assert.equal(published.public, true);
  const newer = await post("create", {
    name: "Mia",
    public: true,
    sets: ["base", "mix"],
    excludeRed: true,
  });
  const first = {
    code: hidden.code,
    count: 2,
    sets: ["base"],
    excludeRed: false,
    debug: false,
  };
  const second = {
    code: newer.code,
    count: 1,
    sets: ["base", "mix"],
    excludeRed: true,
    debug: false,
  };
  assert.deepEqual(await post("list"), { rooms: [second, first] });
  await post("visibility", { ...lobby, public: false });
  const invite = { code: hidden.code, name: "Finn" };
  await post("join", { ...invite, fromList: true }, 400);
  assert.equal((await post("join", invite)).public, false);
  assert.deepEqual(await post("list"), { rooms: [second] });
  await post("leave", { ...lobby, code: newer.code, token: newer.token });
  assert.deepEqual(await post("list"), { rooms: [] });
});

test("full and running rooms disappear, and a new host can reopen the room", async (t) => {
  const post = await server(t);
  const { code, token } = await post("create", { name: "P1", public: true });
  const lobby = { code, token, phase: "lobby", round: 0 };
  const join = (name, status = 200) =>
    post("join", { name, code, fromList: true }, status);
  const guest = await join("P2");
  for (let i = 3; i <= 8; i++) await join("P" + i);
  assert.deepEqual(await post("list"), { rooms: [] });
  await join("P9", 400);
  assert.deepEqual(await post("leave", lobby), { left: true });
  assert.equal((await post("list")).rooms[0].count, 7);
  await post("start", { ...lobby, token: guest.token });
  assert.deepEqual(await post("list"), { rooms: [] });
  await join("P9", 400);
  const playing = { code, token: guest.token, phase: "write", round: 1 };
  await post("visibility", { ...playing, public: false }, 400);
  await post("reset", playing);
  assert.equal((await post("list")).rooms[0].code, code);
});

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
