#!/usr/bin/env node
/**
 * Clean-tip check for Gemini rounds (Captain Adventure).
 *
 *   node tests/clean-tip-check.mjs [attachmentsDir] [options]
 *   npm run check -- [attachmentsDir] [options]
 *
 * Copies or clones a CLEAN tree, applies the attachments (patches, *.js.txt
 * modules, vendor files, .glb assets), then runs:
 *   - the full repo suite (version-guard, import-exists, interior-rooms,
 *     room-inventory, v82, smoke, arcade, liberty, washington, arch);
 *   - script-tag file existence, any HTTP 404, any page/console error;
 *   - entry shots of every interior room (and lodge rooms when present):
 *     player box and hero mesh must be fully inside the viewport;
 *   - v82 Rushmore must report >= 1,000 tris (a GLB that never loads fails);
 *   - shared-asset inventory (an asset used by another module must not change);
 *   - golden screenshots (perceptual diff, pinned seed and clock);
 *   - specs/*.json acceptance tests (open specs are expected-fail, non-blocking);
 *   - whole-scene renderer.info from the live loop, plus a 2732x2048 frame at
 *     pixel ratio 1.5. Budget: 400 draws / 300k tris (reported, flagged).
 *
 * Options
 *   --here              test this checkout's working tree (default when no --repo/--ref)
 *   --repo URL --ref B  clone URL at branch B instead (e.g. staging main)
 *   --out DIR           work/output folder (default: OS temp)
 *   --skip-suite        skip the repo suite (live checks only)
 *   --only a,b          run only these suite tests
 *   --write-golden      (re)write tests/golden/*.png in THIS checkout from the run
 *   --suite-only        run apply + static + suite, skip the browser live checks
 *   --write-asset-baseline  rewrite tests/baselines/shared-assets.json in THIS checkout
 *   --write-prop-baseline   rewrite tests/baselines/outdoor-props.json (coverage at 60/100/140 m, key props, ground sites, flat planes) in THIS checkout
 * Env: GOLDEN_STRICT=1 makes golden drift blocking (reference box only; CI and other machines render
 *      about 6% differently, so there drift is reported as DRIFT and reviewed by eye).
 * Env: PUPPETEER_CORE (path to puppeteer-core), CHROME_PATH (default /usr/bin/google-chrome)
 * Exit 0 = PASS, 1 = FAIL. Report Gemini must paste verbatim: the SUMMARY block.
 */
import { createRequire } from "module";
import { spawn, spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import http from "http";
import crypto from "crypto";
import { fileURLToPath } from "url";

const SELF = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const opt = { here: false, repo: null, ref: null, out: null, skipSuite: false, only: null, writeGolden: false, writeAssets: false, writeProps: false, attach: null };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--here") opt.here = true;
  else if (a === "--repo") opt.repo = argv[++i];
  else if (a === "--ref") opt.ref = argv[++i];
  else if (a === "--out") opt.out = argv[++i];
  else if (a === "--skip-suite") opt.skipSuite = true;
  else if (a === "--suite-only") opt.suiteOnly = true;
  else if (a === "--guards-only") opt.guardsOnly = true; // outdoor guards only (props, ground, identity, planes, prop classes, hold-out cameras); the full check stays the gate
  else if (a === "--only") opt.only = argv[++i].split(",");
  else if (a === "--write-golden") opt.writeGolden = true;
  else if (a === "--write-asset-baseline") opt.writeAssets = true;
  else if (a === "--write-prop-baseline") opt.writeProps = true;
  else if (!a.startsWith("--")) opt.attach = path.resolve(a);
}
if (!opt.repo && !opt.ref) opt.here = true;

const SUITE = ["version-guard", "import-exists", "interior-rooms", "room-inventory", "v82", "smoke", "arcade", "liberty", "washington", "arch"];
const FLAKY = [/an arch hold pauses the world loop/];
const BUDGET = { draws: 400, tris: 300000 };
const VIEW = { w: 1194, h: 834, pr: 0.75 };
const BIG = { w: 2732, h: 2048, pr: 1.5 };
const ROOMS = [
  { mod: "Monuments", label: "Washington", hero: "mon-map", golden: "room-washington" },
  { mod: "LibertyInterior", label: "Liberty", hero: "lib-torch", golden: "room-liberty", goldenPose: "goTorch" }, // entry camera faces a plain wall headless; golden uses the torch-hall pose
  { mod: "ArchInterior", label: "Arch", hero: "arch-model", golden: null },
  { mod: "RushmoreInterior", label: "Rushmore studio", hero: "rush-maquette", golden: "room-rushmore-studio" },
  { mod: "BellInterior", label: "Bell", hero: "bell-centerpiece", golden: "room-bell" },
];
const VENDOR = {
  "GLTFLoader.js": "vendor/three/addons/loaders/GLTFLoader.js",
  "meshopt_decoder.module.js": "vendor/three/addons/libs/meshopt_decoder.module.js",
  "BufferGeometryUtils.js": "vendor/three/addons/utils/BufferGeometryUtils.js",
  "SkeletonUtils.js": "vendor/three/addons/utils/SkeletonUtils.js",
};
const PIN_TIME = Date.UTC(2026, 11, 15, 17, 0, 0);

const results = [];
function rec(group, name, status, detail = "") {
  results.push({ group, name, status, detail });
  console.log(status.padEnd(6) + " [" + group + "] " + name + (detail ? " — " + detail : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 16);

// ---------- puppeteer
function findPuppeteer() {
  const cands = [process.env.PUPPETEER_CORE, "/tmp/cap-tools/node_modules/puppeteer-core", "/workspace/abrpg-pptr/node_modules/puppeteer-core", path.join(SELF, "node_modules/puppeteer-core")].filter(Boolean);
  for (const c of cands) if (fs.existsSync(path.join(c, "package.json"))) return c;
  try { return path.dirname(createRequire(path.join(SELF, "package.json")).resolve("puppeteer-core/package.json")); } catch (e) { return null; }
}
const PPT = findPuppeteer();
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome";
if (!PPT) { console.error("puppeteer-core not found (set PUPPETEER_CORE)"); process.exit(2); }
const puppeteer = createRequire(import.meta.url)(PPT);

// ---------- tree
const work = opt.out ? path.resolve(opt.out) : fs.mkdtempSync(path.join(os.tmpdir(), "clean-tip-"));
fs.mkdirSync(work, { recursive: true });
const tree = path.join(work, "tree");
fs.rmSync(tree, { recursive: true, force: true });
if (opt.here) {
  fs.cpSync(SELF, tree, { recursive: true, filter: (s) => !/[\\/](\.git|node_modules)([\\/]|$)/.test(s.slice(SELF.length)) });
  console.log("TREE   working tree of " + SELF + " (" + (spawnSync("git", ["-C", SELF, "rev-parse", "--short", "HEAD"]).stdout + "").trim() + ")");
} else {
  const r = spawnSync("git", ["clone", "-q", "--depth", "1", "--branch", opt.ref || "main", opt.repo || "https://github.com/eleveneff/captain-adventure-staging", tree], { stdio: "inherit" });
  if (r.status) { console.error("clone failed"); process.exit(2); }
  console.log("TREE   " + (opt.repo || "staging") + " @ " + (opt.ref || "main") + " " + (spawnSync("git", ["-C", tree, "rev-parse", "--short", "HEAD"]).stdout + "").trim());
}

// ---------- shared-asset inventory helpers
function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
function sourceFiles(root) {
  return walk(root).filter((f) => /\.(m?js|html)$/.test(f) && !/[\\/](tests|vendor|node_modules|docs|specs)[\\/]/.test(f.slice(root.length)));
}
function inventory(root) {
  const assets = [...walk(path.join(root, "assets")), ...walk(path.join(root, "vendor"))].filter((f) => !/\.md$/.test(f));
  const srcs = sourceFiles(root).map((f) => [path.relative(root, f), fs.readFileSync(f, "utf8")]);
  const inv = {};
  for (const a of assets) {
    const rel = path.relative(root, a).split(path.sep).join("/");
    const base = path.basename(a);
    const users = srcs.filter(([, t]) => t.includes(base)).map(([n]) => n.split(path.sep).join("/"));
    inv[rel] = { sha: sha(a), users };
  }
  return inv;
}
const invBefore = inventory(tree);

// ---------- apply attachments
const changed = new Set();
if (opt.attach) {
  const files = fs.readdirSync(opt.attach).filter((f) => !fs.statSync(path.join(opt.attach, f)).isDirectory());
  let manifest = {};
  if (files.includes("MANIFEST.json")) manifest = JSON.parse(fs.readFileSync(path.join(opt.attach, "MANIFEST.json"), "utf8"));
  for (const f of files.sort()) {
    if (f === "MANIFEST.json") continue;
    const full = path.join(opt.attach, f);
    if (/\.(patch|diff)(\.txt)?$/.test(f)) {
      const r = spawnSync("git", ["apply", "--whitespace=nowarn", "--directory=", full], { cwd: tree, encoding: "utf8" });
      const r2 = r.status ? spawnSync("git", ["apply", "--whitespace=nowarn", full], { cwd: tree, encoding: "utf8" }) : r;
      if (r2.status) { rec("apply", f, "FAIL", (r2.stderr || "").trim().slice(0, 300)); continue; }
      for (const m of fs.readFileSync(full, "utf8").matchAll(/^\+\+\+ b\/(.+)$/gm)) changed.add(m[1].trim());
      rec("apply", f, "PASS", "patch applied");
      continue;
    }
    if (/\.(png|jpe?g|gif|webp)$/i.test(f) && !manifest[f]) { continue; }
    let name = f.replace(/\.txt$/, "").replace(/^captain-v[0-9a-z]+_[a-z0-9-]+?_(?=[a-zA-Z])/, "");
    let dest = manifest[f];
    if (!dest) {
      if (VENDOR[name]) dest = VENDOR[name];
      else if (/\.glb$/i.test(name)) dest = "assets/monuments/" + name;
      else if (name === "CREDITS.md") dest = "docs/CREDITS.md";
      else if (/\.md$/i.test(name)) { continue; }
      else {
        const hits = walk(tree).filter((p) => path.basename(p) === name && !/[\\/](tests|node_modules)[\\/]/.test(p.slice(tree.length)));
        if (hits.length > 1) { rec("apply", f, "FAIL", "ambiguous destination: " + hits.map((h) => path.relative(tree, h)).join(", ") + " (add MANIFEST.json)"); continue; }
        dest = hits.length ? path.relative(tree, hits[0]) : name;
      }
    }
    fs.mkdirSync(path.dirname(path.join(tree, dest)), { recursive: true });
    fs.copyFileSync(full, path.join(tree, dest));
    changed.add(dest.split(path.sep).join("/"));
    rec("apply", f, "PASS", "-> " + dest);
  }
}

// ---------- static checks: script tags + node --check
{
  const html = fs.readFileSync(path.join(tree, "index.html"), "utf8");
  const tags = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]).filter((s) => !/^(https?:)?\/\//.test(s));
  const missing = tags.filter((s) => !fs.existsSync(path.join(tree, s.split("?")[0])));
  const opens = (html.match(/<script\b/gi) || []).length, closes = (html.match(/<\/script>/gi) || []).length;
  rec("static", "index.html <script> tags are balanced and the page closes", opens === closes && /<\/html>\s*$/i.test(html) && !/<\\\/script>\s*<\/body>/i.test(html) ? "PASS" : "FAIL", opens + " open / " + closes + " close");
  rec("static", "every <script src> file exists", missing.length ? "FAIL" : "PASS", missing.length ? missing.join(", ") : tags.length + " tags");
  const bad = [];
  for (const f of changed) if (/\.js$/.test(f) && fs.existsSync(path.join(tree, f))) {
    const r = spawnSync(process.execPath, ["--check", path.join(tree, f)], { encoding: "utf8" });
    const r2 = r.status ? spawnSync(process.execPath, ["--input-type=module", "--check"], { input: fs.readFileSync(path.join(tree, f)), encoding: "utf8" }) : r;
    if (r2.status) bad.push(f);
  }
  rec("static", "node --check on changed modules", bad.length ? "FAIL" : "PASS", bad.join(", "));
}

// ---------- shared-asset inventory
{
  const invAfter = inventory(tree);
  const baseFile = path.join(tree, "tests/baselines/shared-assets.json");
  const base = fs.existsSync(baseFile) ? JSON.parse(fs.readFileSync(baseFile, "utf8")) : null;
  const ref = opt.attach ? invBefore : (base || invBefore);
  const bad = [];
  for (const [a, info] of Object.entries(invAfter)) {
    const prev = ref[a];
    if (!prev || prev.sha === info.sha) continue;
    const users = [...new Set([...(prev.users || []), ...info.users])];
    const outside = opt.attach ? users.filter((u) => !changed.has(u)) : (users.length > 1 ? users : []);
    if (outside.length) bad.push(a + " (also used by " + outside.join(", ") + ")");
  }
  rec("assets", "shared assets used by other modules are unchanged", bad.length ? "FAIL" : "PASS", bad.join("; ") || Object.keys(invAfter).length + " assets");
  if (opt.writeAssets) { fs.writeFileSync(path.join(SELF, "tests/baselines/shared-assets.json"), JSON.stringify(invAfter, null, 1) + "\n"); console.log("WROTE  tests/baselines/shared-assets.json"); }
}

// ---------- static server
const MIME = { ".js": "text/javascript", ".mjs": "text/javascript", ".html": "text/html", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".glb": "model/gltf-binary", ".bin": "application/octet-stream", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".webp": "image/webp", ".ktx2": "image/ktx2" };
function serve(root, port) {
  const s = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split("?")[0]).replace(/^\/captain-adventure-staging(?=\/)/, "");
    const full = path.join(root, u === "/" ? "/index.html" : u);
    if (!full.startsWith(root) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(full).toLowerCase()] || "application/octet-stream" });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((r) => s.listen(port, "127.0.0.1", () => r(s)));
}

// ---------- suite
const art = path.join(work, "artifacts");
for (const d of ["canoe-rapids", "arch", "liberty", "washington", "rooms", "fixes", "v54"]) fs.mkdirSync(path.join(art, d), { recursive: true });
let rushTris = null;
function runNode(file, cwd, timeoutMs) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [file], { cwd, env: { ...process.env } });
    let out = "";
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d));
    const t = setTimeout(() => { try { p.kill("SIGKILL"); } catch (e) {} out += "\nTIMEOUT"; }, timeoutMs);
    p.on("close", (code) => { clearTimeout(t); resolve({ code, out }); });
  });
}
if (!opt.skipSuite) {
  let offset = 20000 + (process.pid % 60) * 100; // parallel runs must not share ports
  for (const t of SUITE) {
    if (opt.only && !opt.only.includes(t)) continue;
    const srcFile = path.join(tree, "tests", t + ".mjs");
    if (!fs.existsSync(srcFile)) { rec("suite", t, "FAIL", "test file missing"); continue; }
    let code = fs.readFileSync(srcFile, "utf8");
    code = code.replace(/\/tmp\/[a-z-]*tools\/node_modules\/puppeteer-core/g, PPT).replace(/\/opt\/cursor\/artifacts|\/cursor\/stores\/self\/artifacts/g, art);
    const m = code.match(/127\.0\.0\.1:(\d{4,5})|listen\((\d{4,5})/);
    let srv = null;
    if (m) {
      const port = Number(m[1] || m[2]); const np = port + offset; offset += 7;
      code = code.replace(new RegExp("\\b" + port + "\\b", "g"), String(np));
      if (!/createServer/.test(code)) srv = await serve(tree, np);
    }
    const tmp = path.join(tree, "tests", "_ct_" + t + ".mjs");
    fs.writeFileSync(tmp, code);
    let r = await runNode(tmp, tree, 300000);
    let retried = "";
    const failed = (x) => x.code || /^FAIL\b/m.test(x.out.split(/\r|\n/).map((l) => l.trim()).join("\n"));
    if (failed(r) && !/^FAIL\b/m.test(r.out.split(/\r|\n/).map((l) => l.trim()).filter((l) => !FLAKY.some((re) => re.test(l))).join("\n")) === false) {
      const first = r.out.split(/\r|\n/).map((l) => l.trim()).filter((l) => /^FAIL\b/.test(l)).map((l) => l.slice(0, 120));
      r = await runNode(tmp, tree, 300000); // one retry: timing-sensitive tests flake under CPU load
      retried = failed(r) ? " (failed twice)" : " (passed on retry; first run: " + first.join(" | ") + ")";
    }
    if (srv) srv.close();
    const lines = r.out.split(/\r|\n/).map((l) => l.trim());
    const fails = lines.filter((l) => /^FAIL\b/.test(l));
    const passes = lines.filter((l) => /^PASS\b/.test(l)).length;
    if (t === "v82") { const rl = lines.find((l) => /Rushmore v5 stays within/.test(l)); const mm = rl && rl.match(/"tris":(\d+)/); rushTris = mm ? Number(mm[1]) : null; }
    const realFails = fails.filter((l) => !FLAKY.some((re) => re.test(l)));
    let status = "PASS";
    if (realFails.length || (r.code && !fails.length)) status = "FAIL";
    else if (fails.length) status = "FLAKY";
    if (status === "PASS" && retried.startsWith(" (passed")) status = "FLAKY";
    rec("suite", t, status, passes + " pass / " + fails.length + " fail" + retried + (r.code && !fails.length ? " (exit " + r.code + ": " + (lines.filter(Boolean).slice(-1)[0] || "").slice(0, 160) + ")" : "") + (fails.length ? " | " + fails.map((l) => l.slice(0, 140)).join(" | ") : ""));
    fs.rmSync(tmp, { force: true });
  }
  if (!opt.only || opt.only.includes("v82")) rec("suite", "v82 Rushmore sees >= 1,000 tris (GLB really loaded)", rushTris != null && rushTris >= 1000 ? "PASS" : "FAIL", "tris " + rushTris);
}

// ---------- live checks
if (opt.suiteOnly) { const bad = results.filter((r) => r.status === "FAIL"); console.log("RESULT: " + (bad.length ? "FAIL" : "PASS") + " (suite only)"); process.exit(bad.length ? 1 : 0); }
const server = await serve(tree, 0);
const PORT = server.address().port;
const URL0 = "http://127.0.0.1:" + PORT + "/index.html?quiet=1";
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader"] });
const allErrors = [];
async function openPage(w, h, extraInit) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((t, extra) => {
    // pinned seed + clock so goldens are deterministic
    let s = 1234567; Math.random = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
    const RD = Date; const start = RD.now();
    class PD extends RD { constructor(...a) { super(...(a.length ? a : [t + (RD.now() - start)])); } static now() { return t + (RD.now() - start); } }
    window.Date = PD;
    window.__v82lock = true; // set before the scripts run so the adaptive ladder (cull 0.7 after a slow first second) never changes the scene
    if (extra) window.__rushmoreGlbUrl = extra;
  }, PIN_TIME, extraInit || null);
  const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + String(e.message || e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon/.test(m.text())) errs.push("console: " + m.text().slice(0, 200)); });
  page.on("response", (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errs.push("HTTP " + r.status() + " " + r.url().replace(/^https?:\/\/[^/]+\//, "")); });
  page.__errs = errs;
  return page;
}
async function boot(page, pr) {
  await page.goto(URL0, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForFunction(() => window.CaptainAdventure && window.CaptainAdventure.renderer && window.CaptainAdventure.scene, { timeout: 90000 });
  await page.evaluate((pr) => {
    document.getElementById("intro")?.classList.add("hidden");
    const C = window.CaptainAdventure; const r = C.renderer; window.__v82lock = true; r.setPixelRatio(pr);
    const sp = r.setPixelRatio.bind(r); r.setPixelRatio = () => sp(pr); // pin pr for measurement (adaptive tiers off)
    window.dispatchEvent(new Event("resize"));
    const orig = r.render.bind(r); window.__rl = [];
    r.render = function (s, c) { orig(s, c); window.__rl.push([r.info.render.calls, r.info.render.triangles]); if (window.__rl.length > 8) window.__rl.shift(); };
  }, pr);
}
// Pack-state-deterministic boot (Dec 15, 2026). pack-draws.js packs at liberty.ready + 800 ms and repacks at 2.5 s / 5 s; which of those
// passes sees the late-built scenery depends on load timing. The result is two states: GOOD (__packDraws.shaved === 0: ~35 merged, island
// tops packed or visible) and BAD (shaved 70-310: ring-island ground meshes end up hidden and unpacked, so the guards read 0/32). A guard
// that reads either state at random is a flaky guard, so boot until the GOOD state, up to 10 boots, and report every state seen.
const PACK_LOG = [];
const RING_SITES = [{ name: "home", x: 0, z: 0 }, { name: "ring N", x: 0, z: -63 }, { name: "ring NE", x: 45, z: -44 }, { name: "ring E", x: 62, z: -2 }, { name: "ring SE", x: 44, z: 44 }, { name: "ring S", x: 1, z: 62 }, { name: "ring SW", x: -42, z: 44 }, { name: "ring W", x: -63, z: 0 }, { name: "ring NW", x: -44, z: -45 }];
async function bootGood(page, pr, tag) {
  const seen = [];
  for (let a = 1; a <= 10; a++) {
    await boot(page, pr);
    let st = null; let last = "";
    for (let i = 0; i < 45; i++) {
      await sleep(1000);
      st = await page.evaluate(() => { let n = 0; window.CaptainAdventure.scene.traverse((o) => { if (o.isMesh) n++; }); return { pd: window.__packDraws || null, n, cull: window.__v82cull == null ? 1 : window.__v82cull }; });
      const sig = JSON.stringify(st);
      if (st.pd && i >= 7 && sig === last) break;
      last = sig;
    }
    const good = !!(st && st.pd && !st.pd.error && st.pd.shaved === 0 && st.cull >= 1);
    // canary: a pack state can read "good" (shaved 0) and still leave the ring-island tops hidden and unpacked (seen: merged 35/shaved 0, ring E 0/32).
    // So a boot only counts when home and all 8 ring islands show >= 22/32 grounded samples; a real regression fails this on every boot and is then reported by the guards below.
    let canary = "";
    if (good) {
      const cg = await page.evaluate("(" + GROUND_FN.toString() + ")(" + JSON.stringify(RING_SITES) + ")");
      const low = RING_SITES.filter((q) => cg.sites[q.name].grounded < 22).map((q) => q.name.replace("ring ", "") + " " + cg.sites[q.name].grounded);
      canary = low.length ? " ground " + low.join(",") : "";
      if (!low.length) { PACK_LOG.push(tag + ": settled on boot " + a + " (" + seen.concat(["merged " + st.pd.merged + "/shaved " + st.pd.shaved + " ok"]).join(" -> ") + ")"); return true; }
    }
    seen.push(st && st.pd ? "merged " + st.pd.merged + "/shaved " + st.pd.shaved + "/cull " + st.cull + canary : "no pack");
  }
  PACK_LOG.push(tag + ": NO good pack state in 10 boots (" + seen.join(" -> ") + ")");
  rec("pack", tag + ": page settles (pack state shaved 0 and home + 8 ring islands >= 22/32 grounded) within 10 boots", "FAIL", seen.join(" -> "));
  return false;
}
const liveInfo = (page) => page.evaluate(() => { const l = window.__rl.slice(-4); const C = window.CaptainAdventure; return { draws: l.length ? l[l.length - 1][0] : 0, tris: l.length ? l[l.length - 1][1] : 0, peakDraws: Math.max(0, ...l.map((x) => x[0])), peakTris: Math.max(0, ...l.map((x) => x[1])), pr: C.renderer.getPixelRatio() }; });
function budget(name, i) {
  const over = i.peakDraws > BUDGET.draws || i.peakTris > BUDGET.tris;
  rec("budget", name, over ? "OVER" : "OK", i.draws + " draws / " + i.tris + " tris (peak " + i.peakDraws + " / " + i.peakTris + ", pr " + i.pr + ")");
}
// projected boxes; player box ignores invisible / zero-opacity helper meshes
const BOXFN = String(function boxes(heroName, W, H) {
  const C = window.CaptainAdventure; const cam = C.camera; const V = cam.position.constructor; const v = new V();
  cam.updateMatrixWorld(true);
  const visible = (o) => { let q = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; };
  const drawn = (o) => { const ms = Array.isArray(o.material) ? o.material : [o.material]; return ms.some((m) => m && m.visible !== false && m.colorWrite !== false && !(m.transparent && m.opacity < 0.05)) && !/shadow/i.test(o.name || ""); };
  function box(root, pred) {
    let a = [9, 9], b = [-9, -9], n = 0;
    root.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || !visible(o) || !drawn(o) || (pred && !pred(o))) return;
      o.updateWorldMatrix(true, false); const p = o.geometry.attributes.position; const step = Math.max(1, Math.floor(p.count / 4000));
      for (let k = 0; k < p.count; k += step) { v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld).project(cam); if (v.z > -1 && v.z < 1) { n++; a[0] = Math.min(a[0], v.x); a[1] = Math.min(a[1], v.y); b[0] = Math.max(b[0], v.x); b[1] = Math.max(b[1], v.y); } }
    });
    if (!n) return null;
    return [Math.round((a[0] + 1) / 2 * W), Math.round((1 - b[1]) / 2 * H), Math.round((b[0] + 1) / 2 * W), Math.round((1 - a[1]) / 2 * H)];
  }
  const under = (o, nm) => { let q = o; while (q) { if (q.name && q.name.indexOf(nm) >= 0) return true; q = q.parent; } return false; };
  return { cap: C.captain ? box(C.captain) : null, hero: heroName ? box(C.scene, (o) => under(o, heroName)) : null };
});
const inside = (b, W, H) => !!b && b[0] >= 0 && b[1] >= 0 && b[2] <= W && b[3] <= H;
async function boxesOf(page, hero, W, H) { return page.evaluate("(" + BOXFN + ")(" + JSON.stringify(hero) + "," + W + "," + H + ")"); }

// golden compare in-browser (no deps): fraction of pixels whose RGB delta > 48
const goldenDir = path.join(tree, "tests/golden");
const goldenOut = path.join(work, "golden");
fs.mkdirSync(goldenOut, { recursive: true });
const GOLDEN_STRICT = process.env.GOLDEN_STRICT === "1"; // goldens block only on the reference box (same Chrome + SwiftShader); elsewhere drift is a warning
const GOLDEN_TOL = 0.06; // calibrated Dec 15, 2026 over 3 same-tree runs on the box: max drift 4.16% (outdoor start), 3.39% (Rushmore studio)
async function golden(page, name, given) {
  const shot = given || await page.screenshot({ type: "png" });
  fs.writeFileSync(path.join(goldenOut, name + ".png"), shot);
  if (opt.writeGolden) { fs.mkdirSync(path.join(SELF, "tests/golden"), { recursive: true }); fs.writeFileSync(path.join(SELF, "tests/golden", name + ".png"), shot); rec("golden", name, "WROTE"); return; }
  const ref = path.join(goldenDir, name + ".png");
  if (!fs.existsSync(ref)) { rec("golden", name, "SKIP", "no golden yet"); return; }
  const frac = await page.evaluate(async (a, b) => {
    const load = (d) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = d; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    if (Math.abs(ia.width / ia.height - ib.width / ib.height) > 0.02) return 1; // aspect change = drift; size tiers are rescaled
    const c = document.createElement("canvas"); c.width = ia.width; c.height = ia.height; const g = c.getContext("2d");
    g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data;
    g.clearRect(0, 0, c.width, c.height); g.drawImage(ib, 0, 0, c.width, c.height); const db = g.getImageData(0, 0, c.width, c.height).data;
    let bad = 0; for (let i = 0; i < da.length; i += 4) { const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]); if (d > 48) bad++; }
    return bad / (da.length / 4);
  }, "data:image/png;base64," + Buffer.from(shot).toString("base64"), "data:image/png;base64," + fs.readFileSync(ref).toString("base64"));
  rec("golden", name, frac <= GOLDEN_TOL ? "PASS" : (GOLDEN_STRICT ? "FAIL" : "DRIFT"), (frac * 100).toFixed(2) + "% pixels drifted (tolerance " + GOLDEN_TOL * 100 + "%)");
}


// ---------- outdoor prop inventory (added Dec 15, 2026 after v83j hid 1,005 outdoor meshes to pass the draw budget)
// Coverage = visible triangles inside play range, counting every instance of an InstancedMesh and the
// triangles of merged/batched geometry, so batching or instancing does not read as missing content.
const INV_RANGE = 60;
const INV_RANGES = [60, 100, 140]; // coverage is checked at three ranges so a trim ranked by the 60 m window cannot hide far content
const INV_FN = function (RANGE) {
  const C = window.CaptainAdventure; const V = C.camera.position.constructor;
  const vis = (o) => { let q = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; };
  const cap = C.captain.position; const anchors = []; let cover = 0;
  const m4 = new (C.camera.matrixWorld.constructor)(); const wp = new V(); const tmp = new V();
  const chain = (o) => { const c = []; let q = o; while (q && q !== C.scene) { if (q.name) c.push(q.name); q = q.parent; } return c.join("<"); };
  C.scene.updateMatrixWorld(true);
  C.scene.traverse((o) => {
    if (!(o.isMesh || o.isInstancedMesh) || o.isPoints || !o.geometry || !o.geometry.attributes.position || !vis(o)) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    if (!ms.some((m) => m && m.visible !== false && m.colorWrite !== false && !(m.transparent && m.opacity < 0.05))) return;
    const nm = chain(o); if (/shadow|snow|flake|cloud|smoke|dust|spark|particle/i.test(nm) || (o.userData && o.userData.v82shadow)) return;
    const g = o.geometry; const pos = g.attributes.position; const col = g.attributes.color;
    const tris = g.index ? g.index.count / 3 : pos.count / 3;
    const mat = ms[0]; const mcol = mat && mat.color ? mat.color.getHexString() : "-";
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4); m4.premultiply(o.matrixWorld); wp.setFromMatrixPosition(m4);
        const sc = new V().setFromMatrixScale(m4); if (sc.x < 0.01 && sc.y < 0.01) continue; // parked instance
        if (Math.hypot(wp.x - cap.x, wp.z - cap.z) > RANGE) continue;
        cover += tris; anchors.push([wp.x, wp.y, wp.z, mcol, nm]);
      }
      return;
    }
    if (!g.boundingSphere) g.computeBoundingSphere();
    const bs = g.boundingSphere; const c = bs.center.clone().applyMatrix4(o.matrixWorld);
    const big = bs.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) > 25;
    // JOH-14 merged home/island rocks and grass into batches whose radius is often <= 25 m.
    // Sample those vertices so key-prop matching still sees each rock, not one batch centroid.
    const merged = big || nm === "pack-static" || /merged/.test(nm) || /(^|<)v50-rock|(^|<)v50-grass/.test(nm);
    if (!big && Math.hypot(c.x - cap.x, c.z - cap.z) > RANGE) return;
    let inside = 0, total = 0; const step = Math.max(1, Math.floor(pos.count / 400));
    for (let k = 0; k < pos.count; k += step) { tmp.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld); total++; if (!big || Math.hypot(tmp.x - cap.x, tmp.z - cap.z) <= RANGE) inside++; }
    const frac = big ? inside / Math.max(1, total) : 1;
    if (frac <= 0) return;
    cover += tris * frac;
    if (!merged) { anchors.push([c.x, c.y, c.z, mcol, nm]); return; }
    const seen = new Set(); const st2 = Math.max(1, Math.floor(pos.count / 6000));
    for (let k = 0; k < pos.count; k += st2) {
      tmp.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld); if (Math.hypot(tmp.x - cap.x, tmp.z - cap.z) > RANGE) continue;
      const key = Math.round(tmp.x / 0.5) + "," + Math.round(tmp.y / 0.5) + "," + Math.round(tmp.z / 0.5); if (seen.has(key)) continue; seen.add(key);
      const vc = col ? new mat.color.constructor().setRGB(col.getX(k), col.getY(k), col.getZ(k)).getHexString() : mcol;
      anchors.push([tmp.x, tmp.y, tmp.z, vc, nm]);
    }
  });
  return { cover: Math.round(cover), anchors, cap: cap.toArray().map((x) => +x.toFixed(2)) };
};

// ---------- ground-layer and flat-plane guards (added Dec 15, 2026 after v83j r3 passed the 60 m props check while the island ground at z=-63 vanished and the hidden v50Roof plane showed on the sand)
// Downward rays over the home sand, the 8 ring islands and the 3 far islands. A sample is "grounded" when a visible
// mesh has a surface between y -0.25 and 2.6 there (water and shallows sit at -0.5 or lower), whether that surface is
// the original mesh, a merged pack-static chunk or an instanced copy. Sites come from the baseline.
const GROUND_FN = function (sites) {
  const C = window.CaptainAdventure; const V = C.camera.position.constructor;
  const vis = (o) => { let q = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; };
  C.scene.updateMatrixWorld(true);
  const meshes = []; const planes = [];
  C.scene.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position || !vis(o)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!mats.some((m) => m && m.visible !== false && m.colorWrite !== false && !(m.transparent && m.opacity < 0.5))) return;
    meshes.push(o);
  });
  const hitY = (m, x, z, out) => {
    const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox.clone().applyMatrix4(m.matrixWorld);
    if (x < bb.min.x - 0.1 || x > bb.max.x + 0.1 || z < bb.min.z - 0.1 || z > bb.max.z + 0.1) return;
    const pos = g.attributes.position, idx = g.index; const n = idx ? idx.count : pos.count;
    const a = new V(), b = new V(), c = new V();
    const mats = [];
    if (m.isInstancedMesh) { const m4 = new m.matrixWorld.constructor(); for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, m4); m4.premultiply(m.matrixWorld); mats.push(m4); } } else mats.push(m.matrixWorld);
    for (const M of mats) for (let i = 0; i < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(M); b.fromBufferAttribute(pos, i1).applyMatrix4(M); c.fromBufferAttribute(pos, i2).applyMatrix4(M);
      const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(d) < 1e-12) continue;
      const l1 = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d; const l2 = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d; const l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      out.push({ y: l1 * a.y + l2 * b.y + l3 * c.y, m, i0 });
    }
  };
  // identity of the TOP surface at a sample: water-class (name says water, or colour is blue/teal) vs land (sand, grass, court, deck)
  const waterTop = (h) => {
    const m = h.m; const mt = Array.isArray(m.material) ? m.material[0] : m.material; let nm = ""; let q = m;
    while (q && q !== C.scene) { nm += " " + (q.name || ""); q = q.parent; }
    if (/water|lagoon|ocean|moat/i.test(nm)) return true;
    const col = m.geometry.attributes.color; let r, g, b;
    if (col) { r = col.getX(h.i0); g = col.getY(h.i0); b = col.getZ(h.i0); } else if (mt && mt.color) { r = mt.color.r; g = mt.color.g; b = mt.color.b; } else return false;
    return b > r + 0.12 && b >= g - 0.06;
  };
  const offs = []; for (let dx = -14; dx <= 14; dx += 4) for (let dz = -14; dz <= 14; dz += 4) if (dx * dx + dz * dz <= 196) offs.push([dx, dz]);
  const res = {};
  for (const st of sites) {
    let grounded = 0; let water = 0;
    for (const [dx, dz] of offs) {
      const hs = []; for (const m of meshes) hitY(m, st.x + dx, st.z + dz, hs);
      const land = hs.filter((h) => h.y >= -0.25 && h.y <= 2.6).sort((p, q) => q.y - p.y);
      if (land.length) { grounded++; if (waterTop(land[0])) water++; }
    }
    res[st.name] = { grounded, samples: offs.length, water };
  }
  // source identity: every ground slab (>= 8 m wide, <= 1.2 m thick, top between -0.15 and 0.5 m) under each site, whatever its visibility or packing
  const slabs = [];
  C.scene.traverse((m) => {
    if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position || /^pack-static/.test(m.name || "")) return;
    const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const bb = g.boundingBox.clone().applyMatrix4(m.matrixWorld);
    const sx = bb.max.x - bb.min.x, sz = bb.max.z - bb.min.z, sy = bb.max.y - bb.min.y;
    if (sx < 8 || sz < 8 || sy > 1.2 || bb.max.y < -0.15 || bb.max.y > 0.5) return;
    const ch = []; let q = m; while (q && q !== C.scene) { ch.push(q.name || "-"); q = q.parent; }
    const mt = Array.isArray(m.material) ? m.material[0] : m.material;
    if (mt && mt.color && mt.color.getHexString() === "ffffff") return; // animated white foam rings come and go with the wave phase
    slabs.push({ bb, key: ch.slice(0, 2).join("<") + "|" + (g.index ? g.index.count / 3 : g.attributes.position.count / 3) + "|" + (mt && mt.color ? mt.color.getHexString() : "?") + "|" + Math.round(sx) + "x" + Math.round(sz) });
  });
  const src = {};
  for (const st of sites) src[st.name] = slabs.filter((s) => st.x >= s.bb.min.x && st.x <= s.bb.max.x && st.z >= s.bb.min.z && st.z <= s.bb.max.z).map((s) => s.key).sort();
  // flat planes: visible, near-horizontal, thin (<= 0.3 m), radius >= 20 m, >= 1000 tris, lying within 0.2 m of the sand top (y 0.08)
  C.scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position || !vis(o)) return;
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    const e = o.matrixWorld.elements; const sc = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
    const rad = g.boundingSphere.radius * sc; if (rad < 20) return;
    // only large flat overlay planes (the v50Roof 50x50 m plane has 3072 tris); small animated lagoon/sand patches and merged chunks vary run to run
    const n0 = g.index ? g.index.count / 3 : g.attributes.position.count / 3; if (n0 < 1000 || o.name === "pack-static" || /^v35-merged/.test(o.name || "")) return;
    g.computeBoundingBox(); const bb = g.boundingBox.clone().applyMatrix4(o.matrixWorld);
    if (bb.max.y - bb.min.y > 0.3) return;
    if (bb.max.y < 0.08 - 0.2 || bb.min.y > 0.08 + 0.2) return;
    const n = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    planes.push({ key: (o.name || "-") + "|" + n + "|" + [(bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2].map((v) => Math.round(v)).join(",") , rad: +rad.toFixed(1), tris: n, ud: Object.keys(o.userData || {}).join("|") });
  });
  return { sites: res, planes, src };
};
// Small-prop classes counted within RANGE of Captain. "rendered" = the mesh is visible, or it was merged into a pack-static chunk (v83packed:
// its own visible getter is false by design, the chunk draws it). A trim that drops a class without packing it lowers "rendered".
const CLS_FN = function (RANGE) {
  const C = window.CaptainAdventure; const cap = C.captain.position;
  const vis = (o) => { let q = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; };
  const cls = { flowers: /-flower|petal/i, wreaths: /-wreath/i, ropes: /-rope/i, rails: /-rail/i, palms: /-palm/i };
  const out = {}; for (const k in cls) out[k] = { n: 0, rendered: 0 };
  C.scene.updateMatrixWorld(true);
  C.scene.traverse((o) => {
    if (!o.isMesh || /^pack-static/.test(o.name || "")) return;
    const e = o.matrixWorld.elements; if (Math.hypot(e[12] - cap.x, e[14] - cap.z) > RANGE) return;
    let nm = ""; let q = o; while (q && q !== C.scene) { nm += "<" + (q.name || ""); q = q.parent; }
    const w = o.isInstancedMesh ? o.count : 1; const ok = vis(o) || !!(o.userData && o.userData.v83packed);
    for (const k in cls) if (cls[k].test(nm)) { out[k].n += w; if (ok) out[k].rendered += w; }
  });
  return out;
};
// Drawn-source inventory (added after v83j r5): every mesh of >= 500 tris within RANGE of Captain that 1ac9cd4 actually DRAWS must still be
// drawn. "Drawn" = visible through its parents, or merged into a pack-static chunk (v83packed on trees that set it; on older trees a locked
// visible getter that is not an fxPart). Catches unnamed content such as the 19,704-tri home flower-field blob that r4/r5 hid before packing.
const DRAWN_FN = function (RANGE) {
  const C = window.CaptainAdventure; const cap = C.captain.position; C.scene.updateMatrixWorld(true);
  const vis = (o) => { let q = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; };
  let hasV83 = false; C.scene.traverse((o) => { if (o.userData && o.userData.v83packed) hasV83 = true; });
  const drawn = []; const hidden = [];
  C.scene.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position || o.name === "pack-static") return;
    if (o.userData && o.userData.fxPart) return;
    let nm = ""; let q = o; while (q && q !== C.scene) { nm += "<" + (q.name || "-"); q = q.parent; }
    if (/snow|cloud|smoke|spray|wake|splash|captain|lib-|mon-|arch-|rush|hall|interior/i.test(nm)) return;
    const g = o.geometry; const tris = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); if (tris < 500) return;
    if (!g.boundingSphere) g.computeBoundingSphere(); const c = g.boundingSphere.center; const e = o.matrixWorld.elements;
    const wx = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12], wz = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
    if (Math.hypot(wx - cap.x, wz - cap.z) > RANGE) return;
    const d = Object.getOwnPropertyDescriptor(o, "visible"); const packed = hasV83 ? !!(o.userData && o.userData.v83packed) : !!(d && d.get);
    // JOH-152: motorboat boot/sheer rails bob with the hull. The SE boat boot rail sits on the 4 m
    // bucket edge (~49.77, 58.08), so -<-|528|48,56 flipped to 48,60 across runs. 8 m buckets for these named rails only.
    const step = /^mb-(boot|sheer)-[sp]$/.test(o.name || "") ? 8 : 4;
    const key = nm.slice(1).split("<").slice(0, 2).join("<") + "|" + Math.round(tris) + "|" + Math.round(wx / step) * step + "," + Math.round(wz / step) * step;
    (vis(o) || packed ? drawn : hidden).push(key);
  });
  return { drawn: drawn.sort(), hidden: hidden.sort() };
};
// Mode-scoped scenery guard (added after v83j r6): meshes that belong to a mini-game (Blue Flame salt flat / race track: parent v82-bf-scenery,
// names track-*, v82-salt, v82-bf-*) must not be drawn in the home world beyond what 1ac9cd4 already draws.
// "Drawn" is decided by geometry, not by flags: chain-visible, or the mesh's first and middle vertices (world space) are found inside a visible
// pack-static chunk. r6 packed 2 extra Blue Flame salt-palm trunks into home chunks. (The base already draws the track/salt discs over the lagoon; that is a separate base bug.)
const MODE_FN = function () {
  const C = window.CaptainAdventure; C.scene.updateMatrixWorld(true);
  const vis = (o) => { let q = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; };
  const chunks = []; C.scene.traverse((o) => { if (o.isMesh && o.name === "pack-static" && vis(o)) chunks.push(o); });
  const keys = new Map(); for (const ch of chunks) { const P = ch.geometry.attributes.position; const e = ch.matrixWorld.elements;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14]; keys.set(Math.round(wx * 50) + "," + Math.round(wy * 50) + "," + Math.round(wz * 50), 1); } }
  const inChunk = (o) => { const P = o.geometry.attributes.position; if (!P || !P.count) return false; const e = o.matrixWorld.elements; let hit = 0;
    for (const i of [0, Math.floor(P.count / 2)]) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
      let f = false; for (let dx = -1; dx <= 1 && !f; dx++) for (let dy = -1; dy <= 1 && !f; dy++) for (let dz = -1; dz <= 1 && !f; dz++) if (keys.has((Math.round(wx * 50) + dx) + "," + (Math.round(wy * 50) + dy) + "," + (Math.round(wz * 50) + dz))) f = true; if (f) hit++; }
    return hit === 2; };
  const drawn = [];
  C.scene.traverse((o) => {
    if (!o.isMesh || o.name === "pack-static" || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
    let nm = ""; let q = o; while (q && q !== C.scene) { nm += "<" + (q.name || "-"); q = q.parent; }
    const scoped = /<v82-bf-scenery|^<track-|^<v82-salt|^<v82-bf-/.test(nm);
    if (!scoped) return;
    const d = Object.getOwnPropertyDescriptor(o, "visible"); const live = !(d && d.get) && vis(o);
    if (live || inChunk(o)) { const g = o.geometry; const tris = (g.index ? g.index.count : g.attributes.position.count) / 3; if (!g.boundingSphere) g.computeBoundingSphere(); const c = g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
      drawn.push(nm.slice(1).split("<").slice(0, 2).join("<") + "|" + Math.round(tris) + "|" + Math.round(c.x / 4) * 4 + "," + Math.round(c.z / 4) * 4); }
  });
  return drawn.sort();
};
// share of deep-sea (teal-blue water) pixels in the lower 45% of a screenshot (what a child sees under and around Captain)
// sea teal-blue only: a blue tennis court (b-g ~80) or pale turquoise shallows (b < g) do not count
const PIX_FN = function (b64) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => { const cv = document.createElement("canvas"); cv.width = im.width; cv.height = im.height; const x = cv.getContext("2d"); x.drawImage(im, 0, 0);
      const y0 = Math.floor(im.height * 0.55); const d = x.getImageData(0, y0, im.width, im.height - y0).data; let w = 0, n = 0;
      for (let i = 0; i < d.length; i += 16) { const r = d[i], g = d[i + 1], b = d[i + 2]; n++; if (b > r + 80 && b - g >= 10 && b - g <= 60 && b > 110) w++; }
      res(w / n); };
    im.src = "data:image/png;base64," + b64;
  });
};
const HOLD_SITES = [{ name: "ring N", x: 0, z: -63 }, { name: "ring E", x: 62, z: -2 }, { name: "ring S", x: 1, z: 62 }, { name: "ring SW", x: -42, z: 44 }, { name: "ring NW", x: -44, z: -45 }];
const rgb = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
function propInventory(inv, base) {
  const drop = 1 - inv.cover / base.cover;
  const missing = {}; const total = {};
  for (const k of base.keys) {
    total[k.kind] = (total[k.kind] || 0) + 1;
    const kc = rgb(k.color);
    const found = inv.anchors.some((a) => Math.hypot(a[0] - k.x, a[1] - k.y, a[2] - k.z) <= 0.8 && a[3] !== "-" && Math.hypot(...rgb(a[3]).map((v, i) => v - kc[i])) <= 48);
    if (!found) missing[k.kind] = (missing[k.kind] || 0) + 1;
  }
  return { drop, missing, total };
}
const specData = {};
// 1) outdoor live loop + goldens of outdoor cameras
{
  const page = await openPage(VIEW.w, VIEW.h);
  await bootGood(page, VIEW.pr, "outdoor");
  budget("outdoor start (live loop, 1194x834 @0.75)", await liveInfo(page)); specData.outLow = (await liveInfo(page)).peakDraws;
  const badgeLive = await page.evaluate(() => !!document.getElementById("staging-badge"));
  rec("live", "no STAGING badge on a non-staging path (live site unchanged)", badgeLive ? "FAIL" : "PASS");
  await golden(page, "outdoor-start");
  {
    const invs = {};
    for (const R of INV_RANGES) invs[R] = await page.evaluate("(" + INV_FN.toString() + ")(" + R + ")");
    const inv = invs[INV_RANGE];
    const bf = path.join(SELF, "tests/baselines/outdoor-props.json");
    const GROUND_SITES = [{ name: "home", x: 0, z: 0 }, { name: "ring N", x: 0, z: -63 }, { name: "ring NE", x: 45, z: -44 }, { name: "ring E", x: 62, z: -2 }, { name: "ring SE", x: 44, z: 44 }, { name: "ring S", x: 1, z: 62 }, { name: "ring SW", x: -42, z: 44 }, { name: "ring W", x: -63, z: 0 }, { name: "ring NW", x: -44, z: -45 }, { name: "far turtle", x: 149, z: 283 }, { name: "far pirate", x: -266, z: 164 }, { name: "far parrot", x: -193, z: -258 }];
    const gp = await page.evaluate("(" + GROUND_FN.toString() + ")(" + JSON.stringify(GROUND_SITES) + ")");
    const cls60 = await page.evaluate("(" + CLS_FN.toString() + ")(60)");
    const drawn140 = await page.evaluate("(" + DRAWN_FN.toString() + ")(140)");
    const modeDrawn = await page.evaluate("(" + MODE_FN.toString() + ")()");
    if (opt.writeProps) {
      const keys = [];
      for (const a of inv.anchors) {
        const k = a[4]; let kind = null;
        if (k.startsWith("v50-buoy")) kind = "buoy";
        else if (k.startsWith("v50-rock")) kind = "beach rocks";
        else if (k.startsWith("v50-grass")) kind = "grass patches";
        else if (k === "" && Math.abs(a[0] - 3.5) < 0.1 && Math.abs(a[1] - 2.5) < 0.1) kind = "flag pole";
        else if (k === "" && a[3] === "14336b" && Math.abs(a[2] - 2.5) < 0.1) kind = "flag";
        else if (k === "" && Math.abs(a[0] + 6.03) < 0.1 && Math.abs(a[2] - 14.55) < 0.1) kind = "post";
        if (kind) keys.push({ kind, x: +a[0].toFixed(2), y: +a[1].toFixed(2), z: +a[2].toFixed(2), color: a[3] });
      }
      const cover = {}; for (const R of INV_RANGES) cover[R] = invs[R].cover;
      const ground = {}; for (const st of GROUND_SITES) ground[st.name] = { x: st.x, z: st.z, ...gp.sites[st.name] };
      fs.mkdirSync(path.dirname(bf), { recursive: true });
      fs.writeFileSync(bf, JSON.stringify({ source: "1ac9cd4 outdoor start; coverage at 60/100/140 m around Captain; ground = downward-ray samples with a visible surface at y -0.25..2.6", cover: inv.cover, coverByRange: cover, keys, groundSites: ground, groundSrc: gp.src, propClasses60: cls60, drawn140: drawn140.drawn, modeDrawn, flatPlanes: gp.planes }, null, 1) + "\n");
      console.log("WROTE  tests/baselines/outdoor-props.json cover " + JSON.stringify(cover) + " keys " + keys.length + " planes " + gp.planes.length);
    }
    if (!fs.existsSync(bf)) rec("props", "outdoor prop inventory", "FAIL", "missing tests/baselines/outdoor-props.json");
    else {
      const base = JSON.parse(fs.readFileSync(bf, "utf8"));
      const r = propInventory(inv, base);
      const miss = Object.entries(r.missing).map(([k, n]) => k + " " + n + "/" + r.total[k]);
      const ranges = []; let rangeBad = false;
      for (const R of INV_RANGES) {
        const bc = base.coverByRange ? base.coverByRange[R] : (R === 60 ? base.cover : null);
        if (bc == null) { ranges.push(R + " m: no baseline"); rangeBad = true; continue; }
        const d = 1 - invs[R].cover / bc; if (d > 0.05) rangeBad = true;
        ranges.push(R + " m " + invs[R].cover + "/" + bc + " (" + (d >= 0 ? "-" : "+") + Math.abs(d * 100).toFixed(1) + "%)");
      }
      const bad = rangeBad || miss.length > 0;
      rec("props", "outdoor start: visible content within 60, 100 and 140 m stays within 5% of 1ac9cd4 and every key prop is present", bad ? "FAIL" : "PASS",
        "coverage " + ranges.join(", ") + (miss.length ? "; missing: " + miss.join(", ") : "; all " + base.keys.length + " key props present"));
      // ground-layer guard
      if (!base.groundSites) rec("ground", "ground-layer guard", "FAIL", "baseline has no groundSites (re-record with --write-prop-baseline)");
      else {
        const lost = []; const rows = [];
        for (const [name, b] of Object.entries(base.groundSites)) {
          const now = gp.sites[name] || { grounded: 0, samples: b.samples };
          rows.push(name + " " + now.grounded + "/" + b.grounded);
          if (b.grounded >= 4 && now.grounded < b.grounded * 0.7) lost.push(name + " " + now.grounded + "/" + b.samples + " grounded (baseline " + b.grounded + ")");
        }
        rec("ground", "every ground/island site that has ground in 1ac9cd4 keeps it (downward rays, home + 8 ring islands + 3 far islands)", lost.length ? "FAIL" : "PASS", lost.length ? "ground lost: " + lost.join("; ") : "grounded samples now/baseline: " + rows.join(", "));
      }
      // top-surface identity: the highest surface under each grounded sample must not turn into water, and every ground slab (by name, tris, colour, footprint) must still exist
      if (!base.groundSrc) rec("groundid", "ground identity guard", "FAIL", "baseline has no groundSrc (re-record with --write-prop-baseline)");
      else {
        const wet = []; const gone = [];
        for (const [name, b] of Object.entries(base.groundSites)) {
          const now = gp.sites[name]; if (!now || b.grounded < 4) continue;
          const bw = b.water || 0; if (now.water > bw + Math.ceil(b.samples * 0.25)) wet.push(name + " water-top " + now.water + "/" + now.grounded + " (baseline " + bw + "/" + b.grounded + ")");
        }
        for (const [name, keys] of Object.entries(base.groundSrc)) {
          const have = new Set(gp.src[name] || []); const miss = keys.filter((k) => !have.has(k));
          if (miss.length) gone.push(name + " lost " + miss.length + ": " + miss.slice(0, 3).join("; "));
        }
        rec("groundid", "ground identity: top surface stays land (no water/pier layer over a baseline island) and every baseline ground slab still exists (home + 8 ring + 3 far sites)", wet.length || gone.length ? "FAIL" : "PASS",
          wet.length || gone.length ? (wet.length ? "water on top: " + wet.join("; ") + ". " : "") + (gone.length ? "slabs gone: " + gone.join(" | ") : "") : "top surfaces stay land and " + Object.values(base.groundSrc).reduce((a, k) => a + k.length, 0) + " baseline ground slabs present");
      }
      // small-prop classes at 60 m
      if (!base.propClasses60) rec("propclass", "small-prop class guard", "FAIL", "baseline has no propClasses60 (re-record with --write-prop-baseline)");
      else {
        const bad2 = []; const rows2 = [];
        for (const [k, b] of Object.entries(base.propClasses60)) {
          const n = cls60[k] || { n: 0, rendered: 0 }; rows2.push(k + " " + n.rendered + "/" + b.rendered);
          if (n.rendered < b.rendered * 0.9 || n.n < b.n * 0.9) bad2.push(k + " rendered " + n.rendered + "/" + b.rendered + " (present " + n.n + "/" + b.n + ")");
        }
        rec("propclass", "small props within 60 m (flowers+petals, wreaths, ropes, rails, palms): rendered count stays within 10% of 1ac9cd4", bad2.length ? "FAIL" : "PASS", bad2.length ? "dropped: " + bad2.join("; ") : "rendered now/baseline: " + rows2.join(", "));
      }
      // drawn-source inventory
      if (!base.drawn140) rec("drawn", "drawn-source guard", "FAIL", "baseline has no drawn140 (re-record with --write-prop-baseline)");
      else {
        const nowD = new Set(drawn140.drawn); const nowH = new Set(drawn140.hidden);
        const lost = base.drawn140.filter((k) => !nowD.has(k)).map((k) => k + (nowH.has(k) ? " (hidden)" : " (absent)"));
        rec("drawn", "every mesh >= 500 tris within 140 m that 1ac9cd4 draws (visible or packed) is still drawn", lost.length ? "FAIL" : "PASS",
          lost.length ? lost.length + " no longer drawn: " + lost.slice(0, 24).join("; ") : base.drawn140.length + " baseline meshes all drawn");
      }
      // mode-scoped scenery guard
      if (!base.modeDrawn) rec("mode", "mode-scoped scenery guard", "FAIL", "baseline has no modeDrawn (re-record with --write-prop-baseline)");
      else {
        const known = new Set(base.modeDrawn); const extra = modeDrawn.filter((k) => !known.has(k));
        rec("mode", "mini-game scenery (Blue Flame salt flat and scenery group, race track) drawn in the home world does not grow beyond 1ac9cd4", extra.length ? "FAIL" : "PASS",
          extra.length ? extra.length + " newly drawn in home: " + extra.slice(0, 10).join("; ") : modeDrawn.length + " drawn (all in the 1ac9cd4 baseline: " + base.modeDrawn.length + ")");
      }
      // flat-plane z-fight guard
      if (!base.flatPlanes) rec("planes", "flat-plane guard", "FAIL", "baseline has no flatPlanes (re-record with --write-prop-baseline)");
      else {
        const known = new Set(base.flatPlanes.map((q) => q.key));
        const extra = gp.planes.filter((q) => !known.has(q.key));
        rec("planes", "no flat plane within 0.2 m of the sand top becomes newly visible (coplanar z-fight, e.g. the v50Roof 50x50 plane)", extra.length ? "FAIL" : "PASS",
          extra.length ? "newly visible: " + extra.map((q) => q.key + " r" + q.rad + " [" + q.ud + "]").join("; ") : gp.planes.length + " visible flat plane(s), all in the 1ac9cd4 baseline");
      }
    }
  }
  const veh = await page.evaluate(() => { const C = window.CaptainAdventure; if (!C.enterVehicle) return false; try { C.enterVehicle("motorboat", true); return true; } catch (e) { return false; } });
  if (veh) { await sleep(3000); budget("boat camera (live loop)", await liveInfo(page)); /* no golden: the boat spawns on island sand and its toast/wake vary run to run (47% drift); add one after a pinned on-water spawn exists */ }
  // rushmore hill spec data (front view 60 m)
  specData.hill = await page.evaluate(() => {
    const C = window.CaptainAdventure; const r = window.CAV82 && window.CAV82.rushmore && window.CAV82.rushmore(); if (!r) return null;
    const g = r.getObjectByName("rushmore-glb"); const ms = C.scene.getObjectByName("v51-massif"); if (!ms) return null;
    const V = C.camera.position.constructor; const v = new V(); ms.updateWorldMatrix(true, false);
    let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; const p = ms.geometry.attributes.position;
    for (let k = 0; k < p.count; k += 3) { v.fromBufferAttribute(p, k).applyMatrix4(ms.matrixWorld); ["x", "y", "z"].forEach((q, i) => { a[i] = Math.min(a[i], v[q]); b[i] = Math.max(b[i], v[q]); }); }
    const tc = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 + 4, z: (a[2] + b[2]) / 2 }; const yaw = r.rotation.y;
    const cam = C.camera; cam.position.set(tc.x + Math.sin(yaw) * 60, 3.5, tc.z + Math.cos(yaw) * 60); cam.lookAt(tc.x, tc.y, tc.z); cam.updateMatrixWorld(true);
    if (!g) return { glb: false };
    let lo = 9, hi = -9; g.updateMatrixWorld(true);
    g.traverse((o) => { if (!o.isMesh) return; const q = o.geometry.attributes.position; for (let k = 0; k < q.count; k += 7) { v.fromBufferAttribute(q, k).applyMatrix4(o.matrixWorld).project(cam); if (v.z < 1) { lo = Math.min(lo, v.x); hi = Math.max(hi, v.x); } } });
    return { glb: true, frac: (Math.min(1, hi) - Math.max(-1, lo)) / 2, cropped: lo < -1 || hi > 1 };
  });
  allErrors.push(...page.__errs.map((e) => "outdoor: " + e));
  await page.close();
}
// 1c) hold-out cameras: Captain teleported to ring islands N, E, S, SW, NW, camera 3.2 m up and 4.5 m out, two yaws; share of deep-sea blue in the lower 45% of the frame
{
  const page = await openPage(VIEW.w, VIEW.h);
  await bootGood(page, VIEW.pr, "hold-out");
  await page.evaluate(() => { const C = window.CaptainAdventure; const r = C.renderer; const orig = r.render.bind(r); window.__hold = 0;
    r.render = function (s, c) { if (c === C.camera) { const q = C.captain.position; const y = window.__hold; c.position.set(q.x + Math.sin(y) * 4.5, q.y + 3.2, q.z + Math.cos(y) * 4.5); c.lookAt(q.x - Math.sin(y) * 6, q.y - 1.5, q.z - Math.cos(y) * 6); c.updateMatrixWorld(true); } return orig(s, c); }; });
  const holdNow = {}; const farNow = {};
  for (const st of HOLD_SITES) {
    await page.evaluate((x, z) => { const C = window.CaptainAdventure; C.captain.position.set(x, C.captain.position.y, z); }, st.x, st.z);
    await sleep(2500);
    const fr = [];
    for (const yaw of [0, Math.PI]) {
      await page.evaluate((y) => { window.__hold = y; }, yaw); await sleep(900);
      const b64 = await page.screenshot({ encoding: "base64" });
      fr.push(await page.evaluate("(" + PIX_FN.toString() + ")(" + JSON.stringify(b64) + ")"));
    }
    holdNow[st.name] = { water: +((fr[0] + fr[1]) / 2).toFixed(3), views: fr.map((v) => +v.toFixed(3)) };
    farNow[st.name] = (await page.evaluate("(" + DRAWN_FN.toString() + ")(400)")).drawn;
  }
  const bf2 = path.join(SELF, "tests/baselines/outdoor-props.json");
  if (opt.writeProps && fs.existsSync(bf2)) { const j = JSON.parse(fs.readFileSync(bf2, "utf8")); j.holdSites = holdNow; j.drawnFar = farNow; fs.writeFileSync(bf2, JSON.stringify(j, null, 1) + "\n"); console.log("WROTE  holdSites " + JSON.stringify(holdNow)); }
  const bj = fs.existsSync(bf2) ? JSON.parse(fs.readFileSync(bf2, "utf8")) : {};
  if (!bj.holdSites) rec("hold", "hold-out camera guard", "FAIL", "baseline has no holdSites (re-record with --write-prop-baseline)");
  else {
    const bad3 = []; const rows3 = [];
    for (const [name, b] of Object.entries(bj.holdSites)) { const n = holdNow[name]; rows3.push(name + " " + (n ? n.water : "?") + " (baseline " + b.water + ")"); if (!n || n.water > b.water + 0.2) bad3.push(name + " deep-sea share " + (n ? n.water : "n/a") + " vs baseline " + b.water); }
    rec("hold", "hold-out cameras at ring N, E, S, SW, NW: deep-sea blue in the lower 45% of the frame stays within +0.20 of 1ac9cd4 (ground under Captain stays land)", bad3.length ? "FAIL" : "PASS", bad3.length ? bad3.join("; ") : rows3.join(", "));
  }
  // far drawn-source guard (added after v83j r6): from each ring site, every >= 500-tri mesh up to 400 m that 1ac9cd4 draws must still be drawn.
  // r6 left 9 of the 22 ring/far tree canopies unpacked; farBits then culled them past 150 m, just outside the 140 m drawn guard.
  if (!bj.drawnFar) rec("drawnfar", "far drawn-source guard", "FAIL", "baseline has no drawnFar (re-record with --write-prop-baseline)");
  else {
    const badF = []; let tot = 0;
    const MOVING = /dolphin|whale|fish|gull|bird|turtle-swim|boat|yacht|vehicle/i;
    for (const [name, keys0] of Object.entries(bj.drawnFar)) { const site = HOLD_SITES.find((h) => h.name === name) || { x: 0, z: 0 };
      // skip moving sea life and anything within 12 m of the Captain (proximity-toggled props such as camera-fade roofs); this guard is about far content
      const keys = keys0.filter((k) => { if (MOVING.test(k)) return false; const xz = k.split("|").pop().split(",").map(Number); return Math.hypot(xz[0] - site.x, xz[1] - site.z) > 12; }); tot += keys.length; const now = new Set(farNow[name] || []); const lost = keys.filter((k) => !now.has(k)); if (lost.length) badF.push(name + " lost " + lost.length + ": " + lost.slice(0, 6).join("; ")); }
    rec("drawnfar", "from ring N, E, S, SW, NW every mesh >= 500 tris within 400 m that 1ac9cd4 draws (visible or packed) is still drawn", badF.length ? "FAIL" : "PASS", badF.length ? badF.join(" | ") : tot + " baseline site-meshes all drawn");
  }
  allErrors.push(...page.__errs.map((e) => "hold-out: " + e));
  await page.close();
}
if (opt.guardsOnly) {
  await browser.close(); server.close();
  const g = results.filter((r) => ["props", "ground", "groundid", "planes", "propclass", "hold", "pack", "drawn", "mode", "drawnfar"].includes(r.group));
  for (const l of PACK_LOG) console.log("pack state: " + l);
  for (const r of g) console.log("  " + r.status.padEnd(5) + " [" + r.group + "] " + r.name.slice(0, 90) + (r.detail ? " — " + r.detail : ""));
  const bad = g.filter((r) => r.status === "FAIL"); console.log("GUARDS: " + (bad.length ? "FAIL (" + bad.map((r) => r.group).join(",") + ")" : "PASS")); process.exit(bad.length ? 1 : 0);
}
// 1b) staging path shows the badge
{
  const page = await openPage(VIEW.w, VIEW.h);
  await page.goto("http://127.0.0.1:" + PORT + "/captain-adventure-staging/index.html?quiet=1", { waitUntil: "domcontentloaded", timeout: 90000 });
  await sleep(1500);
  const has = await page.evaluate(() => !!document.getElementById("staging-badge"));
  rec("live", "STAGING badge shows on a /captain-adventure-staging/ path", has ? "PASS" : "FAIL");
  await page.close();
}
// 2) big frame
{
  const page = await openPage(BIG.w, BIG.h);
  await boot(page, BIG.pr); await sleep(7000);
  budget("outdoor start (live loop, 2732x2048 @1.5)", await liveInfo(page)); specData.outBig = (await liveInfo(page)).peakDraws;
  allErrors.push(...page.__errs.map((e) => "big: " + e));
  await page.close();
}
// 3) interior rooms
for (const room of ROOMS) {
  const page = await openPage(VIEW.w, VIEW.h);
  await boot(page, VIEW.pr);
  const ok = await page.waitForFunction((n) => window[n] && window[n].door && window[n].door(), { timeout: 40000 }, room.mod).then(() => true, () => false);
  if (!ok) { rec("rooms", room.label + " module present", "SKIP", room.mod + " not installed"); await page.close(); continue; }
  await page.evaluate((n) => { const C = window.CaptainAdventure; const M = window[n]; const d = M.door(); if (d.mesh) d.mesh.visible = true; C.captain.position.set(d.x, d.y + 0.2, d.z + 2.2); return M.enter(); }, room.mod);
  await sleep(6000);
  await page.evaluate(() => { document.getElementById("learn-exit")?.click(); document.querySelectorAll("button").forEach((b) => { if (/^Got it$/.test(b.textContent.trim())) b.click(); }); });
  await sleep(1200);
  const bx = await boxesOf(page, room.hero, VIEW.w, VIEW.h);
  rec("rooms", room.label + ": player fully in the entry shot", inside(bx.cap, VIEW.w, VIEW.h) ? "PASS" : "FAIL", JSON.stringify(bx.cap));
  rec("rooms", room.label + ": hero '" + room.hero + "' fully in the entry shot", inside(bx.hero, VIEW.w, VIEW.h) ? "PASS" : "FAIL", JSON.stringify(bx.hero));
  budget(room.label + " (live loop)", await liveInfo(page));
  if (room.golden) {
    if (room.goldenPose) { await page.evaluate((n, f) => window[n][f](), room.mod, room.goldenPose); await sleep(2500); }
    await golden(page, room.golden);
  }
  if (room.mod === "ArchInterior") specData.arch = { hero: bx.hero, compass: await page.evaluate(() => !!window.CaptainAdventure.scene.getObjectByName("arch-compass")), spots: await page.evaluate(() => (window.ArchInterior.spots || []).map((s) => s.id)) };
  if (room.mod === "ArchInterior" && specData.arch.compass) {
    const shot = await page.screenshot({ type: "png", encoding: "base64" });
    specData.arch.compassVis = await page.evaluate(async (png, W, H) => {
      const C = window.CaptainAdventure, cam = C.camera, V = cam.position.constructor, v = new V(); cam.updateMatrixWorld(true);
      const grp = C.scene.getObjectByName("arch-compass"); let a = [9, 9], b = [-9, -9], n = 0;
      const vis = (o) => { let q = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; };
      grp.traverse((o) => { if (!o.isMesh || !o.geometry || !vis(o)) return; o.updateWorldMatrix(true, false); const p = o.geometry.attributes.position; for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld).project(cam); if (v.z > -1 && v.z < 1) { n++; a[0] = Math.min(a[0], v.x); a[1] = Math.min(a[1], v.y); b[0] = Math.max(b[0], v.x); b[1] = Math.max(b[1], v.y); } } });
      if (!n) return { visibleFrac: 0, why: "compass projects nowhere" };
      const box = [Math.max(0, Math.round((a[0] + 1) / 2 * W)), Math.max(0, Math.round((1 - b[1]) / 2 * H)), Math.min(W, Math.round((b[0] + 1) / 2 * W)), Math.min(H - 90, Math.round((1 - a[1]) / 2 * H))]; // bottom 90 px = HUD bar
      const img = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = "data:image/png;base64," + png; });
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; const sx = img.width / W, sy = img.height / H;
      const px = (x, y) => { const i = (Math.round(y * sy) * img.width + Math.round(x * sx)) * 4; return [d[i], d[i + 1], d[i + 2]]; };
      // carpet reference: strips 4-30 px left and right of the bbox, same rows, excluding HUD.
      // The carpet is patterned, so compare colour sets: a pixel is "new" if its quantised colour
      // (12-level bins, +/-1 bin) does not appear in the surrounding carpet. Plain carpet gives ~0.1%;
      // a drawn compass rose gave 6.8% (raised above the floor, Dec 15, 2026).
      const q = (c) => c.map((v) => Math.floor(v / 12));
      const ref = new Set();
      for (let y = box[1]; y < box[3]; y += 2) for (const [x0, x1] of [[box[0] - 30, box[0] - 4], [box[2] + 4, box[2] + 30]]) for (let x = x0; x < x1; x += 2) if (x >= 0 && x < W) ref.add(q(px(x, y)).join(","));
      const known = (c) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d2 = -1; d2 <= 1; d2++) if (ref.has([c[0] + a, c[1] + b, c[2] + d2].join(","))) return true; return false; };
      if (!ref.size || box[2] - box[0] < 4 || box[3] - box[1] < 4) return { visibleFrac: 0, why: "no carpet reference", box };
      let diff = 0, tot = 0;
      for (let y = box[1]; y < box[3]; y += 2) for (let x = box[0]; x < box[2]; x += 2) { tot++; if (!known(q(px(x, y)))) diff++; }
      return { box, visibleFrac: +(diff / Math.max(1, tot)).toFixed(3) };
    }, shot, VIEW.w, VIEW.h);
  }
  if (room.mod === "BellInterior") specData.bell = await page.evaluate("(" + String(function (W, H) {
    const C = window.CaptainAdventure, cam = C.camera, V = cam.position.constructor, v = new V(); let best = null;
    C.scene.traverse((o) => { const m = o.material; if (!o.isMesh || !m || !m.map || !m.map.image || m.map.image.tagName !== "CANVAS" || !o.geometry.parameters || Math.abs((o.geometry.parameters.width || 0) - 2.2) > 0.01) return;
      let a = [9, 9], b = [-9, -9]; o.updateWorldMatrix(true, false); const p = o.geometry.attributes.position;
      for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld).project(cam); a[0] = Math.min(a[0], v.x); a[1] = Math.min(a[1], v.y); b[0] = Math.max(b[0], v.x); b[1] = Math.max(b[1], v.y); }
      best = [Math.round((a[0] + 1) / 2 * W), Math.round((1 - b[1]) / 2 * H), Math.round((b[0] + 1) / 2 * W), Math.round((1 - a[1]) / 2 * H)]; });
    return best ? { plaque: best, margin: Math.min(best[0], best[1], W - best[2], H - best[3]) } : null;
  }) + ")(" + VIEW.w + "," + VIEW.h + ")");
  allErrors.push(...page.__errs.map((e) => room.label + ": " + e));
  await page.close();
}
// 4) lodge rooms (only when the lodge is installed)
{
  const page = await openPage(VIEW.w, VIEW.h);
  await boot(page, VIEW.pr); await sleep(3000);
  const has = await page.evaluate(() => !!(window.HarborLodge && window.HarborLodgeInterior));
  if (!has) rec("rooms", "lodge rooms", "SKIP", "Harbor Lodge not installed");
  else {
    specData.lodge = { rooms: [], errors: 0 };
    const ids = await page.evaluate(() => { const H = window.HarborLodge, C = window.CaptainAdventure; C.state().score = 99999; H.COMPONENTS.forEach((c) => H.buyPart(c.id)); return (window.HarborLodgeInterior.rooms ? window.HarborLodgeInterior.rooms().map((r) => r.id || r) : ["greatroom", "quarters", "guestbunk", "gameroom", "crowsnest", "pool"]); });
    for (const id of ids) {
      await page.evaluate((id) => window.HarborLodgeInterior.enter(id), id); await sleep(2500);
      const bx = await boxesOf(page, null, VIEW.w, VIEW.h);
      const okp = inside(bx.cap, VIEW.w, VIEW.h); specData.lodge.rooms.push(okp);
      rec("rooms", "lodge " + id + ": player fully in the entry shot", okp ? "PASS" : "FAIL", JSON.stringify(bx.cap));
      budget("lodge " + id + " (live loop)", await liveInfo(page));
    }
    specData.lodge.spawn = await page.evaluate(async () => { const H = window.HarborLodge, C = window.CaptainAdventure; if (!H.BOATS || !H.launchBoat) return null; H.BOATS.forEach((b) => H.buyBoat(b.id)); const slip = H.W(H.BH_Z + 3.5, H.BH_X, C.waterY); const b = H.BOATS[0]; H.launchBoat(b.id); await new Promise((r) => setTimeout(r, 1500)); const p = C.VEH[b.veh].obj.position; const d = Math.hypot(p.x - slip.x, p.z - slip.z); const docked = H.boatE(C.VEH[b.veh].obj); return { dist: d, dockedFromSpawn: !!docked }; });
    specData.lodge.errors = page.__errs.length;
  }
  allErrors.push(...page.__errs.map((e) => "lodge: " + e));
  await page.close();
}
// 5) fallback mode for the Rushmore hill (GLB forced to fail)
{
  const page = await openPage(VIEW.w, VIEW.h, "assets/monuments/__missing_on_purpose__.glb");
  await boot(page, VIEW.pr); await sleep(8000);
  specData.fallback = await page.evaluate(() => { const r = window.CAV82 && window.CAV82.rushmore && window.CAV82.rushmore(); if (!r) return null; let heads = 0; r.traverse((o) => { if (o.isMesh && /head|face|president/i.test(o.name || "")) heads++; }); return { heads, tris: (window.__v82rushmore || {}).tris || 0 }; });
  await page.close();
}
// accepted suite cameras (canoe ride, Liberty poses) compared to their goldens
const GOLDEN_ARTIFACTS = { "canoe-rapids": "canoe-rapids/canoe-rapids.png", "canoe-eddy": "canoe-rapids/canoe-eddy.png", "canoe-speed": "arch/canoe-speed.png", "liberty-torch-hall": "liberty/torch-hall.png" }; // liberty/crown.png dropped: the suite does not pin the crowd, drift 0.9-12.6% on one tree
if (!opt.skipSuite) {
  const page = await openPage(VIEW.w, VIEW.h);
  await page.goto("http://127.0.0.1:" + PORT + "/tests/", { waitUntil: "domcontentloaded" }).catch(() => {});
  for (const [name, rel] of Object.entries(GOLDEN_ARTIFACTS)) {
    const f = path.join(art, rel);
    if (fs.existsSync(f)) await golden(page, "suite-" + name, fs.readFileSync(f)); else rec("golden", "suite-" + name, "SKIP", "artifact not produced");
  }
  await page.close();
}
rec("live", "no 404, page error or console error in the live loop", allErrors.length ? "FAIL" : "PASS", allErrors.slice(0, 8).join(" | "));

// ---------- specs (test-first acceptance; open specs are expected-fail and never block)
const CHECKS = {
  "budget.outdoor_draws_400": () => { const v = [specData.outLow, specData.outBig].filter((x) => x != null); return v.length < 2 ? [false, "outdoor draws not measured"] : [v.every((x) => x <= 400), "outdoor peak draws " + v.join(" / ") + " (1194x834 pr 0.75 / 2732x2048 pr 1.5), limit 400"]; },
  "arch.hero_frac_30": () => { const h = specData.arch && specData.arch.hero; return h ? [((h[2] - h[0]) / VIEW.w) >= 0.30, "arch width " + (((h[2] - h[0]) / VIEW.w) * 100).toFixed(1) + "% of frame"] : [false, "no arch hero box"]; },
  "arch.compass_and_clues": () => { const a = specData.arch; if (!a) return [false, "arch room missing"]; const need = ["kiosk_clue", "window_clue", "compass_clue"]; const ok = a.compass && need.every((n) => a.spots.includes(n)); return [ok, "compass " + a.compass + ", spots " + a.spots.join(",")]; },
  "arch.compass_visible": () => { const a = specData.arch; if (!a || !a.compass) return [false, "arch-compass mesh missing"]; const c = a.compassVis; return c ? [c.visibleFrac >= 0.03, (c.visibleFrac * 100).toFixed(1) + "% of pixels in the compass bbox " + JSON.stringify(c.box) + " differ from the surrounding carpet (need >= 3%)" + (c.why ? "; " + c.why : "")] : [false, "compass pixels not measured"]; },
  "bell.plaque_margin_24": () => { const b = specData.bell; return b ? [b.margin >= 24, "plaque " + JSON.stringify(b.plaque) + " margin " + b.margin + " px"] : [false, "plaque not found"]; },
  "rush.hill_faces_40_dock": () => { const h = specData.hill; if (!h || !h.glb) return [false, "hill GLB not loaded"]; return [h.frac >= 0.35 && h.frac <= 0.5 && !h.cropped, "faces " + (h.frac * 100).toFixed(1) + "% of frame" + (h.cropped ? ", cropped" : "")]; },
  "rush.fallback_4_heads": () => { const f = specData.fallback; return f ? [f.heads >= 4, f.heads + " head meshes in fallback, " + f.tris + " tris"] : [false, "no fallback group"]; },
  "rush.glb_unchanged": () => { const base = path.join(tree, "tests/baselines/shared-assets.json"); if (!fs.existsSync(base)) return [false, "no baseline"]; const b = JSON.parse(fs.readFileSync(base, "utf8"))["assets/monuments/rushmore.glb"]; const f = path.join(tree, "assets/monuments/rushmore.glb"); return [!!b && fs.existsSync(f) && b.sha === sha(f), "sha " + (fs.existsSync(f) ? sha(f) : "missing")]; },
  "lodge.captain_in_frame_6rooms": () => { const l = specData.lodge; return l ? [l.rooms.length >= 6 && l.rooms.every(Boolean), l.rooms.filter(Boolean).length + "/" + l.rooms.length + " rooms"] : [null, "lodge not installed"]; },
  "lodge.zero_page_errors": () => { const l = specData.lodge; return l ? [l.errors === 0, l.errors + " errors"] : [null, "lodge not installed"]; },
  "lodge.boat_spawn_in_dock_radius": () => { const s = specData.lodge && specData.lodge.spawn; return s ? [s.dockedFromSpawn, "spawn " + s.dist.toFixed(1) + " m from slip, dock from spawn: " + s.dockedFromSpawn] : [null, "lodge not installed"]; },
};
const specDir = path.join(tree, "specs");
if (fs.existsSync(specDir)) for (const f of fs.readdirSync(specDir).filter((x) => x.endsWith(".json") && x !== "TEMPLATE.json").sort()) {
  const spec = JSON.parse(fs.readFileSync(path.join(specDir, f), "utf8"));
  for (const t of spec.tests || []) {
    const fn = CHECKS[t.check]; let ok = null, detail = "unknown check id";
    if (fn) [ok, detail] = fn();
    const xfail = spec.status !== "accepted";
    let st;
    if (ok === null) st = "SKIP"; else if (ok) st = xfail ? "XPASS" : "PASS"; else st = xfail ? "XFAIL" : "FAIL";
    rec("spec:" + spec.id, t.check, st, detail);
  }
}

await browser.close(); server.close();
// ---------- summary
const blocking = results.filter((r) => r.status === "FAIL");
const count = (s) => results.filter((r) => r.status === s).length;
console.log("\n===== SUMMARY (paste verbatim) =====");
console.log("tree: " + (opt.here ? "working tree" : (opt.repo || "staging") + "@" + (opt.ref || "main")) + (opt.attach ? " + " + opt.attach : ""));
for (const l of PACK_LOG) console.log("pack state: " + l);
console.log("PASS " + count("PASS") + " | FAIL " + count("FAIL") + " | FLAKY " + count("FLAKY") + " | XFAIL " + count("XFAIL") + " | XPASS " + count("XPASS") + " | DRIFT " + count("DRIFT") + " | SKIP " + count("SKIP") + " | OVER-BUDGET " + count("OVER"));
for (const r of results.filter((r) => ["FAIL", "FLAKY", "OVER", "XPASS", "DRIFT"].includes(r.status) || r.group === "budget")) console.log("  " + r.status.padEnd(6) + " [" + r.group + "] " + r.name + (r.detail ? " — " + r.detail : ""));
console.log("RESULT: " + (blocking.length ? "FAIL (" + blocking.length + " blocking)" : "PASS"));
fs.writeFileSync(path.join(work, "clean-tip-report.json"), JSON.stringify({ results, specData }, null, 1));
console.log("report: " + path.join(work, "clean-tip-report.json") + " | screenshots: " + goldenOut);
process.exit(blocking.length ? 1 : 0);
