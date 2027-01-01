const limit = 80;

// Both chat views keep the same window as the room. Incoming batches may
// overlap a send response. Only count other people's messages as unread.
export function chatStream(readId = 0) {
  let messages = [];
  let lastId = 0;
  return {
    append(batch, myName) {
      const added = [];
      for (const message of batch) {
        if (message.id <= lastId) continue;
        lastId = message.id;
        added.push({ ...message, mine: message.name === myName });
      }
      if (added.length) messages = messages.concat(added).slice(-limit);
      return added;
    },
    unread() {
      return messages.filter((m) => !m.mine && m.id > readId);
    },
    markRead() {
      if (lastId <= readId) return;
      readId = lastId;
      return readId;
    },
  };
}

// The stream follows new posts until the reader scrolls up. Compensate for
// evicted rows explicitly, including on browsers without scroll anchoring.
export function followChat(view, list, onPosition) {
  let following = true, width, height;
  function refresh() {
    width = view.clientWidth;
    height = view.clientHeight;
    following = view.scrollHeight - height - view.scrollTop < 5;
    onPosition(following);
  }
  function end() {
    view.scrollTop = view.scrollHeight;
    refresh();
  }
  view.addEventListener("scroll", () => {
    // Rotation can dispatch a scroll before ResizeObserver sees the reflow.
    if (following && (width !== view.clientWidth || height !== view.clientHeight)) return;
    refresh();
  });
  new ResizeObserver(() => {
    if (view.clientHeight) following ? end() : refresh();
  }).observe(view);
  return {
    end, refresh,
    append(rows) {
      const removed = list.childElementCount + rows.childElementCount - limit;
      const anchor = !following && removed > 0 && list.children[removed];
      const top = anchor && anchor.getBoundingClientRect().top;
      list.append(rows);
      while (list.childElementCount > limit) list.firstElementChild.remove();
      if (!view.clientHeight) return;
      if (following) end();
      else {
        if (anchor) view.scrollTop += anchor.getBoundingClientRect().top - top;
        refresh();
      }
    },
  };
}

export function insertReaction(input, emoji) {
  const { value, selectionStart: start, selectionEnd: end, maxLength } = input;
  if (value.length - (end - start) + emoji.length > maxLength) return false;
  input.setRangeText(emoji, start, end, "end");
  return true;
}
