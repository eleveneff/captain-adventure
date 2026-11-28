/**
 * Liberty Isle: pack validation, docking, five stations, one landmark, save migration.
 * Run: node tests/v51.mjs
 */
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const pack = JSON.parse(fs.readFileSync(path.join(root, "content/liberty-isle/history-pack.json"), "utf8"));
check("pack has 8 eras", pack.eras.length === 8, String(pack.eras.length));
check("pack has 76 events", pack.events.length === 76, String(pack.events.length));
check("pack has 27 people", pack.people.length === 27, String(pack.people.length));
check("pack has 50 states", pack.states.length === 50 && new Set(pack.states.map((s) => s.state)).size === 50, String(pack.states.length));
check("pack has 6 landmark stories", pack.landmarks.length === 6, String(pack.landmarks.length));
const mc = pack.questions.filter((q) => q.type === "mc");
const order = pack.questions.filter((q) => q.type === "order");
check("pack has 41 multiple-choice questions", mc.length === 41, String(mc.length));
check("pack has 9 order sets", order.length === 9 && order[0].id === "q41" && order.some((q) => q.era === "e7") && order.some((q) => q.id === "q48"), order.map((q) => q.id).join(","));
const early = pack.questions.filter((q) => q.year != null && q.year < 1500);
check("only Columbus 1492 is before 1500", early.length === 1 && early[0].id === "q00" && early[0].year === 1492, JSON.stringify(early.map((q) => [q.id, q.year])));
check("every multiple-choice item has a fact, four choices, and a valid answer", mc.every((q) => q.fact && q.choices.length === 4 && q.answerIndex >= 0 && q.answerIndex < 4 && q.explanation));
check("every order set has correctOrder for its events", order.every((q) => q.events.length >= 3 && q.correctOrder.length === q.events.length && q.correctOrder.every((n) => n >= 0 && n < q.events.length)));
const eraIds = new Set(pack.eras.map((e) => e.id));
check("every era has at least 3 multiple-choice questions", pack.eras.every((era) => mc.filter((q) => q.era === era.id).length >= 3));
check("questions name a known era", pack.questions.every((q) => eraIds.has(q.era)));
check("no event is dated before 1500", pack.events.every((e) => e.year >= 1500));

const server = http.createServer((req, res) => {
  const file = req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0];
  const full = path.join(root, decodeURIComponent(file));
  if (!full.startsWith(root) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); res.end("no"); return; }
  const ext = path.extname(full);
  const type = ext === ".js" ? "text/javascript" : ext === ".json" ? "application/json" : "text/html";
  res.writeHead(200, { "content-type": type });
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(8802, "127.0.0.1", r));
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  protocolTimeout: 240000,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"]
});
const errors = [];
const page = await browser.newPage();
page.on("pageerror", (err) => errors.push(String(err.message || err)));
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
await page.setViewport({ width: 1100, height: 700 });
await page.evaluateOnNewDocument(() => {
  if (sessionStorage.getItem("v51-seeded")) return;
  sessionStorage.setItem("v51-seeded", "1");
  localStorage.setItem("captain-adventure-save-v1", JSON.stringify({
    score: 77, layoutVer: 4, badges: { volcano: true }, prizes: ["yacht"],
    fuel: { motorboat: 0.5, yacht: 0.8 }, hat: "captain", streak: 4,
    v50: { ver: 1, skills: {}, due: [], passed: {}, ready: {} }
  }));
});
await page.goto("http://127.0.0.1:8802/index.html?quiet=1", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForFunction(() => window.CaptainLiberty && window.CaptainLiberty.ready, { timeout: 30000 });
await page.evaluate(() => document.getElementById("intro")?.classList.add("hidden"));
const booted = await page.evaluate(() => window.CaptainLiberty.ready.then(() => {
  const C = window.CaptainAdventure;
  const turtle = C.isl.L.find((n) => n.id === "turtle");
  const host = C.liberty.host();
  return {
    ready: true,
    version: window.__GAME_VERSION__,
    isle: turtle && { id: turtle.id, name: turtle.I.name, R: turtle.R },
    host: host && { x: host.x, z: host.z, dock: host.dock, land: host.land },
    eras: C.liberty.ERAS.length,
    history: C.liberty.BANK.history.length,
    q00: C.liberty.BANK.history.find((q) => q.id === "q00"),
    alabama: C.liberty.BANK.states.find((s) => s.name === "Alabama").fact,
    score: C.state().score,
    v51: !!C.state().v51,
    coinsKept: C.state().score
  };
}));
check("pack loaded into the game", booted.ready && booted.eras === 8 && booted.history === 50, JSON.stringify({ eras: booted.eras, history: booted.history }));
check("q00 is the Columbus question", booted.q00 && booted.q00.year === 1492 && /Columbus/.test(booted.q00.fact), booted.q00 && booted.q00.fact);
check("state facts come from the pack", /capital since 1846/.test(booted.alabama), booted.alabama);
const content = await page.evaluate(() => window.CaptainLiberty.contentProblems());
check("choice questions do not repeat the subject or hide the answer", content.length === 0, content.slice(0, 6).join("; "));
check("a 5.0 save keeps its 77 coins", booted.score === 77, String(booted.score));
check("version marker is 6.0", booted.version === "Captain Adventure 6.0: Arcade and Outlying Islands Mega Update", booted.version);
check("Turtle Cove is restored", !!(booted.isle && booted.isle.name === "Turtle Cove" && booted.isle.R === 19), JSON.stringify(booted.isle));
check("Liberty Isle uses the green mountain", !!(booted.host && booted.host.dock && Math.hypot(booted.host.x - 175, booted.host.z - 231) < 40), JSON.stringify(booted.host));

const lawn = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const mesh = C.scene.getObjectByName("v51-terrain");
  if (!mesh || !mesh.geometry.attributes.color) return { missing: true };
  const pos = mesh.geometry.attributes.position;
  const col = mesh.geometry.attributes.color;
  const host = C.liberty.host();
  const dx = host.dock.x - host.x;
  const dz = host.dock.z - host.z;
  const len = Math.hypot(dx, dz) || 1;
  const fx = dx / len;
  const fz = dz / len;
  const spots = C.liberty.stations().filter((s) => s.id !== "rally" && s.id !== "tunnel").map((s) => ({ id: s.id, x: s.x, z: s.z }));
  spots.push({ id: "plaza", x: host.x + fx * 22, z: host.z + fz * 22 });
  return spots.map((spot) => {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let n = 0;
    for (let i = 0; i < pos.count; i += 2) {
      const ddx = pos.getX(i) - spot.x;
      const ddz = pos.getZ(i) - spot.z;
      if (ddx * ddx + ddz * ddz > 16) continue;
      sr += col.getX(i);
      sg += col.getY(i);
      sb += col.getZ(i);
      n++;
    }
    const sample = n ? { r: sr / n, g: sg / n, b: sb / n, n: n } : null;
    const green = !!(sample && sample.g > sample.r * 1.35 && sample.g > sample.b * 1.1 && sample.g > 0.12 && sample.r < 0.55);
    return { id: spot.id, green: green, sample: sample };
  });
});
check("station pads and the plaza stay green", Array.isArray(lawn) && lawn.length >= 4 && lawn.every((s) => s.green), JSON.stringify(lawn));

const spanLay = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  let span = null;
  C.scene.traverse((o) => { if (o.userData && o.userData.span) span = o.userData.span; });
  const turtle = C.isl.L.find((n) => n.id === "turtle");
  const rally = C.liberty.stations().find((s) => s.id === "rally");
  const water = -0.55;
  if (!span || !turtle || !rally) return { missing: true };
  const inlandA = { x: span.ax - span.ux * 1.8, z: span.az - span.uz * 1.8 };
  const inlandB = { x: span.bx + span.ux * 1.8, z: span.bz + span.uz * 1.8 };
  const yA = C.groundAt(inlandA.x, inlandA.z);
  const yB = C.groundAt(inlandB.x, inlandB.z);
  const pts = [];
  for (let t = 1.2; t < span.len - 1; t += 1.6) pts.push({ x: span.ax + span.ux * t, z: span.az + span.uz * t });
  const last = pts[pts.length - 1];
  const dx = rally.x - last.x;
  const dz = rally.z - last.z;
  const hops = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 1.6));
  for (let i = 1; i <= hops; i++) pts.push({ x: last.x + dx * (i / hops), z: last.z + dz * (i / hops) });
  const blocked = pts.filter((p) => !C.walkable(p.x, p.z)).length;
  return {
    terrainA: span.terrainA, terrainB: span.terrainB, deckA: span.deckA, deckB: span.deckB,
    yA: yA, yB: yB,
    gapA: Math.abs(span.deckA - span.terrainA), gapB: Math.abs(span.deckB - span.terrainB),
    landA: span.terrainA >= water + 0.15 && yA >= water + 0.15,
    landB: span.terrainB >= water + 0.15 && yB >= water + 0.15,
    rallyD: Math.hypot(rally.x - turtle.cx, rally.z - turtle.cz),
    turtleR: turtle.R,
    blocked: blocked,
    steps: pts.length
  };
});
check("bridge ends sit on land", !!(spanLay && spanLay.landA && spanLay.landB && spanLay.gapA < 0.6 && spanLay.gapB < 0.6), JSON.stringify(spanLay));
check("rally pad is on Turtle Cove and reachable across the bridge", !!(spanLay && spanLay.rallyD < spanLay.turtleR - 2 && spanLay.blocked === 0), JSON.stringify(spanLay));

const bridgeWalk = await page.evaluate(() => new Promise((resolve) => {
  const C = window.CaptainAdventure;
  let span = null;
  C.scene.traverse((o) => { if (o.userData && o.userData.span) span = o.userData.span; });
  if (!span) { resolve({ missing: true }); return; }
  const samples = [];
  let prev = null;
  let snag = 0;
  let gap = 0;
  for (let t = -span.lead; t <= span.len + span.lead; t += 0.45) {
    const x = span.ax + span.ux * t;
    const z = span.az + span.uz * t;
    const y = C.groundAt(x, z);
    const walk = C.walkable(x, z);
    if (!walk) gap += 1;
    if (prev != null && Math.abs(y - prev) > 0.42) snag += 1;
    prev = y;
    if (samples.length < 3 || t > span.len + span.lead - 0.5) samples.push({ t: +t.toFixed(1), y: +y.toFixed(2), walk: walk });
  }
  const aim = (fromT, lookT) => {
    const x = span.ax + span.ux * fromT;
    const z = span.az + span.uz * fromT;
    window.__libertyCam = {
      x: x - span.ux * 8, y: 5.5, z: z - span.uz * 8,
      lx: span.ax + span.ux * lookT, ly: 1.6, lz: span.az + span.uz * lookT
    };
  };
  const startT = -span.lead * 0.35;
  const start = { x: span.ax + span.ux * startT, z: span.az + span.uz * startT };
  C.captain.position.set(start.x, C.groundAt(start.x, start.z), start.z);
  aim(startT, span.len);
  C.keys.KeyW = true;
  const t0 = performance.now();
  function ontoDeck() {
    const along = (C.captain.position.x - span.ax) * span.ux + (C.captain.position.z - span.az) * span.uz;
    if (along > 2.4 || performance.now() - t0 > 12000) {
      const nearEnd = span.len + span.lead * 0.15;
      const ex = span.ax + span.ux * nearEnd;
      const ez = span.az + span.uz * nearEnd;
      C.captain.position.set(ex, C.groundAt(ex, ez), ez);
      aim(nearEnd, span.len + span.lead + 6);
      const t1 = performance.now();
      function offEnd() {
        const along2 = (C.captain.position.x - span.ax) * span.ux + (C.captain.position.z - span.az) * span.uz;
        if (along2 > span.len + span.lead + 0.8 || performance.now() - t1 > 12000) {
          C.keys.KeyW = false;
          window.__libertyCam = null;
          resolve({
            snag: snag, gap: gap, onto: along > 2.4, off: along2 > span.len + span.lead + 0.4,
            along: +along.toFixed(2), along2: +along2.toFixed(2), len: +span.len.toFixed(1)
          });
        } else requestAnimationFrame(offEnd);
      }
      requestAnimationFrame(offEnd);
    } else requestAnimationFrame(ontoDeck);
  }
  requestAnimationFrame(ontoDeck);
}));
check("W walks from the island onto the bridge without a step", !!(bridgeWalk && bridgeWalk.onto && bridgeWalk.snag === 0 && bridgeWalk.gap === 0), JSON.stringify(bridgeWalk));
check("W walks off the far ramp onto Turtle Cove", !!(bridgeWalk && bridgeWalk.off), JSON.stringify(bridgeWalk));

const bridgeCross = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  let span = null;
  C.scene.traverse((o) => { if (o.userData && o.userData.span) span = o.userData.span; });
  if (!span) return { missing: true };
  window.__libertyCam = null;
  C.keys.KeyW = false;
  const sideOf = (x, z) => (x - span.ax) * span.px + (z - span.az) * span.pz;
  const alongOf = (x, z) => (x - span.ax) * span.ux + (z - span.az) * span.uz;
  let jump = 0;
  let prev = null;
  [1, -1].forEach((dir) => {
    prev = null;
    const startT = dir > 0 ? -span.lead : span.len + span.lead;
    const endT = dir > 0 ? span.len + span.lead : -span.lead;
    for (let t = startT; dir > 0 ? t <= endT : t >= endT; t += dir * 0.4) {
      for (const s of [0, 0.65, -0.65]) {
        const x = span.ax + span.ux * t + span.px * s;
        const z = span.az + span.uz * t + span.pz * s;
        const y = C.groundAt(x, z);
        if (prev != null && Math.abs(y - prev) > 0.34) jump += 1;
        prev = y;
      }
    }
  });
  const tick = () => C.renderer.render(C.scene, C.camera);
  const mid = span.len * 0.5;
  C.captain.position.set(span.ax + span.ux * mid + span.px * 1.7, 2, span.az + span.uz * mid + span.pz * 1.7);
  tick();
  const clamped = Math.abs(sideOf(C.captain.position.x, C.captain.position.z));
  let sideMax = 0;
  let jumpWalk = 0;
  let prevY = null;
  let blendHi = 0;
  [1, -1].forEach((dir) => {
    C.captain.rotation.y = Math.atan2(span.ux * dir, span.uz * dir);
    const from = dir > 0 ? 0.4 : span.len - 0.4;
    const to = dir > 0 ? span.len - 0.4 : 0.4;
    for (let i = 0; i <= 18; i++) {
      const t = from + (to - from) * (i / 18);
      const side = ((i % 5) - 2) * 0.28;
      const x = span.ax + span.ux * t + span.px * side;
      const z = span.az + span.uz * t + span.pz * side;
      C.captain.position.set(x, C.groundAt(x, z), z);
      tick();
      const pos = C.captain.position;
      const held = Math.abs(sideOf(pos.x, pos.z));
      if (held > sideMax) sideMax = held;
      const expectY = C.groundAt(pos.x, pos.z);
      if (expectY != null && Math.abs(pos.y - expectY) > 0.08) jumpWalk += 1;
      const blend = window.__bridgeCam || 0;
      if (blend > blendHi) blendHi = blend;
    }
  });
  const cam = C.camera.position;
  const cap = C.captain.position;
  const camDist = Math.hypot(cam.x - cap.x, cam.y - cap.y, cam.z - cap.z);
  const offX = span.ax - span.ux * (span.lead + 10);
  const offZ = span.az - span.uz * (span.lead + 10);
  C.captain.position.set(offX, C.groundAt(offX, offZ) || 0.6, offZ);
  let blendLo = 1;
  for (let i = 0; i < 24; i++) {
    tick();
    const blend = window.__bridgeCam || 0;
    if (blend < blendLo) blendLo = blend;
  }
  return {
    jump: jump, jumpWalk: jumpWalk, sideMax: +sideMax.toFixed(2), clamped: +clamped.toFixed(2),
    blendHi: +blendHi.toFixed(2), blendLo: +blendLo.toFixed(2), camDist: +camDist.toFixed(2)
  };
});
check("crossing the bridge both ways stays on the deck", !!(bridgeCross && bridgeCross.sideMax < 1.05 && bridgeCross.clamped < 1.0 && bridgeCross.jump === 0 && bridgeCross.jumpWalk === 0), JSON.stringify(bridgeCross));
check("bridge camera eases in on the span and back off it", !!(bridgeCross && bridgeCross.blendHi > 0.55 && bridgeCross.blendLo < 0.25 && bridgeCross.camDist < 6), JSON.stringify(bridgeCross));

const trip = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const host = C.liberty.host();
  C.boatAt(host.dock.x, host.dock.z, 0);
  const boat = C.VEH.motorboat.obj.position;
  const can = C.isl.canLand(boat);
  C.isl.land(can);
  C.setScore(200);
  return { can: !!(can && can.id === "liberty-mount"), mode: C.mode, x: C.captain.position.x, z: C.captain.position.z, land: host.land };
});
check("the boat can dock at Liberty Isle", trip.can && trip.mode === "walk" && Math.hypot(trip.x - trip.land.x, trip.z - trip.land.z) < 3, JSON.stringify(trip));

async function stand(id) {
  await page.evaluate((stationId) => {
    const C = window.CaptainAdventure;
    const spots = C.liberty.stations().filter((s) => s.id === stationId);
    const spot = spots[0];
    C.teleport(spot.x, spot.z);
    C.mode && C.captain.position.set(spot.x, C.isl.groundAt(spot.x, spot.z) || 0, spot.z);
  }, id);
  await page.keyboard.press("e");
  await page.waitForFunction(() => {
    const layer = document.getElementById("liberty-layer");
    return layer && layer.classList.contains("show");
  }, { timeout: 5000 });
}

async function playSet() {
  const steps = [];
  for (let guard = 0; guard < 12; guard++) {
    const view = await page.evaluate(() => {
      const s = window.CaptainLiberty.session();
      if (!s) return { done: true };
      return { phase: s.phase, i: s.i, type: s.qs[s.i] && s.qs[s.i].type, answer: s.qs[s.i] && s.qs[s.i].answer, order: s.qs[s.i] && s.qs[s.i].correctOrder, picked: s.order && s.order.length, n: s.qs.length };
    });
    if (view.done || view.phase == null) break;
    const mark = view.phase + ":" + view.i + ":" + (view.picked || 0);
    if (view.phase === "ask") {
      if (view.type === "order") {
        const next = view.order[view.picked || 0];
        await page.click(`#liberty-card button[data-i="${next}"]`);
      } else {
        await page.click(`#liberty-card button[data-i="${view.answer}"]`);
      }
    } else if (view.phase === "fact" || view.phase === "tutor" || view.phase === "practice-retry") {
      await page.click("#liberty-next");
    } else if (view.phase === "practice") {
      await page.click("#liberty-card button[data-i=\"0\"]");
    } else break;
    steps.push(view.phase);
    // A fixed pause reads the next question before the click has landed when
    // the machine is busy with the other suites. Wait until this step moves.
    await page.waitForFunction((seen) => {
      const s = window.CaptainLiberty.session();
      if (!s) return true;
      const now = s.phase + ":" + s.i + ":" + ((s.order && s.order.length) || 0);
      return now !== seen;
    }, { timeout: 4000 }, mark).catch(() => {});
  }
  return steps;
}

const stations = ["map", "tunnel", "rally", "quiz"];
const played = {};
for (const id of stations) {
  if (id === "quiz") {
    await stand("quiz");
    await page.click("#liberty-spin");
    await page.waitForFunction(() => {
      const s = window.CaptainLiberty.session();
      return s && s.qs && s.qs.length >= 3;
    });
  } else await stand(id);
  const before = await page.evaluate(() => window.CaptainAdventure.state().score);
  const steps = await playSet();
  const after = await page.evaluate(() => {
    const s = window.CaptainLiberty.session();
    return { score: window.CaptainAdventure.state().score, phase: s && s.phase, steps: s && s.qs && s.qs.length };
  });
  played[id] = { before, after: after.score, gain: after.score - before, phase: after.phase, steps: steps.length };
  check(`${id} set is 3 questions and pays 30 on a perfect first try`, played[id].gain === 30 && after.steps === 3, JSON.stringify(played[id]));
  await page.evaluate(() => window.CaptainLiberty.close());
}

await stand("builder");
const built = await page.evaluate(() => {
  const before = window.CaptainAdventure.state().score;
  const opened = window.CaptainLiberty.build("bell");
  return { before, opened };
});
const gate = await playSet();
const bill = await page.evaluate(() => {
  const s = window.CaptainAdventure.state();
  return { score: s.score, owned: !!(s.v51 && s.v51.landmarks && s.v51.landmarks.bell), story: document.getElementById("liberty-fact") && document.getElementById("liberty-fact").textContent };
});
check("Liberty Bell charges 25 and refunds 1 after a perfect gate", built.before - bill.score === 24 && bill.owned, JSON.stringify({ before: built.before, after: bill.score, owned: bill.owned, gate: gate.length }));
check("the bell story card is on screen", /Independence Hall|LIBERTY/.test(bill.story || ""), bill.story);

const saved = await page.evaluate(() => {
  window.CaptainAdventure.save();
  return JSON.parse(localStorage.getItem("captain-adventure-save-v1"));
});
check("save keeps coins, the yacht, and v51", saved.score === bill.score && saved.prizes.includes("yacht") && saved.v51 && saved.v51.ver === 1 && saved.v51.landmarks.bell === 1, JSON.stringify({ score: saved.score, v51: saved.v51 && saved.v51.ver, bell: saved.v51 && saved.v51.landmarks.bell }));

await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.CaptainLiberty && window.CaptainLiberty.ready, { timeout: 30000 });
await page.evaluate(() => window.CaptainLiberty.ready);
const reloaded = await page.evaluate(() => {
  const s = window.CaptainAdventure.state();
  const mesh = window.CaptainAdventure.scene.getObjectByName("v51-root");
  let bell = false;
  mesh && mesh.traverse((o) => { if (o.userData && o.visible && o.parent && o.parent.visible !== false) bell = true; });
  return { score: s.score, bell: s.v51.landmarks.bell, placed: s.v51.placed.length, yacht: s.prizes.includes("yacht"), fuel: s.fuel.motorboat };
});
check("reload keeps the bell, the coins, and the yacht", reloaded.score === saved.score && reloaded.bell === 1 && reloaded.yacht && reloaded.placed === 3, JSON.stringify(reloaded));
check("fuel rules were not rewritten", reloaded.fuel === 0.5, String(reloaded.fuel));
check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));

if (failures.some((row) => !row.ok)) {
  console.log(JSON.stringify({ passed: failures.filter((r) => r.ok).length, failed: failures.filter((r) => !r.ok).length }, null, 2));
  await browser.close();
  server.close();
  process.exit(1);
}
console.log(JSON.stringify({ passed: failures.length, failed: 0 }, null, 2));
await browser.close();
server.close();
