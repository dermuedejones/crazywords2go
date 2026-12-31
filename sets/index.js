import { readFileSync } from "node:fs";

// A leading star records the red underline on a printed card. It never
// becomes part of the task shown to a player.
const sets = new Map();
const seen = new Set();
for (const id of ["base", "mix", "fantasie", "weltraum", "kueche"]) {
  const file = id === "mix" ? "../prompts.txt" : `./${id}-de.txt`;
  const lines = readFileSync(new URL(file, import.meta.url), "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const all = [];
  const regular = [];
  for (const line of lines) {
    const text = line.replace(/^\*\s+/, "").trim();
    const key = text.normalize().toLowerCase();
    if (!text || seen.has(key))
      throw new Error(`Fehlende oder doppelte Aufgabe in ${file}: ${text}`);
    seen.add(key);
    all.push(text);
    if (text === line) regular.push(text);
  }
  // Each set must work alone, even at a full table with the filter on.
  if (regular.length < 6 * 8)
    throw new Error(`Zu wenige reguläre Aufgaben in ${file}.`);
  sets.set(id, { all, regular });
}

export const catalog = Array.from(sets, ([id, { all, regular }]) => ({
  id,
  count: all.length,
  red: all.length - regular.length,
}));

export function promptSettings({ sets: ids = ["base"], excludeRed = false }) {
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > sets.size ||
    !ids.every((id) => sets.has(id)) ||
    new Set(ids).size !== ids.length ||
    typeof excludeRed !== "boolean"
  )
    throw new Error("Wähle mindestens ein gültiges Aufgabenset.");
  return { sets: ids, excludeRed };
}

export function promptsFor({ sets: ids = ["base"], excludeRed }) {
  return ids.flatMap((id) => sets.get(id)[excludeRed ? "regular" : "all"]);
}
