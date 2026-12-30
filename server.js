#!/usr/bin/env node
import { createServer } from "node:http";
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import QR from "qrcode-svg";
import { act, check, join, view } from "./game.js";

const rooms = new Map();
setInterval(() => {
  for (const [code, r] of rooms)
    if (Date.now() - r.last > 7200000) rooms.delete(code);
}, 60000).unref();
const assets = new Map();
for (const [url, file, mime] of [
  ["/", "public/index.html", "text/html"],
  ["/style.css", "public/style.css", "text/css"],
  ["/app.js", "public/app.js", "text/javascript"],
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
function api(a) {
  if (a.type === "create") {
    check(rooms.size < 300, "Server voll.");
    let code;
    do
      code = Array.from(
        { length: 5 },
        () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[randomInt(24)],
      ).join("");
    while (rooms.has(code));
    const r = { code, players: [], phase: "lobby", round: 0, last: Date.now() };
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
  const p = r.players.find((x) => x.token === a.token);
  check(p, "Sitzung beendet.");
  r.last = Date.now();
  if (a.type !== "poll") act(r, p, a);
  if (!r.players.length) rooms.delete(r.code);
  return view(r, p);
}
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
  );
  const url = new URL(req.url, "http://localhost");
  const asset = assets.get(url.pathname);
  if (asset) {
    res.setHeader("Content-Type", asset[1]);
    return res.end(asset[0]);
  }
  try {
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
      check(body.length < 2048);
    }
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(api(JSON.parse(body))));
  } catch (e) {
    res.writeHead(400).end(JSON.stringify({ error: e.message }));
  }
}).listen(Number(process.env.PORT || 3000), "0.0.0.0", () =>
  console.log("CrazyWords2Go • Port " + (process.env.PORT || 3000)),
);
