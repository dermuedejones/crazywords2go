import test from "node:test";
import assert from "node:assert/strict";
import { chatStream, followChat, insertReaction } from "./public/chat-stream.js";

function post(id, name = "Lina") {
  return { id, name, text: "Beitrag " + id, at: id * 100 };
}

test("a poll and a reply can overlap without losing a post or counting our own", () => {
  const stream = chatStream();
  const first = stream.append([post(3), post(4), post(5, "Max")], "Jo");
  assert.deepEqual(first.map((m) => m.id), [3, 4, 5]);
  const reply = stream.append([post(5, "Max"), post(6, "Jo"), post(7)], "Jo");
  assert.deepEqual(reply.map((m) => m.mine), [true, false]);
  assert.deepEqual(stream.append([post(4), post(5, "Max")], "Jo"), []);
  assert.deepEqual(stream.unread().map((m) => m.id), [3, 4, 5, 7]);
  assert.equal(stream.markRead(), 7);
  assert.deepEqual(stream.unread(), []);
  assert.equal(stream.markRead(), undefined);
});

test("reloading a room retains the first unseen post and ignores read history", () => {
  const stream = chatStream(20);
  stream.append([post(19), post(20), post(21, "Jo"), post(22), post(23)], "Jo");
  assert.deepEqual(stream.unread().map((m) => m.id), [22, 23]);
  stream.markRead();
  stream.append([post(24), post(25, "Jo")], "Jo");
  assert.deepEqual(stream.unread().map((m) => m.id), [24]);
  assert.equal(stream.markRead(), 25);
});

test("the unread count excludes posts that have rolled out of the room", () => {
  const stream = chatStream();
  for (let group = 0; group < 3; group++) {
    stream.append(Array.from({ length: 40 }, (_, i) => post(group * 40 + i + 1)), "Jo");
  }
  assert.equal(stream.unread().length, 80);
  assert.equal(stream.unread()[0].id, 41);
  stream.append([post(121, "Jo")], "Jo");
  assert.equal(stream.unread().length, 79);
  assert.equal(stream.unread()[0].id, 42);
});

test("rotation keeps live chat pinned but a reader scrolling up stays in place", (t) => {
  let resize, scroll, live;
  const previous = globalThis.ResizeObserver;
  t.after(() => {
    if (previous) globalThis.ResizeObserver = previous;
    else delete globalThis.ResizeObserver;
  });
  globalThis.ResizeObserver = class {
    constructor(callback) { resize = callback; }
    observe() {}
  };
  const view = {
    clientWidth: 390, clientHeight: 600, scrollHeight: 900,
    get scrollTop() { return this.top ?? 0; },
    set scrollTop(n) { this.top = Math.min(n, this.scrollHeight - this.clientHeight); },
    addEventListener(type, fn) { if (type === "scroll") scroll = fn; },
  };
  const list = {
    childElementCount: 20,
    append(rows) { this.childElementCount += rows.childElementCount; view.scrollHeight += 90; },
  };
  const chat = followChat(view, list, (following) => { live = following; });
  chat.end();
  assert.equal(view.scrollTop, 300);
  view.clientWidth = 320;
  view.clientHeight = 400;
  view.scrollHeight = 1050;
  scroll(); // Chromium may scroll before the resize callback.
  resize();
  assert.equal(live, true);
  assert.equal(view.scrollTop, 650);
  view.scrollTop = 90;
  scroll();
  chat.append({ childElementCount: 2 });
  assert.equal(live, false);
  assert.equal(view.scrollTop, 90);
  chat.end();
  assert.equal(live, true);
  assert.equal(view.scrollTop, 740);
});

test("reactions respect a selected range and never split an emoji at the length limit", () => {
  const input = {
    value: "A".repeat(299), maxLength: 300, selectionStart: 2, selectionEnd: 2,
    setRangeText(...args) { this.edit = args; },
  };
  assert.equal(insertReaction(input, "👍"), false);
  assert.equal(input.edit, undefined);
  input.selectionEnd = 3;
  assert.equal(insertReaction(input, "👍"), true);
  assert.deepEqual(input.edit, ["👍", 2, 3, "end"]);
});
