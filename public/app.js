import { playReveal } from "./sound.js";
import { getClip, mountVoice } from "./voice.js";
import {
  avatarHTML,
  openAvatar,
  refreshAvatars,
  setupAvatars,
} from "./avatar.js";
import {
  clearProfile,
  loadProfile,
  profileKey,
  roomToken,
  saveProfile,
} from "./profile.js";
import { tableHTML, arrangeSeats } from "./table.js";
import { setSummary, pickSets } from "./set-picker.js";
import { directory, refreshRooms, rematchPanel, visibility } from "./rooms.js";
import { setupChat } from "./chat.js";
import { invitations, shareLinks } from "./invitations.js";

const $ = (q) => document.querySelector(q),
  main = $("main");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const icons = {
  check: "M4 13l5 5L20 6",
  play: "M7 4v16l13-8z",
  pause: "M8 5v14M16 5v14",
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
  token = roomToken(code);
let polling,
  state,
  joining = !!code,
  busy = false,
  draft = [],
  votes = [],
  timer,
  deadline;
const connection = $("#connection");
let recoveryTimer;
function setConnection(status) {
  const before = connection.dataset.status;
  if (before === status) return;
  clearTimeout(recoveryTimer);
  connection.dataset.status = status;
  const recovered = status === "connected" && !!before && !!state;
  connection.toggleAttribute("data-fresh", recovered);
  if (recovered) {
    connection.textContent =
      before === "retrying" ? "Wieder verbunden" : "Spielstand aktuell";
    recoveryTimer = setTimeout(() => {
      connection.removeAttribute("data-fresh");
      connection.textContent = "Verbunden";
    }, 3000);
  } else {
    connection.textContent = {
      checking: "Verbindung wird geprüft …",
      retrying: "Verbinde erneut …",
      connected: "Verbunden",
    }[status];
  }
}
const debugEnabled = document.documentElement.hasAttribute("data-debug");
function notice(msg) {
  $("#toast").textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").textContent = ""), 3500);
}
$("#help").onclick = () => $("#rules").showModal();
$("#close").onclick = () => $("#rules").close();
function openAbout() {
  $("#about").showModal();
  $("#about .about-scroll").scrollTop = 0;
}
$("#open-about").onclick = openAbout;
$("#about-close").onclick = () => $("#about").close();

const layoutKey = "crazywords.table";
let table = false;
let profile = loadProfile();
let newRoom = { sets: ["base"], excludeRed: false };
let publicRoom = false;
try {
  table = localStorage.getItem(layoutKey) === "on";
} catch {
  /* The preference still works for this page. */
}
function showLayout() {
  $("#layout").setAttribute("aria-pressed", String(table));
  $("#layout").title = table ? "Zur Kartenansicht" : "Zur Tischansicht";
}
showLayout();
$("#layout").onclick = () => {
  table = !table;
  showLayout();
  try {
    localStorage.setItem(layoutKey, table ? "on" : "off");
  } catch {}
  if (state) render(state);
  else
    notice(
      table
        ? "Tischansicht für deinen Raum gewählt."
        : "Kartenansicht gewählt.",
    );
};
function editProfile() {
  openAvatar(state ? state.players[state.me].avatar : profile.avatar);
}
function remember(name, avatar) {
  profile = { name, avatar };
  if (!saveProfile(profile)) {
    notice("Dein Browser konnte das Profil nicht dauerhaft speichern.");
  }
}
function showProfile() {
  $("#edit-avatar").innerHTML = avatarHTML(profile.avatar) + "<span>Avatar<span> ändern</span></span>";
  $("#forget-profile").hidden = !profile.name && !profile.avatar;
}
// Don't re-submit a photo deleted in another tab. Leave active rooms alone.
window.addEventListener("storage", (event) => {
  if (state || busy || (event.key !== profileKey && event.key !== null)) return;
  const input = $("#name");
  if (!input) return;
  const previous = profile.name;
  profile = event.newValue ? loadProfile() : { name: "" };
  if (input.value === previous) input.value = profile.name;
  showProfile();
});
$("#profile").onclick = editProfile;
setupAvatars({
  request,
  async save(avatar) {
    if (state) {
      if (!(await send("profile", { avatar }))) return false;
      remember(state.players[state.me].name, avatar);
    } else {
      remember($("#name").value.trim(), avatar);
      showProfile();
    }
    return true;
  },
});
function home(name = profile.name) {
  document.body.className = "home";
  main.innerHTML = `<section class="hero" aria-label="Crazy Words 2 Go">
  <div class="title">CRAZY<br><span>WORDS</span><i>2 GO</i></div>
  <svg class="art" viewBox="0 0 520 210" aria-hidden="true">
  <path fill="#ff83bd" d="M56 43l9 23 22 5-21 10-5 24-10-22-23-6 21-10z"/>
  <path fill="#ffda50" d="M463 112l-26 35 19-2-9 37 36-49-20 3 16-27z"/>
  <path d="M111 37l-9-18m-4 32L76 40m339 27 18-21m-9 35 31-9M51 137q-10 33 12 15t7 10q-8 16 11 8" fill="none"/>
  </svg></section>
  <div class="home-actions">
  <form class="card">
  <div class="home-shortcuts">
    <button type="button" id="edit-avatar" aria-label="Avatar ändern"></button>
    <button type="button" id="jump-rooms" aria-controls="room-list" hidden>Offene Spiele <b></b>${icon("arrow")}</button>
  </div>
  <label for="name">Dein Name</label><div class="input">${icon("user")}<input id="name" maxlength="18" placeholder="Spitzname eingeben" required autocomplete="nickname" value="${esc(name)}"></div>
  ${joining ? `<label for="code">Raumcode</label><div class="input"><input id="code" maxlength="5" required pattern="[a-zA-Z]{5}" placeholder="ABCDE" value="${esc(code)}"></div>` : setSummary(newRoom) + visibility(publicRoom)}
  <button class="primary">${icon(joining ? "login" : "plus")}${joining ? "Raum beitreten" : "Raum erstellen"}</button>
  <div class="divider">oder</div>
  <button type="button" id="toggle">${icon(joining ? "plus" : "login")}${joining ? "Raum erstellen" : "Raum beitreten"}</button>
  </form>
  <button type="button" class="link" id="forget-profile" hidden>Profil löschen</button>
  <footer>${icon("group")} 3–8 Spieler <small>•</small> ${icon("clock")} 6 Runden</footer>
  <button type="button" id="about-link" aria-controls="about" aria-haspopup="dialog">Über das Spiel · Versionsverlauf</button>
  ${debugEnabled && !joining ? '<button id="test">Testspiel mit Bots</button>' : ""}
  </div>
  ${directory}`;
  showProfile();
  refreshRooms(request);
  $("#edit-avatar").onclick = editProfile;
  $("#about-link").onclick = openAbout;
  $("#jump-rooms").onclick = () => {
    $("#open-title").focus({ preventScroll: true });
    $(".directory").scrollIntoView({ block: "nearest" });
  };
  $("#forget-profile").onclick = () => {
    if (
      busy ||
      !confirm("Name, Avatar und Profilfoto in diesem Browser löschen?")
    )
      return;
    if (!clearProfile())
      return notice("Dein Browser konnte das Profil nicht löschen.");
    profile = { name: "" };
    $("#name").value = "";
    showProfile();
    $("#name").focus();
    notice("Profil in diesem Browser gelöscht.");
  };
  if ($("#test"))
    $("#test").onclick = () => {
      send("create", {
        debug: true,
        name: $("#name").value.trim() || "Tester",
      });
    };
  $("#toggle").onclick = () => {
    const name = $("#name").value;
    joining = !joining;
    home(name);
    $(joining ? "#code" : "#name").focus();
  };
  $("main form").onsubmit = (e) => {
    e.preventDefault();
    if (joining) code = $("#code").value.toUpperCase();
    send(joining ? "join" : "create", { name: $("#name").value.trim() });
  };
}

// Only visible home screens need to refresh open games.
setInterval(() => {
  if (!token && !document.hidden) refreshRooms(request);
}, 5000);
function exit(ended = false) {
  roomToken(code, null);
  token = "";
  location.replace(ended ? "/?session=ended" : "/");
}

async function request(data, controller = new AbortController()) {
  const timeout = setTimeout(() => controller.abort(), data.clip ? 15000 : 6000);
  try {
    const res = await fetch("/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, token, ...data }),
      signal: controller.signal,
    });
    if (!res.ok && res.status !== 400) throw new Error("Server unavailable");
    const body = await res.json();
    if (res.status === 400 && !body.error) throw new Error("Invalid response");
    return body;
  } finally {
    clearTimeout(timeout);
  }
}

// Chat has its own request so posting never cancels a game action or a poll.
let since = 0;
const chat = setupChat(async (text) => {
  try {
    const s = await request({ type: "chat", text, since });
    if (s.error) return s.error;
    receiveChat(s);
    return null;
  } catch {
    if (token) refreshConnection();
    return "Senden nicht bestätigt. Prüfe vor dem erneuten Senden, ob die Nachricht angekommen ist.";
  }
});
function receiveChat(s) {
  const messages = s.chat.filter((message) => message.id > since);
  chat.update(messages, s.players, s.me);
  if (messages.length) since = messages.at(-1).id;
  // A chat message alone must not redraw the board or interrupt audio.
  delete s.chat;
}

function cancelPoll() {
  polling?.abort();
  polling = undefined;
}

async function send(type, data = {}) {
  const poll = type === "poll";
  if (busy || (poll && polling)) return;
  const controller = new AbortController();
  if (poll) polling = controller;
  else {
    cancelPoll();
    busy = true;
  }
  let s;
  try {
    s = await request(
      {
        type,
        since,
        ...(type === "create" ? { ...newRoom, public: publicRoom } : {}),
        avatar: type === "create" || type === "join" ? profile.avatar : undefined,
        round: state?.round,
        phase: state?.phase,
        step: state?.step,
        ...data,
      },
      controller,
    );
    if (poll && polling !== controller) return;
    if (s.error) {
      if (token && s.sessionEnded) return exit(true);
      if (poll) throw new Error("No room state");
      return notice(s.error);
    }
    if (type === "leave") return exit();
    if (!s.phase || !s.players?.[s.me] || !Array.isArray(s.chat))
      throw new Error("Invalid state");
  } catch {
    if (poll && polling !== controller) return;
    if (token) setConnection("retrying");
    if (!poll)
      notice(
        token
          ? "Aktion nicht bestätigt. Prüfe den Spielstand nach der Wiederverbindung."
          : "Server nicht erreichbar. Bitte versuche es erneut.",
      );
    return;
  } finally {
    if (!poll) busy = false;
    else if (polling === controller) polling = undefined;
  }
  return applyState(s);
}

function applyState(s) {
  setConnection("connected");
  if (s.token) {
    const me = s.players[s.me];
    remember(me.name, profile.avatar ?? me.avatar);
    token = s.token;
    code = s.code;
    roomToken(code, token);
    history.replaceState(null, "", "/?room=" + code);
    delete s.token;
  }
  receiveChat(s);
  if (s.nextAt) {
    deadline = performance.now() + s.nextAt - s.serverNow;
    delete s.serverNow;
  }
  if (JSON.stringify(s) === JSON.stringify(state)) return true;
  if (s.phase !== state?.phase || s.round !== state?.round) {
    if (s.round !== state?.round) clips.clear();
    draft = [];
    votes = s.players.map((_, i) => (i === s.me ? s.answer : null));
    $("#play-area").scrollTop = 0;
  } else if (s.author !== state?.author) $("#play-area").scrollTop = 0;
  const previous = state;
  // A vote should not restart the winners' animation or interrupt a clip.
  if (s.phase === "end" && previous?.phase === "end" &&
      JSON.stringify(s, omitRematch) === JSON.stringify(previous, omitRematch)) {
    const focus = document.activeElement?.closest(".rematch button")?.dataset.action;
    previous.players = s.players;
    $(".rematch").outerHTML = rematchPanel(s, esc);
    if (focus) $(`.rematch [data-action="${focus}"]`)?.focus({ preventScroll: true });
    return true;
  }
  playReveal(state, s);
  state = s;
  render(previous);
  if (s.phase === "lobby" && previous?.phase !== "lobby") refreshAddresses();
  return true;
}
function omitRematch(key, value) {
  return key === "rematch" ? undefined : value;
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
      else {
        $(`[data-clip="${author}"]`).src = clip;
        $(`[data-replay="${author}"]`).disabled = false;
      }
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
function reveal(s, previous) {
  const { players, author, solution, guesses } = s;
  const creator = players[author],
    others = players.filter((_, i) => i !== author),
    solved = solution !== undefined,
    hits = guesses.filter((g) => g.id === solution).length;
  const changed = previous?.step !== s.step,
    newWord = previous?.author !== author;
  const upcoming = solved
    ? s.count === players.length
      ? "Punktestand"
      : "Nächstes Wort"
    : guesses.length === others.length
      ? "Auflösung"
      : "Nächster Tipp";

  const rows = others
    .map((player, index) => {
      const guess = guesses[index],
        correct = solved && guess.id === solution,
        newest = !solved && index === guesses.length - 1;
      const mark = !solved
        ? ""
        : correct
          ? `<strong class="point">${icon("check")} +1</strong>`
          : '<span class="miss">+0</span>';
      return `<li class="guess ${correct ? "hit" : newest ? "newest" : ""} ${changed && (newest || correct) ? "pop" : ""}">
      <span class="who" title="${esc(player.name)}">${player === players[s.me] ? "Du" : esc(player.name)}</span>
      ${
        guess
          ? `<span class="number">${guess.id + 1}</span><span>${esc(s.cards[guess.id])}</span>${mark}`
          : '<span class="covered" aria-label="Tipp verdeckt">?</span>'
      }
    </li>`;
    })
    .join("");

  const wordCard = `<div class="word-card${newWord ? " pop" : ""}">
    <div class="writer"><span>${esc(creator.name)}${author === s.me ? " (du)" : ""}</span>
    ${solved ? `<strong class="point${changed ? " pop" : ""}">+${Math.min(hits, 5)} Pkt.${hits > 5 ? " (max.)" : ""}</strong>` : ""}</div>
    ${
      creator.word.length <= 8
        ? `<svg class="sparks" viewBox="0 0 340 62" aria-hidden="true">
      <path d="M25 14L29 27L40 30L29 34L25 48L21 34L10 30L21 27Z"/>
      <path d="M313 6L297 30L308 30L303 53L327 24L315 24L324 6Z"/>
      <path d="M41 14L45 8M9 49L5 53M294 46L288 50M332 33L337 34"/>
    </svg>`
        : ""
    }
    <h2 class="${creator.word.length > 9 ? "spaced" : ""}">${word(creator)}</h2>
    ${
      creator.hasClip
        ? '<div id="voice"></div>'
        : `<small>${solved ? "Aufgelöst!" : author === s.me && !s.auto ? "Lies dein Wort jetzt vor!" : "Jetzt wird aufgedeckt!"}</small>`
    }
  </div>
  <div role="status" class="answer${solved ? " solved" : ""}${solved && changed ? " pop" : ""}">
    <span class="number">${solved ? solution + 1 : "?"}</span>
    <div>${solved ? `<small>Lösung</small>${esc(s.cards[solution])}` : "Welche Aufgabe passt?"}</div>
  </div>`;
  return `${table ? (creator.hasClip ? '<div id="voice"></div>' : "") : wordCard}
  <div class="transport">
    <div class="timing">${icon("clock")}<span>${s.paused ? (s.pace === "manual" ? "Manuell" : "Pausiert") : upcoming + ' in <span id="countdown"></span>'}</span></div>
    ${s.me === 0 ? (s.paused ? btn("resume", icon("play") + (s.pace === "manual" ? "Automatik" : "Fortsetzen"), "") : btn("pause", icon("pause") + "Pause", "")) + btn("next", "Weiter" + icon("arrow"), "") : ""}
  </div>
  <h3 class="guess-meta">Tipps <span>${solved ? hits + " Treffer" : guesses.length + " von " + others.length}</span></h3>
  <ul class="guesses">${rows}</ul>`;
}

function scoreboard(s) {
  const final = s.phase === "end";
  const sorted = s.players.slice().sort((a, b) => b.score - a.score);
  const tie = sorted[0].score === sorted[1].score;
  const rows = sorted
    .map((p) => {
      const rank = sorted.findIndex((other) => p.score === other.score) + 1,
        index = s.players.indexOf(p);
      return `<li class="standing${rank === 1 ? " leader" : ""}">
      <b class="place">${rank}.</b>
      ${avatarHTML(p.avatar)}
      <span class="score-name">${esc(p.name)}${index === s.me ? " (du)" : ""}<small>${word(p)}${p.left ? " · gegangen" : ""}</small></span>
      ${p.hasClip ? `<button class="replay" disabled data-replay="${index}" aria-label="Aussprache von ${esc(p.name)} anhören">${icon("play")}</button><audio data-clip="${index}" preload="metadata"></audio>` : ""}
      <b class="total">${p.score}</b>
    </li>`;
    })
    .join("");
  return `<div class="verdict">
    <svg viewBox="0 0 96 65" aria-hidden="true">
      <path d="M25 14H12Q14 36 37 36M71 14H84Q82 36 59 36M42 37L41 49H32L30 56H66L64 49H55L54 37"/>
      <path d="M24 7H72Q71 42 48 42T24 7Z"/>
      <path fill="#fff9ee" d="M48 13L51 20L59 21L53 26L54 33L48 29L42 33L43 26L37 21L45 20Z"/>
      <path d="M13 40L14 47M20 43L25 47M76 43L72 50M84 42L88 47"/>
    </svg>
    <h2>${final ? "Spielende!" : "Punktestand"}</h2>
  </div>
  <div class="guess-meta"><span>${tie ? "Geteilter erster Platz" : final ? "Endstand" : "Rangliste"}</span><span>Punkte gesamt</span></div>
  <ol class="standings">${rows}</ol>`;
}

function replay(button) {
  const clip = $(`[data-clip="${button.dataset.replay}"]`);
  if (!clip.paused) return clip.pause();
  for (const other of document.querySelectorAll("[data-clip]")) other.pause();
  const label = button.getAttribute("aria-label");
  clip.onplaying = () => {
    button.setAttribute("aria-label", "Wiedergabe pausieren");
    button.innerHTML = icon("pause");
  };
  clip.onpause = () => {
    button.setAttribute("aria-label", label);
    button.innerHTML = icon("play");
  };
  clip.play().catch(() => notice("Aufnahme konnte nicht abgespielt werden."));
}

const paceHints = {
  relaxed: "10 s fürs Wort · 5 s pro Tipp · 10 s für die Lösung",
  normal: "7 s fürs Wort · 2,5 s pro Tipp · 5 s für die Lösung",
  manual: "Du deckst jeden Schritt mit „Weiter“ auf.",
};
let selectedAddress = "auto",
  selectedBots,
  selectedPace;
let links, checkingAddresses = false;

async function refreshAddresses() {
  if (checkingAddresses) return;
  checkingAddresses = true;
  let data = shareLinks();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1800);
  try {
    const response = await fetch("/api/share-addresses", {
      redirect: "error",
      signal: controller.signal,
    });
    if (response.ok) data = shareLinks(await response.json());
  } catch {
    // Use the ordinary standalone links when a proxy blocks discovery.
  } finally {
    clearTimeout(timeout);
    checkingAddresses = false;
  }
  if (JSON.stringify(data) === JSON.stringify(links)) return;
  links = data;
  if (state?.phase === "lobby") $(".invite").innerHTML = invitationPanel(state);
}

// Pick up a rename or a change to the LAN proxy in an already open lobby.
setInterval(() => {
  if (!document.hidden && state?.phase === "lobby") refreshAddresses();
}, 15000);

function invitationAddress(link) {
  const url = new URL(link);
  return url.protocol === "https:" ? url.origin : url.host;
}

function invitationPanel(s) {
  // Avoid briefly displaying a QR code for the backend before discovery.
  if (!links) return '<small role="status">Spieladresse wird geprüft …</small>';
  const options = invitations(s, location.origin, links);
  const { id, link } =
    options.find((x) => x.id === selectedAddress) ?? options[0];
  selectedAddress = id;
  const choices = options.map(
    (option) =>
      `<option value="${esc(option.id)}" ${option.id === id ? "selected" : ""}>${esc(option.label)}</option>`,
  );
  return `<img class="qr" src="/qr?link=${encodeURIComponent(link)}" alt="QR-Code zum Beitreten">
    <div>
      ${choices.length > 1 ? `<label>Adresse für Gäste<select id="address">${choices.join("")}</select></label>` : ""}
      <small aria-live="polite">${esc(invitationAddress(link))}</small>
      ${btn("copy", "Link kopieren", "")}
    </div>`;
}

function invitation(s) {
  const options = invitations(s, location.origin, links);
  return (options.find((x) => x.id === selectedAddress) ?? options[0]).link;
}

function lobby(s) {
  const { players, me, debug } = s;
  const n = players.length;
  const pace = selectedPace ?? s.pace ?? "relaxed";
  const min = Math.max(0, 3 - n);
  const bots = Math.max(min, Math.min(8 - n, selectedBots ?? min));
  let html = `<h2>${table ? "Freunde einladen" : (debug ? "Testspiel " : "Raum ") + s.code}</h2>
    <div class="invite">${invitationPanel(s)}</div>
    ${
      table
        ? `<p class="host-note">Spielleitung · ${esc(players[0].name)}</p>`
        : `
    <h3>Mitspieler · ${n}/8</h3>
    ${players.map((p, i) => `<div class="row player">${avatarHTML(p.avatar)}<span>${esc(p.name)}${i === me ? " (du)" : ""}</span>${i === 0 ? "<small>Spielleitung</small>" : ""}</div>`).join("")}`
    }`;
  html += setSummary(s, me === 0) + visibility(s.public, me === 0);
  if (me === 0) {
    if (debug) {
      html += `<label class="row">Bots<select id="bots">${Array.from(
        { length: 9 - n - min },
        (_, i) => i + min,
      )
        .map(
          (k) =>
            `<option value="${k}" ${bots === k ? "selected" : ""}>${k}</option>`,
        )
        .join("")}</select></label>`;
    }
    html += `<label class="row pace">Auflösung<select id="pace">
      ${Object.entries({
        relaxed: "Entspannt",
        normal: "Klassisch",
        manual: "Manuell",
      })
        .map(
          ([key, title]) =>
            `<option value="${key}" ${pace === key ? "selected" : ""}>${title}</option>`,
        )
        .join("")}
      </select></label><small id="pace-hint">${paceHints[pace]}</small>
      ${btn("start", "Spiel starten")}`;
    if (debug && n === 1)
      html += btn("simulate", "Schnelltest ohne Mitspieler", "link");
  } else html += "<p>Warte auf die Spielleitung …</p>";
  if (!debug && n < 3) html += "<p>Mindestens 3 Personen zum Starten</p>";
  return html + btn("leave", "Raum verlassen", "link");
}

function render(previous) {
  const s = state,
    { me, players: ps, phase, round } = s,
    n = ps.length;
  const host = me === 0;
  const waiting = waitingFor(s);
  const advance = (label) =>
    host
      ? btn("next", label + icon("arrow"))
      : "<p>Warte auf die Spielleitung …</p>";
  let html = "";
  if (phase === "lobby") {
    html = lobby(s);
  } else if (s.auto && ["write", "vote"].includes(phase)) {
    html = `<h2>${phase === "write" ? "Wörter erfinden" : "Tipps abgeben"}</h2>${waiting}`;
  } else if (phase === "write") {
    html = `<h3>Deine geheime Aufgabe</h3><h2>${esc(s.prompt)}</h2>`;
    if (s.word !== undefined)
      html += `<h2 class="yellow">${word(s)}</h2>Wort abgegeben!${waiting}`;
    else
      html += `<div class="draft">${draft.map((i) => (i === -1 ? " " : s.tiles[i])).join("") || "…"}</div>
    <div class="letter-controls"><div class="tiles">${s.tiles.map((c, i) => `<button data-tile="${i}" ${draft.includes(i) ? "disabled" : ""}>${c}</button>`).join("")}</div>
    <div class="tools">${btn("space", "Lücke", "")}${btn("back", "⌫ Löschen", "")}</div></div><div id="voice"></div>${btn("word", "Wort abgeben")}${waiting}`;
  } else if (phase === "vote") {
    html =
      '<h2>Was passt wozu?</h2><div class="prompts">' +
      s.cards
        .map(
          (c, i) =>
            `<div class="prompt${i === s.answer ? " mine" : ""}"><b>${i + 1}</b>${esc(c)}${i === s.answer ? " (du)" : ""}</div>`,
        )
        .join("") + "</div>";
    if (s.votes) html += "<h3>Tipps abgegeben!</h3>";
    else {
      html += '<div class="votes">';
      ps.forEach((p, i) => {
        if (i === me) return;
        const options = s.cards.map((card, j) => {
          const selection = votes[i] === j ? "selected" : votes.includes(j) ? "disabled" : "";
          return `<option value="${j}" ${selection}>${j + 1} · ${esc(card)}</option>`;
        });
        html += `<label class="row"><span>${word(p)} <small>· ${esc(p.name)}</small></span>
          <span class="vote-choice"><b aria-hidden="true">${votes[i] == null ? "?" : votes[i] + 1}</b>
          <select data-i="${i}"><option value="">?</option>${options.join("")}</select></span></label>`;
      });
      html += btn("vote", "Tipps abgeben") + "</div>";
    }
    html += waiting;
  } else if (phase === "reveal") {
    html = reveal(s, previous);
  } else {
    html = scoreboard(s);
    if (phase === "scores")
      html += s.auto ? "<p>Nächste Runde …</p>" : advance("Nächste Runde");
    else html += rematchPanel(s, esc);
  }
  const results = ["reveal", "scores", "end"].includes(phase);
  document.body.classList.toggle("results-page", results);
  document.body.classList.toggle("table-page", table);
  document.body.classList.remove("home");
  $("#profile").hidden = false;
  $("#profile").innerHTML = avatarHTML(ps[me].avatar);
  const room = s.debug ? (s.auto ? "Schnelltest" : "Testspiel") : code;
  const meta = results
    ? `<div class="round-meta"><span>${room}</span><span>Runde ${round}/6</span><span>${phase === "reveal" ? "Wort " + s.count + "/" + n : esc(ps[me].name)}</span></div>`
    : round
      ? `<small>${room} · Runde ${round}/6 · ${esc(ps[me].name)}</small>`
      : "";
  const focusAction =
    document.activeElement?.closest(".transport button")?.dataset.action;
  main.innerHTML = `${table ? tableHTML(s, previous, esc) : ""}
  <div class="game-panel" id="game-panel" tabindex="-1"><section class="card game ${phase}">${meta}${html}</section>
  ${round && host && phase !== "end" ? btn("reset", "Partie abbrechen", "link") : ""}</div>`;
  if (table) arrangeSeats();
  chat.placeBubbles();
  refreshAvatars(ps);
  if (focusAction) {
    const action =
      focusAction === "next" ? "next" : s.paused ? "resume" : "pause";
    $(`.transport [data-action="${action}"]`)?.focus({ preventScroll: true });
  }
  setupClips(s);
  countdown();
}
main.onchange = async (e) => {
  if (e.target.id === "public-room") {
    const checked = e.target.checked;
    if (state) {
      e.target.disabled = true;
      if (!(await send("visibility", { public: checked }))) {
        e.target.checked = state.public;
        e.target.disabled = false;
      }
      if (document.activeElement === document.body)
        $("#public-room")?.focus({ preventScroll: true });
    } else {
      publicRoom = checked;
      $(".visibility").outerHTML = visibility(checked);
      $("#public-room").focus({ preventScroll: true });
    }
  } else if (e.target.id === "pace") {
    selectedPace = e.target.value;
    $("#pace-hint").textContent = paceHints[selectedPace];
  } else if (e.target.id === "bots") {
    selectedBots = Number(e.target.value);
  } else if (e.target.id === "address") {
    selectedAddress = e.target.value;
    const link = invitation(state);
    $(".qr").src = "/qr?link=" + encodeURIComponent(link);
    $(".invite small").textContent = invitationAddress(link);
  } else if (e.target.matches("select[data-i]")) {
    const index = e.target.dataset.i;
    votes[index] = e.target.value === "" ? null : Number(e.target.value);
    render();
    $(`.votes select[data-i="${index}"]`)?.focus({ preventScroll: true });
  }
};
main.onclick = async (e) => {
  const b = e.target.closest("button");
  if (!b || busy || b.closest("#voice")) return;
  if (!state && b.id === "refresh-rooms") return refreshRooms(request);
  if (!state && b.dataset.room) {
    const name = $("#name").value.trim();
    if (!name) {
      $("#name").focus();
      return notice("Gib zuerst deinen Namen ein.");
    }
    const joined = await send("join", { code: b.dataset.room, name, fromList: true });
    if (!joined) refreshRooms(request);
    return;
  }
  if (b.dataset.action === "sets") {
    pickSets(state ?? newRoom, (selection) => {
      if (state) return send("sets", selection);
      newRoom = selection;
      b.outerHTML = setSummary(newRoom);
      main.querySelector('[data-action="sets"]').focus({ preventScroll: true });
    });
    return;
  }
  if (!state) return;
  if (b.hasAttribute("data-replay")) return replay(b);
  const a = b.dataset.action;
  if (a === "jump") {
    const panel = $("#game-panel");
    panel.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "start" });
    return;
  }
  if (a === "profile") return editProfile();
  if (a === "rematch")
    return send(a, { ready: !state.players[state.me].rematch });
  if (a === "start" || a === "simulate")
    return send("start", {
      pace: $("#pace").value,
      bots: Number($("#bots")?.value ?? 0),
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
    const link = invitation(state);
    try {
      await navigator.clipboard.writeText(link);
      notice("Link kopiert!");
    } catch {
      prompt("Einladungslink", link);
    }
    return;
  } else if (
    a === "reset" &&
    state.phase !== "end" &&
    !confirm("Spiel für alle abbrechen und Punkte löschen?")
  )
    return;
  else return send(a);
  render();
};
if (!token) {
  home();
  if (new URLSearchParams(location.search).get("session") === "ended") {
    history.replaceState(null, "", "/");
    notice("Raum oder Sitzung beendet. Bitte tritt erneut bei.");
  }
} else setConnection("checking");

// Only the read-only poll can be superseded. Never repeat a word, vote or chat.
function refreshConnection() {
  cancelPoll();
  if (document.hidden) return;
  if (!token) return refreshRooms(request);
  if (state?.phase === "lobby") refreshAddresses();
  if (connection.dataset.status !== "retrying") setConnection("checking");
  send("poll");
}
document.addEventListener("visibilitychange", refreshConnection);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) refreshConnection();
});
window.addEventListener("online", refreshConnection);
window.addEventListener("offline", refreshConnection);
function pollRoom() {
  if (token && !document.hidden) send("poll");
  const fast = !document.hidden && connection.dataset.status === "connected";
  const delay = state?.auto ? 160 : state?.phase === "reveal" ? 450 : 1200;
  setTimeout(pollRoom, fast ? delay : 1200);
}
pollRoom();
