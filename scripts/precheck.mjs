#!/usr/bin/env node
/**
 * Fast zero-browser pre-check (plain Node built-ins, target < 2 s).
 *   node scripts/precheck.mjs
 * 1. JS syntax: every .js/.mjs in the repo (except vendor/, node_modules/, docs/) + inline <script> blocks in index.html.
 * 2. Prompt-radius overlap: outdoor interactive spots whose prompt circles overlap must have an explicit
 *    nearest-distance / priority guard (JOH-87 Captain garage vs Explorer's Chronicle Post, JOH-83 Pony Stable vs Sunridge gate).
 * 3. Mesh winding: horizontal grid/ribbon/ring builders must wind so FrontSide faces +Y (up); DoubleSide is exempt (JOH-94).
 * 4. Existing pure-Node unit tests (never Puppeteer/Chrome tests).
 * Exit 0 = all pass. Exit 1 = at least one FAIL.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const t0 = performance.now();
const results = [];
const rel = (p) => path.relative(root, p).split(path.sep).join("/");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const exists = (p) => fs.existsSync(path.join(root, p));

function record(name, ok, detail, ms) {
  results.push({ name, ok, detail, ms });
  console.log((ok ? "PASS " : "FAIL ") + name + " (" + ms.toFixed(0) + " ms) - " + detail);
}

const SKIP_DIRS = new Set(["node_modules", ".git", "vendor", "docs", "screenshots", "concepts", "review"]);
function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.isDirectory()) { if (!SKIP_DIRS.has(ent.name)) walk(path.join(dir, ent.name), out); }
    else if (/\.(m?js)$/.test(ent.name)) out.push(path.join(dir, ent.name));
  }
  return out;
}

function nodeCheck(src, moduleMode) {
  return new Promise((resolve) => {
    const args = moduleMode ? ["--input-type=module", "--check", "-"] : ["--check", "-"];
    const p = spawn(process.execPath, args, { stdio: ["pipe", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err += d; });
    p.on("close", (code) => resolve(code === 0 ? null : (err.split("\n").find((l) => /Error/.test(l)) || err.split("\n")[0] || "exit " + code).trim()));
    p.stdin.end(src);
  });
}

// ---------- 1. syntax ----------
async function syntaxCheck() {
  const s = performance.now();
  const files = walk(root);
  const bad = [];
  let modules = 0, scripts = 0, inline = 0;
  const jobs = [];
  const pkgModule = exists("package.json") && /"type"\s*:\s*"module"/.test(read("package.json"));
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const isMod = f.endsWith(".mjs") || /^\s*(import\s[\w*{]|import\s*["']|export\s)/m.test(src) || (pkgModule && /^\s*await\s/m.test(src));
    if (isMod) { modules++; jobs.push(nodeCheck(src, true).then((e) => { if (e) bad.push(rel(f) + ": " + e); })); }
    else { scripts++; try { new vm.Script(src, { filename: rel(f) }); } catch (e) { bad.push(rel(f) + ": " + e.message); } }
  }
  if (exists("index.html")) {
    const html = read("index.html");
    const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
    let m;
    while ((m = re.exec(html))) {
      const attrs = m[1] || "";
      if (/\bsrc\s*=/.test(attrs)) continue;
      const tm = attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i);
      const type = tm ? tm[1].toLowerCase() : "";
      const isModule = type === "module";
      if (type && !isModule && !["text/javascript", "application/javascript", "text/ecmascript", "application/ecmascript"].includes(type)) continue;
      if (!m[2].trim()) continue;
      inline++;
      const line = html.slice(0, m.index).split("\n").length;
      const body = m[2];
      if (isModule) jobs.push(nodeCheck(body, true).then((e) => { if (e) bad.push("index.html inline module script near line " + line + ": " + e); }));
      else { try { new vm.Script(body, { filename: "index.html:" + line }); } catch (e) { bad.push("index.html inline script near line " + line + ": " + e.message); } }
    }
  }
  await Promise.all(jobs);
  record("1 syntax", bad.length === 0, bad.length ? bad.join(" | ") : files.length + " JS files (" + modules + " module, " + scripts + " classic) + " + inline + " inline <script> blocks in index.html parse cleanly", performance.now() - s);
}

// ---------- 2. prompt radii ----------
function num(src, re, gi = 1) { const m = src.match(re); return m ? Number(m[gi]) : null; }

function captainSpots() {
  const spots = [];
  const notes = [];
  const fails = [];
  const idx = exists("index.html") ? read("index.html") : "";
  const ot = num(idx, /\bOt\s*=\s*([\d.]+)/);
  const g = idx.match(/\bnl\s*=\s*new\s+\w+\(\s*(-?[\d.]+)\s*\*\s*Ot\s*,\s*0\s*,\s*(-?[\d.]+)\s*\*\s*Ot\s*\+\s*(-?[\d.]+)\s*\)/);
  const gr =
    num(idx, /Math\.hypot\(\w+\.x\s*-\s*nl\.x\s*,\s*\w+\.z\s*-\s*nl\.z\)\s*<\s*([\d.]+)\s*&&\s*\([^)]*\b\w+\s*=\s*"garage"\s*\)/) ??
    num(idx, /Math\.hypot\(\w+\.x\s*-\s*nl\.x\s*,\s*\w+\.z\s*-\s*nl\.z\)\s*;\s*(\w+)\s*<\s*([\d.]+)\s*&&\s*\1\s*<\s*\w+\s*&&\s*\([^)]*\b\w+\s*=\s*"garage"\s*\)/, 2);
  if (ot && g && gr) {
    // Garage is assigned after every other candidate, so it overrides unless it compares distances.
    const guarded =
      /\.z\s*-\s*nl\.z\)\s*;\s*(\w+)\s*<\s*[\d.]+\s*&&\s*\1\s*<\s*\w+\s*&&\s*\([^)]*\b\w+\s*=\s*"garage"/.test(idx) ||
      /\.z\s*-\s*nl\.z\)\s*<\s*[\d.]+\s*&&[^;]{0,80}\b\w+\s*<\s*h\b/.test(idx);
    spots.push({ id: "garage", name: "Captain's Garage", x: Number(g[1]) * ot, z: Number(g[2]) * ot + Number(g[3]), r: gr, group: "engine", override: !guarded, file: "index.html" });
  } else fails.push("garage spot formula not found in index.html");
  if (exists("explorer-outposts.js") && /explorer-outposts\.js/.test(idx)) {
    const eo = read("explorer-outposts.js");
    const dist = num(eo, /SPOT_DIST\s*=\s*([\d.]+)/) ?? 3.1;
    for (const m of eo.matchAll(/(\w+)\s*:\s*Object\.freeze\(\{[\s\S]*?spot\s*:\s*Object\.freeze\(\{\s*x\s*:\s*(-?[\d.]+)\s*,\s*z\s*:\s*(-?[\d.]+)\s*\}\)/g)) {
      spots.push({ id: "outpost:" + m[1], name: "outpost " + m[1], x: Number(m[2]), z: Number(m[3]), r: dist, group: "nearest", file: "explorer-outposts.js" });
    }
  }
  return { spots, notes, fails };
}

function princessSpots() {
  const spots = [];
  const notes = [];
  const fails = [];
  const sun = exists("sunridge.js") ? read("sunridge.js") : "";
  const gate = sun.match(/GATE\s*=\s*\{\s*x\s*:\s*(-?[\d.]+)\s*,\s*z\s*:\s*(-?[\d.]+)\s*\}/);
  const gateR = num(sun, /GATE_R\s*=\s*([\d.]+)/) ?? num(sun, /GATE\.z\s*\)\s*[<>]\s*([\d.]+)/);
  if (gate && gateR) {
    const guarded = /stableHasPriority\s*\(/.test(sun) && /!\s*stableHasPriority\s*\(/.test(sun);
    spots.push({ id: "sunridge-gate", name: "Sunridge East Gate", x: Number(gate[1]), z: Number(gate[2]), r: gateR, group: "sunridge", guard: guarded ? "stable" : null, file: "sunridge.js" });
  } else fails.push("Sunridge gate formula not found in sunridge.js");
  const v54 = exists("v54.js") ? read("v54.js") : "";
  const careSrc = exists("index.html") ? read("index.html") : "";
  const careR = num(careSrc, /let\s+best\s*=\s*null\s*,\s*dist\s*=\s*([\d.]+)\s*;/);
  const spread = v54.match(/SPREAD\s*=\s*\{([\s\S]*?)\}/);
  if (spread && careR) {
    for (const m of spread[1].matchAll(/(\w+)\s*:\s*\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]/g)) {
      const id = m[1];
      const def = careSrc.match(new RegExp("\\{\\s*id:\\s*\"" + id + "\"[^}]*\\}"));
      const front = def ? (num(def[0], /front\s*:\s*([\d.]+)/) ?? 4.4) : 4.4;
      const side = def ? (num(def[0], /side\s*:\s*(-?[\d.]+)/) ?? 0) : 0;
      const cx = Number(m[2]), cz = Number(m[3]);
      const a = Math.atan2(cz, cx), R = Math.hypot(cx, cz) + front;
      spots.push({ id: "care:" + id, name: "care " + id, x: Math.cos(a) * R + Math.sin(a) * side, z: Math.sin(a) * R - Math.cos(a) * side, r: careR, group: "care", file: "v54.js" });
    }
  } else fails.push("care spread/radius formula not found in v54.js/index.html");
  return { spots, notes, fails };
}

function promptCheck() {
  const s = performance.now();
  const isCaptain = exists("harbor-lodge.js") || exists("layout.js");
  const { spots, notes, fails: spotFails } = isCaptain ? captainSpots() : princessSpots();
  const fails = [...(spotFails || [])];
  let pairs = 0;
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
    const a = spots[i], b = spots[j];
    if (a.group === b.group) continue; // same picker already chooses the nearest / has its own rule
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d >= a.r + b.r) continue;
    pairs++;
    let guarded = false;
    if (isCaptain) {
      // engine candidates compete by nearest distance, except an unconditional override (garage) assigned last.
      const ov = a.override ? a : b.override ? b : null;
      guarded = !ov;
    } else {
      const gate = a.group === "sunridge" ? a : b.group === "sunridge" ? b : null;
      const other = gate === a ? b : a;
      guarded = !!(gate && gate.guard && other.id === "care:" + gate.guard);
    }
    const msg = a.name + " (" + a.x.toFixed(2) + ", " + a.z.toFixed(2) + ", r=" + a.r + ") overlaps " + b.name + " (" + b.x.toFixed(2) + ", " + b.z.toFixed(2) + ", r=" + b.r + "), centers " + d.toFixed(2) + " apart";
    if (guarded) notes.push("overlap guarded: " + msg);
    else fails.push(msg + " and no priority/nearest guard resolves it");
  }
  const list = spots.map((p) => p.id + "@(" + p.x.toFixed(2) + "," + p.z.toFixed(2) + ")r" + p.r).join(", ");
  record("2 prompt radii", fails.length === 0, (fails.length ? fails.join(" | ") + " || " : "") + spots.length + " spots: " + list + (notes.length ? " ; " + notes.join(" ; ") : "") + " ; overlapping cross-system pairs: " + pairs, performance.now() - s);
}

// ---------- 3. winding ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
export function triangleNormal(p, q, r) { return cross(sub(q, p), sub(r, p)); }

function windingSelfTest() {
  // Canonical upward grid quad (x right, z forward): (a, a+stride, a+1) faces +Y; reversed faces -Y.
  const P = (row, col) => [col, 0, row];
  const up = triangleNormal(P(0, 0), P(1, 0), P(0, 1))[1];
  const down = triangleNormal(P(0, 0), P(0, 1), P(1, 0))[1];
  return up > 0 && down < 0;
}

function offsetOf(expr) {
  // returns {stride: token|null, plus: n} for "a", "a + stride", "a + 1", "a + stride + 1", "a + sx + 1", "a + 2"
  const e = expr.replace(/\s+/g, "");
  if (e === "a") return { stride: null, plus: 0 };
  let m = e.match(/^a\+(\d+)$/); if (m) return { stride: null, plus: Number(m[1]), lit: Number(m[1]) };
  m = e.match(/^a\+([A-Za-z_$][\w$]*)(?:\+(\d+))?$/); if (m) return { stride: m[1], plus: m[2] ? Number(m[2]) : 0 };
  m = e.match(/^a\+([A-Za-z_$][\w$]*)\+1\+1$/); if (m) return { stride: m[1], plus: 2 };
  return null;
}

function windingCheck() {
  const s = performance.now();
  const files = walk(root).filter((f) => !rel(f).startsWith("tests/") && !rel(f).startsWith("scripts/"));
  if (exists("index.html")) files.push(path.join(root, "index.html"));
  const fails = [], checked = [], skipped = [];
  const re = /(\w+)\.push\(\s*a\s*,\s*([^,()]+?)\s*,\s*([^,()]+?)\s*,\s*([^,()]+?)\s*,\s*([^,()]+?)\s*,\s*([^,()]+?)\s*\)/g;
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const L = src.split("\n");
    let m;
    while ((m = re.exec(src))) {
      const lineNo = src.slice(0, m.index).split("\n").length;
      const where = rel(f) + ":" + lineNo;
      const backLines = L.slice(Math.max(0, lineNo - 40), lineNo - 1);
      const back = backLines.join("\n");
      const fwd = L.slice(lineNo - 1, lineNo + 22).join("\n");
      const offs = m.slice(2).map(offsetOf);
      if (offs.some((o) => !o)) continue;
      // layout classification (horizontal surfaces only)
      let layout = null;
      const river = /\.rx\s*\*[^,\n]*,[^,\n]*,[^,\n]*\.rz\s*\*/.test(back);
      const xzGrid = /\.push\(\s*x\s*,[^,]+,\s*z\s*\)/.test(back);
      const polarGround = /Math\.cos\(\w+\)\s*\*\s*\w+/.test(back) && /Math\.sin\(\w+\)\s*\*\s*\w+/.test(back) && !/Math\.PI\s*\*\s*2|\*\s*Math\.PI\s*\)|Math\.cos\(\s*phi/.test(back) === false && /rings|outer|skirt/i.test(back) && !/\(\s*y\s*\/\s*rows|Math\.cos\(\s*phi|lat\b/.test(back);
      if (river) layout = "river";
      else if (polarGround) layout = "polar";
      else if (xzGrid && !/\bphi\b|\blat\b/.test(back)) layout = "xz";
      if (!layout) continue;
      // material side: look ahead to the mesh creation for this geometry
      const ds = /DoubleSide|side\s*:\s*2\b/.test(fwd);
      // vertex model: row = along index, col = across index
      let P;
      if (layout === "river") P = (row, col) => [-col, 0, row];       // forward +z, right = -x
      else if (layout === "polar") P = (row, col) => { const th = col * 0.1, r = 10 + row; return [Math.cos(th) * r, 0, Math.sin(th) * r]; };
      else {
        const zDecl = backLines.slice().reverse().find((l) => /\b(?:const|let|var)\s+z\s*=/.test(l)) || "";
        const xDecl = backLines.slice().reverse().find((l) => /\b(?:const|let|var)\s+x\s*=/.test(l)) || "";
        const zSign = /-\s*\(?[\d.]+\s*\*\s*\w+\)\s*\/|-=/.test(zDecl) ? -1 : 1;
        const xSign = /-\s*\(?[\d.]+\s*\*\s*\w+\)\s*\/|-=/.test(xDecl) ? -1 : 1;
        P = (row, col) => [xSign * col, 0, zSign * row];
      }
      // stride width in columns: "#cols" = across count + 1 -> assume the quad's +1 step is one column
      const strideTok = offs.map((o) => o.stride).find(Boolean);
      const litStride = offs.map((o) => o.lit).find((n) => n && n > 1);
      const colOf = (o) => {
        if (!o.stride && o.plus === 0 && o.lit === undefined) return [0, 0];
        if (o.stride) return [1, o.plus >= 1 ? 1 : 0];
        // literal offsets: a+1 = next column; larger literal = next row (2-wide strips: a+2)
        if (o.lit === 1) return [0, 1];
        return [1, litStride ? o.lit - litStride : 0];
      };
      void strideTok;
      const pts = [[0, 0], ...offs.map(colOf)].map(([r, c]) => P(r, c));
      const n1 = triangleNormal(pts[0], pts[1], pts[2])[1];
      const n2 = triangleNormal(pts[3], pts[4], pts[5])[1];
      const tag = where + " [" + layout + (ds ? ", DoubleSide" : ", FrontSide") + "] ny=" + n1.toFixed(2) + "/" + n2.toFixed(2);
      if (ds) { skipped.push(tag); continue; }
      checked.push(tag);
      if (n1 < -1e-6 || n2 < -1e-6) fails.push(tag + " faces downward; flip the index order or use DoubleSide");
    }
  }
  const selfOk = windingSelfTest();
  if (!selfOk) fails.push("winding helper self-test failed");
  record("3 mesh winding", fails.length === 0, (fails.length ? fails.join(" | ") + " || " : "") + "helper self-test " + (selfOk ? "ok" : "FAILED") + "; FrontSide horizontal builders checked: " + checked.length + (checked.length ? " (" + checked.join("; ") + ")" : "") + "; DoubleSide exempt: " + skipped.length, performance.now() - s);
}

// ---------- 4. pure-Node tests ----------
const NODE_TESTS = {
  captain: ["tests/ca-core.test.mjs", "tests/ca-phase2-interiors.test.mjs", "tests/ca-phase1b-pearl-harbor.test.mjs", "tests/pearl-harbor-island.test.mjs", "tests/ca-w8-plumbing.test.mjs", "tests/prop-kit.test.mjs", "tests/world-ambient-t3.test.mjs", "tests/far-spot-render-check.mjs", "tests/monument-data.test.mjs", "tests/driving-steering.test.mjs", "tests/import-exists.mjs", "tests/script-tags-exist.mjs", "tests/version-guard.mjs", "tests/joh90-audit-fixes.test.mjs", "tests/rally-nitro-tier1.test.mjs", "tests/ca-pr1-rally-atlas-feel.test.mjs", "tests/explorer-features.test.mjs", "tests/joh85-cleanups-polish.test.mjs", "tests/joh85-r3.test.mjs", "tests/joh100-104-audit-fixes.test.mjs", "tests/joh115-beach-density.test.mjs", "tests/joh116-wash-cam.test.mjs", "tests/joh119-ipad-hud.test.mjs", "tests/joh120-rally-video-pill.test.mjs", "tests/joh126-driving-feel-cues.test.mjs", "tests/arcade.mjs", "tests/toboggan-input-buffer.test.mjs", "tests/joh135-stadium-hero.test.mjs", "tests/joh145-stadium-res.test.mjs", "tests/joh145-endcard-layer.test.mjs", "tests/joh147-minigames-menu.test.mjs", "tests/joh148-gpu-release.test.mjs", "tests/joh146-offscreen-copy-precheck.test.mjs", "tests/joh141-framing.test.mjs", "tests/joh141-anchors.test.mjs", "tests/joh141-duplication.test.mjs", "tests/joh141-livepath.test.mjs", "tests/input-reset.mjs", "tests/joh141-winding-cyl.test.mjs", "tests/joh141-estimators.test.mjs", "tests/joh141-browser-guard.test.mjs", "tests/parrot-palms-quiz.test.mjs", "tests/rally-camera-fix.test.mjs", "tests/camera-ownership-check.mjs", "tests/neon-fx.test.mjs", "tests/toboggan-neon-framing.test.mjs", "tests/toboggan-redesign.test.mjs", "tests/toboggan-early-exit.test.mjs"],
  princess: ["tests/prop-kit.mjs", "tests/joh-53-propkit-slice.mjs", "tests/joh-65-cam-bob.mjs", "tests/joh-83-stable-sunridge-prompt.mjs", "tests/joh-adaptive-questions.mjs", "tests/joh-builder-stars.mjs", "tests/joh-care-ui-frostmere-cost.mjs", "tests/joh-exit-fountain-cam.mjs", "tests/joh-sir-biscuit-stuck.mjs"],
};
const BROWSER_RE = /(?:from|require\(|import\()\s*["'][^"']*(?:puppeteer|playwright|chromium)|process\.env\.CHROME_PATH/i;

function runTest(p) {
  return new Promise((resolve) => {
    const s = performance.now();
    const c = spawn(process.execPath, [path.join(root, p)], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    c.stdout.on("data", (d) => { out += d; });
    c.stderr.on("data", (d) => { out += d; });
    const timer = setTimeout(() => c.kill("SIGKILL"), 20000);
    c.on("close", (code) => { clearTimeout(timer); resolve({ p, code, ms: performance.now() - s, tail: out.trim().split("\n").slice(-2).join(" / ").slice(0, 220) }); });
  });
}

async function nodeTests() {
  const s = performance.now();
  const isCaptain = exists("harbor-lodge.js") || exists("layout.js");
  const list = (isCaptain ? NODE_TESTS.captain : NODE_TESTS.princess).filter(exists);
  const runnable = [], skippedBrowser = [];
  for (const p of list) (BROWSER_RE.test(read(p)) ? skippedBrowser : runnable).push(p);
  const res = await Promise.all(runnable.map(runTest));
  const failed = res.filter((r) => r.code !== 0);
  for (const r of res) console.log("     " + (r.code === 0 ? "ok  " : "FAIL") + " " + r.p + " (" + r.ms.toFixed(0) + " ms) " + r.tail);
  record("4 node tests", failed.length === 0, (failed.length ? failed.map((r) => r.p + " exit " + r.code).join(", ") + " || " : "") + res.length + " pure-Node tests run" + (skippedBrowser.length ? ", skipped browser tests: " + skippedBrowser.join(", ") : ""), performance.now() - s);
}

// ---------- 5. silent catch{} blocks ----------
function silentCatchCheck() {
  const s = performance.now();
  const targets = [];
  if (exists("index.html")) targets.push("index.html");
  for (const ent of fs.readdirSync(root, { withFileTypes: true })) {
    if (ent.isFile() && ent.name.endsWith(".js")) targets.push(ent.name);
  }
  targets.sort();
  if (!targets.length) {
    record("5 silent catches", true, "no index.html or top-level *.js files present", performance.now() - s);
    return;
  }
  // Pre-existing legacy empty catches frozen as baseline (do not expand; fix in owning waves).
  // Matched by file + normalized surrounding source text, not line number, so unrelated
  // insertions above a legacy catch do not turn it into a false "new" hit. Each signature
  // may be consumed at most once, so a duplicated legacy catch still counts as new.
  const LEGACY_BASELINE = [
    ["pirate-lair.js", "ctx.Ne.v45.owned[id]=1;ctx.Cn();ctx.Vi();try{ctx.Vf(\"-\"+d.price)}catch(e){}"],
    ["sports-feel.js", "function state() { try { if (root.CaptainAdventure && root.CaptainAdventure.state) return root.CaptainAdventure.state(); } catch (e) {}"],
    ["v8.js", "root.setTimeout(function () { el.style.opacity = \"0\"; }, 200); try { if (CA.renderer && CA.renderer.compile) CA.renderer.compile(CA.scene, CA.camera); } catch (err) {}"],
    ["v8.js", "var out = fn.apply(this, arguments); firstOpen(CA); try { if (CA.renderer && CA.renderer.compile) CA.renderer.compile(CA.scene, CA.camera); } catch (err) {}"],
  ];
  const legacyLeft = new Map();
  for (const [file, sig] of LEGACY_BASELINE) {
    const key = file + "\n" + sig;
    legacyLeft.set(key, (legacyLeft.get(key) || 0) + 1);
  }
  const re = /catch\s*(?:\(\s*[^)]*\s*\))?\s*\{\s*\}/g;
  const hits = [];
  let bundledSkipped = 0;
  let intentionalSkipped = 0;
  let legacySkipped = 0;
  for (const file of targets) {
    const src = read(file);
    let m;
    while ((m = re.exec(src))) {
      const ctx = src.slice(Math.max(0, m.index - 80), Math.min(src.length, m.index + m[0].length + 80));
      // Bundled Three.js OffscreenCanvas 2D capability probe (not game code)
      if (file === "index.html" && ctx.includes('OffscreenCanvas(1,1).getContext("2d")!==null}catch{}')) {
        bundledSkipped++;
        continue;
      }
      // Intentional defensive catches for browser APIs that throw in private mode / detached pointers
      if (ctx.includes("localStorage") || ctx.includes("setPointerCapture")) {
        intentionalSkipped++;
        continue;
      }
      const line = src.slice(0, m.index).split("\n").length;
      const loc = file + ":" + line;
      const sig = src.slice(Math.max(0, m.index - 320), m.index + m[0].length).replace(/\s+/g, " ").trim();
      let legacyHit = false;
      for (const [baseFile, baseSig] of LEGACY_BASELINE) {
        if (baseFile !== file || !sig.endsWith(baseSig)) continue;
        const key = baseFile + "\n" + baseSig;
        if ((legacyLeft.get(key) || 0) > 0) {
          legacyLeft.set(key, legacyLeft.get(key) - 1);
          legacyHit = true;
        }
        break;
      }
      if (legacyHit) {
        legacySkipped++;
        continue;
      }
      hits.push(loc);
    }
  }
  const notes = [];
  if (bundledSkipped) notes.push(bundledSkipped + " bundled Three.js exempt");
  if (intentionalSkipped) notes.push(intentionalSkipped + " localStorage/setPointerCapture exempt");
  if (legacySkipped) notes.push(legacySkipped + " legacy baseline");
  record(
    "5 silent catches",
    hits.length === 0,
    (hits.length
      ? "found " + hits.length + " new silent catch{} block(s): " + hits.join(", ")
      : "0 new silent catch{} blocks across " + targets.length + " file(s) (index.html + top-level *.js)") +
      (notes.length ? " (" + notes.join(", ") + ")" : ""),
    performance.now() - s
  );
}

function hashesCheck() {
  const s = performance.now();
  const fails = [];
  const hashesPath = "vendor/game-kit/HASHES";
  if (!exists(hashesPath)) {
    record("6 kit hashes", false, "vendor/game-kit/HASHES is missing", performance.now() - s);
    return;
  }
  const lines = read(hashesPath).split("\n").filter((l) => /^[0-9a-f]{64}\s+\S+/.test(l));
  if (lines.length < 5) fails.push("HASHES lists " + lines.length + " files, expected at least 5");
  for (const line of lines) {
    const [sum, relPath] = line.trim().split(/\s+/);
    const file = path.join(root, "vendor/game-kit", relPath);
    if (!fs.existsSync(file)) {
      fails.push(relPath + " missing");
      continue;
    }
    const got = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    if (got !== sum) fails.push(relPath + " hash " + got.slice(0, 16) + " != HASHES " + sum.slice(0, 16));
  }
  const baselinePath = "tests/baselines/shared-assets.json";
  if (exists(baselinePath)) {
    const base = JSON.parse(read(baselinePath));
    const ride = base["vendor/game-kit/minigame/ride.js"];
    const rideFile = path.join(root, "vendor/game-kit/minigame/ride.js");
    if (ride && fs.existsSync(rideFile)) {
      const got = crypto.createHash("sha256").update(fs.readFileSync(rideFile)).digest("hex").slice(0, 16);
      if (ride.sha !== got) fails.push("shared-assets ride.js sha " + ride.sha + " != file " + got);
    }
    const hashesBase = base["vendor/game-kit/HASHES"];
    if (hashesBase) {
      const got = crypto.createHash("sha256").update(fs.readFileSync(path.join(root, hashesPath))).digest("hex").slice(0, 16);
      if (hashesBase.sha !== got) fails.push("shared-assets HASHES sha " + hashesBase.sha + " != file " + got);
    }
  }
  record("6 kit hashes", fails.length === 0, fails.length ? fails.join(" | ") : lines.length + " vendored game-kit hashes match HASHES and shared-assets", performance.now() - s);
}

function replayPayoutCheck() {
  const s = performance.now();
  const files = ["monuments.js", "liberty-interior.js", "arch-interior.js", "room-runtime.js", "outlying.js"];
  const fails = [];
  for (const file of files) {
    if (!exists(file)) {
      fails.push(file + " missing");
      continue;
    }
    const src = read(file);
    if (/Math\.floor\(\s*(PAY_PERFECT|PAY_RETRY|SET_PERFECT|SET_RETRY)\s*\/\s*2\s*\)/.test(src)) {
      fails.push(file + " still halves replay payout");
    }
    if (!/gain\s*=\s*0/.test(src) && !/:\s*0;/.test(src)) fails.push(file + " missing replay gain = 0");
    if (!/PAY_PERFECT\s*=\s*20/.test(src) && file !== "room-runtime.js") {
      // room-runtime receives PAY_* from landmarks-v2; first-clear constants live with the caller.
    }
  }
  const landmarks = exists("landmarks-v2.js") ? read("landmarks-v2.js") : "";
  const monumentData = exists("monument-data.js") ? read("monument-data.js") : "";
  if (monumentData && (!/PAY_PERFECT\s*=\s*20/.test(monumentData) || !/PAY_RETRY\s*=\s*10/.test(monumentData))) {
    fails.push("monument-data.js first-clear payouts changed");
  }
  if (landmarks && (!/PAY_PERFECT\s*=\s*20/.test(landmarks) || !/PAY_RETRY\s*=\s*10/.test(landmarks))) {
    fails.push("landmarks-v2.js first-clear payouts changed");
  }
  for (const file of ["liberty-interior.js", "arch-interior.js", "outlying.js"]) {
    const src = exists(file) ? read(file) : "";
    if (file === "outlying.js") {
      if (!/SET_PERFECT\s*=\s*20/.test(src) || !/SET_RETRY\s*=\s*10/.test(src)) fails.push(file + " first-clear payouts changed");
    } else if (!/PAY_PERFECT\s*=\s*20/.test(src) || !/PAY_RETRY\s*=\s*10/.test(src)) {
      fails.push(file + " first-clear payouts changed");
    }
  }
  record("7 replay payout", fails.length === 0, fails.length ? fails.join(" | ") : "replay gain stays 0; first-clear 20/10 unchanged", performance.now() - s);
}

await syntaxCheck();
promptCheck();
windingCheck();
silentCatchCheck();
hashesCheck();
function runSportsParityImpl(impl) {
  return new Promise((resolve) => {
    const s = performance.now();
    const env = Object.assign({}, process.env, { CA_SPORTS_IMPL: impl, CA_SPORTS_PRINT_ECONOMY: "1" });
    const c = spawn(process.execPath, [path.join(root, "tests/sports-parity/run.mjs")], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    c.stdout.on("data", (d) => { out += d; });
    c.stderr.on("data", (d) => { out += d; });
    const timer = setTimeout(() => c.kill("SIGKILL"), 20000);
    c.on("close", (code) => {
      clearTimeout(timer);
      let economy = null;
      const ecoLine = out.split("\n").find((l) => l.startsWith("ECONOMY_JSON "));
      if (ecoLine) {
        try { economy = JSON.parse(ecoLine.slice("ECONOMY_JSON ".length)); } catch (err) {
          console.warn("precheck:sports-parity-json", err);
        }
      }
      const countsLine = out.split("\n").find((l) => l.startsWith("COUNTS ")) || "";
      resolve({ impl, code, ms: performance.now() - s, economy, countsLine, tail: out.trim().split("\n").slice(-3).join(" / ").slice(0, 220) });
    });
  });
}

async function sportsParityDualCheck() {
  const s = performance.now();
  const isCaptain = exists("harbor-lodge.js") || exists("layout.js");
  if (!isCaptain || !exists("tests/sports-parity/run.mjs")) return;
  const core = await runSportsParityImpl("core");
  const fails = [];
  if (core.code !== 0) fails.push("core exit " + core.code + ": " + core.tail);
  if (!core.economy) {
    fails.push("missing ECONOMY_JSON from core parity run");
  } else {
    const expectedMisses = JSON.stringify({
      home: 0, away: 0, paid: 0, over: true, phase: "final",
      hostScore: 0, hostAward: 0, ticket: 22, net: -22
    });
    const actualMisses = JSON.stringify(core.economy["ballgame.misses"]);
    if (actualMisses !== expectedMisses) {
      fails.push("ballgame.misses regression: expected=" + expectedMisses + " got=" + actualMisses);
    }
  }
  record("8 sports parity (core default)", fails.length === 0, fails.length ? fails.join(" | ") : `core(${core.ms.toFixed(0)}ms) passed incl. ballgame.misses FINAL 0-0 / 0 coins`, performance.now() - s);
}

function noLegacySportsBodiesCheck() {
  const s = performance.now();
  const isCaptain = exists("harbor-lodge.js") || exists("layout.js");
  if (!isCaptain) return;
  const legacyFiles = ["fieldgoal.js", "gridiron.js", "homerun.js", "ballgame.js"];
  const foundFiles = legacyFiles.filter((f) => exists(f));
  const html = exists("index.html") ? read("index.html") : "";
  const foundTags = legacyFiles.filter((f) => new RegExp("<script\\b[^>]*\\bsrc=[\x22\x27]" + f.replace(".", "\\.") + "[\x22\x27]", "i").test(html));
  const fails = [];
  if (foundFiles.length) fails.push("lingering legacy file(s): " + foundFiles.join(", "));
  if (foundTags.length) fails.push("lingering index.html <script> tag(s): " + foundTags.join(", "));
  record("9 no legacy sports bodies", fails.length === 0, fails.length ? fails.join(" | ") : "0 lingering legacy sports module files or <script> tags", performance.now() - s);
}

async function quizIntegrityCheck() {
  const s = performance.now();
  const isCaptain = exists("harbor-lodge.js") || exists("layout.js");
  if (!isCaptain || !exists("tests/quiz-integrity.test.mjs")) return;
  const { runQuizIntegrity } = await import("../tests/quiz-integrity.test.mjs");
  const res = runQuizIntegrity(root);
  const parts = [
    `${res.groups.length} groups, ${res.totalQuestions} questions (${res.baselinedCount} baselined, ${res.regressions.length} new regression(s), ${res.fixed.length} fixed)`
  ];
  if (res.fixed.length) {
    parts.push("FIXED: " + res.fixed.join(", "));
  }
  if (res.regressions.length) {
    parts.unshift(res.regressions.map((r) => `[${r.rule}] ${r.file} ${r.group} ${r.question}: ${r.msg}`).join(" | "));
  }
  record("10 quiz integrity", res.ok, parts.join(" ; "), performance.now() - s);
}

replayPayoutCheck();
await nodeTests();
await sportsParityDualCheck();
noLegacySportsBodiesCheck();
await quizIntegrityCheck();
const failed = results.filter((r) => !r.ok);
console.log((failed.length ? "PRECHECK FAIL" : "PRECHECK PASS") + ": " + (results.length - failed.length) + "/" + results.length + " checks passed in " + (performance.now() - t0).toFixed(0) + " ms");
process.exit(failed.length ? 1 : 0);
