import { chatKey } from "./chat-keys.js";
import { setupBubbles } from "./chat-bubbles.js";
import { avatarHTML } from "./avatar.js";
import { chatStream, followChat, insertReaction } from "./chat-stream.js";

const bubble = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M5 16Q2 15 2 12V7Q2 3 6 3H18Q22 3 22 7V13Q22 17 18 17H11L5 21Z"/>
  <path d="M7.5 10h.1m4.4 0h.1m4.4 0h.1"/></svg>`;
const time = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });
const arrow = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 4v16m-7-7 7 7 7-7"/></svg>';
const reactions = ["👍", "😂", "❤️", "👏", "🤔", "🎉"];

function messageRow(message) {
  const row = document.createElement("li");
  row.dataset.id = message.id;
  if (message.mine) row.className = "mine";
  row.innerHTML = "<div><bdi></bdi><time></time></div><p dir='auto'></p>";
  row.querySelector("bdi").textContent = message.mine ? "Du" : message.name;
  const stamp = row.querySelector("time");
  stamp.dateTime = new Date(message.at).toISOString();
  stamp.textContent = time.format(message.at);
  row.querySelector("p").textContent = message.text;
  return row;
}

function summary(message) {
  const author = document.createElement("bdi");
  author.textContent = message.mine ? "Du" : message.name;
  const body = document.createElement("bdi");
  body.textContent = message.text;
  const text = document.createElement("span");
  text.className = "chat-summary";
  text.append(author, " ", body);
  return text;
}

function previewRow(message) {
  const row = document.createElement("button");
  row.type = "button";
  row.tabIndex = -1;
  row.dataset.id = message.id;
  row.dataset.name = message.name;
  if (message.mine) row.className = "mine";
  row.innerHTML = '<span class="chat-who"></span>';
  row.append(summary(message));
  return row;
}

// Keep the dialog, draft and scroll position independent of game renders.
export function setupChat(send) {
  const open = document.querySelector("#open-chat");
  const dialog = document.querySelector("#chat");
  const dock = document.querySelector("#chat-dock");
  const bubbles = setupBubbles(openHistory);
  open.setAttribute("aria-haspopup", "dialog");
  open.setAttribute("aria-controls", "chat");
  open.title = "Raumchat öffnen";
  open.innerHTML = `${bubble}<b aria-hidden="true"></b>
    <span>Raumchat öffnen</span>`;
  dock.innerHTML = `
    <div class="chat-bar">
      <div class="chat-strip" hidden>
        <div class="chat-preview" id="chat-preview" role="log" tabindex="0" aria-label="Letzte Nachrichten"></div>
        <button id="chat-fold" aria-controls="chat-preview" aria-expanded="true">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <button id="chat-live" title="Zu den neuesten Nachrichten" aria-label="Zu den neuesten Nachrichten" hidden>${arrow}</button>
      </div>
    </div>`;
  dialog.innerHTML = `
    <div class="chat-heading">
      <div><h2 id="chat-title">Raumchat</h2><small role="status"></small></div>
      <button id="chat-latest" hidden><span>Zum Ende</span>${arrow}</button>
      <button id="chat-close" aria-label="Chat schließen">×</button>
    </div>
    <div class="chat-history">
      <div id="chat-log" role="log" aria-label="Nachrichten" tabindex="0">
        <div id="chat-empty">${bubble}<strong>Noch keine Nachrichten</strong>
          <span>Schreib die erste Nachricht an deine Runde.</span></div>
        <ol></ol>
      </div>
    </div>
    <form id="chat-compose">
      <button id="chat-history" type="button" aria-label="Chatverlauf öffnen" aria-haspopup="dialog"
        aria-controls="chat" title="Chatverlauf öffnen">${bubble}<b aria-hidden="true"></b></button>
      <div class="chat-entry">
        <input id="chat-input" aria-label="Nachricht an den Raum" placeholder="Nachricht …"
          maxlength="300" autocomplete="off" enterkeyhint="send">
        <button id="chat-emoji" type="button" aria-controls="chat-reactions" aria-expanded="false" aria-label="Emoji einfügen">
          <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/>
            <path d="M9 10h.1m5.9 0h.1M8 14q4 5 8 0"/></svg>
        </button>
      </div>
      <div id="chat-reactions" role="group" aria-label="Emoji auswählen" hidden>
        ${reactions.map((emoji) => `<button type="button">${emoji}</button>`).join("")}
      </div>
      <button id="chat-send" aria-label="Nachricht senden" disabled>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 9 18-6-6 18-4-8zM11 13l10-10"/></svg>
      </button>
      <small role="alert"></small>
    </form>`;
  const log = dialog.querySelector("#chat-log");
  const list = log.querySelector("ol");
  const latest = dialog.querySelector("#chat-latest");
  const input = dialog.querySelector("input");
  const submit = dialog.querySelector("#chat-send");
  const form = dialog.querySelector("form");
  const history = dialog.querySelector("#chat-history");
  const bar = dock.querySelector(".chat-bar");
  const preview = dock.querySelector(".chat-preview");
  const strip = dock.querySelector(".chat-strip");
  const fold = dock.querySelector("#chat-fold");
  const live = dock.querySelector("#chat-live");
  bar.append(form);
  const error = form.querySelector('[role="alert"]');
  const connection = document.querySelector("#connection");
  const status = dialog.querySelector('[role="status"]');
  let room, stream, sending = false;

  // Keep only a read marker in this tab. The server holds all message content.
  function restoreReadMarker() {
    room = new URLSearchParams(location.search).get("room");
    try {
      const saved = JSON.parse(sessionStorage.getItem("crazywords.chatRead"));
      if (saved?.room === room && Number.isSafeInteger(saved.id)) return saved.id;
    } catch {}
  }
  function markRead() {
    if (!dialog.open || document.hidden) return;
    const readId = stream.markRead();
    if (!readId) return;
    showUnread(0);
    try {
      sessionStorage.setItem("crazywords.chatRead", JSON.stringify({ room, id: readId }));
    } catch {}
  }

  function showUnread(count) {
    open.querySelector("b").textContent = count || "";
    history.querySelector("b").textContent = count || "";
    const label = count === 1 ? "eine neue Nachricht" : `${count} neue Nachrichten`;
    open.querySelector("span").textContent = count
      ? "Raumchat öffnen, " + label : "Raumchat öffnen";
    history.setAttribute("aria-label", open.querySelector("span").textContent);
    shortcut.querySelector("b").textContent = count || "";
    latest.querySelector("span").textContent = count ? count + " neu" : "Zum Ende";
    latest.title = count ? label + " · Zum Ende" : "Zum Ende";
    latest.setAttribute("aria-label", latest.title);
  }
  function showStatus() {
    status.textContent = connection.textContent || "Nur für diesen Raum";
    status.dataset.status = connection.dataset.status;
  }
  new MutationObserver(showStatus).observe(connection, {
    childList: true, attributes: true, characterData: true, subtree: true,
  });
  const full = followChat(log, list, (following) => {
    latest.hidden = following;
    if (following) markRead();
  });
  const mini = followChat(preview, preview, (following) => {
    live.hidden = following;
  });
  document.addEventListener("visibilitychange", () => {
    if (dialog.open) full.refresh();
  });
  latest.onclick = full.end;
  live.onclick = mini.end;
  function setCompact(compact) {
    fold.setAttribute("aria-expanded", String(!compact));
    fold.title = compact ? "Mehr Nachrichten anzeigen" : "Nur eine Nachricht anzeigen";
    fold.setAttribute("aria-label", fold.title);
    mini.end();
  }
  let compact = false;
  try { compact = localStorage.getItem("crazywords.chatCompact") === "on"; } catch {}
  setCompact(compact);
  fold.onclick = () => {
    compact = !compact;
    setCompact(compact);
    try { localStorage.setItem("crazywords.chatCompact", compact ? "on" : "off"); } catch {}
  };

  // The phone keyboard can shrink only the visual viewport, even with dvh.
  const viewport = window.visualViewport;
  function fit() {
    if (open.hidden || !viewport || viewport.scale !== 1) return;
    const root = document.documentElement.style;
    root.setProperty("--chat-height", viewport.height + "px");
    root.setProperty("--chat-top", viewport.offsetTop + "px");
    document.documentElement.toggleAttribute("data-short", viewport.height < 450);
    document.documentElement.toggleAttribute("data-tiny", viewport.height < 280);
  }
  viewport?.addEventListener("resize", fit);
  viewport?.addEventListener("scroll", fit);
  function openHistory(id) {
    if (dialog.open) return;
    toggleEmojis(false);
    bubbles.clear();
    showStatus();
    list.querySelector(".unread-start")?.classList.remove("unread-start");
    const first = stream.unread()[0];
    const findRow = (id) => list.querySelector(`li[data-id="${id}"]`);
    const unread = first && findRow(first.id);
    unread?.classList.add("unread-start");
    const target = id ? findRow(id) : unread;
    dialog.append(form);
    dialog.showModal();
    fit();
    if (target) {
      log.scrollTop += target.getBoundingClientRect().top - log.getBoundingClientRect().top - 38;
      full.refresh();
    } else full.end();
    if (matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });
  }
  open.onclick = history.onclick = () => openHistory();
  preview.onclick = (event) => {
    const row = event.target.closest("button");
    if (row) openHistory(row.dataset.id);
  };
  dialog.onclose = () => {
    if (!dialog.open) {
      toggleEmojis(false);
      bar.append(form);
      mini.end();
    }
  };
  dialog.querySelector("#chat-close").onclick = () => dialog.close();

  // Rules and editors are native modal dialogs. Put a small, live chat entry
  // inside the active dialog so it can be used without discarding edits.
  const shortcut = document.createElement("button");
  shortcut.type = "button";
  shortcut.className = "chat-shortcut";
  shortcut.innerHTML = bubble + '<span class="chat-summary">Raumchat öffnen</span><b></b>';
  shortcut.setAttribute("aria-live", "polite");
  shortcut.onclick = () => openHistory();
  function syncShortcut() {
    if (open.hidden) return;
    const modal = document.querySelector("dialog[open]:not(#chat)");
    if (modal) modal.prepend(shortcut);
    else shortcut.remove();
  }
  const dialogs = new MutationObserver(syncShortcut);
  for (const modal of document.querySelectorAll("dialog:not(#chat)"))
    dialogs.observe(modal, { attributes: true, attributeFilter: ["open"] });

  document.addEventListener("keydown", (event) => {
    if (open.hidden) return;
    if (event.key === "Escape" && !picker.hidden && !event.isComposing) {
      event.preventDefault();
      toggleEmojis(false);
      emoji.focus({ preventScroll: true });
      return;
    }
    if (event.key === "Escape" && event.target === input && !dialog.open && !event.isComposing) {
      input.blur();
      return;
    }
    const key = chatKey(event);
    if (!key) return;
    event.preventDefault();
    toggleEmojis(false);
    if (shortcut.isConnected && !dialog.open) openHistory();
    input.focus({ preventScroll: true });
    if (input.value.length + key.length <= input.maxLength) {
      input.setRangeText(key, input.value.length, input.value.length, "end");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });

  function updateSubmit() {
    submit.disabled = sending || !input.value.trim();
  }
  input.oninput = () => {
    toggleEmojis(false);
    error.textContent = "";
    updateSubmit();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    toggleEmojis(false);
    const draft = input.value;
    if (sending || !draft.trim()) return;
    sending = true;
    // Let the next message start immediately, even over a slow connection.
    input.value = "";
    updateSubmit();
    error.textContent = "";
    input.focus({ preventScroll: true });
    let problem;
    try {
      problem = await send(draft.trim());
    } catch {
      problem = "Senden fehlgeschlagen. Bitte versuche es erneut.";
    }
    if (problem) {
      error.textContent = problem;
      if (!input.value) input.value = draft;
    }
    sending = false;
    updateSubmit();
  };

  // The keyboard and quick reactions use the same draft. Only Send posts it.
  const emoji = form.querySelector("#chat-emoji");
  const picker = form.querySelector("#chat-reactions");
  function toggleEmojis(show) {
    picker.hidden = !show;
    emoji.setAttribute("aria-expanded", String(show));
  }
  emoji.onclick = () => toggleEmojis(picker.hidden);
  picker.onclick = (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (insertReaction(input, button.textContent)) {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    } else error.textContent = "Kein Platz mehr für dieses Emoji.";
    toggleEmojis(false);
    input.focus({ preventScroll: true });
  };
  document.addEventListener("pointerdown", (event) => {
    if (!picker.hidden && !picker.contains(event.target) && !emoji.contains(event.target))
      toggleEmojis(false);
  });

  // Refresh portraits even when a sender changes their photo between posts.
  const avatarKeys = new Map();
  function syncAvatars(players, newRows) {
    const byName = new Map(players.map((p) => [p.name, p.avatar]));
    const changed = new Set();
    for (const name of new Set([...byName.keys(), ...avatarKeys.keys()])) {
      const key = JSON.stringify(byName.get(name));
      if (avatarKeys.get(name) !== key) {
        changed.add(name);
        if (key) avatarKeys.set(name, key);
        else avatarKeys.delete(name);
      }
    }
    const rows = changed.size ? preview.children : newRows;
    for (const row of rows) {
      const name = row.dataset.name;
      if (!changed.has(name) && row.firstChild.childElementCount) continue;
      const avatar = byName.get(name);
      row.firstChild.innerHTML = avatar ? avatarHTML(avatar) : "";
    }
  }

  function update(messages, players, me) {
    if (open.hidden) {
      stream = chatStream(restoreReadMarker());
      open.hidden = dock.hidden = false;
      fit();
      syncShortcut();
    }
    const added = stream.append(messages, players[me].name);
    if (!added.length) return syncAvatars(players, []);
    const unread = stream.unread();
    showUnread(unread.length);
    const incoming = unread.filter((m) => m.id >= added[0].id);
    const recent = document.createDocumentFragment();
    const rows = document.createDocumentFragment();
    for (const message of added) {
      recent.append(previewRow(message));
      rows.append(messageRow(message));
    }
    log.querySelector("#chat-empty")?.remove();
    full.append(rows);
    strip.hidden = false;
    const newRows = Array.from(recent.children);
    mini.append(recent);
    syncAvatars(players, newRows);
    shortcut.querySelector(".chat-summary").replaceWith(summary(added.at(-1)));
    if (!dialog.open && incoming.length) {
      bubbles.show(incoming);
      if (matchMedia("(prefers-reduced-motion: no-preference)").matches)
        (shortcut.isConnected ? shortcut : preview.lastElementChild).animate(
          [{ backgroundColor: "#ffea91" }, { backgroundColor: "transparent" }],
          { duration: 1400, easing: "ease-in" },
        );
    }
  }
  return { update, placeBubbles: bubbles.place };
}
