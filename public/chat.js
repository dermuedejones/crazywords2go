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
  open.setAttribute("aria-haspopup", "dialog");
  open.setAttribute("aria-controls", "chat");
  open.title = "Raumchat öffnen";
  open.innerHTML = `${bubble}<b aria-hidden="true"></b>
    <span aria-live="polite" aria-atomic="true">Raumchat öffnen</span>`;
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
      <button id="chat-latest" hidden>Neue Nachrichten ↓</button>
    </div>
    <form>
      <input id="chat-input" aria-label="Nachricht an den Raum" placeholder="Nachricht schreiben …"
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
  const error = dialog.querySelector('[role="alert"]');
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
    const label = count === 1 ? "eine neue Nachricht" : `${count} neue Nachrichten`;
    open.querySelector("span").textContent = count
      ? "Raumchat öffnen, " + label : "Raumchat öffnen";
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
    if (!dialog.open || !viewport) return;
    const follow = bottom();
    dialog.style.setProperty("--chat-height", viewport.height + "px");
    dialog.style.setProperty("--chat-top", viewport.offsetTop + "px");
    if (follow) toLatest();
  }
  viewport?.addEventListener("resize", fit);
  viewport?.addEventListener("scroll", fit);
  open.onclick = () => {
    showStatus();
    dialog.showModal();
    fit();
    toLatest();
    if (matchMedia("(pointer: fine)").matches) input.focus();
  };
  dialog.querySelector("#chat-close").onclick = () => dialog.close();

  function updateSubmit() {
    submit.disabled = sending || !input.value.trim();
  }
  input.oninput = () => {
    error.textContent = "";
    updateSubmit();
  };
  dialog.querySelector("form").onsubmit = async (event) => {
    event.preventDefault();
    const draft = input.value;
    if (sending || !draft.trim()) return;
    sending = true;
    updateSubmit();
    error.textContent = "";
    input.focus({ preventScroll: true });
    try {
      const problem = await send(draft.trim());
      if (problem) error.textContent = problem;
      else if (input.value === draft) input.value = "";
    } catch {
      error.textContent = "Senden fehlgeschlagen. Bitte versuche es erneut.";
    } finally {
      sending = false;
      updateSubmit();
    }
  };

  return function updateChat(messages, myName) {
    if (open.hidden) {
      restoreReadMarker();
      open.hidden = false;
    }
    if (!messages.length || messages.at(-1).id <= lastId) return;
    const follow = dialog.open && bottom();
    const rows = document.createDocumentFragment();
    let incoming = 0;
    for (const message of messages) {
      if (message.id <= lastId) continue;
      const mine = message.name === myName;
      if (!mine && message.id > readId) incoming++;
      rows.append(messageRow(message, mine));
      lastId = message.id;
    }
    log.querySelector("#chat-empty")?.remove();
    list.append(rows);
    while (list.childElementCount > 80) list.firstElementChild.remove();
    if (dialog.open && (follow || !incoming)) toLatest();
    if (incoming && lastId > readId) {
      showUnread(Math.min(80, unread + incoming));
      latest.hidden = false;
    }
  };
}
