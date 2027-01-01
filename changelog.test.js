import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { releases, releaseHistory } from "./changelog.js";

test("the history covers each release from the installed version back to the first game", () => {
  const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
  const entries = releases(readFileSync(new URL("./CHANGELOG.md", import.meta.url), "utf8"));
  assert.equal(entries[0].version, version);
  const versions = entries.map((entry) => entry.version);
  assert.deepEqual(versions.slice(-14), [
    "1.6.1", "1.6.0", "1.5.2", "1.5.1", "1.5.0", "1.4.0", "1.3.1",
    "1.3.0", "1.2.1", "1.2.0", "1.1.2", "1.1.1", "1.1.0", "1.0.0",
  ]);
  for (const [i, entry] of entries.entries()) {
    assert.ok(entry.notes.length && entry.notes.every((note) => note.trim()));
    assert.equal(new Date(entry.date).toISOString().slice(0, 10), entry.date);
    if (i > 0) {
      assert.ok(entries[i - 1].date >= entry.date);
      assert.ok(versions[i - 1].localeCompare(entry.version, "en", { numeric: true }) > 0);
    }
  }
});

test("only the installed entry opens and all plain text is escaped", () => {
  const markdown = [
    "# History", "", "## v1.1.0 · 2026-02-01 · <New> & improved", "- <img src=x>",
    "", "## v1.0.0 · 2026-01-01 · Start", "- First release",
  ].join("\r\n");
  const html = releaseHistory(markdown, "1.0.0");
  assert.equal(html.match(/<details[^>]* open>/g).length, 1);
  assert.match(html, /<details class="installed" open>\s*<summary>\s*<span class="release-version">v1\.0\.0</);
  assert.match(html, /&lt;New&gt; &amp; improved/);
  assert.match(html, /<li>&lt;img src=x&gt;<\/li>/);
  assert.match(html, /datetime="2026-02-01">01\.02\.2026</);
  for (const tag of ["v1.0.0", "v1.1.0"]) {
    assert.ok(html.includes(`href="https://github.com/dermuedejones/crazywords2go/releases/tag/${tag}"`));
  }
});

test("malformed changelog entries fail validation", () => {
  assert.throws(() => releases("## v1 · 2026-02-01 · Title"), /Invalid release heading/);
  assert.throws(() => releases("## v1.1.0 · 2026-02-01 · Title\nText"), /Invalid release note/);
});
