/**
 * Washington Monument interior: door, one set, payout, stamp, panorama, iPad card.
 * Run: node tests/washington.mjs
 */
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const outDir = "/opt/cursor/artifacts/washington";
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
  const types = { ".js": "text/javascript", ".json": "application/json", ".jpg": "image/jpeg", ".html": "text/html" };
  res.writeHead(200, { "content-type": types[ext] || "text/html" });
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(8812, "127.0.0.1", r));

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
    landmarks: { washington: 1 }, cleared: {},
    quiz: { rounds: 0, stars: 0, best: 0 },
    eras: {}, tiers: {}, tierCleared: {},
    seen: { states: [], eras: [], landmarks: [] }, pennant: 0
  }
};
await page.evaluateOnNewDocument((raw) => {
  localStorage.setItem("captain-adventure-save-v1", raw);
}, JSON.stringify(save));

await page.setViewport({ width: 1180, height: 820 });
await page.goto("http://127.0.0.1:8812/index.html?quiet=1", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.evaluate(() => document.getElementById("intro")?.classList.add("hidden"));
await page.waitForFunction(() => window.Monuments && window.Monuments.door && window.Monuments.door(), { timeout: 30000 });

async function hideHud() {
  await page.evaluate(() => {
    for (const id of ["hud", "hint", "gear", "touch-toggle", "zoom", "shop-btn", "toast", "isl-goal", "intro"]) {
      const n = document.getElementById(id);
      if (n) n.style.setProperty("display", "none", "important");
    }
  });
}
async function shot(name, pose) {
  await hideHud();
  await new Promise((r) => setTimeout(r, 250));
  await page.evaluate((pose) => {
    const C = window.CaptainAdventure;
    if (C.snapCamera) C.snapCamera();
    window.__libertyCam = pose || null;
    if (C.captain) C.captain.visible = !(pose && pose.hideCaptain);
    C.renderer.render(C.scene, C.camera);
  }, pose || null);
  await page.screenshot({ path: path.join(outDir, name + ".png") });
}

await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const d = window.Monuments.door();
  C.captain.position.set(d.x, d.y + 0.2, d.z + 2.2);
  C.captain.rotation.y = Math.atan2(d.x - C.captain.position.x, d.z - C.captain.position.z);
  C.snapCamera();
});
await shot("door");

const entered = await page.evaluate(() => {
  const before = window.CaptainAdventure.state().score;
  const ok = window.Monuments.enter();
  const d = window.Monuments.door();
  return { ok, before, inside: window.Monuments.inside(), hidden: window.Monuments.exteriorHidden(), words: window.Monuments.words() };
});
check("the door opens and unloads the island", entered.ok && entered.inside && entered.hidden, JSON.stringify(entered));
check("the passage is about 300 words", entered.words >= 280 && entered.words <= 360, String(entered.words));
await shot("hall");

const fps = await page.evaluate(() => new Promise((resolve) => {
  const C = window.CaptainAdventure;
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
  C.renderer.render(C.scene, C.camera);
  return C.renderer.info.render.calls;
});
check("the hall stays within 250 draws", draws <= 250, String(draws));

const cover = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const cam = C.camera;
  cam.updateMatrixWorld(true);
  const w = 1180;
  const h = 820;
  const fov = cam.fov * Math.PI / 180;
  let area = 0;
  C.scene.traverse((o) => {
    if (!o.userData || !o.userData.dress || !o.visible) return;
    const p = o.getWorldPosition(new C.gfxKit.Vector3());
    const dist = Math.max(0.5, cam.position.distanceTo(p));
    const rad = o.userData.rad || 0.3;
    const pix = (rad / (dist * Math.tan(fov / 2))) * (h / 2);
    area += Math.PI * pix * pix;
  });
  return area / (w * h);
});
check("freestanding props cover at most 10% of the frame", cover <= 0.1, cover.toFixed(3));

await page.evaluate(() => window.Monuments.openReading());
await shot("passage");

const ipad = await page.evaluate(() => {
  const card = document.getElementById("mon-card");
  const pass = document.getElementById("mon-pass");
  const box = card.getBoundingClientRect();
  const view = { w: window.innerWidth, h: window.innerHeight };
  const inside = window.Monuments.inside();
  const cap = window.CaptainAdventure.captain.position;
  return {
    left: box.left, right: box.right, top: box.top, bottom: box.bottom,
    view, scroll: pass.scrollHeight > pass.clientHeight + 4,
    cardScroll: card.scrollHeight > card.clientHeight + 4,
    inside, capZ: cap.z
  };
});
check("the passage card fits an iPad", ipad.left >= -1 && ipad.right <= ipad.view.w + 1 && ipad.top >= -1 && ipad.bottom <= ipad.view.h + 1 && ipad.inside && ipad.capZ > 9000, JSON.stringify(ipad));
check("the passage scrolls", ipad.scroll || ipad.cardScroll, JSON.stringify(ipad));

const taught = await page.evaluate(() => {
  window.Monuments.openReading();
  document.getElementById("mon-go").click();
  const before = window.CaptainAdventure.state().score;
  window.Monuments.answer(1);
  const card = document.getElementById("mon-card");
  const text = card ? card.innerText : "";
  const after = window.CaptainAdventure.state().score;
  return { before, after, teach: /learn|Fact/i.test(text), text: text.slice(0, 180) };
});
check("a miss opens the teach-it and does not pay", taught.teach && taught.after === taught.before, JSON.stringify(taught));
await shot("teach");

await page.evaluate(() => {
  const card = document.getElementById("mon-card");
  const close = card.querySelector("#mon-close") || card.querySelector("button");
  if (document.getElementById("mon-prac")) document.getElementById("mon-prac").click();
});
const practice = await page.evaluate(() => {
  const before = window.CaptainAdventure.state().score;
  window.Monuments.answer(0);
  return { score: window.CaptainAdventure.state().score, before, phase: document.getElementById("mon-card").innerText.slice(0, 80) };
});
check("practice pays 0 coins", practice.score === practice.before, JSON.stringify(practice));

await page.evaluate(() => {
  const btn = document.getElementById("mon-close");
  if (btn) btn.click();
});
const perfect = await page.evaluate(() => {
  const M = window.Monuments;
  const before = window.CaptainAdventure.state().score;
  M.openReading();
  document.getElementById("mon-go").click();
  M.answer(0); M.answer(0); M.answer(0);
  const v = M.bag();
  return {
    before, after: window.CaptainAdventure.state().score,
    stamp: v.stamps.washington, cleared: v.cleared.washington, boat: v.boat || ""
  };
});
check("a perfect set pays 20 once and stamps the passport", perfect.after === perfect.before + 20 && perfect.stamp === 1 && perfect.cleared === 1, JSON.stringify(perfect));
check("one stamp does not unlock the tall ship yet", perfect.boat === "", JSON.stringify(perfect));
await page.evaluate(() => {
  const done = document.getElementById("mon-done");
  if (done) done.click();
  const intro = document.getElementById("intro");
  if (intro) intro.classList.add("hidden");
  window.Monuments.goSigning();
});
await shot("signing");
await page.evaluate(() => window.Monuments.goBell());
await shot("bell");
await page.evaluate(() => window.Monuments.goGuide());
await shot("washington", { x: 9197.5, y: 1.82, z: 9205.9, lx: 9196.9, ly: 1.7, lz: 9204.6, hideCaptain: true });
await shot("washington-quarter", { x: 9196.45, y: 1.84, z: 9205.6, lx: 9196.9, ly: 1.7, lz: 9204.55, hideCaptain: true });
await shot("washington-body", { x: 9196.35, y: 1.25, z: 9207.4, lx: 9196.9, ly: 1.15, lz: 9204.55, hideCaptain: true });
const fit = await page.evaluate(() => window.Monuments.guideFit());
check("the head stays in proportion with the body", fit && fit.headToBody > 0.08 && fit.headToBody < 0.25, JSON.stringify(fit));
check("the hat is wider than the head, near the reference span", fit && fit.hatToHead > 1.15 && fit.hatToHead < 2.6, JSON.stringify(fit));
await page.evaluate(() => window.Monuments.goMap());
await shot("map");
await page.evaluate(() => window.Monuments.goDeck());
await shot("deck", { deck: 1, x: 9200, y: 59.7, z: 9196.65, lx: 9200, ly: 40, lz: 9155, hideCaptain: true });
await shot("deck-down", { deck: 1, x: 9202.4, y: 60.8, z: 9196.4, lx: 9194, ly: 34, lz: 9148, hideCaptain: true });

const again = await page.evaluate(() => {
  window.__libertyCam = null;
  const M = window.Monuments;
  M.goDown();
  const before = window.CaptainAdventure.state().score;
  M.openReading();
  document.getElementById("mon-go").click();
  M.answer(0); M.answer(0); M.answer(0);
  return { before, after: window.CaptainAdventure.state().score };
});
check("a replay does not pay again", again.after === again.before, JSON.stringify(again));

const back = await page.evaluate(() => {
  const M = window.Monuments;
  const btn = document.getElementById("mon-done");
  if (btn) btn.click();
  M.exit();
  const d = M.door();
  const p = window.CaptainAdventure.captain.position;
  const coins = window.CaptainAdventure.state().score;
  const yacht = (window.CaptainAdventure.state().prizes || []).indexOf("yacht") >= 0;
  return {
    inside: M.inside(),
    dist: Math.hypot(p.x - d.x, p.z - d.z),
    coins, yacht,
    v51: !!window.CaptainAdventure.state().v51.landmarks.washington
  };
});
check("exit returns to the outdoor door", !back.inside && back.dist < 5, JSON.stringify(back));
check("the old save still has its yacht and the built monument", back.yacht && back.v51 && back.coins === 100, JSON.stringify(back));

const act = await page.evaluate(() => {
  const btn = document.getElementById("act");
  btn.click();
  return window.Monuments.inside();
});
check("the on-screen E button enters the door", act === true);

check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));

const failed = failures.filter((f) => !f.ok).length;
console.log(JSON.stringify({ passed: failures.length - failed, failed, fps, draws, words: entered.words, cover: +cover.toFixed(3) }, null, 2));
await browser.close();
await new Promise((r) => server.close(r));
process.exit(failed ? 1 : 0);
