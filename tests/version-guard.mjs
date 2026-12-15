/**
 * A file built on an older base must not lower the version the game shows.
 * The floor is the highest version declared in index.html or package metadata.
 * Run: node tests/version-guard.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

function parts(text) {
  const match = String(text).match(/(\d+(?:\.\d+)*)/);
  if (!match) return null;
  return match[1].split(".").map((n) => Number(n));
}
function label(nums) {
  return nums.join(".");
}
function cmp(a, b) {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d;
  }
  return 0;
}
function gameVersion(text) {
  const named = String(text).match(/Captain Adventure\s+(\d+(?:\.\d+)*)/i);
  return parts(named ? named[1] : text);
}

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const declared = [];
function addDeclared(where, text) {
  const nums = gameVersion(text);
  if (!nums) return;
  declared.push({ where, text: String(text).trim(), nums });
}
const meta = html.match(/<meta\s+name="game-version"\s+content="([^"]+)"/i);
if (meta) addDeclared("index.html meta", meta[1]);
const title = html.match(/<title>([^<]+)<\/title>/i);
if (title) addDeclared("index.html title", title[1]);
const h1 = html.match(/<h1>([^<]+)<\/h1>/i);
if (h1) addDeclared("index.html h1", h1[1]);
const inline = html.match(/window\.__GAME_VERSION__\s*=\s*["']([^"']+)["']/);
if (inline) addDeclared("index.html __GAME_VERSION__", inline[1]);

const pkgPath = path.join(root, "package.json");
if (fs.existsSync(pkgPath)) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  for (const key of ["gameVersion", "captainVersion", "version"]) {
    if (pkg[key] != null) addDeclared("package.json " + key, String(pkg[key]));
  }
}

check("index.html or package metadata declares a version", declared.length > 0, declared.map((d) => d.where + " " + label(d.nums)).join("; ") || "none");
const floor = declared.reduce((best, row) => (!best || cmp(row.nums, best) > 0 ? row.nums : best), null);

const ingame = [];
function addIngame(where, text) {
  const nums = gameVersion(text);
  if (!nums) return;
  ingame.push({ where, text: String(text).trim(), nums });
}
declared.forEach((row) => addIngame(row.where, row.text));

function walk(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === "review" || name === "vendor") continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) out.push(...walk(full));
    else if (name.endsWith(".js")) out.push(full);
  }
  return out;
}
for (const file of walk(root)) {
  const src = fs.readFileSync(file, "utf8");
  const rel = path.relative(root, file);
  const direct = src.matchAll(/window\.__GAME_VERSION__\s*=\s*["']([^"']+)["']/g);
  for (const hit of direct) addIngame(rel + " __GAME_VERSION__", hit[1]);
  const writesVer = /__GAME_VERSION__\s*=\s*VER\b/.test(src) || /setAttribute\(\s*["']content["']\s*,\s*VER\b/.test(src);
  if (!writesVer) continue;
  const ver = src.match(/const\s+VER\s*=\s*["']([^"']+)["']/);
  if (ver) addIngame(rel + " VER", ver[1]);
}

check("an in-game version is present", ingame.length > 0, String(ingame.length));
let lowered = [];
if (floor) {
  lowered = ingame.filter((row) => cmp(row.nums, floor) < 0);
  check(
    "in-game version is not below the declared version",
    lowered.length === 0,
    (lowered.length ? lowered.map((row) => row.where + " " + label(row.nums)).join("; ") : "floor " + label(floor))
  );
}
console.log(JSON.stringify({
  floor: floor ? label(floor) : null,
  declared: declared.map((row) => ({ where: row.where, version: label(row.nums) })),
  ingame: ingame.map((row) => ({ where: row.where, version: label(row.nums) }))
}, null, 2));
if (failures.some((row) => !row.ok)) process.exit(1);
