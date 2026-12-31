import { badge, setTitles } from "./set-picker.js";

const globe = `<svg aria-hidden="true" viewBox="0 0 24 24">
  <circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/>
  <path d="M2 12h20"/></svg>`;

export function visibility(isPublic, host = true) {
  if (!host) return `<p class="room-access">${isPublic ? "Öffentlicher Raum" : "Privater Raum · Nur mit Code oder Link"}</p>`;
  return `<label class="visibility">
    ${globe}
    <span>Öffentlicher Raum<small>${isPublic ? "Alle auf diesem Server können beitreten" : "Privat · Nur mit Code oder Link"}</small></span>
    <input type="checkbox" role="switch" id="public-room" ${isPublic ? "checked" : ""}>
  </label>`;
}

export const directory = `<section class="card directory" aria-labelledby="open-title">
  <div class="directory-heading">
    <h2 id="open-title" tabindex="-1">Offene Spiele</h2>
    <button id="refresh-rooms" type="button" aria-label="Liste aktualisieren">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M21 11a9 9 0 1 0-3 8M21 4v7h-7"/>
      </svg>
    </button>
  </div>
  <div id="room-list" aria-live="polite">Suche nach Spielen …</div>
</section>`;

// Refresh only the directory. Leave the name field, avatar and set picker intact.
export async function refreshRooms(request) {
  const box = document.querySelector("#room-list");
  if (!box || box.getAttribute("aria-busy") === "true") return;
  const shortcut = document.querySelector("#jump-rooms");
  box.setAttribute("aria-busy", "true");
  try {
    const { rooms } = await request({ type: "list" });
    const snapshot = JSON.stringify(rooms);
    if (!box.isConnected || box.dataset.snapshot === snapshot) return;
    const focusedRoom = document.activeElement?.dataset.room;
    box.innerHTML = rooms.length
      ? rooms.map(({ code, sets, count, excludeRed, debug }) => `
        <button type="button" class="open-room" data-room="${code}">
          ${badge(sets[0])}
          <span>
            <span class="room-meta"><b>${code}</b>${debug ? "<em>Test</em>" : ""} <small>${count}/8 dabei</small></span>
            <span class="room-sets">${setTitles(sets)}${excludeRed && sets.includes("base") ? " · ohne Rot" : ""}</span>
          </span>
          <span class="enter-room">Beitreten</span>
        </button>`).join("")
      : `<div class="no-rooms">${globe}
          <strong>Gerade kein offenes Spiel</strong>
          <small>Erstelle einen öffentlichen Raum oder tritt mit einem Raumcode bei.</small>
        </div>`;
    box.dataset.snapshot = snapshot;
    shortcut.hidden = !rooms.length;
    shortcut.querySelector("b").textContent = rooms.length;
    if (focusedRoom)
      box.querySelector(`[data-room="${focusedRoom}"]`)?.focus({ preventScroll: true });
  } catch {
    shortcut.hidden = true;
    delete box.dataset.snapshot;
    box.textContent = "Liste nicht verfügbar. Versuche es gleich noch einmal.";
  } finally {
    box.setAttribute("aria-busy", "false");
  }
}

export function rematchPanel(s, esc) {
  const humans = s.players.filter((p) => !p.bot && !p.left);
  const waiting = humans.filter((p) => !p.rematch);
  const others = waiting.filter((p) => p !== s.players[s.me]);
  const ready = s.players[s.me].rematch;
  const short = s.players.filter((p) => !p.left).length < 3;
  const message = short
    ? "Wenn alle zusagen, geht’s zum Einladen in die Lobby."
    : humans.length === 1
      ? "Gleiche Einstellungen, neue Karten."
      : "Sobald alle zusagen, startet die nächste Partie.";
  return `<section class="rematch" aria-labelledby="again-title">
    <div class="rematch-heading">
      <h3 id="again-title">Noch eine Partie?</h3>
      <span>${humans.length - waiting.length}/${humans.length} dabei</span>
    </div>
    <div role="status">
      <small>${message}</small>
      ${others.length ? `<p>Warte auf <b>${others.map((p) => esc(p.name)).join(", ")}</b></p>` : ""}
    </div>
    <button data-action="rematch" aria-pressed="${ready}" class="primary">
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="${ready ? "m4 13 5 5L20 6" : "M21 11a9 9 0 1 0-3 8M21 4v7h-7"}"/></svg>
      ${ready ? "Dabei · Zusage zurückziehen" : "Nochmal spielen"}
    </button>
    <div class="end-links">
      ${s.me === s.host ? '<button data-action="reset" class="link">Zur Lobby</button>' : ""}
      <button data-action="leave" class="link">Raum verlassen</button>
    </div>
  </section>`;
}
