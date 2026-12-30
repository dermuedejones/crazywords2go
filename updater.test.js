import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  readFileSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const name = "crazywords2go";
const archive = name + "-1.10.0.tgz";
const pkg = {
  name,
  version: "1.10.0",
  type: "module",
  bin: { [name]: "server.js" },
};

function fixture(t) {
  const temp = mkdtempSync(join(tmpdir(), "updater-test-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const root = join(temp, "lib", "node_modules");
  const home = join(root, name);
  mkdirSync(home, { recursive: true });
  copyFileSync(
    new URL("./updater.js", import.meta.url),
    join(home, "updater.js"),
  );
  writeFileSync(
    join(home, "package.json"),
    JSON.stringify({ ...pkg, version: "1.2.0" }),
  );
  return { temp, root, home };
}

test("only install a newer verified release while idle", async (t) => {
  const { root, home } = fixture(t);
  const { installUpdate } = await import(
    pathToFileURL(join(home, "updater.js"))
  );
  let installs = 0;
  const run = ({
    tag = "v1.10.0",
    checksum,
    metadata = pkg,
    idle = true,
  } = {}) =>
    installUpdate(
      () => idle,
      async (cwd, program, args) => {
        if (program === "npm" && args[0] === "root") return root;
        if (program === "gh" && args[1] === "view") return tag;
        if (program === "gh" && args[1] === "download") {
          assert.equal(args[2], tag);
          writeFileSync(join(cwd, archive), "test");
          const hash =
            checksum || createHash("sha256").update("test").digest("hex");
          writeFileSync(join(cwd, "SHA256SUMS"), hash + "  " + archive + "\n");
          return;
        }
        if (program === "tar") return JSON.stringify(metadata);
        assert.equal(program, "npm");
        assert.ok(
          args.includes("--offline") && args.includes("--ignore-scripts"),
        );
        installs++;
      },
    );
  assert.equal(await run({ tag: "v1.1.9" }), false);
  assert.equal(await run({ tag: "v1.2.0" }), false);
  await assert.rejects(run({ tag: "v1.10.0-beta" }), /stable/);
  await assert.rejects(run({ checksum: "invalid" }), /checksum/);
  await assert.rejects(
    run({ metadata: { ...pkg, version: "2.0.0" } }),
    /version/,
  );
  await assert.rejects(
    run({ metadata: { ...pkg, name: "unrelated" } }),
    /package/,
  );
  assert.equal(await run({ idle: false }), false);
  assert.equal(installs, 0);
  assert.equal(await run(), true);
  assert.equal(installs, 1);
});

test(
  "periodic upgrade waits for requests and relaunches the installed app",
  { skip: process.platform === "win32" },
  (t) => {
    const { temp, home } = fixture(t);
    const env = {
      PATH: temp + ":" + process.env.PATH,
      HOME: temp,
      npm_config_prefix: temp,
      npm_config_cache: join(temp, "cache"),
    };
    const exec = (command, ...args) =>
      execFileSync(command, args, {
        cwd: temp,
        env,
        encoding: "utf8",
        timeout: 20_000,
      });
    writeFileSync(
      join(home, "server.js"),
      `
    import { handleUpdates, watchUpdates } from "./updater.js";
    await handleUpdates();
    let connections = 1;
    const server = {
      getConnections(callback) { callback(null, connections--); },
      close() { if (connections !== -1) process.exit(1); }
    };
    watchUpdates(server, () => true, 10);
    setTimeout(() => process.exit(2), 15000);
  `,
    );
    mkdirSync(join(temp, "package"));
    writeFileSync(join(temp, "package", "package.json"), JSON.stringify(pkg));
    writeFileSync(
      join(temp, "package", "server.js"),
      "console.log('upgraded', ...process.argv.slice(2));",
    );
    exec("tar", "-czf", archive, "package");
    // The fake CLI reports a newer release only at the second check.
    writeFileSync(
      join(temp, "gh"),
      `#!/bin/sh
set -eu
if [ "$2" = view ]; then
  if [ -e "$HOME/checked" ]; then echo v1.10.0; else touch "$HOME/checked"; echo v1.2.0; fi
else
  cp "$HOME/${archive}" "$HOME/SHA256SUMS" .
fi
`,
      { mode: 0o700 },
    );
    const hash = createHash("sha256")
      .update(readFileSync(join(temp, archive)))
      .digest("hex");
    writeFileSync(join(temp, "SHA256SUMS"), hash + "  " + archive + "\n");
    assert.match(
      exec(
        process.execPath,
        join(home, "server.js"),
        "--auto-update",
        "--debug",
      ),
      /upgraded --auto-update --debug/,
    );
  },
);
