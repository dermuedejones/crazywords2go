import test from "node:test";
import assert from "node:assert/strict";
import { chatKey } from "./public/chat-keys.js";

test("typing from the board keeps the first character in the keyboard layout", () => {
  const target = { closest: () => null };
  for (const key of ["a", "Ä", "ü", "ß", "e\u0301", "?", "7", "🐾", "❤️"])
    assert.equal(chatKey({ key, target, shiftKey: true }), key);
  assert.equal(chatKey({
    key: "@", altKey: true, ctrlKey: true,
    getModifierState: (name) => name === "AltGraph",
  }), "@");
});

test("shortcuts, composition, space and navigation stay with the browser", () => {
  for (const key of ["", " ", "\t", "\n", "\u200b", "Enter", "Escape", "Tab",
    "ArrowLeft", "F1", "Backspace", "Dead", "Process", "Unidentified"])
    assert.equal(chatKey({ key }), "");
  for (const flags of [
    { metaKey: true }, { ctrlKey: true }, { altKey: true },
    { ctrlKey: true, altKey: true }, { defaultPrevented: true },
    { isComposing: true }, { keyCode: 229 }, { repeat: true },
  ]) assert.equal(chatKey({ key: "x", ...flags }), "");
});

test("editing fields and nested controls keep their own typing", () => {
  assert.equal(chatKey({ key: "a", target: { isContentEditable: true } }), "");
  for (const control of ["input", "textarea", "select", '[role="textbox"]',
    '[role="combobox"]', '[role="listbox"]', '[role="menu"]']) {
    const target = { closest: (css) => css.split(", ").includes(control) };
    assert.equal(chatKey({ key: "a", target }), "");
  }
});
