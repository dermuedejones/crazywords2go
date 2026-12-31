// Leave type-ahead and keyboard navigation to focused widgets. Board buttons
// can keep focus after a click and still let the next letter start a message.
const controls = [
  "input", "textarea", "select", "[contenteditable]:not([contenteditable=false])",
  ...[
    "textbox", "searchbox", "combobox", "listbox", "option", "spinbutton",
    "slider", "menu", "menubar", "menuitem", "tree", "treeitem", "grid",
    "tablist", "tab", "radiogroup", "radio", "toolbar", "checkbox", "switch",
  ].map((role) => `[role="${role}"]`),
].join(", ");

export function chatKey(event) {
  const { key, target } = event;
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.keyCode === 229 ||
    event.metaKey ||
    ((event.ctrlKey || event.altKey) && !event.getModifierState?.("AltGraph")) ||
    target?.isContentEditable ||
    target?.closest?.(controls)
  )
    return "";

  // One printable character, including a supplementary Unicode symbol or
  // a letter with combining accents. Named keys and whitespace are excluded.
  return typeof key === "string" && /^[\p{L}\p{N}\p{S}\p{P}]\p{M}*$/u.test(key)
    ? key
    : "";
}
