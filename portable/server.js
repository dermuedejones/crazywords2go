// The updater only replaces app/. Recover if the last swap was interrupted.
(async () => {
  const { existsSync, realpathSync, renameSync } = await import("node:fs");
  const { dirname, join } = await import("node:path");
  const root = dirname(realpathSync(process.argv[1]));
  const app = join(root, "app");
  const previous = join(root, "previous");
  if (!existsSync(app) && existsSync(previous)) renameSync(previous, app);
  await import("./app/server.js");
})();
