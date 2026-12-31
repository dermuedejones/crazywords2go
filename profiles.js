import { randomUUID } from "node:crypto";

const prefix = "data:image/jpeg;base64,";
const limit = 64 * 1024;
const invalid = () => {
  throw new Error("Ungültiges Profilbild. Bitte wähle ein anderes Bild.");
};

// Only forward small, square canvas JPEGs. Check their structure without
// decoding pixels on the server. Drop embedded metadata and thumbnails.
function readPhoto(value) {
  if (
    typeof value !== "string" ||
    !value.startsWith(prefix) ||
    value.length > prefix.length + Math.ceil(limit / 3) * 4
  )
    invalid();
  const data = value.slice(prefix.length);
  const b = Buffer.from(data, "base64");
  if (
    b.length > limit ||
    b.toString("base64") !== data ||
    b[0] !== 0xff ||
    b[1] !== 0xd8
  )
    invalid();

  const parts = [b.subarray(0, 2)];
  let frame = false,
    quant = false,
    huffman = false,
    scan = false;
  for (let pos = 2; pos < b.length; ) {
    const start = pos;
    if (b[pos++] !== 0xff) invalid();
    const marker = b[pos++];
    if (marker === 0xd9) {
      if (!scan || pos !== b.length) invalid();
      parts.push(b.subarray(start));
      return Buffer.concat(parts);
    }
    if (pos + 2 > b.length) invalid();
    const length = b.readUInt16BE(pos);
    const end = pos + length;
    if (length < 2 || end > b.length) invalid();
    if (marker === 0xc0 || marker === 0xc2) {
      if (
        frame ||
        length !== 17 ||
        b[pos + 2] !== 8 ||
        b.readUInt16BE(pos + 3) !== 160 ||
        b.readUInt16BE(pos + 5) !== 160 ||
        b[pos + 7] !== 3
      )
        invalid();
      frame = true;
    } else if (marker === 0xdb && length >= 67) quant = true;
    else if (marker === 0xc4 && length >= 20) huffman = true;
    else if (marker === 0xda) {
      if (
        !frame ||
        !quant ||
        !huffman ||
        length !== 6 + 2 * b[pos + 2] ||
        b[pos + 2] < 1 ||
        b[pos + 2] > 3
      )
        invalid();
      scan = true;
      // FF00 is an escaped byte and FFD0 through FFD7 are restart markers.
      pos = b.indexOf(0xff, end);
      while (
        pos !== -1 &&
        (b[pos + 1] === 0 || (b[pos + 1] >= 0xd0 && b[pos + 1] <= 0xd7))
      )
        pos = b.indexOf(0xff, pos + 2);
      if (pos <= end) invalid();
      parts.push(b.subarray(start, pos));
      continue;
    } else if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
      // Keep the plain JFIF header produced by browsers.
      if (
        marker === 0xe0 &&
        length === 16 &&
        b.toString("latin1", pos + 2, pos + 7) === "JFIF\0"
      )
        parts.push(b.subarray(start, end));
      pos = end;
      continue;
    } else if (marker !== 0xdd || length !== 4) invalid();
    parts.push(b.subarray(start, end));
    pos = end;
  }
  invalid();
}

export function defaultAvatar(players) {
  // A free choice always exists when joining a room with fewer than 8 people.
  const free = (key) => {
    let id = 0;
    while (players.some((p) => p.avatar[key] === id)) id++;
    return id;
  };
  return { animal: free("animal"), color: free("color"), accessory: 0 };
}

export function readProfile(value) {
  const { animal, color, accessory, photo } = value ?? {};
  const valid = (id, count) => Number.isInteger(id) && id >= 0 && id < count;
  if (
    !valid(animal, 8) ||
    !valid(color, 8) ||
    !valid(accessory, 4) ||
    Object.keys(value).some(
      (key) => !["animal", "color", "accessory", "photo"].includes(key),
    )
  )
    throw new Error("Bitte wähle einen gültigen Avatar.");

  const avatar = { animal, color, accessory };
  if (photo === undefined) return { avatar, photo: undefined };
  avatar.photoId = randomUUID();
  return { avatar, photo: readPhoto(photo) };
}

// Called only after authenticating the requesting player in this room.
export function photoForRoom(room, photoId) {
  const owner = room.players.find(
    (p) => p.photo && p.avatar.photoId === photoId,
  );
  if (!owner) throw new Error("Profilbild nicht verfügbar.");
  return { photo: prefix + owner.photo.toString("base64") };
}
