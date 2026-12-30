import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { isMainThread, Worker } from "node:worker_threads";

const repo = "github.com/dermuedejones/crazywords2go";
const name = "crazywords2go";
const home = dirname(fileURLToPath(import.meta.url));
const execute = promisify(execFile);
const reload = 75;
const hour = 60 * 60 * 1000;

async function run(cwd, command, args) {
  // Avoid a shell, including for the npm.cmd shim on Windows.
  if (process.platform === "win32" && command === "npm") {
    args = [
      join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js"),
      ...args,
    ];
    command = process.execPath;
  }
  const { stdout } = await execute(command, args, {
    cwd,
    timeout: 60_000,
    env: {
      ...process.env,
      GH_PROMPT_DISABLED: "1",
      GH_NO_UPDATE_NOTIFIER: "1",
      npm_config_update_notifier: "false",
    },
  });
  return stdout.trim();
}

export async function installUpdate(idle, command = run) {
  const temp = await mkdtemp(join(tmpdir(), "crazywords2go-"));
  const invoke = (program, ...args) => command(temp, program, args);
  try {
    const root = await invoke("npm", "root", "--global");
    if (join(await realpath(root), name) !== home)
      throw new Error(
        "Run the globally installed crazywords2go with its original npm prefix.",
      );

    const { version } = JSON.parse(
      await readFile(join(home, "package.json"), "utf8"),
    );
    const tag = await invoke(
      "gh",
      "release",
      "view",
      "-R",
      repo,
      "--json",
      "tagName",
      "--jq",
      ".tagName",
    );
    if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag))
      throw new Error("Expected a stable GitHub release tag.");
    const latest = tag.slice(1);
    if (latest.localeCompare(version, "en", { numeric: true }) <= 0)
      return false;

    const archive = `${name}-${latest}.tgz`;
    await invoke(
      "gh",
      "release",
      "download",
      tag,
      "-R",
      repo,
      "-p",
      archive,
      "-p",
      "SHA256SUMS",
    );
    const sums = await readFile(join(temp, "SHA256SUMS"), "utf8");
    const sha = createHash("sha256")
      .update(await readFile(join(temp, archive)))
      .digest("hex");
    if (sums.trim() !== `${sha}  ${archive}`)
      throw new Error("Release checksum mismatch.");
    const pkg = JSON.parse(
      await invoke("tar", "-xOf", archive, "package/package.json"),
    );
    if (
      pkg.name !== name ||
      pkg.version !== latest ||
      pkg.bin?.[name] !== "server.js"
    )
      throw new Error("Unexpected release package or version.");

    if (!idle()) return false;
    await invoke(
      "npm",
      "install",
      "--global",
      "--offline",
      "--ignore-scripts",
      "--engine-strict",
      "--no-audit",
      "--no-fund",
      "./" + archive,
    );
    console.log(`Installed ${name} ${tag}.`);
    return true;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

function report(error) {
  console.error(
    "Update failed. Check gh authentication and npm permissions.",
    error.message,
  );
}

export async function handleUpdates() {
  const manual = process.argv.includes("--update");
  if (!isMainThread || (!manual && !process.argv.includes("--auto-update")))
    return;
  try {
    const changed = await installUpdate(() => true);
    if (manual) {
      if (!changed) console.log("No newer release.");
      process.exit(0);
    }
  } catch (error) {
    report(error);
    if (manual) process.exit(1);
  }

  // A fresh worker loads the installed modules. The service keeps one PID and
  // the same signal handling across upgrades, without stacking child processes.
  let code;
  do {
    const worker = new Worker(new URL("./server.js", import.meta.url), {
      argv: process.argv.slice(2),
    });
    [code] = await once(worker, "exit");
  } while (code === reload);
  process.exit(code);
}

export function watchUpdates(server, idle, interval = hour) {
  if (isMainThread || !process.argv.includes("--auto-update")) return;
  let installed = false;
  async function check() {
    try {
      if (idle() && !installed) installed = await installUpdate(idle);
      if (installed) {
        // A new game or a request could have started while npm was running.
        const connections = await promisify(
          server.getConnections.bind(server),
        )();
        if (connections === 0 && idle()) {
          server.close();
          process.exit(reload);
        }
      }
    } catch (error) {
      report(error);
    }
    setTimeout(check, installed ? Math.min(5000, interval) : interval).unref();
  }
  setTimeout(check, interval).unref();
}
