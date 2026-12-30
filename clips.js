import { check } from "./game.js";

const prefix = "data:audio/wav;base64,";
const sampleRate = 16000;
const maxBytes = sampleRate * 2 * 5 + 44;

// Accept the recorder's fixed PCM format only. Never serve arbitrary uploads.
export function readClip(value) {
  if (value === undefined) return;
  const message = "Ungültige Aufnahme. Bitte nimm dein Wort erneut auf.";
  check(typeof value === "string" && value.startsWith(prefix), message);
  const bytes = Buffer.from(value.slice(prefix.length), "base64");
  check(
    bytes.length >= 46 &&
      bytes.length <= maxBytes &&
      bytes.length % 2 === 0 &&
      bytes.toString("latin1", 0, 4) === "RIFF" &&
      bytes.readUInt32LE(4) === bytes.length - 8 &&
      bytes.toString("latin1", 8, 16) === "WAVEfmt " &&
      bytes.readUInt32LE(16) === 16 &&
      bytes.readUInt16LE(20) === 1 &&
      bytes.readUInt16LE(22) === 1 &&
      bytes.readUInt32LE(24) === sampleRate &&
      bytes.readUInt32LE(28) === sampleRate * 2 &&
      bytes.readUInt16LE(32) === 2 &&
      bytes.readUInt16LE(34) === 16 &&
      bytes.toString("latin1", 36, 40) === "data" &&
      bytes.readUInt32LE(40) === bytes.length - 44,
    message,
  );
  return bytes;
}

function visible(room, index) {
  return (
    (room.phase === "reveal" && index === room.author) ||
    room.phase === "scores" ||
    room.phase === "end"
  );
}

export function clipFlags(room, state) {
  state.players.forEach((player, index) => {
    if (visible(room, index) && room.players[index].clip) player.hasClip = true;
  });
  return state;
}

// Called only after authenticating the requesting player in this room.
export function playback(room, { round, author }) {
  check(
    round === room.round &&
      Number.isInteger(author) &&
      visible(room, author) &&
      room.players[author]?.clip,
    "Aufnahme nicht verfügbar.",
  );
  return { clip: prefix + room.players[author].clip.toString("base64") };
}
