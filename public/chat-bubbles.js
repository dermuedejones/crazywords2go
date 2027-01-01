// The board is rebuilt when game state changes. Keep each bubble and its
// expiry outside that render cycle, then attach it to the new seat layout.
export function setupBubbles(openHistory) {
  const active = new Map();
  let scene;
  const observer = new ResizeObserver(place);

  function remove(name) {
    const item = active.get(name);
    if (!item) return;
    clearTimeout(item.timer);
    item.button.remove();
    active.delete(name);
  }

  function clear() {
    for (const name of active.keys()) remove(name);
  }

  function show(messages) {
    for (const { id, name, text } of messages.slice(-3)) {
      remove(name);
      if (active.size === 3) remove(active.keys().next().value);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "seat-message";
      button.setAttribute("aria-label", name + " · " + text + " · Chat öffnen");
      const content = document.createElement("span");
      content.dir = "auto";
      content.textContent = text;
      button.append(content);
      button.onclick = (event) => {
        event.stopPropagation();
        openHistory(id);
      };
      active.set(name, { button, timer: setTimeout(() => remove(name), 8500) });
    }
    place();
  }

  function place() {
    const table = document.querySelector(".table-scene");
    if (scene !== table) {
      observer.disconnect();
      scene = table;
      if (scene) observer.observe(scene);
    }
    if (!scene || !active.size) return;
    const frame = scene.getBoundingClientRect();
    const seats = new Map();
    for (const seat of scene.querySelectorAll(".seat"))
      seats.set(seat.title, seat.getBoundingClientRect());
    const stack = scene.querySelector(".table-stack").getBoundingClientRect();
    const blocked = [...seats.values(), stack];
    const jump = scene.querySelector(".jump-game");
    if (jump?.offsetWidth) blocked.push(jump.getBoundingClientRect());
    // Place the newest first. In a crowded corner, shorten the preview and
    // finally fall back to a small speech icon. The dock still shows the text.
    for (const [name, { button }] of [...active].reverse()) {
      const seat = seats.get(name);
      if (!seat) {
        button.remove();
        continue;
      }
      if (button.parentNode !== scene) scene.append(button);
      // Use layout bounds, since the pop animation changes the visual bounds.
      blocked.push(position(button, frame, seat, blocked));
    }
  }
  return { show, place, clear };
}

function position(el, frame, seat, blocked) {
  const x = seat.left + seat.width / 2;
  function move(left, top) {
    el.style.left = left - frame.left + "px";
    el.style.top = top - frame.top + "px";
    el.dataset.side = top < seat.top ? "above" : "below";
    el.style.setProperty("--tail", x - left + "px");
    return { left, top, right: left + el.offsetWidth, bottom: top + el.offsetHeight };
  }
  for (const size of ["normal", "compact"]) {
    el.dataset.size = size;
    const width = el.offsetWidth, height = el.offsetHeight;
    const centered = x - width / 2;
    const sides = [seat.top - height - 12, seat.bottom + 12];
    for (const top of sides) {
      // On phones there is a small gap between the connection label and table.
      const gap = frame.width < 400 ? 14 : 0;
      if (top < frame.top - gap || top + height > frame.bottom) continue;
      for (const start of [centered, x - 18, x + 18 - width]) {
        const left = Math.max(frame.left + 3, Math.min(start, frame.right - width - 3));
        if (blocked.some((r) =>
          left < r.right + 4 && left + width + 4 > r.left &&
          top < r.bottom + 5 && top + height + 5 > r.top)) continue;
        return move(left, top);
      }
    }
  }
  el.dataset.size = "icon";
  const icon = move(Math.max(frame.left + 2, seat.left - 10), seat.top - 8);
  el.style.setProperty("--tail", "13px");
  return icon;
}
