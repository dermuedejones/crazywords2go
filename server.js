#!/usr/bin/env node
import { createServer } from "node:http";
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import QR from "qrcode-svg";
import { act, check, join, view, tick } from "./game.js";
import { readClip, clipFlags, playback } from "./clips.js";
import { handleUpdates, watchUpdates } from "./updater.js";

await handleUpdates();
const debug = process.argv.includes("--debug");
const host = debug ? "127.0.0.1" : "0.0.0.0";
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
for (const [url, file, mime] of [
  ["/", "public/index.html", "text/html"],
  ["/style.css", "public/style.css", "text/css"],
  ["/app.js", "public/app.js", "text/javascript"],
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
if (debug) {
  const [html, type] = assets.get("/");
  assets.set("/", [
    html.toString().replace('<html lang="de"', '<html data-debug lang="de"'),
    type,
  ]);
}
function api(a) {
  if (a.type === "create") {
    check(rooms.size < 300, "Server voll.");
    check(!a.debug || debug, "Testmodus ist deaktiviert.");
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
      phase: "lobby",
      round: 0,
      last: Date.now(),
      debug: debug && a.debug === true,
    };
    const p = join(r, a.name);
    rooms.set(code, r);
    return { ...view(r, p), token: p.token };
  }
  const r = rooms.get(a.code);
  check(r, "Raum nicht gefunden.");
  if (a.type === "join") {
    const p = join(r, a.name);
    return { ...view(r, p), token: p.token };
  }
  const p = r.players.find((x) => !x.bot && x.token && x.token === a.token);
  check(p, "Sitzung beendet.");
  r.last = Date.now();
  if (a.type === "playback") return playback(r, a);
  if (a.type !== "poll") {
    const clip = a.type === "word" ? readClip(a.clip) : undefined;
    act(r, p, a);
    if (clip) p.clip = clip;
  }
  if (!r.players.length) rooms.delete(r.code);
  const state = clipFlags(r, view(r, p));
  if (state.nextAt) state.serverNow = Date.now();
  return state;
}
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; media-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
  );
  res.setHeader("Permissions-Policy", "microphone=(self)");
  try {
    const url = new URL(req.url, "http://localhost");
    const asset = assets.get(url.pathname);
    if (asset) {
      res.setHeader("Content-Type", asset[1]);
      return res.end(asset[0]);
    }
    if (url.pathname === "/qr") {
      const content = url.searchParams.get("link");
      check(/^https?:\/\/[^\s?#]{1,250}\/\?room=[A-Z]{5}$/.test(content));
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
      check(body.length <= 216000, "Aufnahme zu groß.");
    }
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(api(JSON.parse(body))));
  } catch (e) {
    res.writeHead(400).end(JSON.stringify({ error: e.message }));
  }
}).listen(port, host, () => {
  console.log(
    `CrazyWords2Go • http://${debug ? host : "localhost"}:${server.address().port}${debug ? " • Debug (local only)" : ""}`,
  );
});
watchUpdates(server, () => rooms.size === 0);
