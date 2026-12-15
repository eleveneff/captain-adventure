/**
 * Standard pre-review run. Inventory must pass. Then the before/after renders land in review/before-after/.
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
const inventory = run("room-inventory.mjs");
if (inventory) process.exit(inventory);
process.exit(run("before-after.mjs"));
