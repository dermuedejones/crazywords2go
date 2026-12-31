import test from "node:test";
import assert from "node:assert/strict";
import {
  clearProfile,
  loadProfile,
  profileKey,
  roomToken,
  saveProfile,
} from "./public/profile.js";

function storage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}
const browser = () => ({ localStorage: storage(), sessionStorage: storage() });
const avatar = { animal: 2, color: 3, accessory: 1 };

test("only the chosen profile survives a fresh session", () => {
  const first = browser();
  const photo = "data:image/jpeg;base64,/9j/2Q==";
  const saved = { name: "Jana", avatar: { ...avatar, photo } };
  roomToken("ABCDE", "room-secret", first);
  assert.ok(
    saveProfile(
      {
        ...saved,
        avatar: { ...saved.avatar, photoId: "temporary" },
        code: "ABCDE",
        token: "room-secret",
        score: 11,
      },
      first,
    ),
  );
  const next = { ...browser(), localStorage: first.localStorage };
  assert.deepEqual(loadProfile(next), saved);
  assert.deepEqual(JSON.parse(first.localStorage.getItem(profileKey)), saved);
  assert.equal(roomToken("ABCDE", undefined, next), "");
  assert.equal(roomToken("ABCDE", undefined, first), "room-secret");
  assert.ok(saveProfile({ ...saved, avatar }, next));
  assert.deepEqual(loadProfile(next), { name: "Jana", avatar });
  roomToken("ABCDE", null, first);
  assert.equal(roomToken("ABCDE", undefined, first), "");
  assert.equal(loadProfile(first).name, "Jana");
});

test("old tab name and avatar migrate once and can be forgotten", () => {
  const b = browser();
  b.sessionStorage.setItem("nick", "  René  ");
  b.localStorage.setItem("cw-avatar", JSON.stringify(avatar));
  b.localStorage.setItem("crazywords.table", "on");
  roomToken("ABCDE", "keep", b);
  assert.deepEqual(loadProfile(b), { name: "René", avatar });
  assert.equal(b.sessionStorage.getItem("nick"), null);
  assert.equal(b.localStorage.getItem("cw-avatar"), null);
  assert.ok(clearProfile(b));
  assert.deepEqual(loadProfile(b), { name: "", avatar: undefined });
  assert.equal(b.localStorage.getItem(profileKey), null);
  assert.equal(b.localStorage.getItem("crazywords.table"), "on");
  assert.equal(roomToken("ABCDE", undefined, b), "keep");
});

test("ignore malformed stored fields and tolerate blocked browser storage", () => {
  const b = browser();
  b.localStorage.setItem(profileKey, "{");
  assert.equal(loadProfile(b).name, "");
  b.localStorage.setItem(
    profileKey,
    JSON.stringify({
      name: 7,
      avatar: {
        ...avatar,
        animal: 8,
        photo: "https://example.org/",
        photoId: "old",
      },
    }),
  );
  assert.deepEqual(loadProfile(b), {
    name: "",
    avatar: { ...avatar, animal: 0 },
  });
  const denied = new Proxy(
    {},
    {
      get() {
        throw new Error("storage disabled");
      },
    },
  );
  assert.equal(loadProfile(denied).name, "");
  assert.equal(roomToken("ABCDE", undefined, denied), "");
  assert.equal(saveProfile({ name: "Jana", avatar }, denied), false);
  assert.equal(clearProfile(denied), false);
});
