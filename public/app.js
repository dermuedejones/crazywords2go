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
  seq = 0;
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
  <footer>${icon("group")} 3–8 Spieler <small>•</small> ${icon("clock")} 6 Runden</footer>`;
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
async function send(type, data = {}) {
  if (busy || (polling && type === "poll")) return;
  const poll = type === "poll",
    id = ++seq;
  if (!poll) busy = true;
  else polling = true;
  try {
    const res = await fetch("/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        code,
        token,
        round: state?.round,
        phase: state?.phase,
        step: state?.step,
        ...data,
      }),
      signal: AbortSignal.timeout(6000),
    });
    const s = await res.json();
    if (id !== seq) return;
    if (s.error) {
      if (poll && res.status === 400) return exit();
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
    if (JSON.stringify(s) === JSON.stringify(state)) return;
    if (s.phase !== state?.phase || s.round !== state?.round) {
      draft = [];
      votes = s.players.map((_, i) => (i === s.me ? s.answer : null));
      scrollTo(0, 0);
    }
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
function render() {
  document.body.className = "";
  const s = state,
    { me, players: ps, phase, round } = s,
    n = ps.length;
  const host = me === 0,
    link = location.origin + "/?room=" + code;
  const waiting = `<p>Fertig · ${ps.filter((p) => p.ready).length} / ${n}</p>`;
  const advance = (label) =>
    host
      ? btn("next", label + icon("arrow"))
      : "<p>Warte auf die Spielleitung …</p>";
  let html = "";
  if (phase === "lobby") {
    html = `<h2>Raum ${code}</h2><img class="qr" src="/qr?link=${encodeURIComponent(link)}" alt="QR-Code zum Beitreten">
    ${btn("copy", "Einladungslink kopieren", "")}<h3>Mitspieler · ${n}/8</h3>
    ${ps.map((p, i) => `<div class="row">${esc(p.name)}${i === me ? " (du)" : ""}<span>${i === 0 ? "Spielleitung" : ""}</span></div>`).join("")}
    ${host ? btn("start", "Spiel starten") : "<p>Warte auf die Spielleitung …</p>"}
    ${n < 3 ? "<p>Mindestens 3 Personen zum Starten</p>" : ""}${btn("leave", "Raum verlassen", "link")}`;
  } else if (phase === "write") {
    html = `<h3>Deine geheime Aufgabe</h3><h2>${s.prompt}</h2>`;
    if (s.word !== undefined)
      html += `<h2 class="yellow">${word(s)}</h2>Wort abgegeben!${waiting}`;
    else
      html += `<div class="draft">${draft.map((i) => (i === -1 ? " " : s.tiles[i])).join("") || "…"}</div>
    <div class="tiles">${s.tiles.map((c, i) => `<button data-tile="${i}" ${draft.includes(i) ? "disabled" : ""}>${c}</button>`).join("")}</div>
    <div class="tools">${btn("space", "Lücke", "")}${btn("back", "⌫ Löschen", "")}</div>${btn("word", "Wort abgeben")}${waiting}`;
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
    html = `<h3>${esc(p.name)} liest vor · ${s.count}/${n}</h3><h2 class="yellow">${word(p)}</h2>`;
    html += s.guesses
      .map(
        (g) =>
          `<p>${esc(g.name)} → ${s.cards[g.id]} ${g.id === s.solution ? "✓ +1" : ""}</p>`,
      )
      .join("");
    if (done)
      html += `<h3>Lösung · ${s.cards[s.solution]}</h3>${esc(p.name)} +${Math.min(5, s.guesses.filter((g) => g.id === s.solution).length)}`;
    html += advance(
      done
        ? s.count === n
          ? "Punktestand"
          : "Nächstes Wort"
        : s.guesses.length === n - 1
          ? "Auflösen"
          : "Tipp aufdecken",
    );
  } else {
    const sorted = ps.slice().sort((a, b) => b.score - a.score);
    html =
      `<h2>${phase === "end" ? "Spielende!" : "Punktestand"}</h2>` +
      sorted
        .map(
          (p) =>
            `<div class="row">${esc(p.name)} ${p.score === sorted[0].score ? "★" : ""}<b>${p.score}</b></div>`,
        )
        .join("");
    if (phase === "scores") html += advance("Nächste Runde");
    else
      html += host
        ? btn("reset", "Neue Partie")
        : btn("exit", "Zur Startseite", "");
  }
  main.innerHTML = `<section class="card game">${round ? `<small>${code} · Runde ${round}/6 · ${esc(ps[me].name)}</small>` : ""}${html}</section>
  ${round && host && phase !== "end" ? btn("reset", "Partie abbrechen", "link") : ""}`;
}
main.onchange = (e) => {
  if (e.target.matches("select")) {
    votes[e.target.dataset.i] =
      e.target.value === "" ? null : Number(e.target.value);
    render();
  }
};
main.onclick = async (e) => {
  const b = e.target.closest("button");
  if (!b || !state) return;
  const a = b.dataset.action;
  if (b.dataset.tile !== undefined) draft.push(Number(b.dataset.tile));
  else if (a === "space") {
    if (draft.length && draft.at(-1) !== -1) draft.push(-1);
  } else if (a === "back") draft.pop();
  else if (a === "word") {
    const word = draft
      .map((i) => state.tiles[i] || " ")
      .join("")
      .trim();
    if (word || confirm("Ohne Buchstaben abgeben?")) send(a, { word });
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
setInterval(() => {
  if (token) send("poll");
}, 1200);
