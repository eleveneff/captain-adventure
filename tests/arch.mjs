/**
 * Gateway Arch lobby and Missouri canoe.
 * Run: node tests/arch.mjs
 */
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const outDir = "/opt/cursor/artifacts/arch";
fs.mkdirSync(outDir, { recursive: true });

const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const server = http.createServer((req, res) => {
  const file = req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0];
  const full = path.join(root, decodeURIComponent(file));
  if (!full.startsWith(root) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404); res.end("no"); return;
  }
  const ext = path.extname(full);
  const types = { ".js": "text/javascript", ".json": "application/json", ".jpg": "image/jpeg", ".html": "text/html", ".bin": "application/octet-stream" };
  res.writeHead(200, { "content-type": types[ext] || "application/octet-stream" });
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(8831, "127.0.0.1", r));

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  protocolTimeout: 180000,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"]
});
const errors = [];
const page = await browser.newPage();
page.on("pageerror", (err) => errors.push(String(err.message || err)));
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });

const save = {
  score: 80, layoutVer: 4, hat: "captain", prizes: ["yacht"],
  fuel: { motorboat: 0.5, yacht: 0.8 },
  v51: {
    ver: 1, placed: [], flags: {}, postcards: [],
    landmarks: { arch: 1 }, cleared: {},
    quiz: { rounds: 0, stars: 0, best: 0 },
    eras: {}, tiers: {}, tierCleared: {},
    seen: { states: [], eras: [], landmarks: [] }, pennant: 0
  }
};
await page.evaluateOnNewDocument((raw) => {
  localStorage.setItem("captain-adventure-save-v1", raw);
}, JSON.stringify(save));

await page.setViewport({ width: 1180, height: 820 });
await page.goto("http://127.0.0.1:8831/index.html?quiet=1", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.evaluate(() => document.getElementById("intro")?.classList.add("hidden"));
await page.waitForFunction(() => window.ArchInterior && window.ArchInterior.door && window.ArchInterior.door(), { timeout: 30000 });

async function shot(name, poseName) {
  await page.evaluate(() => {
    window.__shotMute = 1;
    window.__archHold = 1;
    const fade = document.getElementById("arch-fade");
    if (fade) fade.style.opacity = "0";
    const ban = document.getElementById("winter-banner");
    if (ban) ban.style.setProperty("display", "none", "important");
    document.querySelectorAll("button, #veh-hud, #joy, #hud, #hint, #arch-prompt, #mon-prompt, #lib-prompt").forEach((n) => {
      if (n.closest && n.closest("#arch-card")) return;
      n.style.setProperty("display", "none", "important");
    });
  });
  await new Promise((r) => setTimeout(r, 80));
  const data = await page.evaluate((poseName) => {
    const C = window.CaptainAdventure;
    const pose = window.ArchInterior.pose(poseName);
    window.__archCam = pose;
    window.__archHold = 1;
    if (C.captain) C.captain.visible = !(pose && pose.hideCaptain);
    if (pose && C.camera) {
      C.camera.up.set(0, 1, 0);
      C.camera.position.set(pose.x, pose.y, pose.z);
      C.camera.lookAt(pose.lx, pose.ly, pose.lz);
    }
    C.renderer.render(C.scene, C.camera);
    return C.renderer.domElement.toDataURL("image/png");
  }, poseName);
  const comma = data.indexOf(",");
  fs.writeFileSync(path.join(outDir, name + ".png"), Buffer.from(data.slice(comma + 1), "base64"));
}

await new Promise((r) => setTimeout(r, 700));
const worldHold = await page.evaluate(() => new Promise((resolve) => {
  const C = window.CaptainAdventure;
  const orig = C.renderer.render.bind(C.renderer);
  let paints = 0;
  C.renderer.render = function () { paints += 1; return orig.apply(this, arguments); };
  window.__archHold = 1;
  const covered = window.CAWorldCovered();
  paints = 0;
  let n = 0;
  function step() {
    n += 1;
    if (n < 8) requestAnimationFrame(step);
    else {
      const paused = paints;
      window.__archHold = 0;
      const open = window.CAWorldCovered();
      paints = 0;
      let m = 0;
      function live() {
        m += 1;
        if (m < 8) requestAnimationFrame(live);
        else {
          C.renderer.render = orig;
          resolve({ covered, paused, open, live: paints });
        }
      }
      requestAnimationFrame(live);
    }
  }
  requestAnimationFrame(step);
}));
check("an arch hold pauses the world loop", worldHold.covered === true && worldHold.paused === 0 && worldHold.open === false && worldHold.live > 0, JSON.stringify(worldHold));

const beforeEnter = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  C.renderer.render(C.scene, C.camera);
  const mesh = window.ArchInterior.door().mesh;
  const door = window.ArchInterior.door().group;
  const withDoor = C.renderer.info.render.calls;
  const doorWas = door.visible;
  door.visible = false;
  C.renderer.render(C.scene, C.camera);
  const withoutDoor = C.renderer.info.render.calls;
  door.visible = doorWas;
  const hidden = mesh.visible;
  mesh.visible = false;
  const blocked = window.ArchInterior.enter();
  mesh.visible = hidden;
  return {
    draws: withDoor,
    doorDraws: withDoor - withoutDoor,
    withoutDoor,
    blocked: blocked,
    trip: window.ArchInterior.trip(),
    sparkle: document.querySelectorAll(".arch-sparkle").length,
    video: !!(window.MonumentVideo && window.MonumentVideo.available("arch"))
  };
});
check("the door stays shut until the arch is owned", beforeEnter.blocked === false);
check("the trip is a fade of about half a second with no sparkle", beforeEnter.trip.fade && beforeEnter.trip.sparkle === false && beforeEnter.trip.ms === 500 && beforeEnter.sparkle === 0, JSON.stringify(beforeEnter.trip));
check("the video button can see the Arch interior", beforeEnter.video === true);

const entered = await page.evaluate(() => {
  const before = window.CaptainAdventure.state().score;
  const ok = window.ArchInterior.enter();
  const fade = document.getElementById("arch-fade");
  return {
    ok, before,
    inside: window.ArchInterior.inside(),
    hidden: window.ArchInterior.exteriorHidden(),
    words: window.ArchInterior.words(),
    fade: fade && fade.dataset.ms === "500" && fade.dataset.sparkle === "0",
    v53: window.CaptainAdventure.state().v53 || null,
    err: window.__archErr || ""
  };
});
check("the door opens and unloads the island", entered.ok && entered.inside && entered.hidden, JSON.stringify(entered));
check("the passage is about 300 words", entered.words >= 280 && entered.words <= 360, String(entered.words));
check("entry does not mint a passport or change coins", !entered.v53 && entered.before === 80, JSON.stringify(entered));
check("reduced motion uses that same fade", entered.fade === true, JSON.stringify(entered));

await shot("lobby", "lobby");
await shot("window", "window");
await shot("sacagawea-close", "close");

const budget = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const M = window.ArchInterior;
  function sample(poseName) {
    const pose = M.pose(poseName);
    window.__archCam = pose;
    C.camera.position.set(pose.x, pose.y, pose.z);
    C.camera.lookAt(pose.lx, pose.ly, pose.lz);
    for (let i = 0; i < 4; i++) C.renderer.render(C.scene, C.camera);
    const samples = [];
    for (let i = 0; i < 8; i++) {
      const a = performance.now();
      C.renderer.render(C.scene, C.camera);
      samples.push(performance.now() - a);
    }
    samples.sort((x, y) => x - y);
    const ms = samples[3];
    return { draws: C.renderer.info.render.calls, fps: Math.round(1000 / Math.max(ms, 0.01)) };
  }
  const lobby = sample("lobby");
  const windowShot = sample("window");
  const floor = (() => {
    let an = 0;
    C.scene.traverse((o) => { if (o.name === "arch-floor" && o.material && o.material.map) an = o.material.map.anisotropy; });
    return an;
  })();
  return {
    lobby, windowShot, floor,
    coverW: M.cover("window"),
    coverG: M.cover("guide"),
    people: M.peopleClear(),
    prop: M.proportions(),
    shadows: M.shadows(),
    seed: M.usesIslandSeed(),
    policy: M.coverPolicy(),
    outdoor: beforeEnterDraws()
  };
  function beforeEnterDraws() { return 0; }
});
console.log("BUDGET", JSON.stringify(budget));
check("the lobby stays within 200 draws", budget.lobby.draws <= 200, JSON.stringify(budget.lobby));
check("the lobby clears 50 fps", budget.lobby.fps >= 50, JSON.stringify(budget.lobby));
check("the window beauty camera stays within 80 draws", budget.windowShot.draws <= 80, JSON.stringify(budget.windowShot));
check("the window and the guide stay visible", budget.coverW.seen > 0 && budget.coverW.fraction <= 0.1 && budget.coverG.seen > 0 && budget.coverG.fraction <= 0.1, JSON.stringify({ w: budget.coverW, g: budget.coverG }));
check("occlusion skips rings, landmarks, and the hero", budget.policy === "rings,landmarks,hero");
check("Sacagawea keeps clearance from the approach cameras", budget.people.every((p) => p.clear), JSON.stringify(budget.people));
check("Sacagawea is not a big head or stubby legs", budget.prop && !budget.prop.bigHead && !budget.prop.stubby, JSON.stringify(budget.prop));
check("a contact shadow sits under the characters", budget.shadows >= 2);
check("the floor anisotropy is at least 8", budget.floor >= 8, String(budget.floor));
check("new props do not use the island random seed", budget.seed === false);

const outdoor = beforeEnter.draws;
check("the Arch door adds only a few outdoor draws", beforeEnter.doorDraws <= 8, JSON.stringify({ outdoor, door: beforeEnter.doorDraws, without: beforeEnter.withoutDoor }));

await page.evaluate(() => window.ArchInterior.openReading());
const ipad = await page.evaluate(() => {
  const card = document.getElementById("arch-card");
  const pass = document.getElementById("arch-pass");
  const box = card.getBoundingClientRect();
  return {
    left: box.left, right: box.right, top: box.top, bottom: box.bottom,
    w: window.innerWidth, h: window.innerHeight,
    scroll: pass.scrollHeight > pass.clientHeight + 4
  };
});
check("the passage card fits an iPad", ipad.left >= -1 && ipad.right <= ipad.w + 1 && ipad.top >= -1 && ipad.bottom <= ipad.h + 1, JSON.stringify(ipad));
check("the passage scrolls", ipad.scroll, JSON.stringify(ipad));

const taught = await page.evaluate(() => {
  document.getElementById("arch-go").click();
  const before = window.CaptainAdventure.state().score;
  window.ArchInterior.answer(1);
  const text = document.getElementById("arch-card").innerText;
  return { before, after: window.CaptainAdventure.state().score, teach: /learn|Fact/i.test(text) };
});
check("a miss opens the teach-it and does not pay", taught.teach && taught.after === taught.before, JSON.stringify(taught));
const practice = await page.evaluate(() => {
  document.getElementById("arch-prac").click();
  const before = window.CaptainAdventure.state().score;
  window.ArchInterior.answer(0);
  return { before, after: window.CaptainAdventure.state().score };
});
check("practice pays 0 coins", practice.after === practice.before, JSON.stringify(practice));

await page.evaluate(() => {
  const btn = document.getElementById("arch-close");
  if (btn) btn.click();
  window.__archCam = null;
  window.__archHold = 0;
  window.ArchInterior.exit();
});
const reset = await page.evaluate(() => {
  const ok = window.ArchInterior.enter();
  return { ok, attempt: window.ArchInterior.attempt() };
});
check("leaving before the set clears the unpaid attempt", reset.ok && !reset.attempt, JSON.stringify(reset));

await page.evaluate(() => {
  window.ArchInterior.openReading();
  document.getElementById("arch-go").click();
  window.ArchInterior.answer(0);
});
const q1 = await page.evaluate(() => {
  const s = window.CaptainAdventure.state();
  return { score: s.score, v53: s.v53 || null, done: window.ArchInterior.attempt().done[0] };
});
check("question 1 pays nothing and does not stamp yet", q1.done && q1.score === 80 && !q1.v53, JSON.stringify(q1));

const ride = await page.evaluate(() => {
  const started = window.ArchInterior.canoe.start();
  const spec = window.ArchInterior.canoe.spec();
  const pad = document.getElementById("arch-pad");
  const buttons = [...pad.querySelectorAll("button")].map((b) => {
    const r = b.getBoundingClientRect();
    return { t: b.textContent, w: r.width, h: r.height };
  });
  const before = window.CaptainAdventure.state().score;
  const world0 = window.ArchInterior.worldRenders();
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(1.2);
  const moved = window.ArchInterior.canoe.state();
  window.ArchInterior.canoe.hold({ d: 1 });
  window.ArchInterior.canoe.tick(0.4);
  const afterD = window.ArchInterior.canoe.state();
  window.ArchInterior.canoe.hold({});
  window.ArchInterior.canoe.seek(26, -1.65);
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(0.35);
  const rocked = window.ArchInterior.canoe.state();
  const score = window.CaptainAdventure.state().score;
  window.ArchInterior.canoe.hold({});
  window.ArchInterior.canoe.seek(68, 0.4);
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(0.25);
  const picked = window.ArchInterior.canoe.state();
  window.CAReduceMotion = true;
  const splash0 = window.ArchInterior.canoe.splash();
  window.ArchInterior.canoe.seek(54, 1.65);
  window.ArchInterior.canoe.tick(0.3);
  const splash1 = window.ArchInterior.canoe.splash();
  window.CAReduceMotion = false;
  window.ArchInterior.canoe.hold({});
  window.ArchInterior.canoe.seek(88, 0);
  const holdWas = window.__archHold;
  window.__archHold = 0;
  const riding = window.CAWorldCovered() === true;
  window.__archHold = holdWas || 1;
  window.ArchInterior.canoe.render();
  const world1 = window.ArchInterior.worldRenders();
  const samples = [];
  for (let i = 0; i < 8; i++) {
    const a = performance.now();
    window.ArchInterior.canoe.render();
    samples.push(performance.now() - a);
  }
  samples.sort((x, y) => x - y);
  const ms = samples[3];
  window.__canoeShot = window.CaptainAdventure.renderer.domElement.toDataURL("image/png");
  return {
    started, spec, buttons, before, moved, afterD, rocked, score, picked, splash0, splash1,
    mg: window.__MG_OPEN, worldDelta: world1 - world0,
    fps: Math.round(1000 / Math.max(ms, 0.01)),
    draws: window.CaptainAdventure.renderer.info.render.calls,
    npc: window.ArchInterior.canoe.npcInLane(),
    arch: window.ArchInterior.canoe.hasArch(),
    riding
  };
});
console.log("RIDE", JSON.stringify(ride));
check("the canoe launches from the lobby dock on the Missouri", ride.started && ride.spec.river === "missouri" && ride.spec.cruise === 22.5, JSON.stringify(ride.spec));
check("the chase camera looks farther ahead than the swan", ride.spec.back === 9 && ride.spec.up === 4.5 && ride.spec.ahead === 20);
check("hazards stay at least a second of cruise apart", ride.spec.hazards.every((u, i, a) => i === 0 || u - a[i - 1] >= 22));
check("the touch buttons are at least 64px", ride.buttons.length === 5 && ride.buttons.every((b) => b.w >= 64 && b.h >= 64) && ride.buttons.some((b) => b.t === "Duck"), JSON.stringify(ride.buttons));
check("holding forward for 1200 ms moves the canoe", ride.moved.u > 8, JSON.stringify(ride.moved));
check("D does nothing", Math.abs(ride.afterD.side - ride.moved.side) < 0.05, JSON.stringify({ moved: ride.moved, afterD: ride.afterD }));
check("a rock slows the canoe and does not charge coins", ride.rocked.hit > 0 && ride.rocked.speed < ride.spec.cruise && ride.score === 80, JSON.stringify(ride.rocked));
check("a pickup pays 0", ride.picked.got >= 1 && ride.score === 80, JSON.stringify(ride.picked));
check("reduced motion skips the splash", ride.splash1 === ride.splash0, JSON.stringify(ride));
check("the world does not render during the ride", ride.mg === 1 && ride.worldDelta === 0 && ride.riding === true, JSON.stringify(ride));
check("the ride stays at 50 fps with the island unloaded", ride.fps >= 50, JSON.stringify({ fps: ride.fps, draws: ride.draws }));
check("no NPC stands in the canoe start lane", ride.npc === 0 && ride.arch === false);

const canoeUrl = await page.evaluate(() => window.__canoeShot || "");
fs.writeFileSync(path.join(outDir, "canoe-speed.png"), Buffer.from(canoeUrl.slice(canoeUrl.indexOf(",") + 1), "base64"));

const checkpoint = await page.evaluate(() => {
  window.__archHold = 0;
  window.ArchInterior.canoe.seek(119, 0);
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(0.4);
  window.ArchInterior.canoe.hold({});
  window.__archHold = 1;
  window.ArchInterior.canoe.render();
  const text = document.getElementById("arch-card").innerText;
  const st = window.ArchInterior.canoe.state();
  return { text: text.slice(0, 180), paused: st.paused, u: st.u, score: window.CaptainAdventure.state().score };
});
check("checkpoint 2 opens over the canoe", /630|1963|Missouri/i.test(checkpoint.text) && checkpoint.paused, JSON.stringify(checkpoint));
await page.screenshot({ path: path.join(outDir, "checkpoint-card.png") });

const perfect = await page.evaluate(() => {
  const before = window.CaptainAdventure.state().score;
  window.ArchInterior.answer(0);
  window.__archHold = 0;
  window.ArchInterior.canoe.seek(299, 0);
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(0.4);
  window.ArchInterior.canoe.hold({});
  const beforeQ3 = window.CaptainAdventure.state().score;
  window.ArchInterior.answer(0);
  const s = window.CaptainAdventure.state();
  return { before, beforeQ3, after: s.score, stamp: s.v53 && s.v53.stamps.arch, cleared: s.v53 && s.v53.cleared.arch, yacht: (s.prizes || []).indexOf("yacht") >= 0, fuel: s.fuel && s.fuel.yacht, owned: s.v51.landmarks.arch };
});
check("questions 2 and 3 pay only when the set is finished", perfect.before === 80 && perfect.beforeQ3 === 80, JSON.stringify(perfect));
check("a perfect set pays 20 once and stamps the passport", perfect.after === 100 && perfect.stamp === 1 && perfect.cleared === 1, JSON.stringify(perfect));
check("the old save still owns the arch, the yacht, and its fuel", perfect.yacht && perfect.fuel === 0.8 && perfect.owned === 1, JSON.stringify(perfect));

const miss = await page.evaluate(() => {
  const done = document.getElementById("arch-done");
  if (done) done.click();
  window.ArchInterior.openReading();
  document.getElementById("arch-go").click();
  window.ArchInterior.answer(0);
  window.ArchInterior.canoe.start();
  window.__archHold = 0;
  window.ArchInterior.canoe.seek(119, 0);
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(0.4);
  window.ArchInterior.canoe.hold({});
  const before = window.CaptainAdventure.state().score;
  const u0 = window.ArchInterior.canoe.state().u;
  window.ArchInterior.answer(1);
  window.__archHold = 1;
  window.ArchInterior.canoe.render();
  const text = document.getElementById("arch-card").innerText;
  const st = window.ArchInterior.canoe.state();
  return { before, teach: /learn|Fact/i.test(text), paused: st.paused, u: st.u, u0 };
});
check("a miss on the river teaches over the paused canoe", miss.teach && miss.paused && miss.before === 100 && Math.abs(miss.u - miss.u0) < 0.01, JSON.stringify(miss));
await page.screenshot({ path: path.join(outDir, "miss-card.png") });

const replay = await page.evaluate(() => {
  document.getElementById("arch-prac").click();
  const afterPractice = window.CaptainAdventure.state().score;
  window.ArchInterior.answer(0);
  window.ArchInterior.answer(0);
  window.__archHold = 0;
  window.ArchInterior.canoe.seek(299, 0);
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(0.4);
  window.ArchInterior.answer(0);
  return { practice: afterPractice, score: window.CaptainAdventure.state().score };
});
check("practice on the river pays 0", replay.practice === 100, JSON.stringify(replay));
check("a replay pays 0", replay.score === 100, JSON.stringify(replay));

const retry = await page.evaluate(() => {
  const done = document.getElementById("arch-done");
  if (done) done.click();
  const s = window.CaptainAdventure.state();
  s.v53.cleared.arch = 0;
  const before = s.score;
  window.ArchInterior.openReading();
  document.getElementById("arch-go").click();
  window.ArchInterior.answer(1);
  document.getElementById("arch-prac").click();
  window.ArchInterior.answer(0);
  window.ArchInterior.answer(0);
  window.ArchInterior.canoe.start();
  window.ArchInterior.canoe.seek(119, 0);
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(0.5);
  window.ArchInterior.answer(0);
  window.ArchInterior.canoe.seek(299, 0);
  window.ArchInterior.canoe.tick(0.5);
  window.ArchInterior.answer(0);
  return { before, after: window.CaptainAdventure.state().score };
});
check("a set that needed practice pays 10 once", retry.after === retry.before + 10, JSON.stringify(retry));

const video = await page.evaluate(() => {
  const done = document.getElementById("arch-done");
  if (done) done.click();
  const before = window.CaptainAdventure.state().score;
  const opened = window.MonumentVideo.open("arch");
  const paused = window.__videoPause;
  const mid = window.CaptainAdventure.state().score;
  window.MonumentVideo.close();
  return { opened, paused, before, mid, after: window.CaptainAdventure.state().score, pauseAfter: window.__videoPause };
});
check("the Arch video pauses the world and does not pay", video.opened && video.paused === 1 && video.mid === video.before && video.after === video.before && !video.pauseAfter, JSON.stringify(video));

await page.setViewport({ width: 1024, height: 768, deviceScaleFactor: 1 });
// Pin the drawing buffer so the canoe-eddy golden is always 1024x768 (adaptive quality changed it between runs).
await page.evaluate(() => { const r = window.CaptainAdventure.renderer; window.__v82lock = true; r.setPixelRatio(1); r.setSize(1024, 768); window.dispatchEvent(new Event("resize")); r.setPixelRatio(1); r.setSize(1024, 768); });
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => { const r = window.CaptainAdventure.renderer; r.setPixelRatio(1); r.setSize(1024, 768); });
const kit = await page.evaluate(() => {
  const C = window.CAKit;
  return { version: C && C.KIT_VERSION, feel: !!(C && C.feel), runner: !!(C && C.runner), sfx: !!(C && C.sfx), input: !!(C && C.input) };
});
check("the RPG kit v1 is loaded once", kit.version === 1 && kit.feel && kit.runner && kit.sfx && kit.input, JSON.stringify(kit));

const rapids = await page.evaluate(() => {
  const score = window.CaptainAdventure.state().score;
  window.ArchInterior.canoe.start();
  window.ArchInterior.canoe.seek(175, 2.3);
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(0.35);
  const st = window.ArchInterior.canoe.state();
  window.ArchInterior.canoe.render();
  window.__canoeShot = window.CaptainAdventure.renderer.domElement.toDataURL("image/png");
  return { speed: st.speed, combo: st.combo, boost: st.boost, score: window.CaptainAdventure.state().score, before: score, u: st.u };
});
check("an eddy is a safe lane and a speed boost that pays 0", rapids.combo >= 1 && rapids.boost > 0 && rapids.score === rapids.before, JSON.stringify(rapids));
fs.writeFileSync("/opt/cursor/artifacts/canoe-rapids/canoe-eddy.png", Buffer.from(String(await page.evaluate(() => window.__canoeShot)).split(",")[1], "base64"));

const telegraph = await page.evaluate(() => {
  window.ArchInterior.canoe.seek(110, 0);
  window.ArchInterior.canoe.forceVolley("draw");
  const st = window.ArchInterior.canoe.state();
  window.ArchInterior.canoe.render();
  window.__canoeShot = window.CaptainAdventure.renderer.domElement.toDataURL("image/png");
  return st.volley;
});
check("a volley draws before it fires", telegraph === "draw", telegraph);
fs.writeFileSync("/opt/cursor/artifacts/canoe-rapids/archer-telegraph.png", Buffer.from(String(await page.evaluate(() => window.__canoeShot)).split(",")[1], "base64"));

const duck = await page.evaluate(() => {
  window.ArchInterior.canoe.seek(130, 0);
  window.ArchInterior.canoe.forceVolley("fly");
  window.ArchInterior.canoe.duck();
  window.ArchInterior.canoe.tick(0.05);
  window.ArchInterior.canoe.render();
  window.__canoeShot = window.CaptainAdventure.renderer.domElement.toDataURL("image/png");
  window.ArchInterior.canoe.tick(0.55);
  const st = window.ArchInterior.canoe.state();
  return { cargo: st.cargo, duck: st.duck, volley: st.volley };
});
check("ducking a volley keeps the bundles", duck.cargo === 4, JSON.stringify(duck));
fs.writeFileSync("/opt/cursor/artifacts/canoe-rapids/duck.png", Buffer.from(String(await page.evaluate(() => window.__canoeShot)).split(",")[1], "base64"));

const hit = await page.evaluate(() => {
  window.ArchInterior.canoe.seek(140, 0);
  window.ArchInterior.canoe.forceVolley("fly");
  window.ArchInterior.canoe.tick(0.6);
  return window.ArchInterior.canoe.state().cargo;
});
check("a volley hit costs cargo and not a coin", hit === 3, String(hit));

const portage = await page.evaluate(() => {
  window.ArchInterior.canoe.seek(250, 0);
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(0.2);
  window.ArchInterior.canoe.duck();
  window.ArchInterior.canoe.tick(0.4);
  const st = window.ArchInterior.canoe.state();
  window.ArchInterior.canoe.render();
  window.__canoeShot = window.CaptainAdventure.renderer.domElement.toDataURL("image/png");
  return { portage: st.portage, cargo: st.cargo };
});
check("E in the portage window carries the canoe", portage.portage === true && portage.cargo === 3, JSON.stringify(portage));
fs.writeFileSync("/opt/cursor/artifacts/canoe-rapids/portage.png", Buffer.from(String(await page.evaluate(() => window.__canoeShot)).split(",")[1], "base64"));

const missedPort = await page.evaluate(() => {
  window.ArchInterior.canoe.stop();
  window.ArchInterior.canoe.start();
  window.ArchInterior.canoe.seek(247, 0);
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(1.2);
  return window.ArchInterior.canoe.state();
});
check("missing the portage costs a bundle and does not stop the run", missedPort.cargo === 3 && missedPort.u > 260 && !missedPort.paused, JSON.stringify(missedPort));

const recap = await page.evaluate(() => {
  window.ArchInterior.canoe.seek(36, 0);
  window.ArchInterior.canoe.render();
  window.ArchInterior.canoe.showRecap();
  return (document.getElementById("arch-card") || {}).innerText || "";
});
check("the recap tells the true Missouri story", /bundles saved/.test(recap) && /Teton/.test(recap) && /Two Medicine/.test(recap) && /Sacagawea/.test(recap) && /never attacked with arrows/.test(recap) && !/eddy streak/.test(recap) && !/Press E/.test(recap), recap.slice(0, 280));
await page.screenshot({ path: "/opt/cursor/artifacts/canoe-rapids/recap-card.png" });
await page.evaluate(() => {
  const done = document.getElementById("arch-done");
  if (done) done.click();
});

const tiers = await page.evaluate(() => {
  const s0 = window.CaptainAdventure.state();
  if (!s0.v53) s0.v53 = {};
  s0.v53.canoeMaster = 0;
  const locked = window.ArchInterior.canoe.setTier("master");
  window.ArchInterior.canoe.stop();
  const opened = window.ArchInterior.canoe.tiers();
  const text = (document.getElementById("arch-card") || {}).innerText || "";
  const s = window.CaptainAdventure.state();
  if (!s.v53) s.v53 = {};
  s.v53.canoeMaster = 1;
  const openedAfter = window.ArchInterior.canoe.setTier("master");
  return { locked, opened, text, openedAfter, score: s.score };
});
check("master stays locked until the first win and still pays 0", tiers.locked === false && tiers.opened && /Master/.test(tiers.text) && /locked/.test(tiers.text) && tiers.openedAfter === true, JSON.stringify(tiers));
await page.screenshot({ path: "/opt/cursor/artifacts/canoe-rapids/tier-select.png" });

const stuck = await page.evaluate(() => {
  const before = window.CaptainAdventure.state().score;
  window.ArchInterior.canoe.start("journeyman");
  window.ArchInterior.canoe.hold({ w: 1, a: 1, s: 1 });
  window.dispatchEvent(new Event("blur"));
  const held = window.ArchInterior.canoe.held();
  window.ArchInterior.canoe.seek(170, 0);
  window.ArchInterior.canoe.hold({ w: 1 });
  window.ArchInterior.canoe.tick(0.4);
  window.ArchInterior.canoe.render();
  window.__canoeShot = window.CaptainAdventure.renderer.domElement.toDataURL("image/png");
  const st = window.ArchInterior.canoe.state();
  return { held, tier: st.tier, score: window.CaptainAdventure.state().score, before, draws: window.CaptainAdventure.renderer.info.render.calls };
});
check("clearHeld drops stuck keys on blur", !stuck.held.w && !stuck.held.a && !stuck.held.s, JSON.stringify(stuck.held));
check("a tier does not pay coins", stuck.score === stuck.before && stuck.tier === "journeyman", JSON.stringify(stuck));
fs.writeFileSync("/opt/cursor/artifacts/canoe-rapids/canoe-rapids.png", Buffer.from(String(await page.evaluate(() => window.__canoeShot)).split(",")[1], "base64"));
await page.screenshot({ path: "/opt/cursor/artifacts/canoe-rapids/ipad-overview.png" });
console.log("CANOE DRAWS", stuck.draws);

const back = await page.evaluate(() => {
  window.__archHold = 0;
  window.__archCam = null;
  window.ArchInterior.exit();
  const d = window.ArchInterior.door();
  const p = window.CaptainAdventure.captain.position;
  const s = window.CaptainAdventure.state();
  return { inside: window.ArchInterior.inside(), dist: Math.hypot(p.x - d.x, p.z - d.z), score: s.score, mg: s.mg || null };
});
check("exit returns to the outdoor door", !back.inside && back.dist < 8, JSON.stringify(back));

const reduceSame = await page.evaluate(() => {
  window.CAReduceMotion = true;
  const trip = window.ArchInterior.trip();
  window.CAReduceMotion = false;
  return trip;
});
check("reduced motion does not add sparkle", reduceSame.sparkle === false && reduceSame.reduceSame === true);

const bad = errors.filter((e) => !/youtube|YT\.|net::|Failed to load|favicon|play\(\)|postMessage/i.test(e));
check("no page errors", bad.length === 0, bad.slice(0, 4).join(" | "));

const failed = failures.filter((f) => !f.ok).length;
console.log(JSON.stringify({ passed: failures.length - failed, failed, outdoor, lobby: budget.lobby, window: budget.windowShot, rideFps: ride.fps }, null, 2));
await browser.close();
await new Promise((r) => server.close(r));
process.exit(failed ? 1 : 0);
