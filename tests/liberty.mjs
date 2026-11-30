/**
 * Statue of Liberty interior: door, one set, payout, stamp, crown, iPad shots.
 * Run: node tests/liberty.mjs
 */
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const outDir = "/opt/cursor/artifacts/liberty";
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
  const types = {
    ".js": "text/javascript", ".json": "application/json", ".jpg": "image/jpeg",
    ".html": "text/html", ".bin": "application/octet-stream"
  };
  res.writeHead(200, { "content-type": types[ext] || "application/octet-stream" });
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(8814, "127.0.0.1", r));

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
    landmarks: { liberty: 1 }, cleared: {},
    quiz: { rounds: 0, stars: 0, best: 0 },
    eras: {}, tiers: {}, tierCleared: {},
    seen: { states: [], eras: [], landmarks: [] }, pennant: 0
  }
};
await page.evaluateOnNewDocument((raw) => {
  localStorage.setItem("captain-adventure-save-v1", raw);
}, JSON.stringify(save));

await page.setViewport({ width: 1180, height: 820 });
await page.goto("http://127.0.0.1:8814/index.html?quiet=1", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.evaluate(() => document.getElementById("intro")?.classList.add("hidden"));
await page.waitForFunction(() => window.LibertyInterior && window.LibertyInterior.door && window.LibertyInterior.door(), { timeout: 30000 });

async function hideHud() {
  await page.evaluate(() => {
    window.__shotMute = 1;
    document.querySelectorAll("button, #veh-hud, #joy, #hud, #hint, #lib-prompt, #mon-prompt, #prompt, #liberty-prompt, #liberty-progress, #liberty-layer").forEach((n) => {
      n.style.setProperty("display", "none", "important");
    });
  });
}
async function shot(name, poseName) {
  await hideHud();
  await new Promise((r) => setTimeout(r, 280));
  await page.evaluate((poseName) => {
    const C = window.CaptainAdventure;
    const pose = window.LibertyInterior.pose(poseName);
    window.__libertyShot = poseName === "crown" ? pose : null;
    window.__libertyCam = pose;
    if (C.captain) C.captain.visible = !(pose && pose.hideCaptain);
    if (pose && C.camera) {
      C.camera.position.set(pose.x, pose.y, pose.z);
      C.camera.lookAt(pose.lx, pose.ly, pose.lz);
      if (C.camera.updateMatrixWorld) C.camera.updateMatrixWorld();
    }
    C.renderer.render(C.scene, C.camera);
  }, poseName);
  await page.screenshot({ path: path.join(outDir, name + ".png") });
}

const entered = await page.evaluate(() => {
  const before = window.CaptainAdventure.state().score;
  const ok = window.LibertyInterior.enter();
  return {
    ok, before,
    inside: window.LibertyInterior.inside(),
    hidden: window.LibertyInterior.exteriorHidden(),
    words: window.LibertyInterior.words(),
    err: window.__libErr || ""
  };
});
check("the door opens and unloads the island", entered.ok && entered.inside && entered.hidden, JSON.stringify(entered));
check("the passage is about 300 words", entered.words >= 280 && entered.words <= 360, String(entered.words));

await page.evaluate(() => window.LibertyInterior.goTorch());
await shot("torch-hall", "torch");
await page.evaluate(() => window.LibertyInterior.goIron());
await shot("iron-gallery", "iron");
await page.evaluate(() => window.LibertyInterior.goCopper());
await shot("copper-table", "copper");
await page.evaluate(() => window.LibertyInterior.goEllis());
await shot("ellis-gallery", "ellis");
await page.evaluate(() => window.LibertyInterior.goGuide());
await shot("bartholdi", "guide");

const stops = [];
for (const [label, poseName, go] of [
  ["torch hall", "torch", "goTorch"],
  ["iron gallery", "iron", "goIron"],
  ["copper table", "copper", "goCopper"],
  ["Ellis gallery", "ellis", "goEllis"],
  ["Bartholdi", "guide", "goGuide"],
  ["crown", "crown", "goCrown"]
]) {
  const row = await page.evaluate(async (label, poseName, go) => {
    const C = window.CaptainAdventure;
    const M = window.LibertyInterior;
    M[go]();
    const pose = M.pose(poseName);
    window.__libertyShot = poseName === "crown" ? pose : null;
    window.__libertyCam = pose;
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
    return { stop: label, draws: C.renderer.info.render.calls, ms: +ms.toFixed(2), fps: Math.round(1000 / Math.max(ms, 0.01)) };
  }, label, poseName, go);
  stops.push(row);
  console.log(`STOP ${row.stop} — ${row.fps} fps, ${row.draws} draws, ${row.ms} ms`);
}
const sight = [];
for (const [label, poseName, go] of [
  ["torch hall", "torch", "goTorch"],
  ["iron gallery", "iron", "goIron"],
  ["copper table", "copper", "goCopper"],
  ["Ellis gallery", "ellis", "goEllis"],
  ["Bartholdi", "guide", "goGuide"],
  ["crown", "crown", "goCrown"]
]) {
  const row = await page.evaluate((poseName, go) => {
    window.LibertyInterior[go]();
    return window.LibertyInterior.cover(poseName);
  }, poseName, go);
  sight.push(row);
  console.log(`SEE ${label} — ${row.seen} rays, ${row.blocked} blocked, ${(row.fraction * 100).toFixed(1)}%`);
}
check("each approach camera sees at least 90 percent of its hero", sight.every((s) => s.seen > 0 && s.fraction <= 0.1), JSON.stringify(sight));
const folks = await page.evaluate(() => window.LibertyInterior.peopleClear());
check("Bartholdi keeps clearance from every approach camera", folks.every((p) => p.clear && p.x === -4.35 && p.z === 9.55), JSON.stringify(folks));
check("each museum stop stays within 200 draws", stops.filter((s) => s.stop !== "crown").every((s) => s.draws <= 200), JSON.stringify(stops));
check("the crown stop stays within 400 draws", stops.find((s) => s.stop === "crown").draws <= 400, JSON.stringify(stops));
check("each stop clears 50 fps", stops.every((s) => s.fps >= 50), JSON.stringify(stops));

const fps = await page.evaluate(() => new Promise((resolve) => {
  const C = window.CaptainAdventure;
  window.__libertyCam = null;
  window.__libertyShot = null;
  const warm = () => { for (let i = 0; i < 6; i++) C.renderer.render(C.scene, C.camera); };
  warm();
  setTimeout(() => {
    const samples = [];
    for (let i = 0; i < 8; i++) {
      const a = performance.now();
      C.renderer.render(C.scene, C.camera);
      samples.push(performance.now() - a);
    }
    samples.sort((x, y) => x - y);
    const median = samples[3];
    resolve({ median: +median.toFixed(2), rate: Math.round(1000 / median) });
  }, 400);
}));
check("the hall renders at about 50 fps", fps.rate >= 50, JSON.stringify(fps));

const draws = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  window.LibertyInterior.goTorch();
  window.__libertyCam = null;
  C.renderer.render(C.scene, C.camera);
  return C.renderer.info.render.calls;
});
check("the hall stays within 200 draws", draws <= 200, String(draws));

await page.evaluate(() => window.LibertyInterior.openReading());
const ipad = await page.evaluate(() => {
  const card = document.getElementById("lib-card");
  const pass = document.getElementById("lib-pass");
  const box = card.getBoundingClientRect();
  const view = { w: window.innerWidth, h: window.innerHeight };
  return {
    left: box.left, right: box.right, top: box.top, bottom: box.bottom, view,
    scroll: pass.scrollHeight > pass.clientHeight + 4,
    cardScroll: card.scrollHeight > card.clientHeight + 4
  };
});
check("the passage card fits an iPad", ipad.left >= -1 && ipad.right <= ipad.view.w + 1 && ipad.top >= -1 && ipad.bottom <= ipad.view.h + 1, JSON.stringify(ipad));
check("the passage scrolls", ipad.scroll || ipad.cardScroll, JSON.stringify(ipad));

const taught = await page.evaluate(() => {
  window.LibertyInterior.openReading();
  document.getElementById("lib-go").click();
  const before = window.CaptainAdventure.state().score;
  window.LibertyInterior.answer(1);
  const text = document.getElementById("lib-card").innerText;
  const after = window.CaptainAdventure.state().score;
  return { before, after, teach: /learn|Fact/i.test(text), text: text.slice(0, 160) };
});
check("a miss opens the teach-it and does not pay", taught.teach && taught.after === taught.before, JSON.stringify(taught));

const practice = await page.evaluate(() => {
  document.getElementById("lib-prac").click();
  const before = window.CaptainAdventure.state().score;
  window.LibertyInterior.answer(0);
  return { score: window.CaptainAdventure.state().score, before, phase: document.getElementById("lib-card").innerText.slice(0, 80) };
});
check("practice pays 0 coins", practice.score === practice.before, JSON.stringify(practice));

await page.evaluate(() => {
  const btn = document.getElementById("lib-close");
  if (btn) btn.click();
});

const perfect = await page.evaluate(() => {
  const M = window.LibertyInterior;
  const before = window.CaptainAdventure.state().score;
  M.openReading();
  document.getElementById("lib-go").click();
  M.answer(0); M.answer(0); M.answer(0);
  const v = M.bag();
  return {
    before, after: window.CaptainAdventure.state().score,
    stamp: v.stamps.liberty, cleared: v.cleared.liberty, boat: v.boat || "",
    wash: v.stamps.washington || 0
  };
});
check("a perfect set pays 20 once and stamps the passport", perfect.after === perfect.before + 20 && perfect.stamp === 1 && perfect.cleared === 1, JSON.stringify(perfect));
check("one stamp does not unlock the tall ship yet", perfect.boat === "", JSON.stringify(perfect));

const again = await page.evaluate(() => {
  const btn = document.getElementById("lib-done");
  if (btn) btn.click();
  const M = window.LibertyInterior;
  const before = window.CaptainAdventure.state().score;
  M.openReading();
  document.getElementById("lib-go").click();
  M.answer(0); M.answer(0); M.answer(0);
  return { before, after: window.CaptainAdventure.state().score };
});
check("a replay does not pay again", again.after === again.before, JSON.stringify(again));

const retry = await page.evaluate(() => {
  const btn = document.getElementById("lib-done");
  if (btn) btn.click();
  const M = window.LibertyInterior;
  const v = M.bag();
  v.cleared.liberty = 0;
  const before = window.CaptainAdventure.state().score;
  M.openReading();
  document.getElementById("lib-go").click();
  M.answer(1);
  document.getElementById("lib-prac").click();
  M.answer(0);
  M.answer(0);
  M.answer(0);
  M.answer(0);
  return { before, after: window.CaptainAdventure.state().score, cleared: M.bag().cleared.liberty };
});
check("a set finished after practice pays 10 once", retry.after === retry.before + 10 && retry.cleared === 1, JSON.stringify(retry));

await page.evaluate(() => {
  const btn = document.getElementById("lib-done");
  if (btn) btn.click();
  window.__libertyCam = null;
  window.__libertyShot = null;
  window.LibertyInterior.goCrown();
});
await shot("crown", "crown");

const crown = await page.evaluate(() => new Promise((resolve) => {
  const C = window.CaptainAdventure;
  const pose = window.LibertyInterior.pose("crown");
  window.__libertyShot = pose;
  window.__libertyCam = pose;
  C.camera.position.set(pose.x, pose.y, pose.z);
  C.camera.lookAt(pose.lx, pose.ly, pose.lz);
  const warm = () => { for (let i = 0; i < 4; i++) C.renderer.render(C.scene, C.camera); };
  warm();
  setTimeout(() => {
    const samples = [];
    for (let i = 0; i < 6; i++) {
      const a = performance.now();
      C.renderer.render(C.scene, C.camera);
      samples.push(performance.now() - a);
    }
    samples.sort((x, y) => x - y);
    const median = samples[2];
    resolve({
      rate: Math.round(1000 / median),
      draws: C.renderer.info.render.calls,
      onCrown: window.LibertyInterior.onCrown(),
      hidden: window.LibertyInterior.exteriorHidden()
    });
  }, 300);
}));
check("the crown stays at about 50 fps", crown.rate >= 50, JSON.stringify(crown));
check("the crown stays within 400 draws", crown.draws <= 400, JSON.stringify(crown));

const back = await page.evaluate(() => {
  window.__libertyCam = null;
  window.__libertyShot = null;
  const M = window.LibertyInterior;
  M.exit();
  const d = M.door();
  const p = window.CaptainAdventure.captain.position;
  const st = window.CaptainAdventure.state();
  return {
    inside: M.inside(),
    dist: Math.hypot(p.x - d.x, p.z - d.z),
    coins: st.score,
    yacht: (st.prizes || []).indexOf("yacht") >= 0,
    fuel: st.fuel && st.fuel.yacht,
    v51: !!st.v51.landmarks.liberty
  };
});
check("exit returns to the outdoor door", !back.inside && back.dist < 6, JSON.stringify(back));
check("the old save still has its yacht, fuel, and the built statue", back.yacht && back.fuel === 0.8 && back.v51 && back.coins === 110, JSON.stringify(back));

const act = await page.evaluate(() => {
  const btn = document.getElementById("act");
  const d = window.LibertyInterior.door();
  const C = window.CaptainAdventure;
  C.captain.position.set(d.x, d.y, d.z + 1.2);
  C.mode = "walk";
  btn.click();
  return window.LibertyInterior.inside();
});
check("the on-screen E button enters the door", act === true);

check("no page errors", errors.length === 0, errors.slice(0, 4).join(" | "));

const failed = failures.filter((f) => !f.ok).length;
console.log(JSON.stringify({ passed: failures.length - failed, failed, fps, draws, crown, stops, words: entered.words }, null, 2));
await browser.close();
await new Promise((r) => server.close(r));
process.exit(failed ? 1 : 0);
