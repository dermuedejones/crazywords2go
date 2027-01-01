#!/usr/bin/env node
import { networkInterfaces } from "node:os";
import { createServer, get } from "node:http";
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import QR from "qrcode-svg";
import { act, check, join, view, tick } from "./game.js";
import { catalog, promptSettings } from "./sets/index.js";
import { readClip, clipFlags, playback } from "./clips.js";
import { photoForRoom } from "./profiles.js";
import { shareLinks } from "./public/invitations.js";
import { releaseHistory } from "./changelog.js";
import { handleUpdates, watchUpdates } from "./updater.js";

await handleUpdates();
const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
);
const debug = process.argv.includes("--debug");
const localOnly = process.argv.includes("--local");
const host = localOnly ? "127.0.0.1" : "0.0.0.0";
function networkAddresses() {
  if (localOnly) return [];
  try {
    return Object.values(networkInterfaces())
      .flat()
      .filter((x) => x && !x.internal && x.family === "IPv4")
      .map((x) => x.address);
  } catch {
    // Network discovery is optional on restricted machines.
    return [];
  }
}
const addresses = networkAddresses();
const port = Number(process.env.PORT ?? 3000);

const rooms = new Map();
setInterval(() => {
  const now = Date.now();
  for (const r of rooms.values()) tick(r, now);
}, 100).unref();
setInterval(() => {
  for (const [code, r] of rooms)
    if (Date.now() - r.last > 7200000) rooms.delete(code);
}, 60000).unref();
const assets = new Map();
const changelog = readFileSync(new URL("./CHANGELOG.md", import.meta.url), "utf8");
const page = readFileSync(new URL("./public/index.html", import.meta.url), "utf8")
  .replace('<html lang="de"', debug ? '<html data-debug lang="de"' : '<html lang="de"')
  .replaceAll("{{version}}", version)
  .replace("<!-- release-history -->", () => releaseHistory(changelog, version));
assets.set("/", [page, "text/html"]);
// The picker needs the sizes, never the contents of the decks.
assets.set("/set-catalog.js", [
  `export default ${JSON.stringify(catalog)};`,
  "text/javascript",
]);
for (const [url, file, mime] of [
  ["/style.css", "public/style.css", "text/css"],
  ["/about.css", "public/about.css", "text/css"],
  ["/app.js", "public/app.js", "text/javascript"],
  ["/invitations.js", "public/invitations.js", "text/javascript"],
  ["/chat.js", "public/chat.js", "text/javascript"],
  ["/chat-stream.js", "public/chat-stream.js", "text/javascript"],
  ["/chat-keys.js", "public/chat-keys.js", "text/javascript"],
  ["/chat-bubbles.js", "public/chat-bubbles.js", "text/javascript"],
  ["/chat.css", "public/chat.css", "text/css"],
  ["/rooms.js", "public/rooms.js", "text/javascript"],
  ["/rooms.css", "public/rooms.css", "text/css"],
  ["/set-picker.js", "public/set-picker.js", "text/javascript"],
  ["/set-picker.css", "public/set-picker.css", "text/css"],
  ["/table.js", "public/table.js", "text/javascript"],
  ["/table.css", "public/table.css", "text/css"],
  ["/avatar.js", "public/avatar.js", "text/javascript"],
  ["/profile.js", "public/profile.js", "text/javascript"],
  ["/avatar.css", "public/avatar.css", "text/css"],
  ["/sound.css", "public/sound.css", "text/css"],
  ["/sound.js", "public/sound.js", "text/javascript"],
  ...["pop", "spark", "win"].map((key) => [
    `/fx/${key}.wav`,
    `public/fx/${key}.wav`,
    "audio/wav",
  ]),
  ["/voice.js", "public/voice.js", "text/javascript"],
  ["/voice.css", "public/voice.css", "text/css"],
  ["/logo.svg", "public/logo.svg", "image/svg+xml"],
  [
    "/title.woff2",
    "node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2",
    "font/woff2",
  ],
  [
    "/body.woff2",
    "node_modules/@fontsource/nunito/files/nunito-latin-800-normal.woff2",
    "font/woff2",
  ],
])
  assets.set(url, [readFileSync(new URL(file, import.meta.url)), mime]);
// Use the current host's activity, even after a change of host. Directory
// requests and guests polling an abandoned room must not keep it listed.
function listed(r, now) {
  return (
    r.public === true &&
    r.phase === "lobby" &&
    r.players.length > 0 &&
    r.players.length < 8 &&
    now - r.players[0].lastSeen < 90_000
  );
}
class SessionError extends Error {}

function enterRoom(r, a, now) {
  const p = join(r, a.name, a.avatar);
  r.last = p.lastSeen = now;
  // Capture the boundary on the server so a new seat cannot request old chat.
  p.chatAfter = r.chat.at(-1)?.id ?? 0;
  return { ...view(r, p), token: p.token, chat: [] };
}

function postChat(r, p, text, now) {
  check(
    typeof text === "string" &&
      text.length <= 300 &&
      /[^\s\p{Default_Ignorable_Code_Point}]/u.test(text) &&
      !/[\p{Cc}\p{Cs}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(text),
    "Bitte schreibe eine Nachricht mit 1 bis 300 Zeichen in einer Zeile.",
  );
  p.chatTimes = (p.chatTimes ?? []).filter((t) => now - t < 5000);
  check(p.chatTimes.length < 6, "Bitte warte kurz vor der nächsten Nachricht.");
  p.chatTimes.push(now);
  const id = (r.chat.at(-1)?.id ?? 0) + 1;
  r.chat.push({ id, name: p.name, text: text.trim(), at: now });
  if (r.chat.length > 80) r.chat.shift();
}

function api(a) {
  const now = Date.now();
  if (a.type === "list") {
    const open = [];
    for (const r of rooms.values()) {
      if (!listed(r, now)) continue;
      open.push({
        code: r.code,
        count: r.players.length,
        sets: r.sets,
        excludeRed: r.excludeRed,
        debug: r.debug,
      });
    }
    return { rooms: open.reverse() };
  }
  if (a.type === "create") {
    check(rooms.size < 300, "Server voll.");
    check(!a.debug || debug, "Testmodus ist deaktiviert.");
    check(
      a.public === undefined || typeof a.public === "boolean",
      "Ungültige Sichtbarkeit.",
    );
    let code;
    do
      code = Array.from(
        { length: 5 },
        () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[randomInt(24)],
      ).join("");
    while (rooms.has(code));
    const r = {
      code,
      players: [],
      chat: [],
      phase: "lobby",
      round: 0,
      public: a.public === true,
      debug: debug && a.debug === true,
      ...promptSettings(a),
    };
    const state = enterRoom(r, a, now);
    rooms.set(code, r);
    return state;
  }
  const r = rooms.get(a.code);
  if (!r) throw new SessionError("Raum nicht gefunden.");
  if (a.type === "join") {
    if (a.fromList === true)
      check(listed(r, now), "Dieser Raum ist nicht mehr öffentlich verfügbar.");
    return enterRoom(r, a, now);
  }
  const p = r.players.find((x) => !x.bot && x.token && x.token === a.token);
  if (!p) throw new SessionError("Sitzung beendet.");
  r.last = p.lastSeen = now;
  if (a.type === "playback") return playback(r, a);
  if (a.type === "photo") return photoForRoom(r, a.photoId);
  const { since = 0 } = a;
  check(Number.isSafeInteger(since) && since >= 0);
  if (a.type === "chat") {
    // Chat stays available across phase transitions without replaying a turn.
    postChat(r, p, a.text, now);
  } else if (a.type !== "poll") {
    const clip = a.type === "word" ? readClip(a.clip) : undefined;
    act(r, p, a);
    if (clip) p.clip = clip;
  }
  if (!r.players.length) rooms.delete(r.code);
  if (a.type === "leave") return { left: true };
  const state = clipFlags(r, view(r, p));
  const after = Math.max(since, p.chatAfter);
  state.chat = r.chat.filter((message) => message.id > after);
  if (state.nextAt) state.serverNow = Date.now();
  return state;
}

function localRequest(req) {
  return (
    req.socket.remoteAddress === "127.0.0.1" &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host) &&
    !Object.keys(req.headers).some((key) =>
      /^(forwarded$|x-forwarded-|x-real-ip$|via$)/i.test(key),
    )
  );
}

// Read the local hub without forwarding any of the player's request.
const noAddresses = shareLinks();
async function hubAddresses() {
  const port = process.env.PI2HELP_PORT ?? "8088";
  if (!/^[1-9]\d{3,4}$/.test(port) || +port < 1024 || +port > 65535)
    return noAddresses;
  try {
    // A one-shot direct socket, with neither redirects nor environment proxy.
    const response = await new Promise((resolve, reject) => {
      get({
        host: "127.0.0.1",
        port: Number(port),
        path: "/api/vpn-links",
        agent: false,
        signal: AbortSignal.timeout(900),
      }, resolve).on("error", reject);
    });
    if (
      response.statusCode !== 200 ||
      !/^application\/json(?:;|$)/i.test(response.headers["content-type"] ?? "")
    ) {
      response.destroy();
      return noAddresses;
    }
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response) {
      bytes += chunk.length;
      if (bytes > 8192) return noAddresses;
      chunks.push(chunk);
    }
    const { enabled, crazywords2go: game } = JSON.parse(
      Buffer.concat(chunks).toString(),
    );
    if (typeof enabled !== "boolean" || !game) return noAddresses;
    // A configured split-DNS name can still serve the LAN while the tunnel
    // is paused. Never return VPN-only routes from a paused controller.
    return shareLinks(enabled ? game : { lan: game.lan, shared: game.shared, https: game.https });
  } catch {
    // The standalone game works without Pi2help.
    return noAddresses;
  }
}

let addressesUntil = 0,
  pendingAddresses;
function shareAddresses() {
  if (Date.now() >= addressesUntil) {
    addressesUntil = Date.now() + 5000;
    pendingAddresses = hubAddresses();
  }
  return pendingAddresses;
}

const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
  );
  res.setHeader("Permissions-Policy", "microphone=(self)");
  try {
    const url = new URL(req.url, "http://localhost");
    if (req.url === "/api/share-addresses") {
      if (req.method !== "GET") {
        res.writeHead(405, { Allow: "GET" }).end();
        return;
      }
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify(await shareAddresses()));
    }
    if (url.pathname === "/api/health") {
      if (!localRequest(req)) {
        res.writeHead(403).end();
        return;
      }
      if (req.method !== "GET") {
        res.writeHead(405, { Allow: "GET" }).end();
        return;
      }
      // The updater waits for zero connections before replacing the worker.
      res.setHeader("Connection", "close");
      res.setHeader("Content-Type", "application/json");
      return res.end(
        JSON.stringify({
          app: "crazywords2go",
          status: "ok",
          version,
          uptimeSeconds: Math.floor(process.uptime()),
        }),
      );
    }
    const asset = assets.get(url.pathname);
    if (asset) {
      res.setHeader("Content-Type", asset[1]);
      return res.end(asset[0]);
    }
    if (url.pathname === "/qr") {
      const content = url.searchParams.get("link");
      const target = new URL(content);
      check(
        /^https?:$/.test(target.protocol) &&
          target.host.length <= 250 &&
          /^\?room=[A-Z]{5}$/.test(target.search) &&
          content === target.origin + "/" + target.search,
      );
      res.setHeader("Content-Type", "image/svg+xml");
      return res.end(new QR({ content, width: 180, height: 180 }).svg());
    }
    if (
      req.url !== "/api" ||
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/json"
    ) {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      body += part;
      check(body.length <= 216000, "Übertragene Daten zu groß.");
    }
    res.setHeader("Content-Type", "application/json");
    const state = api(JSON.parse(body));
    // Keep LAN addresses private to browsers running on the server computer.
    if (state.phase === "lobby" && localRequest(req)) {
      state.addresses = addresses;
    }
    res.end(JSON.stringify(state));
  } catch (e) {
    const body = { error: e.message };
    if (e instanceof SessionError) body.sessionEnded = true;
    res.writeHead(400).end(JSON.stringify(body));
  }
}).listen(port, host, () => {
  console.log(
    `CrazyWords2Go • http://localhost:${server.address().port}${debug ? " • Debug" : ""}${localOnly ? " • Nur lokal" : ""}`,
  );
  for (const address of addresses)
    console.log(`Im Netzwerk: http://${address}:${server.address().port}`);
});
watchUpdates(server, () => rooms.size === 0);
