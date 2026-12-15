/**
 * Standard pre-review run. Version and import checks go first, then the room inventory, then the before/after renders.
 * Run: node tests/pre-review.mjs
 */
import { spawnSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const node = process.execPath;
function run(script) {
  const result = spawnSync(node, [path.join(root, "tests", script)], { cwd: root, stdio: "inherit" });
  return result.status == null ? 1 : result.status;
}
for (const script of ["version-guard.mjs", "import-exists.mjs", "room-inventory.mjs", "before-after.mjs"]) {
  const code = run(script);
  if (code) process.exit(code);
}
