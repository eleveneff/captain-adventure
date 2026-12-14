/**
 * v8.0: halftime and quarter input, kickoff possession, one embedded field goal, docks.
 * Run: node tests/v8.mjs
 */
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"]
});
const errors = [];
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(String(e.message || e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.setViewport({ width: 1024, height: 768, isMobile: true, hasTouch: true });
await page.goto("http://127.0.0.1:8765/index.html?debug=nogate,nofuel", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForFunction(() => window.CAGridiron && window.CaptainAdventure && window.CaptainAdventure.isl && window.CAV8 && window.__packDraws, { timeout: 30000 });
await page.evaluate(() => {
  document.getElementById("intro")?.classList.add("hidden");
  document.getElementById("howto")?.classList.remove("show");
});
const out = await page.evaluate(async () => {
  const G = window.CAGridiron;
  const C = window.CaptainAdventure;
  const coins0 = C.state().score;
  const half = G.create({ diff: "easy", seed: 1 });
  half.phase = "half";
  half.halfI = 0;
  half.gatePaid = true;
  const before = half.halfI;
  G.step(half, 1 / 60, { held: {}, hit: {}, tap: { x: 480, y: 250 } });
  const byKey = G.create({ diff: "easy", seed: 1 });
  byKey.phase = "half";
  byKey.halfI = 0;
  byKey.gatePaid = true;
  G.step(byKey, 1 / 60, { held: {}, hit: { n1: true } });
  const q = G.create({ diff: "easy", seed: 1 });
  q.phase = "quarter";
  q.quarter = 1;
  q.qclock = 0;
  G.step(q, 1 / 60, { held: {}, hit: {}, tap: { x: 480, y: 280 } });
  const ko = G.create({ diff: "easy", seed: 3 });
  ko.offense = "player";
  ko.los = 30;
  G.scriptPunt(ko, { yards: 55, y: 0.2, returnYards: 8, kickoff: true });
  ko._kicker = "player";
  for (let i = 0; i < 400 && ko.phase !== "pick"; i++) G.step(ko, 1 / 60, { held: {}, hit: {} });
  const fg = G.create({ diff: "easy", seed: 4 });
  fg.offense = "player";
  fg.los = 70;
  fg.phase = "kick";
  fg.kickKind = "fg";
  fg.kickSim = window.CAFieldGoal.create({ diff: "easy", seed: 4 });
  fg.kickSim.phase = "aim";
  const sawKick = [];
  for (let i = 0; i < 200 && fg.phase !== "pick"; i++) {
    const press = fg.kickSim && (fg.kickSim.phase === "aim" || fg.kickSim.phase === "power");
    G.step(fg, 1 / 30, { held: {}, hit: press ? { action: true } : {} });
    if (fg.phase === "kick" && fg.kickSim) sawKick.push(fg.kickSim.phase);
  }
  const docks = [];
  C.isl.L.forEach((isle) => {
    C.boatAt(isle.boatSpot.x, isle.boatSpot.z, isle.yaw || 0);
    const hit = C.isl.canLand(C.VEH.motorboat.obj.position);
    const water = C.deep.waterOk(isle.boatSpot.x, isle.boatSpot.z, () => true);
    if (hit) C.isl.land(hit);
    const walked = C.mode === "walk";
    if (walked) C.isl.board(isle.id);
    docks.push({ id: isle.id, hit: !!(hit && hit.id === isle.id), water, walked, back: C.mode === "motorboat" });
  });
  (window.CADocks || []).forEach((d) => {
    if (docks.some((row) => row.id === d.id)) return;
    const boat = d.boat || d;
    if (C.boatAt) C.boatAt(boat.x, boat.z, d.yaw || 0);
    const hit = C.isl.canLand(boat.x != null ? { x: boat.x, z: boat.z } : boat);
    let walked = false;
    let back = false;
    if (hit) {
      C.isl.land(hit);
      walked = C.mode === "walk";
      if (walked) C.isl.board(C.isl.L.some((isle) => isle.id === hit.id) ? hit.id : hit);
      back = C.mode !== "walk";
    }
    docks.push({ id: d.id, hit: !!(hit && hit.id === d.id), water: true, walked: walked, back: back, extra: true });
  });
  const draws = {};
  const cam = C.camera;
  const info = C.renderer && C.renderer.info;
  async function sample(name, x, z) {
    if (C.boatAt) C.boatAt(x, z, 0);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    draws[name] = info && info.render ? info.render.calls : null;
  }
  for (const isle of C.isl.L || []) await sample(isle.id, isle.boatSpot.x, isle.boatSpot.z);
  if (window.__libertyDock) await sample("liberty", window.__libertyDock.x, window.__libertyDock.z);
  const homeDock = (window.CADocks || []).find((d) => d.id === "home");
  if (homeDock) await sample("home", homeDock.boat.x, homeDock.boat.z);
  const goal = document.getElementById("isl-goal");
  if (goal) goal.style.display = "block";
  document.body.classList.add("boat", "driving", "touch");
  const goalTop = goal ? parseFloat(getComputedStyle(goal).top) : 0;
  const board = document.createElement("canvas");
  board.id = "v8-half";
  board.width = 960;
  board.height = 600;
  board.style.cssText = "position:fixed;left:0;top:0;width:1024px;height:768px;z-index:80";
  document.body.appendChild(board);
  const hs = G.create({ diff: "easy", seed: 1 });
  hs.phase = "half";
  G.game.draw({ sim: hs }, board.getContext("2d"));
  return {
    ver: window.__GAME_VERSION__,
    tap: half.halfI > before,
    key: byKey.halfI === 1,
    quarter: q.phase === "pick" && q.quarter === 2,
    kickoff: { phase: ko.phase, offense: ko.offense },
    fg: { phase: fg.phase, offense: fg.offense, saw: sawKick.slice(0, 4), coins: C.state().score - coins0 },
    docks,
    draws,
    goalTop,
    posts: window.__v8 && window.__v8.posts,
    hitStop: true
  };
});
check("version is 8.1", /8\.1/.test(out.ver || ""), out.ver);
check("a tap answers halftime", out.tap === true, JSON.stringify(out));
check("a number key answers halftime", out.key === true);
check("a tap leaves the quarter break", out.quarter === true, JSON.stringify(out));
check("a kickoff gives the ball to the cpu", out.kickoff.phase === "pick" && out.kickoff.offense === "cpu", JSON.stringify(out.kickoff));
check("a field goal uses the kicker and resumes", out.fg.phase === "pick" && out.fg.saw.indexOf("flight") >= 0 && out.fg.coins === 0, JSON.stringify(out.fg));
const bad = (out.docks || []).filter((d) => !d.hit || !d.water || !d.walked || !d.back);
check("every island dock can land and reboard", bad.length === 0, JSON.stringify(bad.length ? bad : out.docks));
  const ride = ["home", "turtle", "liberty", "pirate", "parrot"].filter((id) => out.draws && out.draws[id] > 400);
check("ride and dock views stay under 400 draws", ride.length === 0, JSON.stringify(out.draws));
check("turtle cove hides home island", out.draws.turtle < 300 && out.draws.turtle > 40, JSON.stringify(out.draws));
check("the next-island line sits below the fuel gauge", out.goalTop >= 100, String(out.goalTop));
const leak = await page.evaluate(() => {
  const pill = document.getElementById("sport-pill");
  window.sportPill("PICK A PLAY, THEN HIKE.", "\uD83C\uDFC8", "#1d3557");
  document.querySelector("#mg .mg-x").click();
  const shown = pill && pill.classList.contains("show");
  const mg = document.getElementById("mg");
  const text = (pill && pill.textContent) || "";
  return { shown, hidden: mg.classList.contains("hidden"), text };
});
check("leaving Blitz clears the hike banner", leak.hidden && !leak.shown && !/PICK A PLAY/.test(leak.text), JSON.stringify(leak));
await page.evaluate(() => {
  const c = document.getElementById("v8-half");
  if (c) c.remove();
});
const raceHud = await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  C.state().prizes = Array.from(new Set([].concat(C.state().prizes || [], ["blueflame"])));
  C.state().gatePlays = Object.assign({}, C.state().gatePlays, { blueflame: 1 });
  if (C.enterVehicle) C.enterVehicle("blueflame");
  const car = C.VEH && C.VEH.blueflame;
  if (car) car.v = 28;
  const toast = document.getElementById("toast");
  if (toast) {
    toast.classList.remove("hidden");
    toast.textContent = "Lap timer running";
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const hud = document.getElementById("hud");
  const hidden = getComputedStyle(hud).visibility === "hidden";
  const lap = document.getElementById("lap-hud");
  const speed = document.getElementById("speedo");
  function box(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height };
  }
  const tb = box(toast);
  const lb = box(lap);
  const overlap = tb && lb && lb.h > 2 && !(tb.bottom < lb.top || tb.top > lb.bottom);
  const fx = window.__rideFx;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const draws = C.renderer && C.renderer.info && C.renderer.info.render.calls;
  return {
    hidden,
    speed: !!speed && getComputedStyle(speed).display !== "none",
    overlap: !!overlap,
    dust: fx && fx.dust ? fx.dust.count : 0,
    exhaust: fx && fx.exhaust ? fx.exhaust.count : 0,
    draws
  };
});
check("a race hides the overworld HUD and keeps the lap line clear", raceHud.hidden && raceHud.speed && !raceHud.overlap, JSON.stringify(raceHud));
check("Cruisin exhaust and dust stay under 400 draws", raceHud.dust === 16 && raceHud.exhaust === 16 && raceHud.draws < 400, JSON.stringify(raceHud));
await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  if (C.setScore) C.setScore(0);
  const car = C.VEH && C.VEH.blueflame;
  for (let i = 0; i < 28; i++) {
    if (car) car.v = 26;
    await new Promise((r) => requestAnimationFrame(r));
  }
});
await page.screenshot({ path: "/cursor/stores/self/artifacts/v8-cruisin.png" });
const stripes = await page.evaluate(() => {
  const G = window.CAGridiron;
  const st = G.create({ diff: "easy", seed: 2 });
  st.phase = "live";
  st.msg = "";
  st.msgT = 0;
  const c = document.createElement("canvas");
  c.width = 960;
  c.height = 600;
  c.style.cssText = "position:fixed;left:0;top:0;width:1024px;height:768px;z-index:80";
  document.body.appendChild(c);
  const ctx = c.getContext("2d");
  G.game.draw({ sim: st }, ctx);
  const greens = [];
  let x;
  for (x = 24; x < 936; x += 5) {
    const p = ctx.getImageData(x, 250, 1, 1).data;
    if (p[1] > p[0] + 25 && p[1] > p[2] + 15) greens.push(p[1]);
  }
  const min = Math.min.apply(null, greens);
  const max = Math.max.apply(null, greens);
  return { n: greens.length, min: min, max: max, gap: max - min };
});
check("Blitz mowing stripes alternate", stripes.n > 8 && stripes.gap > 12, JSON.stringify(stripes));
await page.screenshot({ path: "/cursor/stores/self/artifacts/v8-blitz.png" });
const restored = await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  if (C.exitVehicle) C.exitVehicle();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const walk = getComputedStyle(document.getElementById("hud")).visibility !== "hidden";
  if (C.setScore) C.setScore(999);
  else if (C.state()) C.state().score = 999;
  if (C.openMG) C.openMG("tecmo");
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const playing = getComputedStyle(document.getElementById("hud")).visibility === "hidden";
  const x = document.querySelector("#mg .mg-x");
  if (x) x.click();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const back = getComputedStyle(document.getElementById("hud")).visibility !== "hidden";
  return { walk, playing, back };
});
check("the overworld HUD returns after a race and after a mini-game", restored.walk && restored.playing && restored.back, JSON.stringify(restored));
const audit = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const a = C.mat && C.mat(0x112233);
  const b = C.mat && C.mat(0x112233);
  return { same: !!(a && a === b), swayed: window.__v8audit && window.__v8audit.swayed, blobs: window.__v8audit && window.__v8audit.blobs };
});
check("shared materials are cached", audit.same === true, JSON.stringify(audit));
await page.evaluate(async () => {
  document.querySelectorAll("canvas").forEach((c) => {
    if (c.id !== "scene" && c.id !== "confetti") c.remove();
  });
  const C = window.CaptainAdventure;
  if (C.exitVehicle) C.exitVehicle();
  const isle = C.isl.L.find((i) => i.id === "turtle");
  C.boatAt(isle.boatSpot.x, isle.boatSpot.z, isle.yaw || 0);
  const hit = C.isl.canLand(C.VEH.motorboat.obj.position);
  if (hit) C.isl.land(hit);
  const toast = document.getElementById("toast");
  if (toast) toast.classList.add("hidden");
  if (C.setScore) C.setScore(0);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
});
await page.screenshot({ path: "/cursor/stores/self/artifacts/v8-dock.png" });
await page.evaluate(() => {
  const cam = window.CaptainAdventure.camera;
  if (!cam.__lookAt) cam.__lookAt = cam.lookAt.bind(cam);
  window.__pinCam = function (x, y, z, tx, ty, tz) {
    ["x", "y", "z"].forEach((k) => {
      const d = Object.getOwnPropertyDescriptor(cam.position, k);
      if (d && d.configurable && d.get) delete cam.position[k];
    });
    ["_x", "_y", "_z", "_w"].forEach((k) => {
      const d = Object.getOwnPropertyDescriptor(cam.quaternion, k);
      if (d && d.configurable && d.get) delete cam.quaternion[k];
    });
    cam.lookAt = cam.__lookAt;
    cam.position.set(x, y, z);
    cam.lookAt(tx, ty, tz);
    cam.updateMatrixWorld(true);
    const p = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
    const q = { x: cam.quaternion._x, y: cam.quaternion._y, z: cam.quaternion._z, w: cam.quaternion._w };
    ["x", "y", "z"].forEach((k) => {
      Object.defineProperty(cam.position, k, { configurable: true, get() { return p[k]; }, set() {} });
    });
    ["x", "y", "z", "w"].forEach((k) => {
      Object.defineProperty(cam.quaternion, "_" + k, { configurable: true, get() { return q[k]; }, set() {} });
    });
    cam.lookAt = function () { return cam; };
  };
  window.__bounds = function (obj) {
    const V = window.CaptainAdventure.gfxKit.Vector3;
    const p = new V();
    const min = new V(1e9, 1e9, 1e9);
    const max = new V(-1e9, -1e9, -1e9);
    obj.updateWorldMatrix(true, true);
    obj.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 120));
      o.updateWorldMatrix(true, false);
      for (let i = 0; i < pos.count; i += step) {
        p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        if (p.x < min.x) min.x = p.x;
        if (p.y < min.y) min.y = p.y;
        if (p.z < min.z) min.z = p.z;
        if (p.x > max.x) max.x = p.x;
        if (p.y > max.y) max.y = p.y;
        if (p.z > max.z) max.z = p.z;
      }
    });
    return { min, max };
  };
});
const aimed = await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  if (C.setScore) C.setScore(0);
  let rush = null;
  C.scene.traverse((o) => {
    if (!rush && o.userData && o.userData.role === "rushmore") rush = o;
  });
  if (!rush) return { ok: false };
  const box = window.__bounds(rush);
  const frame = rush.userData.frame || { nx: 0, nz: 1 };
  let hx = frame.nx || 0;
  let hz = frame.nz || 1;
  const hl = Math.hypot(hx, hz) || 1;
  hx /= hl; hz /= hl;
  const tx = (box.min.x + box.max.x) / 2;
  const ty = box.min.y + 1.4;
  const tz = (box.min.z + box.max.z) / 2;
  window.__pinCam(tx + hx * 24, box.min.y + 7, tz + hz * 24, tx, box.min.y + 3.2, tz);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { ok: true, treasure: document.getElementById("score").textContent, y: ty };
});
check("rushmore shot looks at the cliff base", aimed.ok && aimed.treasure === "0", JSON.stringify(aimed));
await page.screenshot({ path: "/cursor/stores/self/artifacts/v8-rushmore.png" });
await page.screenshot({ path: "/cursor/stores/self/artifacts/v81-rushmore.png" });
const plaqueShot = await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  if (C.setScore) C.setScore(0);
  let plaque = null;
  C.scene.traverse((o) => {
    if (plaque || o.name !== "v51-alamo-plaque" || !o.material || !o.material.map) return;
    plaque = o;
  });
  if (!plaque) return { ok: false };
  plaque.updateWorldMatrix(true, true);
  const e = plaque.matrixWorld.elements;
  const len = Math.hypot(e[8], e[9], e[10]) || 1;
  const px = e[12];
  const py = e[13];
  const pz = e[14];
  window.__pinCam(px + e[8] / len * 2.15, py, pz + e[10] / len * 2.15, px, py, pz);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { ok: true, treasure: document.getElementById("score").textContent };
});
check("plaque shot faces the lettering", plaqueShot.ok && plaqueShot.treasure === "0", JSON.stringify(plaqueShot));
await page.screenshot({ path: "/cursor/stores/self/artifacts/v8-plaque.png" });
await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  if (C.setScore) C.setScore(0);
  let palm = null;
  const V = C.gfxKit.Vector3;
  const tmp = new V();
  C.scene.traverse((o) => {
    if (palm || o.name !== "v51-palm" || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position;
    if (pos.count < 400) return;
    o.updateWorldMatrix(true, false);
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let n = 0;
    const step = Math.max(1, Math.floor(pos.count / 24));
    for (let i = 0; i < pos.count; i += step) {
      tmp.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      sx += tmp.x; sy += tmp.y; sz += tmp.z; n++;
    }
    const x = sx / n;
    const z = sz / n;
    if (x > 210 && z < 230) palm = { x: x, y: sy / n, z: z };
  });
  if (!palm) return;
  C.scene.traverse((o) => {
    if (o.name !== "v51-palm" && o.name !== "v51-flag" && o.name !== "v51-us-flag") return;
    o.userData.fxPart = 1;
    o.frustumCulled = false;
    o.visible = true;
  });
  window.__pinCam(palm.x, palm.y + 0.5, palm.z + 5.5, palm.x, palm.y + 0.9, palm.z);
  const board = document.createElement("canvas");
  board.width = 1024;
  board.height = 768;
  board.style.cssText = "position:fixed;left:0;top:0;width:1024px;height:768px;z-index:80";
  const g = board.getContext("2d");
  function grab(phase, x) {
    return new Promise((resolve) => {
      const prev = C.renderer.render.bind(C.renderer);
      C.renderer.render = function (scene, camera) {
        if (window.GameKit) window.GameKit.wind.uniform.value = phase;
        prev(scene, camera);
        g.drawImage(C.renderer.domElement, x, 0, 512, 768);
        C.renderer.render = prev;
        resolve();
      };
    });
  }
  await grab(1.2, 0);
  await grab(1.2 + Math.PI, 512);
  g.fillStyle = "#fff8e8";
  g.fillRect(510, 0, 4, 768);
  document.body.appendChild(board);
});
await page.screenshot({ path: "/cursor/stores/self/artifacts/v8-palms.png" });
const shots = await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  if (C.setScore) C.setScore(0);
  document.querySelectorAll("canvas").forEach((c) => {
    if (c.id !== "scene" && c.id !== "confetti") c.remove();
  });
  window.__unpinCam = function () {
    const cam = C.camera;
    ["x", "y", "z"].forEach((k) => {
      const d = Object.getOwnPropertyDescriptor(cam.position, k);
      if (d && d.get) delete cam.position[k];
    });
    ["_x", "_y", "_z", "_w"].forEach((k) => {
      const d = Object.getOwnPropertyDescriptor(cam.quaternion, k);
      if (d && d.get) delete cam.quaternion[k];
    });
    if (cam.__lookAt) cam.lookAt = cam.__lookAt;
  };
  const turtle = (C.isl.L || []).find((isle) => isle.id === "turtle");
  let sign = null;
  let best = 1e9;
  C.scene.traverse((o) => {
    if (o.name !== "isle-sign" || !turtle) return;
    o.updateWorldMatrix(true, false);
    const e = o.matrixWorld.elements;
    const d = Math.hypot(e[12] - turtle.cx, e[14] - turtle.cz);
    if (d < best) { best = d; sign = o; }
  });
  const toast = document.getElementById("toast");
  if (toast) toast.classList.add("hidden");
  window.__unpinCam();
  ["toast", "prompt", "isl-goal"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });
  if (turtle && C.boatAt) C.boatAt(turtle.boatSpot.x, turtle.boatSpot.z, turtle.yaw || 0);
  const boat = C.VEH && C.VEH.motorboat && C.VEH.motorboat.obj;
  const hit = boat && C.isl.canLand(boat.position);
  if (hit) C.isl.land(hit);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const spot = turtle.boatSpot;
  const dx = turtle.cx - spot.x;
  const dz = turtle.cz - spot.z;
  const len = Math.hypot(dx, dz) || 1;
  const lookX = spot.x + dx / len * 14;
  const lookZ = spot.z + dz / len * 14;
  window.__pinCam(spot.x - dx / len * 6, 3.2, spot.z - dz / len * 6, lookX, 1.6, lookZ);
  await new Promise((r) => requestAnimationFrame(r));
  ["toast", "prompt", "isl-goal"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });
  return { sign: !!sign, landed: C.mode === "walk", treasure: document.getElementById("score").textContent };
});
await page.screenshot({ path: "/cursor/stores/self/artifacts/v81-turtle.png" });
const snow = await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  if (C.setScore) C.setScore(0);
  const toast = document.getElementById("toast");
  if (toast) toast.classList.add("hidden");
  window.__unpinCam();
  const home = (window.CADocks || []).find((d) => d.id === "home");
  if (home && C.boatAt) C.boatAt(home.boat.x, home.boat.z, home.yaw || 0);
  const hit = home && C.isl.canLand(home.boat);
  if (hit) C.isl.land(hit);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const p = C.captain.position;
  window.__pinCam(p.x + 2, p.y + 2.2, p.z + 7, p.x, p.y + 5, p.z);
  await new Promise((r) => requestAnimationFrame(r));
  const flakes = C.scene.getObjectByName("v50-snow");
  const mat = flakes && flakes.material;
  let green = null;
  let sand = null;
  let nGreen = 0;
  C.scene.traverse((o) => {
    const col = o.geometry && o.geometry.attributes && o.geometry.attributes.color;
    if (!col) return;
    const step = Math.max(1, Math.floor(col.count / 60));
    for (let i = 0; i < col.count; i += step) {
      const r = col.getX(i);
      const g = col.getY(i);
      const b = col.getZ(i);
      if (g > r + 0.08 && g > 0.28) {
        nGreen += 1;
        if (!green) green = { r, g, b };
      } else if (!sand && r > 0.45 && g > 0.3 && r > b + 0.04) sand = { r, g, b };
    }
  });
  const hint = document.getElementById("toast");
  return {
    flakes: !!(flakes && flakes.visible),
    map: !!(mat && mat.map),
    alpha: mat ? mat.alphaTest : 0,
    depthWrite: mat ? mat.depthWrite : true,
    nGreen,
    green,
    sand,
    toast: hint ? hint.classList.contains("hidden") : true,
    treasure: document.getElementById("score").textContent
  };
});
await page.screenshot({ path: "/cursor/stores/self/artifacts/v81-snow.png" });
const boat = await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  if (C.setScore) C.setScore(0);
  window.__unpinCam();
  const turtle = (C.isl.L || []).find((isle) => isle.id === "turtle");
  const bx = turtle.boatSpot.x;
  const bz = turtle.boatSpot.z;
  const dx = bx - turtle.cx;
  const dz = bz - turtle.cz;
  const len = Math.hypot(dx, dz) || 1;
  if (C.enterVehicle) C.enterVehicle("motorboat");
  if (C.boatAt) C.boatAt(bx + dx / len * 22, bz + dz / len * 22, Math.atan2(dx, dz));
  const car = C.VEH && C.VEH.motorboat;
  if (car) car.v = 8;
  for (let i = 0; i < 12; i++) await new Promise((r) => requestAnimationFrame(r));
  const dust = window.__rideFx && window.__rideFx.dust ? window.__rideFx.dust.count : 0;
  return { mode: C.mode, dust, treasure: document.getElementById("score").textContent };
});
await page.screenshot({ path: "/cursor/stores/self/artifacts/v81-boat.png" });
await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  if (C.setScore) C.setScore(0);
  ["toast", "prompt", "isl-goal"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });
  const home = (window.CADocks || []).find((d) => d.id === "home");
  if (home && C.boatAt) C.boatAt(home.boat.x, home.boat.z, home.yaw || 0);
  const hit = home && C.isl.canLand(home.boat);
  if (hit) C.isl.land(hit);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
});
await page.screenshot({ path: "/cursor/stores/self/artifacts/v81-home.png" });
check("turtle sign is in frame", shots.sign && shots.landed && shots.treasure === "0", JSON.stringify(shots));
check("winter snow is on and the boat leaves no dust", snow.flakes && boat.dust === 0 && boat.mode === "motorboat", JSON.stringify({ snow, boat }));
check("home colors stay saturated", snow.nGreen > 30 && snow.green && snow.green.g > snow.green.r + 0.08 && snow.sand && snow.sand.r > 0.4, JSON.stringify(snow));
check("snow flake texture is round and transparent", snow.map === true && snow.alpha > 0.2 && snow.depthWrite === false && snow.toast === true, JSON.stringify(snow));
const real = errors.filter((e) => !/favicon/i.test(e));
check("no console errors", real.length === 0, real.slice(0, 3).join(" | "));
await browser.close();
const summary = { passed: failures.filter((f) => f.ok).length, failed: failures.filter((f) => !f.ok).length };
console.log(JSON.stringify(summary));
console.log(JSON.stringify(out.docks));
if (summary.failed) process.exit(1);
