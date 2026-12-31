import { chatKey } from "./chat-keys.js";
import { setupBubbles } from "./chat-bubbles.js";
import { avatarHTML } from "./avatar.js";

const bubble = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M5 16Q2 15 2 12V7Q2 3 6 3H18Q22 3 22 7V13Q22 17 18 17H11L5 21Z"/>
  <path d="M7.5 10h.1m4.4 0h.1m4.4 0h.1"/></svg>`;
const time = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });

function messageRow(message, mine) {
  const row = document.createElement("li");
  if (mine) row.className = "mine";
  row.innerHTML = "<div><bdi></bdi><time></time></div><p dir='auto'></p>";
  row.querySelector("bdi").textContent = mine ? "Du" : message.name;
  const stamp = row.querySelector("time");
  stamp.dateTime = new Date(message.at).toISOString();
  stamp.textContent = time.format(message.at);
  row.querySelector("p").textContent = message.text;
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
      <button type="button" class="chat-preview" aria-haspopup="dialog" aria-controls="chat" hidden>
        <span class="chat-who"></span>
        <span class="chat-summary" aria-live="polite" aria-atomic="true"></span>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></svg>
      </button>
    </div>`;
  dialog.innerHTML = `
    <div class="chat-heading">
      <div><h2 id="chat-title">Raumchat</h2><small role="status"></small></div>
      <button id="chat-close" aria-label="Chat schließen">×</button>
    </div>
    <div class="chat-history">
      <div id="chat-log" role="log" aria-label="Nachrichten" tabindex="0">
        <div id="chat-empty">${bubble}<strong>Noch keine Nachrichten</strong>
          <span>Schreib die erste Nachricht an deine Runde.</span></div>
        <ol></ol>
      </div>
      <button id="chat-latest" hidden title="Zu den neuen Nachrichten">
        <span class="chat-summary"></span> ↓
      </button>
    </div>
    <form id="chat-compose">
      <button id="chat-history" type="button" aria-label="Chatverlauf öffnen" aria-haspopup="dialog"
        aria-controls="chat" title="Chatverlauf öffnen">${bubble}<b aria-hidden="true"></b></button>
      <input id="chat-input" aria-label="Nachricht an den Raum" placeholder="Nachricht schreiben"
        maxlength="300" autocomplete="off" enterkeyhint="send">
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
  bar.append(form);
  const error = form.querySelector('[role="alert"]');
  const connection = document.querySelector("#connection");
  const status = dialog.querySelector('[role="status"]');
  let room, lastId = 0, readId = 0, unread = 0, sending = false;

  // Keep only a read marker in this tab. The server holds all message content.
  function restoreReadMarker() {
    room = new URLSearchParams(location.search).get("room");
    try {
      const saved = JSON.parse(sessionStorage.getItem("crazywords.chatRead"));
      if (saved?.room === room && Number.isSafeInteger(saved.id)) readId = saved.id;
    } catch {}
  }
  function markRead() {
    if (!dialog.open || document.hidden || !bottom()) return;
    latest.hidden = true;
    showUnread(0);
    if (lastId <= readId) return;
    readId = lastId;
    try {
      sessionStorage.setItem("crazywords.chatRead", JSON.stringify({ room, id: readId }));
    } catch {}
  }

  function showUnread(count) {
    if (unread === count) return;
    unread = count;
    open.querySelector("b").textContent = count || "";
    history.querySelector("b").textContent = count || "";
    const label = count === 1 ? "eine neue Nachricht" : `${count} neue Nachrichten`;
    open.querySelector("span").textContent = count
      ? "Raumchat öffnen, " + label : "Raumchat öffnen";
    history.setAttribute("aria-label", open.querySelector("span").textContent);
  }
  function showStatus() {
    status.textContent = connection.textContent || "Nur für diesen Raum";
    status.dataset.status = connection.dataset.status;
  }
  new MutationObserver(showStatus).observe(connection, {
    childList: true, attributes: true, characterData: true, subtree: true,
  });
  function bottom() {
    return log.scrollHeight - log.clientHeight - log.scrollTop < 24;
  }
  function toLatest() {
    log.scrollTop = log.scrollHeight;
    markRead();
  }
  log.onscroll = markRead;
  document.addEventListener("visibilitychange", markRead);
  latest.onclick = toLatest;

  // The phone keyboard can shrink only the visual viewport, even with dvh.
  const viewport = window.visualViewport;
  function fit() {
    if (open.hidden || !viewport || viewport.scale !== 1) return;
    const follow = bottom();
    const root = document.documentElement.style;
    root.setProperty("--chat-height", viewport.height + "px");
    root.setProperty("--chat-top", viewport.offsetTop + "px");
    if (dialog.open && follow) toLatest();
  }
  viewport?.addEventListener("resize", fit);
  viewport?.addEventListener("scroll", fit);
  function openHistory() {
    if (dialog.open) return;
    bubbles.clear();
    showStatus();
    dialog.append(form);
    dialog.showModal();
    fit();
    toLatest();
    if (matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });
  }
  open.onclick = history.onclick = preview.onclick = openHistory;
  dialog.onclose = () => {
    if (!dialog.open) bar.append(form);
  };
  dialog.querySelector("#chat-close").onclick = () => dialog.close();

  // Rules and editors are native modal dialogs. Put a small, live chat entry
  // inside the active dialog so it can be used without discarding edits.
  const shortcut = document.createElement("button");
  shortcut.type = "button";
  shortcut.className = "chat-shortcut";
  shortcut.innerHTML = bubble + '<span class="chat-summary" aria-live="polite" aria-atomic="true">Raumchat öffnen</span>';
  shortcut.onclick = openHistory;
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
    if (event.key === "Escape" && event.target === input && !dialog.open && !event.isComposing) {
      input.blur();
      return;
    }
    const key = chatKey(event);
    if (!key) return;
    event.preventDefault();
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
    error.textContent = "";
    updateSubmit();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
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

  // A sender can change or remove their photo without posting again.
  let previewName, previewAvatar;
  function syncAvatar(players) {
    if (!previewName) return;
    const avatar = players.find((p) => p.name === previewName)?.avatar;
    const key = JSON.stringify(avatar);
    if (key === previewAvatar) return;
    previewAvatar = key;
    preview.querySelector(".chat-who").innerHTML = avatar ? avatarHTML(avatar) : "";
  }

  function update(messages, players, me) {
    if (open.hidden) {
      restoreReadMarker();
      open.hidden = dock.hidden = false;
      fit();
      syncShortcut();
    }
    if (!messages.length || messages.at(-1).id <= lastId) return syncAvatar(players);
    const myName = players[me].name;
    const follow = dialog.open && bottom();
    const rows = document.createDocumentFragment();
    const incoming = [];
    for (const message of messages) {
      if (message.id <= lastId) continue;
      const mine = message.name === myName;
      if (!mine && message.id > readId) incoming.push(message);
      rows.append(messageRow(message, mine));
      lastId = message.id;
    }
    log.querySelector("#chat-empty")?.remove();
    list.append(rows);
    while (list.childElementCount > 80) list.firstElementChild.remove();
    // A send response can include a message that arrived just before our reply.
    const last = incoming.at(-1) ?? messages.at(-1);
    previewName = last.name;
    syncAvatar(players);
    for (const target of [preview, shortcut, latest]) {
      const author = document.createElement("bdi");
      author.textContent = last.name === myName ? "Du" : last.name;
      const body = document.createElement("bdi");
      body.textContent = last.text;
      target.querySelector(".chat-summary").replaceChildren(author, " ", body);
    }
    preview.hidden = false;
    if (dialog.open && (follow || !incoming.length)) toLatest();
    if (incoming.length && lastId > readId) {
      showUnread(Math.min(80, unread + incoming.length));
      latest.hidden = false;
      if (!dialog.open) {
        bubbles.show(incoming);
        if (matchMedia("(prefers-reduced-motion: no-preference)").matches)
          (shortcut.isConnected ? shortcut : preview).animate(
            [{ backgroundColor: "#ffea91" }, { backgroundColor: "#f3edff" }],
            { duration: 1800, easing: "ease-in" },
          );
      }
    }
  }
  return { update, placeBubbles: bubbles.place };
}
