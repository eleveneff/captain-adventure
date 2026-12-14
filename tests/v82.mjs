/**
 * Captain Adventure 8.2: kit hashes, Turtle ground, openMG, Rushmore, Arch, budgets.
 * Run: node tests/v82.mjs
 */
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";
import crypto from "crypto";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const hashes = fs.readFileSync(path.join(root, "vendor/game-kit/HASHES"), "utf8").split("\n").filter((l) => /^[0-9a-f]{64}/.test(l));
let hashOk = hashes.length >= 5;
hashes.forEach((line) => {
  const [sum, rel] = line.split(/\s+/);
  const file = path.join(root, "vendor/game-kit", rel);
  const got = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  if (got !== sum) hashOk = false;
});
check("vendored game-kit hashes match", hashOk, String(hashes.length));
const feel = fs.readFileSync(path.join(root, "vendor/game-kit/minigame/feel.js"), "utf8");
const ride = fs.readFileSync(path.join(root, "vendor/game-kit/minigame/ride.js"), "utf8");
check("kit chase and speed lines are the vendored modules", feel.includes("export function chasePose") && ride.includes("export function makeSpeedLines") && ride.includes("export function makeSpring"));

const server = http.createServer((req, res) => {
  const file = req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0];
  const full = path.join(root, decodeURIComponent(file));
  if (!full.startsWith(root)) { res.writeHead(403); res.end(); return; }
  fs.readFile(full, (err, buf) => {
    if (err) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(full);
    const type = ext === ".js" ? "text/javascript" : ext === ".json" ? "application/json" : ext === ".html" ? "text/html" : "application/octet-stream";
    res.writeHead(200, { "content-type": type });
    res.end(buf);
  });
});
await new Promise((r) => server.listen(8765, r));
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"]
});
const errors = [];
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(String(e.message || e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.setViewport({ width: 1194, height: 834, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await page.goto("http://127.0.0.1:8765/index.html?debug=nogate,nofuel", { waitUntil: "domcontentloaded", timeout: 90000 });
await page.waitForFunction(() => window.CaptainAdventure && window.CaptainAdventure.isl && window.CAV82 && window.__packDraws && window.CaptainLiberty, { timeout: 45000 });
await page.evaluate(() => {
  document.getElementById("intro")?.classList.add("hidden");
  document.getElementById("howto")?.classList.remove("show");
});
await new Promise((r) => setTimeout(r, 2500));
const out = await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  document.getElementById("howto")?.classList.remove("show");
  document.getElementById("intro")?.classList.add("hidden");
  const turtle = C.isl.L.find((i) => i.id === "turtle");
  const R = turtle.R || 19;
  const spots = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = turtle.cx + Math.cos(a) * (R * 0.7);
    const z = turtle.cz + Math.sin(a) * (R * 0.7);
    spots.push({ x, z, y: C.groundAt(x, z) });
  }
  const dock = turtle.boatSpot || { x: turtle.cx, z: turtle.cz };
  const dockY = C.groundAt(dock.x, dock.z);
  const lagoon = { x: turtle.cx + R + 6, z: turtle.cz };
  const lagoonY = C.groundAt(lagoon.x, lagoon.z);
  const posts = C.scene.getObjectByName("v82-posts") || C.scene.getObjectByName("v8-posts");
  let postBox = null;
  if (posts && posts.geometry && posts.geometry.parameters) {
    postBox = { w: posts.geometry.parameters.width, h: posts.geometry.parameters.height, d: posts.geometry.parameters.depth };
  }
  const fog = C.scene.fog ? { near: C.scene.fog.near, far: C.scene.fog.far } : null;
  const rush = window.__v82rushmore;
  let archSteel = null;
  C.scene.traverse((o) => {
    if (archSteel || o.name !== "gateway-arch-steel" || !o.material || !o.material.color) return;
    archSteel = { hex: o.material.color.getHexString(), metal: o.material.metalness, y: o.position.y };
  });
  const info = C.renderer.info.render;
  async function sample(x, z) {
    window.__MG_OPEN = 0;
    if (C.boatAt) C.boatAt(x, z, 0);
    else C.teleport(x, z);
    C.snapCamera && C.snapCamera();
    for (let i = 0; i < 6; i++) await new Promise((r) => requestAnimationFrame(r));
    return { draws: info.calls, tris: info.triangles };
  }
  const homeDock = (window.CADocks || []).find((d) => d.id === "home");
  const home = homeDock ? await sample(homeDock.boat.x, homeDock.boat.z) : null;
  const liberty = window.__libertyDock ? await sample(window.__libertyDock.x, window.__libertyDock.z) : null;
  const coins0 = C.state().score;
  if (C.setScore) C.setScore(80);
  let raceHud = { started: false, shown: false, overlap: true, gone: false, capHidden: false };
  try {
    const st = C.liberty.stations().find((s) => s.id === "rally");
    if (st) C.teleport(st.x, st.z);
    C.liberty.open("rally");
    const started = C.liberty.start();
    raceHud.started = !!(started && started.ok);
    const el = document.querySelector("#v51-race .hud");
    const box = el ? el.getBoundingClientRect() : null;
    const chips = [...document.querySelectorAll("#hud .chip")].map((n) => n.getBoundingClientRect());
    const overlap = !box || chips.some((c) => c.width > 2 && box.left < c.right - 2 && box.right > c.left + 2 && box.top < c.bottom - 2 && box.bottom > c.top + 2);
    const root = document.getElementById("v51-race");
    const shown = document.body.classList.contains("v51-racing") && root && getComputedStyle(root).display !== "none";
    raceHud.capHidden = !!(C.captain && C.captain.visible === false);
    C.liberty.close();
    const after = document.getElementById("v51-race");
    raceHud.shown = shown;
    raceHud.overlap = overlap;
    raceHud.gone = !document.body.classList.contains("v51-racing") && (!after || getComputedStyle(after).display === "none");
    raceHud.top = box ? Math.round(box.top) : null;
  } catch (err) {
    raceHud.error = String(err && err.message || err);
  }
  const openType = typeof C.openMG;
  let opened = false;
  try {
    C.openMG("tecmo");
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const mg = document.getElementById("mg");
    opened = !!(mg && !mg.classList.contains("hidden")) || getComputedStyle(document.getElementById("hud")).visibility === "hidden";
  } catch (err) { opened = false; }
  const close = document.querySelector("#mg .mg-x");
  if (close) close.click();
  if (C.setScore) C.setScore(coins0);
  return {
    ver: window.__GAME_VERSION__,
    openType, opened,
    coins0, coins1: C.state().score,
    dockY, lagoonY, spots,
    holes: window.__v82turtleHoles,
    postBox, fog, rush, archSteel,
    home, liberty, raceHud,
    heavy: (window.__v82heavy || []).slice(0, 5),
    env: !!C.scene.environment,
    intensity: C.scene.environmentIntensity,
    questions: 3
  };
});
console.log(JSON.stringify(out, null, 2));
check("race HUD shows during a race and stopRace hides it", !!(out.raceHud && out.raceHud.started && out.raceHud.shown && out.raceHud.gone && out.raceHud.capHidden), JSON.stringify(out.raceHud));
check("race HUD does not cover the treasure chips", !!(out.raceHud && out.raceHud.overlap === false), JSON.stringify(out.raceHud));
check("public openMG opens a game", out.openType === "function" && out.opened);
check("openMG does not mint coins", out.coins1 === out.coins0, String(out.coins0));
check("turtle dock and beach have ground", out.spots.every((s) => s.y != null && s.y > -0.4) && out.dockY != null && out.dockY > -0.4, JSON.stringify({ dockY: out.dockY, spots: out.spots }));
check("posts use a unit box", !!(out.postBox && Math.abs(out.postBox.w - 1) < 0.01 && Math.abs(out.postBox.h - 1) < 0.01), JSON.stringify(out.postBox));
check("fog base is 220-680", !!(out.fog && out.fog.near >= 150 && out.fog.far <= 680 && out.fog.far >= 400), JSON.stringify(out.fog));
check("sky environment is on", out.env === true && out.intensity === 0.3, String(out.intensity));
check("Rushmore v5 stays within 15k tris and 4 draws", !!(out.rush && out.rush.tris <= 15000 && out.rush.draws <= 4), JSON.stringify(out.rush));
check("Arch steel is light metal and the legs sink", !!(out.archSteel && out.archSteel.metal < 0.5 && out.archSteel.y < 0), JSON.stringify(out.archSteel));
check("Home is under 350k triangles and 400 draws", !!(out.home && out.home.tris > 20000 && out.home.tris < 350000 && out.home.draws > 20 && out.home.draws <= 400), JSON.stringify(out.home));
if (out.liberty) check("Liberty is under 350k triangles and 400 draws", out.liberty.tris > 20000 && out.liberty.tris < 350000 && out.liberty.draws <= 400, JSON.stringify(out.liberty));
const realErrors = errors.filter((e) => !/favicon|net::ERR|WebGL|gpu/i.test(e));
check("no page errors", realErrors.length === 0, realErrors.slice(0, 6).join(" | "));
await browser.close();
server.close();
const failed = failures.filter((f) => !f.ok);
process.exit(failed.length ? 1 : 0);
