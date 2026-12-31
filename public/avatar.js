const animals = [
  "Fuchs",
  "Hase",
  "Bär",
  "Katze",
  "Frosch",
  "Hund",
  "Pinguin",
  "Panda",
];
const colors = [
  "Honig",
  "Rosa",
  "Himmelblau",
  "Flieder",
  "Minze",
  "Pfirsich",
  "Türkis",
  "Limette",
];
const accessories = ["Ohne", "Krone", "Brille", "Schleife"];
const fur = [
  "#ff8b3e",
  "#fbf1e8",
  "#ab7151",
  "#a887ee",
  "#85cf68",
  "#f5b053",
  "#374368",
  "#fffaf0",
];
const ears = [
  '<path d="M12 35L8 9Q22 10 29 22L37 22Q43 10 56 9L52 36"/><path d="M14 16l2 13 7-6M50 16l-2 13-7-6" fill="#f3bd99" stroke="none"/>',
  '<ellipse cx="22" cy="21" rx="8" ry="19" transform="rotate(-12 22 21)"/><ellipse cx="42" cy="21" rx="8" ry="19" transform="rotate(12 42 21)"/><path d="M20 10l3 15m21-15-3 15" stroke="#f59fa9" stroke-width="5"/>',
  '<circle cx="15" cy="20" r="10"/><circle cx="49" cy="20" r="10"/><path d="M13 21l3-1m32 0 3 1" stroke="#754937" stroke-width="8"/>',
  '<path d="M10 36L12 8L28 21H36L52 8L54 36Z"/>',
  '<circle cx="19" cy="23" r="11"/><circle cx="45" cy="23" r="11"/>',
  '<path d="M22 18Q8 10 5 38Q7 49 17 42M42 18Q56 10 59 38Q57 49 47 42" fill="#a6643f"/>',
  "",
  '<circle cx="15" cy="18" r="10" fill="#34405c"/><circle cx="49" cy="18" r="10" fill="#34405c"/>',
];
const snout = [
  '<path d="M9 34Q22 32 32 45Q42 32 55 34Q54 54 32 56Q10 54 9 34" fill="#fff3dc" stroke="none"/>',
  "",
  '<ellipse cx="32" cy="43" rx="13" ry="10" fill="#ffdaab" stroke="none"/>',
  '<path d="M7 39l11 1M9 45l10-2m26-3 11-2m-11 5 10 2M29 22l1 5m5-5v4" fill="none"/>',
  '<path d="M19 39Q32 51 45 39" fill="none"/>',
  '<ellipse cx="22" cy="33" rx="9" ry="11" fill="#aa663e" stroke="none"/><ellipse cx="32" cy="43" rx="12" ry="9" fill="#fff5df" stroke="none"/>',
  '<path d="M32 30Q17 16 13 37T32 54Q55 56 51 37T32 30" fill="#fffaf0" stroke="none"/>',
  '<g fill="#31374a" stroke="none"><ellipse cx="22" cy="34" rx="8" ry="10"/><ellipse cx="42" cy="34" rx="8" ry="10"/></g>',
];

function portrait({ animal: i, accessory }) {
  const y = i === 4 ? 25 : 34;
  const detail = [
    "",
    '<path d="M22 20L19 7L27 12L32 3L37 12L45 7L42 20Z" fill="#ffda50"/><path d="M32 14V15" stroke="#c45345" stroke-width="4"/>',
    `<g transform="translate(0 ${y})" fill="#312849"><path d="M8 -4H29Q29 9 20 9Q11 9 11 -3M56 -4H35Q35 9 44 9Q53 9 53 -3M29 -2H35"/><path d="M16 3L19 0M40 3L43 0" stroke="#fff"/></g>`,
    '<g transform="rotate(15 44 16)" fill="#ff72a7"><path d="M44 16Q30 2 32 16Q30 30 44 16Q58 30 56 16Q58 2 44 16Z"/><circle cx="44" cy="16" r="3.7" fill="#ffd7e8"/></g>',
  ][accessory];
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
    <g fill="${fur[i]}" stroke="#281e39" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      ${ears[i]}
      <path d="M9 36Q10 16 32 16Q54 16 55 36Q56 55 32 56Q8 55 9 36Z"/>
      ${snout[i]}
      <path d="M16 41h3m26 0h3" stroke="#f29399" stroke-width="3.5"/>
      <g fill="${i === 7 ? "white" : "#281e39"}" stroke="none">
        <ellipse cx="22" cy="${y}" rx="2.5" ry="3.5"/><ellipse cx="42" cy="${y}" rx="2.5" ry="3.5"/>
      </g>
      ${i === 4 ? "" : i === 6 ? '<path d="M26 40L32 46L38 40L32 37Z" fill="#ffc245"/>' : '<path d="M29 39h6l-3 3Z" fill="#281e39"/><path d="M32 42q-3 6-7 2m7-2q3 6 7 2" fill="none"/>'}
      ${detail}
    </g>
  </svg>`;
}

function settings(value) {
  const index = (n, labels) => (Number.isInteger(n) && labels[n] ? n : 0);
  return {
    animal: index(value?.animal, animals),
    color: index(value?.color, colors),
    accessory: index(value?.accessory, accessories),
  };
}

// Only small animal preferences persist. Photos are kept in memory for this room.
const key = "cw-avatar";
let preferred;
try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (stored) preferred = settings(stored);
} catch {}
export function preferredAvatar() {
  return preferred;
}

const photos = new Map();
const validPhoto = (value) =>
  typeof value === "string" &&
  value.length < 87500 &&
  /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value);
const validId = (id) => typeof id === "string" && /^[\da-f-]{36}$/i.test(id);

export function avatarHTML(avatar) {
  const style = settings(avatar);
  const id = avatar?.photoId;
  const photo = avatar?.photo ?? photos.get(id)?.image;
  const inner = validPhoto(photo)
    ? `<img alt="" src="${photo}">`
    : portrait(style);
  return `<span aria-hidden="true" class="avatar av-tone-${style.color}"${validId(id) ? ` data-photo-id="${id}"` : ""}>${inner}</span>`;
}

let request, save, dialog, draft;
function fetchPhoto(photoId) {
  if (!photos.has(photoId)) {
    const entry = {};
    entry.loading = request({ type: "photo", photoId })
      .then(({ photo }) => {
        if (!validPhoto(photo)) throw new Error();
        entry.image = photo;
        return photo;
      })
      .catch(() => {
        if (photos.get(photoId) === entry) photos.delete(photoId);
      });
    photos.set(photoId, entry);
  }
  return photos.get(photoId).loading;
}

export function refreshAvatars(players) {
  const ids = new Set(players.map((p) => p.avatar?.photoId).filter(validId));
  for (const id of photos.keys()) if (!ids.has(id)) photos.delete(id);
  for (const id of ids) {
    if (photos.has(id)) continue;
    fetchPhoto(id).then((photo) => {
      if (!photo || !photos.has(id)) return;
      for (const token of document.querySelectorAll(
        `.avatar[data-photo-id="${id}"]`,
      )) {
        const image = new Image();
        image.alt = "";
        image.src = photo;
        token.replaceChildren(image);
      }
    });
  }
}

async function crop(file) {
  if (file.size > 10 * 1024 * 1024)
    throw new Error("Bitte wähle ein Bild bis 10 MB.");
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type))
    throw new Error("Bitte wähle ein JPEG-, PNG-, WebP- oder AVIF-Bild.");
  const src = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 160;
    const ctx = canvas.getContext("2d", { alpha: false });
    const w = image.naturalWidth,
      h = image.naturalHeight,
      size = Math.min(w, h);
    ctx.fillStyle = "#fffcf6";
    ctx.fillRect(0, 0, 160, 160);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      image,
      (w - size) / 2,
      (h - size) / 2,
      size,
      size,
      0,
      0,
      160,
      160,
    );
    const photo = canvas.toDataURL("image/jpeg", 0.84);
    if (!validPhoto(photo)) throw new Error();
    return photo;
  } catch {
    throw new Error(
      "Das Bild konnte nicht geladen werden. Bitte wähle ein anderes.",
    );
  } finally {
    URL.revokeObjectURL(src);
  }
}

const field = (name) => dialog.querySelector("#av-" + name);
function setLoading(loading) {
  for (const id of ["upload", "remove", "save"]) field(id).disabled = loading;
}

function choices(type, title, labels) {
  return `<fieldset class="av-${type}"><legend>${title}</legend><div>
    ${labels.map((label, i) => `<button data-av="${type}" data-index="${i}" aria-label="${label}"></button>`).join("")}
  </div></fieldset>`;
}
function updateEditor() {
  field("view").innerHTML = avatarHTML(draft);
  field("options").hidden = !!draft.photo;
  field("remove").hidden = !draft.photo;
  field("upload").textContent = draft.photo ? "Foto ändern" : "Foto wählen";
  field("summary").textContent = draft.photo
    ? "Dein Profilfoto"
    : animals[draft.animal] + " · " + colors[draft.color];
  for (const b of dialog.querySelectorAll("[data-av]")) {
    const { av, index } = b.dataset;
    const i = Number(index);
    const selected = draft[av] === i;
    b.setAttribute("aria-pressed", selected);
    if (av === "color") {
      b.innerHTML = `<span class="av-tone-${i}">${selected ? "✓" : ""}</span>`;
    } else {
      const look = { ...settings(draft), [av]: i };
      if (av === "animal") look.accessory = 0;
      b.innerHTML =
        avatarHTML(look) + (av === "accessory" ? accessories[i] : "");
    }
  }
}

export function setupAvatars(callbacks) {
  ({ request, save } = callbacks);
  dialog = document.createElement("dialog");
  dialog.id = "avatar-editor";
  dialog.setAttribute("aria-labelledby", "av-heading");
  dialog.innerHTML = `
    <div class="av-heading"><h2 id="av-heading">Dein Avatar</h2>
      <button id="av-close" aria-label="Abbrechen">×</button></div>
    <div class="av-preview"><div id="av-view"></div><div>
      <div id="av-summary" aria-live="polite"></div>
      <button id="av-upload">Foto wählen</button>
      <input hidden id="av-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif">
      <button id="av-remove" class="link">Foto entfernen</button>
    </div></div>
    <div id="av-options">
      ${choices("animal", "Tier", animals)}
      ${choices("color", "Hintergrund", colors)}
      ${choices("accessory", "Extra", accessories)}
    </div>
    <small>Alle im Raum sehen deinen Avatar oder einen quadratischen Fotoausschnitt.</small>
    <div role="alert" id="av-error"></div>
    <button id="av-save" class="primary">Speichern</button>`;
  document.body.append(dialog);
  dialog.addEventListener("cancel", (event) => {
    if (dialog.inert) event.preventDefault();
  });

  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    draft = undefined;
    field("view").replaceChildren();
    field("file").value = "";
  });
  field("close").onclick = () => dialog.close();
  field("upload").onclick = () => field("file").click();
  field("remove").onclick = () => {
    delete draft.photo;
    field("error").textContent = "";
    updateEditor();
    field("upload").focus();
  };
  field("file").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const current = draft;
    setLoading(true);
    field("error").textContent = "";
    try {
      current.photo = await crop(file);
      if (current === draft) updateEditor();
    } catch (error) {
      if (current === draft) field("error").textContent = error.message;
    } finally {
      if (current === draft) setLoading(false);
    }
  };
  field("options").onclick = (e) => {
    const b = e.target.closest("[data-av]");
    if (!b) return;
    draft[b.dataset.av] = Number(b.dataset.index);
    field("error").textContent = "";
    updateEditor();
  };
  field("save").onclick = async () => {
    const avatar = { ...draft };
    field("error").textContent = "";
    dialog.inert = true;
    field("save").disabled = true;
    try {
      if (!(await save(avatar))) throw new Error();
      preferred = settings(avatar);
      try {
        localStorage.setItem(key, JSON.stringify(preferred));
      } catch {}
      dialog.close();
    } catch {
      field("error").textContent =
        "Speichern fehlgeschlagen. Versuche es bitte erneut.";
    } finally {
      dialog.inert = false;
      field("save").disabled = false;
    }
  };
}

export async function openAvatar(avatar = preferred) {
  if (dialog.open) return;
  const current = settings(avatar);
  draft = current;
  if (validPhoto(avatar?.photo)) draft.photo = avatar.photo;
  field("error").textContent = "";
  setLoading(false);
  updateEditor();
  dialog.showModal();
  if (validId(avatar?.photoId)) {
    setLoading(true);
    const photo = await fetchPhoto(avatar.photoId);
    if (current !== draft) return;
    if (photo) draft.photo = photo;
    else
      field("error").textContent =
        "Foto konnte nicht geladen werden. Speichern ersetzt es.";
    updateEditor();
    setLoading(false);
  }
}
