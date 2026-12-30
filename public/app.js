import { getClip, mountVoice } from "./voice.js";

const $ = (q) => document.querySelector(q),
  main = $("main");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const icons = {
  plus: "M12 5v14M5 12h14",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
  group:
    "M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20a7 6 0 0 1 14 0M17 5q6 3 0 6m1 4q4 1 4 5",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  login: "M14 4h6v16h-6M2 12h13m-5-5 5 5-5 5",
};
const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`;
let code = new URLSearchParams(location.search).get("room") || "",
  token = sessionStorage[code] || "";
let polling = false,
  state,
  joining = !!code,
  busy = false,
  draft = [],
  votes = [],
  timer,
  seq = 0,
  deadline;
const debugEnabled = document.documentElement.hasAttribute("data-debug");
function notice(msg) {
  $("#toast").textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").textContent = ""), 3500);
}
$("#help").onclick = () => $("dialog").showModal();
$("#close").onclick = () => $("dialog").close();
function home() {
  document.body.className = "home";
  main.innerHTML = `<section class="hero" aria-label="Crazy Words 2 Go">
  <div class="title">CRAZY<br><span>WORDS</span><i>2 GO</i></div>
  <svg class="art" viewBox="0 0 520 210" aria-hidden="true">
  <path fill="#ff83bd" d="M56 43l9 23 22 5-21 10-5 24-10-22-23-6 21-10z"/>
  <path fill="#ffda50" d="M463 112l-26 35 19-2-9 37 36-49-20 3 16-27z"/>
  <path d="M111 37l-9-18m-4 32L76 40m339 27 18-21m-9 35 31-9M51 137q-10 33 12 15t7 10q-8 16 11 8" fill="none"/>
  </svg></section>
  <form class="card">
  <label for="name">Dein Name</label><div class="input">${icon("user")}<input id="name" maxlength="18" placeholder="Spitzname eingeben" required autocomplete="nickname" value="${esc(sessionStorage.nick || "")}"></div>
  ${joining ? `<label for="code">Raumcode</label><div class="input"><input id="code" maxlength="5" required pattern="[a-zA-Z]{5}" placeholder="ABCDE" value="${esc(code)}"></div>` : ""}
  <button class="primary">${icon(joining ? "login" : "plus")}${joining ? "Raum beitreten" : "Raum erstellen"}</button>
  <div class="divider">oder</div>
  <button type="button" id="toggle">${icon(joining ? "plus" : "login")}${joining ? "Raum erstellen" : "Raum beitreten"}</button>
  </form>
  <footer>${icon("group")} 3–8 Spieler <small>•</small> ${icon("clock")} 6 Runden</footer>
  ${debugEnabled ? '<button id="test">Testspiel mit Bots</button>' : ""}`;
  if (debugEnabled)
    $("#test").onclick = () => {
      send("create", {
        debug: true,
        name: $("#name").value.trim() || "Tester",
      });
    };
  $("#toggle").onclick = () => {
    sessionStorage.nick = $("#name").value;
    joining = !joining;
    home();
    $(joining ? "#code" : "#name").focus();
  };
  $("form").onsubmit = (e) => {
    e.preventDefault();
    sessionStorage.nick = $("#name").value.trim();
    if (joining) code = $("#code").value.toUpperCase();
    send(joining ? "join" : "create", { name: sessionStorage.nick });
  };
}
function exit() {
  sessionStorage.removeItem(code);
  location.replace("/");
}
async function request(data) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, token, ...data }),
    signal: AbortSignal.timeout(data.clip ? 15000 : 6000),
  });
  return res.json();
}

async function send(type, data = {}) {
  if (busy || (polling && type === "poll")) return;
  const poll = type === "poll",
    id = ++seq;
  if (!poll) busy = true;
  else polling = true;
  try {
    const s = await request({
      type,
      round: state?.round,
      phase: state?.phase,
      step: state?.step,
      ...data,
    });
    if (id !== seq) return;
    if (s.error) {
      if (poll) return exit();
      return notice(s.error);
    }
    if (type === "leave") return exit();
    if (s.token) {
      token = s.token;
      code = s.code;
      sessionStorage[code] = token;
      history.replaceState(null, "", "/?room=" + code);
      delete s.token;
    }
    if (s.nextAt) {
      deadline = performance.now() + s.nextAt - s.serverNow;
      delete s.serverNow;
    }
    if (JSON.stringify(s) === JSON.stringify(state)) return;
    if (s.phase !== state?.phase || s.round !== state?.round) {
      if (s.round !== state?.round) clips.clear();
      draft = [];
      votes = s.players.map((_, i) => (i === s.me ? s.answer : null));
      scrollTo(0, 0);
    } else if (s.author !== state?.author) scrollTo(0, 0);
    state = s;
    render();
  } catch {
    notice("Verbindung unterbrochen. Versuche es erneut.");
  } finally {
    if (!poll) busy = false;
    else polling = false;
  }
}
const btn = (action, label, cls = "primary") =>
  `<button class="${cls}" data-action="${action}">${label}</button>`;
const word = (p) => esc(p.word || "∅");
const clips = new Map();
function setupClips(s) {
  const recording = s.phase === "write" && s.word === undefined && !s.auto;
  const playing = s.phase === "reveal" && s.players[s.author].hasClip;
  if (recording) mountVoice("record", s.round);
  else if (playing) mountVoice("play", s.round + "-" + s.author);
  else mountVoice();

  // Avoid transferring audio with every poll. Reuse it for the scoreboard.
  s.players.forEach(async (p, author) => {
    if (!p.hasClip) return;
    if (!clips.has(author)) {
      clips.set(author, request({ type: "playback", round: s.round, author }));
    }
    try {
      const { clip } = await clips.get(author);
      if (state !== s) return;
      if (!clip) throw new Error();
      if (playing) mountVoice("play", s.round + "-" + author, clip);
      else $(`[data-clip="${author}"]`).src = clip;
    } catch {
      if (state !== s) return;
      clips.delete(author);
      notice("Aufnahme konnte nicht geladen werden.");
    }
  });
}
function countdown() {
  const el = $("#countdown");
  if (el)
    el.textContent =
      Math.max(0, Math.ceil((deadline - performance.now()) / 1000)) + " s";
}
setInterval(countdown, 200);
function waitingFor(s) {
  const pending = s.players.flatMap((p, i) =>
    p.ready ? [] : [i === s.me ? "Du" : esc(p.name)],
  );
  return `<div class="waiting" role="status"><small>${s.phase === "write" ? "Noch am Erfinden" : "Noch am Tippen"}</small>
    <div>${pending.map((name) => `<span>${name}</span>`).join("")}</div></div>`;
}
function render() {
  document.body.className = "";
  const s = state,
    { me, players: ps, phase, round } = s,
    n = ps.length;
  const host = me === 0,
    link = location.origin + "/?room=" + code;
  const waiting = waitingFor(s);
  const advance = (label) =>
    host
      ? btn("next", label + icon("arrow"))
      : "<p>Warte auf die Spielleitung …</p>";
  let html = "";
  if (phase === "lobby" && s.debug) {
    html = `<h2>Testspiel</h2><p>Spiele allein mit Bots oder lass alle sechs Runden automatisch ablaufen.</p>
    <label class="row">Testspieler<select id="bots">${[2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}">${n} Bots</option>`).join("")}</select></label>
    ${btn("simulate", "Schnelltest starten")}
    <div class="divider">oder</div>
    ${btn("start", "Selbst mitspielen", "")}${btn("leave", "Zur Startseite", "link")}`;
  } else if (phase === "lobby") {
    html = `<h2>Raum ${code}</h2><img class="qr" src="/qr?link=${encodeURIComponent(link)}" alt="QR-Code zum Beitreten">
    ${btn("copy", "Einladungslink kopieren", "")}<h3>Mitspieler · ${n}/8</h3>
    ${ps.map((p, i) => `<div class="row">${esc(p.name)}${i === me ? " (du)" : ""}<span>${i === 0 ? "Spielleitung" : ""}</span></div>`).join("")}
    ${host ? btn("start", "Spiel starten") : "<p>Warte auf die Spielleitung …</p>"}
    ${n < 3 ? "<p>Mindestens 3 Personen zum Starten</p>" : ""}${btn("leave", "Raum verlassen", "link")}`;
  } else if (s.auto && ["write", "vote"].includes(phase)) {
    html = `<h2>${phase === "write" ? "Wörter erfinden" : "Tipps abgeben"}</h2>${waiting}`;
  } else if (phase === "write") {
    html = `<h3>Deine geheime Aufgabe</h3><h2>${s.prompt}</h2>`;
    if (s.word !== undefined)
      html += `<h2 class="yellow">${word(s)}</h2>Wort abgegeben!${waiting}`;
    else
      html += `<div class="draft">${draft.map((i) => (i === -1 ? " " : s.tiles[i])).join("") || "…"}</div>
    <div class="tiles">${s.tiles.map((c, i) => `<button data-tile="${i}" ${draft.includes(i) ? "disabled" : ""}>${c}</button>`).join("")}</div>
    <div class="tools">${btn("space", "Lücke", "")}${btn("back", "⌫ Löschen", "")}</div><div id="voice"></div>${btn("word", "Wort abgeben")}${waiting}`;
  } else if (phase === "vote") {
    html =
      "<h2>Was passt wozu?</h2>" +
      s.cards
        .map(
          (c, i) =>
            `<div class="prompt"><b>${i + 1}</b>${c}${i === s.answer ? " (du)" : ""}</div>`,
        )
        .join("");
    html += s.votes
      ? " <h3>Tipps abgegeben!</h3>"
      : ps
          .map((p, i) =>
            i === me
              ? ""
              : `<label class="row"><span>${word(p)} <small>· ${esc(p.name)}</small></span><select data-i="${i}"><option value="">?</option>${s.cards.map((_, j) => `<option value="${j}" ${votes[i] === j ? "selected" : votes.includes(j) ? "disabled" : ""}>${j + 1}</option>`).join("")}</select></label>`,
          )
          .join("") + btn("vote", "Tipps abgeben");
    html += waiting;
  } else if (phase === "reveal") {
    const p = ps[s.author],
      done = s.solution !== undefined;
    html = `<h3>${esc(p.name)} · Wort ${s.count} von ${n}</h3><h2 class="yellow">${word(p)}</h2>
    ${p.hasClip ? '<div id="voice"></div>' : s.author === me && !s.auto ? "<p>Lies dein Wort jetzt vor!</p>" : ""}`;
    html += s.guesses
      .map(
        (g) =>
          `<p>${esc(g.name)} → ${s.cards[g.id]} ${g.id === s.solution ? "✓ +1" : ""}</p>`,
      )
      .join("");
    if (done)
      html += `<h3>Lösung · ${s.cards[s.solution]}</h3>${esc(p.name)} +${Math.min(5, s.guesses.filter((g) => g.id === s.solution).length)}`;
    const upcoming = done
      ? s.count === n
        ? "Punktestand"
        : "Nächstes Wort"
      : s.guesses.length === n - 1
        ? "Auflösung"
        : "Nächster Tipp";
    html += `<div class="timing">${icon("clock")} ${s.paused ? "Pausiert" : upcoming + ' in <span id="countdown"></span>'}</div>`;
    if (host)
      html += `<div class="tools">${s.paused ? btn("resume", "Fortsetzen", "") : btn("pause", "Pause", "")}${btn("next", "Weiter", "")}</div>`;
  } else {
    const sorted = ps.slice().sort((a, b) => b.score - a.score);
    html =
      `<h2>${phase === "end" ? "Spielende!" : "Punktestand"}</h2>` +
      sorted
        .map(
          (p) =>
            `<div class="row">${esc(p.name)} ${p.score === sorted[0].score ? "★" : ""}<b>${p.score}</b></div>
            ${p.hasClip ? `<label class="replay">${word(p)}<audio controls preload="metadata" data-clip="${ps.indexOf(p)}"></audio></label>` : ""}`,
        )
        .join("");
    if (phase === "scores")
      html += s.auto ? "<p>Nächste Runde …</p>" : advance("Nächste Runde");
    else
      html += host
        ? btn("reset", "Neue Partie")
        : btn("exit", "Zur Startseite", "");
  }
  main.innerHTML = `<section class="card game">${round ? `<small>${s.debug ? (s.auto ? "Schnelltest" : "Testspiel") : code} · Runde ${round}/6 · ${esc(ps[me].name)}</small>` : ""}${html}</section>
  ${round && host && phase !== "end" ? btn("reset", "Partie abbrechen", "link") : ""}`;
  setupClips(s);
  countdown();
}
main.onchange = (e) => {
  if (e.target.matches("select[data-i]")) {
    votes[e.target.dataset.i] =
      e.target.value === "" ? null : Number(e.target.value);
    render();
  }
};
main.onclick = async (e) => {
  const b = e.target.closest("button");
  if (!b || !state || busy || b.closest("#voice")) return;
  const a = b.dataset.action;
  if (state.debug && (a === "start" || a === "simulate"))
    return send("start", {
      bots: Number($("#bots").value),
      auto: a === "simulate",
    });
  if (b.dataset.tile !== undefined) draft.push(Number(b.dataset.tile));
  else if (a === "space") {
    if (draft.length && draft.at(-1) !== -1) draft.push(-1);
  } else if (a === "back") draft.pop();
  else if (a === "word") {
    const word = draft
      .map((i) => state.tiles[i] || " ")
      .join("")
      .trim();
    if (word || confirm("Ohne Buchstaben abgeben?"))
      send(a, { word, clip: getClip() });
    return;
  } else if (a === "vote") {
    if (votes.includes(null)) return notice("Bitte alle Tipps setzen.");
    return send(a, { votes });
  } else if (a === "copy") {
    try {
      await navigator.clipboard.writeText(location.href);
      notice("Link kopiert!");
    } catch {
      prompt("Einladungslink", location.href);
    }
    return;
  } else if (a === "exit") return exit();
  else if (
    a === "reset" &&
    state.phase !== "end" &&
    !confirm("Spiel für alle abbrechen und Punkte löschen?")
  )
    return;
  else return send(a);
  render();
};
if (token) send("poll");
else home();
function pollRoom() {
  if (token) send("poll");
  setTimeout(
    pollRoom,
    state?.debug ? 160 : state?.phase === "reveal" ? 450 : 1200,
  );
}
pollRoom();
