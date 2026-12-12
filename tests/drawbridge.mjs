/**
 * The power boat, yacht, and BlueFlame must cross the drawbridge
 * with the leaves free to move and with no console errors.
 * Run: node tests/drawbridge.mjs
 * Needs the game on http://127.0.0.1:8765 and puppeteer-core.
 */
import { createRequire } from "module";
import fs from "fs";
import path from "path";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");

const outDir = "/cursor/stores/self/artifacts/drawbridge";
fs.mkdirSync(outDir, { recursive: true });

const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  protocolTimeout: 180000,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"],
});
const errors = [];
const page = await browser.newPage();
page.on("pageerror", (err) => errors.push(String(err.message || err)));
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
await page.setViewport({ width: 1024, height: 768, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });

const save = {
  score: 80,
  layoutVer: 5,
  hat: "captain",
  prizes: ["yacht", "blueflame"],
  fuel: { motorboat: 1, yacht: 1, blueflame: 1 },
  gatePlays: { blueflame: 1 },
  howPlayed: true,
};
await page.evaluateOnNewDocument((raw) => {
  localStorage.setItem("captain-adventure-save-v1", raw);
}, JSON.stringify(save));
await page.goto("http://127.0.0.1:8765/index.html?debug=nogate,nofuel", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForFunction(() => window.CaptainAdventure && window.CaptainAdventure.deep && window.CaptainAdventure.deep.leaves, { timeout: 30000 });
await page.evaluate(() => {
  const intro = document.getElementById("intro");
  if (intro) intro.classList.add("hidden");
  document.getElementById("howto")?.classList.remove("show");
  const C = window.CaptainAdventure;
  if (C && C.state) C.state().howPlayed = true;
});

function state() {
  const C = window.CaptainAdventure;
  const d = C.deep;
  const id = C.mode;
  const veh = C.VEH[id] && C.VEH[id].obj;
  const p = veh ? veh.position : { x: 0, y: 0, z: 0 };
  const leaf = (d.leaves && d.leaves[0]) || null;
  let packedBridge = false;
  C.scene.traverse((o) => {
    if (o.name === "pack-static" && o.userData && o.userData.packCenter) {
      const c = o.userData.packCenter;
      const mid = (d.IN_R + d.OUT_R) / 2;
      if (Math.hypot(c.x - Math.cos(d.A) * mid, c.z - Math.sin(d.A) * mid) < 40) packedBridge = true;
    }
  });
  return {
    mode: id,
    r: Math.hypot(p.x, p.z),
    ang: Math.atan2(p.z, p.x),
    y: p.y,
    v: C.VEH[id] ? C.VEH[id].v : 0,
    open: d.open,
    phase: d.phase,
    target: d.target,
    rot: leaf ? leaf.piv.rotation.z : 0,
    leafVisible: leaf ? leaf.mesh.visible : false,
    score: C.state().score,
    draws: C.renderer.info.render.calls,
    packedBridge,
    trackIn: C.v3 && C.v3.TRACK_IN,
    layoutIn: C.TRACK_IN,
  };
}

const align = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const d = C.deep;
  const ang = d.A;
  const inside = d.waterOk(Math.cos(ang) * (d.IN_R - 6), Math.sin(ang) * (d.IN_R - 6), () => true);
  const gate = d.waterOk(Math.cos(ang) * ((d.IN_R + d.OUT_R) / 2), Math.sin(ang) * ((d.IN_R + d.OUT_R) / 2), () => true);
  return {
    trackIn: C.v3.TRACK_IN,
    layoutIn: C.TRACK_IN,
    trackOut: C.v3.TRACK_OUT,
    layoutOut: C.TRACK_OUT,
    inside,
    gate,
    inR: d.IN_R,
    outR: d.OUT_R,
  };
});
check("water just inside the span is open", align.inside === true, JSON.stringify(align));
check("the shut span still blocks the channel", align.gate === false, JSON.stringify(align));

async function read() {
  return page.evaluate(state);
}
async function hold(code, down) {
  await page.evaluate((code, down) => {
    window.CaptainAdventure.keys[code] = down;
  }, code, down);
}
async function frames(n) {
  const t0 = Date.now();
  await page.evaluate((n) => new Promise((resolve) => {
    const C = window.CaptainAdventure;
    if (C && C.keys) C.keys.KeyW = true;
    let i = 0;
    function step() {
      i++;
      if (C && C.keys) C.keys.KeyW = true;
      if (i < n) requestAnimationFrame(step);
      else resolve(i);
    }
    requestAnimationFrame(step);
  }), n);
  return Date.now() - t0;
}
async function snap(name, boat) {
  await page.evaluate((boat) => {
    const C = window.CaptainAdventure;
    const intro = document.getElementById("intro");
    if (intro) intro.style.display = "none";
    ["hud", "hint", "gear", "touch-toggle", "zoom", "shop-btn", "toast"].forEach((id) => {
      const n = document.getElementById(id);
      if (n) n.style.display = "none";
    });
    const p = C.VEH[boat].obj.position;
    const ang = Math.atan2(p.z, p.x);
    const back = 26;
    C.photo(
      [p.x - Math.cos(ang) * back + Math.cos(ang + 1.4) * 10, 14, p.z - Math.sin(ang) * back + Math.sin(ang + 1.4) * 10],
      [p.x + Math.cos(ang) * 16, 3, p.z + Math.sin(ang) * 16]
    );
  }, boat);
  await new Promise((r) => setTimeout(r, 250));
  await page.screenshot({ path: path.join(outDir, name + ".png") });
  await page.evaluate(() => window.CaptainAdventure.photo(null));
}

async function placeBoat(id) {
  return page.evaluate((id) => {
    const C = window.CaptainAdventure;
    const d = C.deep;
    const ang = d.A;
    const yaw = Math.PI / 2 - ang;
    const r0 = d.IN_R - 24;
    const x = Math.cos(ang) * r0;
    const z = Math.sin(ang) * r0;
    if (id === "motorboat") C.boatAt(x, z, yaw);
    else C.enterVehicle(id, true);
    const v = C.VEH[id];
    v.obj.position.set(x, 0, z);
    v.yaw = yaw;
    v.v = 0;
    v.obj.rotation.set(0, yaw, 0);
    C.deep.forceDown();
    return { mode: C.mode, score: C.state().score, r: Math.hypot(x, z) };
  }, id);
}

async function cross(id) {
  const placed = await placeBoat(id);
  check(`${id} boards`, placed.mode === id, JSON.stringify(placed));
  const run = await page.evaluate(async (id, outR) => {
    const C = window.CaptainAdventure;
    const d = C.deep;
    const ang = d.A;
    const yaw = Math.PI / 2 - ang;
    const x = Math.cos(ang) * (d.IN_R - 24);
    const z = Math.sin(ang) * (d.IN_R - 24);
    const veh0 = C.VEH[id];
    veh0.obj.position.set(x, 0, z);
    veh0.yaw = yaw;
    veh0.v = 0;
    veh0.obj.rotation.set(0, yaw, 0);
    d.forceDown();
    C.keys.KeyW = true;
    const samples = [];
    let frames = 0;
    const t0 = performance.now();
    let draws = 0;
    let sawOpen = 0;
    let maxRot = 0;
    function note() {
      const veh = C.VEH[id];
      const rad = Math.hypot(veh.obj.position.x, veh.obj.position.z);
      const leaf = d.leaves[0];
      const calls = C.renderer.info.render.calls;
      if (frames > 40 && calls > draws) draws = calls;
      if (d.open > sawOpen) sawOpen = d.open;
      if (Math.abs(leaf.piv.rotation.z) > maxRot) maxRot = Math.abs(leaf.piv.rotation.z);
      return rad;
    }
    for (let i = 0; i < 180; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      C.keys.KeyW = true;
      frames++;
      const rad = note();
      if (i % 10 === 9) samples.push({ r: +rad.toFixed(1), open: +d.open.toFixed(2), rot: +maxRot.toFixed(2), v: +C.VEH[id].v.toFixed(1) });
      if (d.open > 0.45 && rad < outR) break;
    }
    C.keys.KeyW = false;
    C.VEH[id].v = 0;
    return { samples, sawOpen, maxRot, draws, frames, ms: performance.now() - t0, phase: "raising", r: note(), open: d.open };
  }, id, align.outR);
  await snap(id + "-raising", id);
  const rest = await page.evaluate(async (id, outR, soFar) => {
    const C = window.CaptainAdventure;
    const d = C.deep;
    C.keys.KeyW = true;
    const samples = soFar.samples.slice();
    let frames = soFar.frames;
    let draws = soFar.draws;
    let sawOpen = soFar.sawOpen;
    let maxRot = soFar.maxRot;
    const t0 = performance.now();
    for (let i = 0; i < 180; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      C.keys.KeyW = true;
      frames++;
      const veh = C.VEH[id];
      const rad = Math.hypot(veh.obj.position.x, veh.obj.position.z);
      const calls = C.renderer.info.render.calls;
      if (frames > 40 && calls > draws) draws = calls;
      if (d.open > sawOpen) sawOpen = d.open;
      const rot = Math.abs(d.leaves[0].piv.rotation.z);
      if (rot > maxRot) maxRot = rot;
      if (i % 10 === 9) samples.push({ r: +rad.toFixed(1), open: +d.open.toFixed(2), rot: +rot.toFixed(2), v: +veh.v.toFixed(1) });
      if (rad > outR + 6) break;
    }
    C.keys.KeyW = false;
    const veh = C.VEH[id];
    veh.v = 0;
    const endR = Math.hypot(veh.obj.position.x, veh.obj.position.z);
    const ms = soFar.ms + (performance.now() - t0);
    let packedBridge = false;
    const mid = (d.IN_R + d.OUT_R) / 2;
    C.scene.traverse((o) => {
      if (o.name !== "pack-static" || !o.userData || !o.userData.packCenter) return;
      const c = o.userData.packCenter;
      if (Math.hypot(c.x - Math.cos(d.A) * mid, c.z - Math.sin(d.A) * mid) < 40) packedBridge = true;
    });
    return {
      samples,
      raised: sawOpen > 0.35,
      passed: endR > outR + 6,
      sawOpen,
      maxRot,
      draws,
      fps: frames * 1000 / Math.max(1, ms),
      end: {
        r: endR,
        open: d.open,
        leafVisible: d.leaves[0].mesh.visible,
        score: C.state().score,
        mode: C.mode,
        packedBridge
      }
    };
  }, id, align.outR, run);
  await snap(id + "-through", id);
  return { placed, ...rest };
}

for (const id of ["motorboat", "yacht"]) {
  const run = await cross(id);
  console.log(id, JSON.stringify({ passed: run.passed, open: run.sawOpen, rot: run.maxRot, fps: +run.fps.toFixed(1), draws: run.draws, r: +run.end.r.toFixed(1) }));
  check(`${id} reaches the span and the bridge rises`, run.sawOpen >= 0.98 && run.maxRot > 1, JSON.stringify(run.samples));
  check(`${id} passes through the drawbridge`, run.passed, JSON.stringify(run.samples.slice(-4)));
  check(`${id} leaves stay visible while they rise`, run.end.leafVisible === true && run.end.packedBridge === false, JSON.stringify(run.end));
  check(`${id} keeps drawing while it crosses`, run.fps > 0 && run.draws > 0 && run.draws <= 400, `fps ${run.fps.toFixed(1)} draws ${run.draws}`);
  check(`${id} does not change the coin total`, run.end.score === run.placed.score, `${run.placed.score} -> ${run.end.score}`);
}

const flame = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  C.state().prizes = Array.from(new Set([].concat(C.state().prizes || [], ["blueflame"])));
  C.state().gatePlays = Object.assign({}, C.state().gatePlays, { blueflame: 1 });
  C.enterVehicle("blueflame");
  const d = C.deep;
  const mid = (C.TRACK_IN + C.TRACK_OUT) / 2;
  const ang = d.A - d.H - 0.18;
  const car = C.VEH.blueflame;
  car.obj.position.set(Math.cos(ang) * mid, 1.2, Math.sin(ang) * mid);
  car.yaw = -ang;
  car.v = 12;
  if (car.obj.userData) car.obj.userData.posed = false;
  car.obj.rotation.set(0, car.yaw, 0);
  return { mode: C.mode, ang, bridge: d.A };
});
check("BlueFlame boards the speedway", flame.mode === "blueflame", JSON.stringify(flame));
await hold("KeyW", true);
let crossed = false;
let resets = 0;
const flameSamples = [];
for (let i = 0; i < 30 && !crossed; i++) {
  await frames(8);
  const s = await read();
  const delta = Math.atan2(Math.sin(s.ang - flame.bridge), Math.cos(s.ang - flame.bridge));
  flameSamples.push({ ang: +s.ang.toFixed(3), delta: +delta.toFixed(3), r: +s.r.toFixed(1), v: +s.v.toFixed(1), mode: s.mode });
  if (delta > 0.05) crossed = true;
}
await hold("KeyW", false);
if (crossed) await snap("blueflame-through", "blueflame");
const flameEnd = await read();
check("BlueFlame drives through the drawbridge gap", crossed, JSON.stringify(flameSamples));
check("BlueFlame does not throw", flameEnd.mode === "blueflame", JSON.stringify(flameEnd));

const realErrors = errors.filter((e) => !/favicon/i.test(e));
check("no console errors", realErrors.length === 0, realErrors.slice(0, 4).join(" | "));

await browser.close();
const summary = {
  passed: failures.filter((f) => f.ok).length,
  failed: failures.filter((f) => !f.ok).length,
};
console.log(JSON.stringify(summary, null, 2));
if (summary.failed) process.exit(1);
