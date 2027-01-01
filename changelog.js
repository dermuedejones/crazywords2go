// CHANGELOG.md uses one version heading and a plain-text bullet list per release.
// Render it once on the server so every browser can read it without GitHub.
export function releases(markdown) {
  return markdown.split(/^## /m).slice(1).map((section) => {
    const [heading, ...lines] = section.trim().split(/\r?\n/);
    const match = /^v(\d+\.\d+\.\d+) · (\d{4}-\d{2}-\d{2}) · (.+)$/.exec(heading);
    if (!match) throw new Error(`Invalid release heading: ${heading}`);
    const [, version, date, title] = match;
    const notes = lines.filter(Boolean).map((line) => {
      if (!line.startsWith("- ")) throw new Error(`Invalid release note: ${line}`);
      return line.slice(2);
    });
    return { version, date, title, notes };
  });
}

function escapeText(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function releaseHistory(markdown, installed) {
  return releases(markdown).map(({ version, title, date, notes }) => {
    const current = version === installed;
    const day = date.split("-").reverse().join(".");
    return `<details${current ? ' class="installed" open' : ""}>
      <summary>
        <span class="release-version">v${version}</span>
        <span class="release-name">${escapeText(title)}</span>
        <time datetime="${date}">${day}</time>
      </summary>
      <ul>${notes.map((note) => `<li>${escapeText(note)}</li>`).join("")}</ul>
      <a href="https://github.com/dermuedejones/crazywords2go/releases/tag/v${version}"
         target="_blank" rel="noopener noreferrer">v${version} auf GitHub</a>
    </details>`;
  }).join("\n");
}
