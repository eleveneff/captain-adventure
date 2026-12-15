/**
 * Every static import, dynamic import(), and new URL("...") in a repo .js file
 * must point at a file that is actually here. Import-map specifiers such as
 * three/addons/ resolve under vendor/three/addons/. Missing targets fail.
 * Run: node tests/import-exists.mjs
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

function stripComments(src) {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      i += 2;
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && d === "*") {
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) {
        if (src[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
      continue;
    }
    if (c === "'" || c === "\"" || c === "`") {
      const q = c;
      out += c;
      i++;
      while (i < src.length) {
        out += src[i];
        if (src[i] === "\\") {
          i++;
          if (i < src.length) out += src[i];
          i++;
          continue;
        }
        if (src[i] === q) { i++; break; }
        i++;
      }
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const mapMatch = html.match(/<script\s+type="importmap">\s*([\s\S]*?)<\/script>/i);
const imports = mapMatch ? JSON.parse(mapMatch[1]).imports || {} : {};
const exact = new Map();
const prefixes = [];
for (const [key, target] of Object.entries(imports)) {
  if (key.endsWith("/")) prefixes.push([key, target]);
  else exact.set(key, target);
}
prefixes.sort((a, b) => b[0].length - a[0].length);

function mapped(spec) {
  if (exact.has(spec)) return exact.get(spec);
  for (const [key, target] of prefixes) {
    if (spec.startsWith(key)) return target + spec.slice(key.length);
  }
  return null;
}

function walk(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === "review") continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) out.push(...walk(full));
    else if (name.endsWith(".js")) out.push(full);
  }
  return out;
}

function specsIn(src) {
  const found = [];
  const patterns = [
    /\bimport\s*(?:[^'";]*?\sfrom\s*)?["']([^"']+)["']/g,
    /\bexport\s+(?:[^'";]*?\sfrom\s*)["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\bnew\s+URL\s*\(\s*["']([^"']+)["']/g
  ];
  for (const re of patterns) {
    for (const hit of src.matchAll(re)) {
      const line = src.slice(0, hit.index).split("\n").length;
      found.push({ spec: hit[1], line });
    }
  }
  return found;
}

function localTarget(file, spec) {
  const clean = spec.split("?")[0].split("#")[0];
  if (!clean || /^(?:https?:|data:|blob:|node:)/.test(clean)) return null;
  let rel = null;
  if (clean.startsWith(".")) rel = clean;
  else if (clean.startsWith("/")) rel = "." + clean;
  else {
    const via = mapped(clean);
    if (!via || /^(?:https?:|data:|blob:)/.test(via)) return null;
    rel = via.startsWith(".") ? via : "./" + via;
    return path.resolve(root, rel);
  }
  return path.resolve(path.dirname(file), rel);
}

function exists(target) {
  if (fs.existsSync(target) && fs.statSync(target).isFile()) return true;
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    return ["index.js", "index.mjs"].some((name) => fs.existsSync(path.join(target, name)));
  }
  if (!path.extname(target) && fs.existsSync(target + ".js")) return true;
  return false;
}

const missing = [];
let checked = 0;
let addonChecked = 0;
for (const file of walk(root)) {
  const src = stripComments(fs.readFileSync(file, "utf8"));
  for (const hit of specsIn(src)) {
    const target = localTarget(file, hit.spec);
    if (!target) continue;
    checked++;
    const relTarget = path.relative(root, target);
    if (relTarget.startsWith("vendor/three/addons")) addonChecked++;
    if (!exists(target)) missing.push(path.relative(root, file) + ":" + hit.line + " " + hit.spec + " -> " + relTarget);
  }
}

check("local imports and URL assets were scanned", checked > 0, String(checked));
check("vendor/three/addons imports were scanned", addonChecked > 0, String(addonChecked));
check("every relative or repo-local import exists", missing.length === 0, missing.slice(0, 12).join(" | ") || "none missing");
console.log(JSON.stringify({ checked, addonChecked, missing: missing.length }, null, 2));
if (failures.some((row) => !row.ok)) process.exit(1);
