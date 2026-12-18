"use strict";

const { spawnSync } = require("node:child_process");
const { lstatSync, realpathSync } = require("node:fs");
const { join } = require("node:path");

const root = realpathSync(__dirname);
const frontend = join(root, "frontend");
const output = join(root, "dist");
const existing = lstatSync(output, { throwIfNoEntry: false });
if (existing && (!existing.isDirectory() || realpathSync(output) !== output)) {
  throw new Error("dist must be a regular directory inside the project.");
}
const result = spawnSync(process.execPath, [join(frontend, "node_modules/vite/bin/vite.js"), "build"], {
  cwd: frontend, stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
