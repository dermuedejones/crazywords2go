import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const name = "crazywords2go";
const latest =
  "https://api.github.com/repos/dermuedejones/crazywords2go/releases/latest";
const release =
  "https://github.com/dermuedejones/crazywords2go/releases/download/v1.10.0/";
const archive = name + "-1.10.0.tgz";

// Run in both the launcher and its worker. No request leaves the test process.
const server = `
  import { appendFileSync, readFileSync } from "node:fs";
  import { isMainThread } from "node:worker_threads";
  globalThis.fetch = async url => {
    appendFileSync("requests.txt", url + "\\n");
    if (url === "${latest}") {
      if (process.env.SCENARIO === "offline") throw new Error("Offline");
      if (process.env.SCENARIO === "recover") return Response.json({ tag_name: "v1.2.0" });
      return Response.json({ tag_name: process.env.SCENARIO === "older" ? "v1.1.9" : "v1.10.0" });
    }
    if (url === "${release}SHA256SUMS") return new Response(readFileSync("SHA256SUMS"));
    if (url === "${release}${archive}") return new Response(readFileSync("${archive}"));
    throw new Error("Unexpected URL " + url);
  };
  const { handleUpdates } = await import("./updater.js");
  await handleUpdates();
  console.log(isMainThread ? "main" : "worker", version, ...process.argv.slice(2));
`;

function writeApp(home, version) {
  const pkg = {
    name,
    version,
    type: "module",
    bin: { [name]: "server.js" },
    engines: { node: ">=22" },
  };
  mkdirSync(join(home, "public"), { recursive: true });
  mkdirSync(join(home, "node_modules", "qrcode-svg"), { recursive: true });
  writeFileSync(join(home, "package.json"), JSON.stringify(pkg));
  writeFileSync(join(home, "node_modules", "qrcode-svg", "package.json"), "{}");
  writeFileSync(join(home, "public", "index.html"), version);
  writeFileSync(join(home, "game.js"), "");
  writeFileSync(
    join(home, "server.js"),
    `const version = "${version}";\n` + server,
  );
  copyFileSync(
    new URL("./updater.js", import.meta.url),
    join(home, "updater.js"),
  );
}

for (const scenario of [
  "offline",
  "older",
  "recover",
  "corrupt",
  "incomplete",
  "upgrade",
]) {
  test("portable startup with --debug and no update flag: " + scenario, (t) => {
    const dir = mkdtempSync(join(tmpdir(), "portable game "));
    t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
    const app = join(dir, "app");
    const previous = join(dir, "previous");
    for (const file of ["server.js", "portable.json"])
      copyFileSync(
        new URL("./portable/" + file, import.meta.url),
        join(dir, file),
      );
    // An interrupted swap can leave only the previous application on disk.
    writeApp(scenario === "recover" ? previous : app, "1.2.0");
    writeApp(join(dir, "package"), "1.10.0");
    // Even a checksummed release must be complete before replacing the app.
    if (scenario === "incomplete")
      rmSync(join(dir, "package", "public", "index.html"));
    execFileSync("tar", ["-czf", archive, "package"], { cwd: dir });
    const sha = createHash("sha256")
      .update(readFileSync(join(dir, archive)))
      .digest("hex");
    writeFileSync(join(dir, "SHA256SUMS"), sha + "  " + archive + "\n");
    if (scenario === "corrupt")
      writeFileSync(join(dir, archive), "corruption", { flag: "a" });

    const result = spawnSync(
      process.execPath,
      [join(dir, "server.js"), "--debug"],
      {
        cwd: dir,
        env: { ...process.env, SCENARIO: scenario, npm_config_prefix: dir },
        encoding: "utf8",
        timeout: 20_000,
      },
    );
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    const upgraded = scenario === "upgrade";
    const version = upgraded ? "1.10.0" : "1.2.0";
    assert.ok(
      result.stdout.includes("worker " + version + " --debug"),
      result.stdout + result.stderr,
    );
    const urls = readFileSync(join(dir, "requests.txt"), "utf8")
      .trim()
      .split("\n");
    assert.deepEqual(
      urls,
      ["offline", "older", "recover"].includes(scenario)
        ? [latest]
        : [latest, release + "SHA256SUMS", release + archive],
    );
    if (scenario === "corrupt") assert.match(result.stderr, /checksum/i);
    assert.equal(
      readFileSync(join(app, "public", "index.html"), "utf8"),
      version,
    );
    assert.equal(existsSync(previous), upgraded);
    if (upgraded)
      assert.equal(
        readFileSync(join(previous, "public", "index.html"), "utf8"),
        "1.2.0",
      );
  });
}
