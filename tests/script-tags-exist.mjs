import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

const re = /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;
const missing = [];
const checked = [];
let m;
while ((m = re.exec(html)) !== null) {
  const raw = m[1].trim();
  if (/^(https?:|data:|blob:|\/\/)/i.test(raw)) continue;
  const rel = raw.split(/[?#]/)[0];
  const full = path.resolve(root, rel);
  checked.push(rel);
  if (!fs.existsSync(full)) missing.push(rel);
}

const openCount = (html.match(/<script\b/gi) || []).length;
const closeCount = (html.match(/<\/script>/gi) || []).length;
if (openCount !== closeCount) {
  console.error(`FAIL script-tags-exist: unbalanced <script> tags (${openCount} open vs ${closeCount} close)`);
  process.exit(1);
}
if (missing.length) {
  console.error(`FAIL script-tags-exist: missing local script file(s): ${missing.join(", ")}`);
  process.exit(1);
}
const orderChecks = [
  ["room-runtime.js", "landmarks-v2.js"],
  ["monument-data.js", "monuments.js"],
  ["sports-feel.js", "sports-core.js"],
  ["sports-core.js", "ballpark3d.js"],
  ["sports-core.js", "sports-stadium.js"]
];
for (const [before, after] of orderChecks) {
  const bi = checked.indexOf(before);
  const ai = checked.indexOf(after);
  if (bi < 0 || ai < 0 || bi >= ai) {
    console.error(`FAIL script-tags-exist: expected ${before} (idx ${bi}) to load before ${after} (idx ${ai})`);
    process.exit(1);
  }
}
const removedLegacy = ["fieldgoal.js", "gridiron.js", "homerun.js", "ballgame.js"].filter((f) => checked.includes(f));
if (removedLegacy.length) {
  console.error(`FAIL script-tags-exist: deleted legacy sports script tag(s) still present: ${removedLegacy.join(", ")}`);
  process.exit(1);
}
console.log(`PASS script-tags-exist: ${checked.length} local <script src> tags verified, tags balanced (${openCount}/${closeCount}), load-order checks passed (${orderChecks.map(([a, b]) => `${a}<${b}`).join(", ")})`);
