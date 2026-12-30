import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import {
  access,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { isMainThread, Worker } from "node:worker_threads";

const repo = "dermuedejones/crazywords2go";
const name = "crazywords2go";
const home = dirname(fileURLToPath(import.meta.url));
const root = dirname(home);
const marker = join(root, "portable.json");
const portable =
  basename(home) === "app" &&
  existsSync(marker) &&
  JSON.parse(readFileSync(marker, "utf8")).portable === true;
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
      npm_config_update_notifier: "false",
    },
  });
  return stdout.trim();
}

// The stable launcher lives one level above the replaceable app directory.
// Stage on the same filesystem so both directory moves work on Windows too.
async function replacePortable(temp, archive, invoke, idle) {
  const staged = join(temp, "package");
  const previous = join(root, "previous");
  await invoke("tar", "-xzf", archive);
  for (const file of [
    "public/index.html",
    "server.js",
    "updater.js",
    "game.js",
    "node_modules/qrcode-svg/package.json",
  ]) {
    await access(join(staged, file));
  }
  if (!idle()) return false;
  if (existsSync(previous)) {
    const backup = JSON.parse(
      await readFile(join(previous, "package.json"), "utf8"),
    );
    if (backup.name !== name) throw new Error("Unrecognized backup directory.");
    await rename(previous, join(temp, "old"));
  }
  await rename(home, previous);
  try {
    await rename(staged, home);
  } catch (error) {
    await rename(previous, home);
    throw error;
  }
  return true;
}

export async function installUpdate(idle, command = run, request = fetch) {
  async function download(url) {
    const response = await request(url, {
      headers: { "User-Agent": name },
      signal: AbortSignal.timeout(url.endsWith("/latest") ? 5000 : 30000),
    });
    if (!response.ok)
      throw new Error(`GitHub returned HTTP ${response.status}.`);
    return response;
  }
  const temp = await mkdtemp(
    join(portable ? root : tmpdir(), "crazywords2go-"),
  );
  const invoke = (program, ...args) => command(temp, program, args);
  try {
    if (!portable) {
      const prefix = await invoke("npm", "root", "--global");
      if (join(await realpath(prefix), name) !== home)
        throw new Error(
          "For an unpacked installation, use CrazyWords2Go.zip and start its top-level server.js.",
        );
    }

    const { version } = JSON.parse(
      await readFile(join(home, "package.json"), "utf8"),
    );
    const release = await download(
      `https://api.github.com/repos/${repo}/releases/latest`,
    );
    const { tag_name: tag } = await release.json();
    if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag))
      throw new Error("Expected a stable GitHub release tag.");
    const latest = tag.slice(1);
    if (latest.localeCompare(version, "en", { numeric: true }) <= 0)
      return false;

    const archive = `${name}-${latest}.tgz`;
    const base = `https://github.com/${repo}/releases/download/${tag}/`;
    const sums = await (await download(base + "SHA256SUMS")).text();
    const bytes = Buffer.from(
      await (await download(base + archive)).arrayBuffer(),
    );
    const sha = createHash("sha256").update(bytes).digest("hex");
    if (sums.trim() !== `${sha}  ${archive}`)
      throw new Error("Release checksum mismatch.");
    await writeFile(join(temp, archive), bytes);
    const pkg = JSON.parse(
      await invoke("tar", "-xOf", archive, "package/package.json"),
    );
    if (
      pkg.name !== name ||
      pkg.version !== latest ||
      pkg.bin?.[name] !== "server.js"
    )
      throw new Error("Unexpected release package or version.");

    if (portable) {
      const minimum = /^>=(\d+)$/.exec(pkg.engines?.node);
      if (
        !minimum ||
        Number(minimum[1]) > Number(process.versions.node.split(".")[0])
      )
        throw new Error("This release requires Node.js " + pkg.engines?.node);
      if (!(await replacePortable(temp, archive, invoke, idle))) return false;
    } else {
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
    }
    console.log(`Installed ${name} ${tag}.`);
    return true;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

function report(error) {
  console.error("Update fehlgeschlagen.", error.message);
}

export async function handleUpdates() {
  if (!isMainThread) return;
  const args = process.argv.slice(2);
  const { version } = JSON.parse(
    await readFile(join(home, "package.json"), "utf8"),
  );
  if (args.includes("--help") || args.includes("-h")) {
    console.log(`CrazyWords2Go v${version}
  --debug        Testspiele mit Bots und weiteren Geräten erlauben
  --local        Nur auf diesem Rechner erreichbar (127.0.0.1)
  --update       Update prüfen, ggf. installieren und beenden
  --auto-update  Zusätzlich stündlich nach Updates suchen, wenn kein Raum offen ist
  --no-update    Ohne Update-Prüfung starten
  --version      Version anzeigen`);
    process.exit(0);
  }
  if (args.includes("--version")) {
    console.log(version);
    process.exit(0);
  }
  const manual = args.includes("--update");
  const periodic = args.includes("--auto-update");
  if (args.includes("--no-update")) return;
  // Portable releases always check, including when started with --debug.
  // Never replace a development checkout automatically.
  if (!portable && !manual && !periodic && basename(root) !== "node_modules")
    return;
  try {
    console.log(`CrazyWords2Go v${version} · Suche nach Updates …`);
    const changed = await installUpdate(() => true);
    if (!changed) console.log("Kein Update verfügbar.");
    if (manual) process.exit(0);
  } catch (error) {
    report(error);
    if (manual) process.exit(1);
    console.warn(`Starte die vorhandene Version v${version}.`);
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
