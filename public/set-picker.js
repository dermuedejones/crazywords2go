import catalog from "./set-catalog.js";

const themes = {
  base: {
    title: "Basisset",
    hint: "Die Karten vom Spieltisch",
    art: '<rect x="4" y="5" width="17" height="22" rx="3" transform="rotate(-13 12 16)" fill="white"/><rect x="10" y="5" width="17" height="23" rx="3" transform="rotate(10 19 16)" fill="#fff7d9"/><path d="m21 9-7 9 5-1-2 7 7-10-5 1Z" fill="#ffcc34"/>',
  },
  mix: {
    title: "Bunter Mix",
    hint: "Von Sofasport bis Zauberwald",
    art: '<g transform="rotate(15 16 16)"><rect x="5" y="5" width="22" height="22" rx="5" fill="#fff"/><path d="M10 10h.2M22 10h.2M16 16h.2M10 22h.2M22 22h.2" stroke-width="4"/></g>',
  },
  fantasie: {
    title: "Zauberwelt",
    hint: "Drachen, Flüche und Magie",
    art: '<path d="m4 25 13-13 3 3L7 28Z" fill="#fff"/><path d="m19 3 3 5 6 1-4 5 1 6-6-3-6 2 1-6-4-5 6-.5Z" fill="#ffda50"/><path d="M6 4v5M3.5 6.5h5M24 24v5m-2.5-2.5h5"/>',
  },
  weltraum: {
    title: "Weltraum",
    hint: "Aliens und ferne Galaxien",
    art: '<path d="m12 13-6 1-3 6 7 1m9-1-1 6-6 3-1-7" fill="#ff85bb"/><path d="M9 18Q14 5 28 4q-1 14-14 19Z" fill="white"/><circle cx="20" cy="12" r="3" fill="#80dfff"/><path d="M8 22q-5 1-5 7 6-1 7-5" fill="#ffda50"/>',
  },
  kueche: {
    title: "Küchenchaos",
    hint: "Leckereien und Küchenpannen",
    art: '<path d="M5 8Q18 3 27 17L6 28Z" fill="#ffe16b"/><path d="M4 10Q18 6 25 19q5 0 4-4Q19 1 4 5q-3 2 0 5Z" fill="#f3a451"/><g fill="#ff716c"><circle cx="11" cy="15" r="2.4"/><circle cx="17" cy="19" r="2.3"/></g>',
  },
};

export function badge(id) {
  return `<span aria-hidden="true" class="set-badge ${id}"><svg viewBox="0 0 32 32">${themes[id].art}</svg></span>`;
}

export function setTitles(sets) {
  return sets.map((id) => themes[id].title).join(" + ");
}

function totals({ sets, excludeRed }) {
  const active = catalog.filter((set) => sets.includes(set.id));
  const red = active.reduce((sum, set) => sum + set.red, 0);
  const count = active.reduce((sum, set) => sum + set.count, 0);
  return { red, count: excludeRed ? count - red : count };
}

export function setSummary(selection, editable = true) {
  const { sets, excludeRed } = selection;
  const { count, red } = totals(selection);
  const tag = editable ? "button" : "div";
  const attrs = editable
    ? 'type="button" data-action="sets" aria-haspopup="dialog" aria-controls="set-picker"'
    : "";
  return `<${tag} class="set-summary" ${attrs}>
    ${badge(sets[0])}
    <span><small>Aufgabensets · ${count} Karten${excludeRed && red ? " · ohne&nbsp;Rot" : ""}</small>
    ${setTitles(sets)}</span>
    ${editable ? '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>' : ""}
  </${tag}>`;
}

const dialog = document.querySelector("#set-picker");
const form = dialog.querySelector("form");
const submit = form.querySelector(".primary");
const all = form.querySelector("#all-sets");
const filter = form.querySelector("#red-option");
const exclude = filter.querySelector("input");
form.querySelector(".set-list").innerHTML = catalog
  .map(({ id, count }) => `<label class="set-option">
    ${badge(id)}
    <span>${themes[id].title}<small>${themes[id].hint}</small></span>
    <small>${count} Karten</small>
    <input type="checkbox" name="sets" value="${id}" aria-label="${themes[id].title}">
  </label>`)
  .join("");
const boxes = [...form.querySelectorAll('[name="sets"]')];

function selection() {
  const sets = boxes.filter((box) => box.checked).map((box) => box.value);
  return { sets, excludeRed: exclude.checked };
}

function update() {
  const choice = selection();
  const { count, red } = totals(choice);
  all.textContent = choice.sets.length === boxes.length ? "Nur Basisset" : "Alle wählen";
  filter.hidden = !red;
  filter.querySelector("small").textContent = `${red} Aufgaben eher für Erwachsene`;
  submit.disabled = !count;
  submit.textContent = count
    ? `${count} Karten übernehmen`
    : "Wähle mindestens ein Set";
}

all.onclick = () => {
  const every = boxes.every((box) => box.checked);
  for (const box of boxes) box.checked = !every || box.value === "base";
  update();
};
form.onchange = update;
form.querySelector(".set-close").onclick = () => dialog.close();

export function pickSets(current, save) {
  for (const box of boxes) box.checked = current.sets.includes(box.value);
  exclude.checked = current.excludeRed;
  update();
  form.onsubmit = (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    const choice = selection();
    if (filter.hidden) choice.excludeRed = false;
    dialog.close();
    save(choice);
  };
  dialog.showModal();
  dialog.scrollTop = 0;
}
