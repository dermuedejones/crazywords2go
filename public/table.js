import { avatarHTML } from "./avatar.js";

// Seat order is shared. Each device looks in from its owner's edge.
const rings = [
  [],
  [0],
  [0, 180],
  [0, 125, 235],
  [0, 90, 180, 270],
  [0, 73, 145, 215, 287],
  [0, 60, 120, 180, 240, 300],
  [0, 51, 103, 154, 206, 257, 309],
  [0, 45, 90, 135, 180, 225, 270, 315],
];

export function arrangeSeats() {
  const seats = document.querySelectorAll(".seat");
  for (const seat of seats) {
    const angle =
      (rings[seats.length][Number(seat.dataset.position)] * Math.PI) / 180;
    seat.style.left = 50 - 39 * Math.sin(angle) + "%";
    seat.style.top = 50 + 37.5 * Math.cos(angle) + "%";
  }
}

function centerpiece(s, esc) {
  const { phase, players, me, author, solution } = s;
  if (phase === "lobby") {
    return `<span>${s.debug ? "Testspiel" : "Raumcode"}</span>
      <strong class="center-code">${esc(s.code)}</strong>
      <span>${players.length} von 8 am Tisch</span>`;
  }
  if (phase === "write" || phase === "vote") {
    return `<span>Runde ${s.round} von 6</span>
      <strong>${phase === "write" ? "Erfinden" : "Tippen"}</strong>
      <span>${players.filter((p) => p.ready).length} von ${players.length} fertig</span>`;
  }
  if (phase === "reveal") {
    const creator = players[author];
    const length = creator.word.length;
    const size = length > 9 ? "long" : length > 7 ? "medium" : "";
    const hint =
      solution !== undefined
        ? `<b>${solution + 1}</b> ${esc(s.cards[solution])}`
        : author === me && !s.auto && !s.guesses.length
          ? "Lies dein Wort vor!"
          : "Welche Aufgabe passt?";
    return `<span class="byline">${author === me ? "Dein Wort" : "Von " + esc(creator.name)}</span>
      <strong class="table-word ${size}">${esc(creator.word || "∅")}</strong>
      <div class="table-hint">${hint}</div>`;
  }
  const top = Math.max(...players.map((p) => p.score));
  const winners = players.filter((p) => p.score === top);
  return `<span>${phase === "end" ? "Spielende" : "Vorne nach Runde " + s.round}</span>
    <strong class="byline">${winners.length > 1 ? "Gleichstand" : esc(winners[0].name)}</strong>
    <span>${top} ${top === 1 ? "Punkt" : "Punkte"}</span>`;
}

function marker(s, i) {
  const { phase, players, author, guesses, solution } = s;
  const p = players[i];
  if (phase === "lobby") return i === 0 ? ["★", "gold", "Spielleitung"] : [];
  if (phase === "write" || phase === "vote")
    return p.ready ? ["✓", "good", "Fertig"] : ["…", "", "Überlegt noch"];
  if (phase === "reveal") {
    if (i === author) {
      if (solution === undefined) return ["★", "gold", "Liest vor"];
      const hits = guesses.filter((g) => g.id === solution).length;
      return ["+" + Math.min(hits, 5), "gold", "Punkte fürs Erfinden"];
    }
    const index = i < author ? i : i - 1;
    const guess = guesses[index];
    if (!guess) return ["?", "", "Tipp verdeckt"];
    if (solution === undefined)
      return [guess.id + 1, index === guesses.length - 1 ? "gold" : "", "Tipp"];
    return guess.id === solution
      ? ["+1", "good", "Richtig"]
      : ["+0", "missed", "Daneben"];
  }
  return p.score === Math.max(...players.map((x) => x.score))
    ? ["★", "gold", "Erster Platz"]
    : [];
}

export function tableHTML(s, previous, esc) {
  const { players, phase, me, author } = s;
  const n = players.length;
  const solved = s.solution !== undefined;
  const changed = phase === "reveal" && s.step !== previous?.step;
  const seats = players
    .map((player, i) => {
      const mine = i === me;
      const active = phase === "reveal" && i === author;
      const pos = (i - me + n) % n;
      const [badge, style, label] = marker(s, i);
      const chip =
        badge === undefined
          ? ""
          : `<span class="chip ${style}${changed && (solved || (!active && style)) ? " bounce" : ""}" aria-label="${label}">${badge}</span>`;
      const face = avatarHTML(player.avatar);
      const name = esc(player.name);
      return `<div class="seat${active ? " active" : ""}" data-position="${pos}" title="${name}">
      <div class="seat-face">${
        mine
          ? `<button data-action="profile" aria-label="Dein Profilbild ändern">${face}
        <span class="edit-badge"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 15l1-5L12 0l4 4L6 14z"/></svg></span>
      </button>`
          : face
      }${chip}</div>
      <span class="name-tag"><span>${mine ? "Du" : name}</span>${phase !== "lobby" ? `<b aria-label="${player.score} Punkte">${player.score}</b>` : ""}</span>
    </div>`;
    })
    .join("");
  const deal = changed && (solved || previous?.author !== author);
  const action = {
    lobby: "Zum Raum", write: "Zum Wort", vote: "Zu den Tipps",
    reveal: "Auflösung", scores: "Punkte", end: "Ergebnis",
  }[phase];
  return `<section class="table-scene" aria-label="Spieltisch">
    <div class="table-top" aria-hidden="true"></div>
    ${seats}
    <div class="table-stack" role="status"><div class="table-card${solved ? " resolved" : ""}${deal ? " deal" : ""}">
      ${centerpiece(s, esc)}
    </div></div>
    <button class="jump-game" data-action="jump" aria-controls="game-panel">
      ${action}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 4v16m-7-7 7 7 7-7"/></svg>
    </button>
  </section>`;
}
