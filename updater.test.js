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
const latest =
  "https://api.github.com/repos/dermuedejones/crazywords2go/releases/latest";
const release =
  "https://github.com/dermuedejones/crazywords2go/releases/download/v1.10.0/";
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
    status = 200,
  } = {}) =>
    installUpdate(
      () => idle,
      async (cwd, program, args) => {
        if (program === "npm" && args[0] === "root") return root;
        if (program === "tar") return JSON.stringify(metadata);
        assert.equal(program, "npm");
        assert.ok(
          args.includes("--offline") && args.includes("--ignore-scripts"),
        );
        installs++;
      },
      async (url, options) => {
        assert.equal(new Headers(options?.headers).has("Authorization"), false);
        if (url === latest) return Response.json({ tag_name: tag }, { status });
        if (url === release + archive) return new Response("test");
        assert.equal(url, release + "SHA256SUMS");
        const hash =
          checksum || createHash("sha256").update("test").digest("hex");
        return new Response(hash + "  " + archive + "\n");
      },
    );
  assert.equal(await run({ tag: "v1.1.9" }), false);
  assert.equal(await run({ tag: "v1.2.0" }), false);
  await assert.rejects(run({ tag: "v1.10.0-beta" }), /stable/);
  await assert.rejects(run({ status: 403 }));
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
      PATH: process.env.PATH,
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
    import { isMainThread } from "node:worker_threads";
    import { readFileSync } from "node:fs";
    globalThis.fetch = async url => {
      if (url === "${latest}") {
        // Only the periodic check in the worker should find a newer release.
        return Response.json({tag_name: isMainThread ? "v1.2.0" : "v1.10.0"});
      }
      if (url === "${release}SHA256SUMS") return new Response(readFileSync("SHA256SUMS"));
      if (url === "${release}${archive}") return new Response(readFileSync("${archive}"));
      throw new Error("Unexpected URL " + url);
    };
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
