/**
 * Save envelope, friendly item names, mute, and the world pause.
 * Run: node tests/comfort.mjs
 */
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";
import http from "http";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const store = {};
const context = {
  window: {},
  localStorage: {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  }
};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, "saveport.js"), "utf8"), context);
const port = context.CASavePort;
const good = { score: 88, shop: { owned: { "hat-captain": true }, equip: { hat: "hat-captain" } }, badges: { volcano: true }, prizes: ["yacht"], fuel: { yacht: 0.8 } };
const text = port.exportSave(good);
const parsed = JSON.parse(text);
check("the envelope name matches the shared format", parsed.format === "princess-explorer-save" && parsed.formatVersion === 1 && parsed.game === "captain-adventure" && parsed.save.score === 88);
const read = port.readImport(text);
check("a good file keeps coins and uses Captain's names", read.ok && read.summary.coins === 88 && read.summary.items[0] === "Captain's Hat" && read.summary.outfits[0] === "Captain's Hat" && read.summary.stamps.indexOf("Huge Yacht") >= 0 && !/hat-captain|Garden Sun Hat/.test(read.summary.items.concat(read.summary.outfits, read.summary.stamps).join(" ")));
check("a name from outside Captain's catalog is not used", port.friendly("hat-sun") === "Saved item" && port.friendly("hat-captain") === "Captain's Hat");
check("a bad coin count is rejected", port.readImport(JSON.stringify({ format: "princess-explorer-save", formatVersion: 1, save: { score: -1 } })).ok === false);
check("a wrong envelope is rejected", port.readImport(JSON.stringify({ format: "other", formatVersion: 1, save: good })).ok === false);
store["captain-adventure-save-v1"] = JSON.stringify({ score: 40, shop: { owned: {} } });
const before = store["captain-adventure-save-v1"];
const badWrite = port.commitImport({ score: -5 });
check("a rejected import leaves the current save", badWrite.ok === false && store["captain-adventure-save-v1"] === before);
const wrote = port.commitImport(good);
const back = JSON.parse(store["captain-adventure-save-v1"]);
check("a good import writes the coins and the yacht", wrote.ok && back.score === 88 && back.prizes[0] === "yacht" && back.fuel.yacht === 0.8);

["right", "wrong", "coin", "hit", "door"].forEach((name) => {
  const file = path.join(root, "assets/sfx", name + ".ogg");
  const size = fs.existsSync(file) ? fs.statSync(file).size : 0;
  check(name + " cue is a small ogg", size > 500 && size < 30 * 1024, String(size));
});

const server = http.createServer((req, res) => {
  const file = req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0];
  const full = path.join(root, decodeURIComponent(file));
  if (!full.startsWith(root) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); res.end("no"); return; }
  res.writeHead(200);
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(8871, "127.0.0.1", r));
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--autoplay-policy=no-user-gesture-required"]
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.message || e)));
await page.setViewport({ width: 1180, height: 820, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
await page.goto("http://127.0.0.1:8871/index.html?quiet=1", { waitUntil: "networkidle0", timeout: 120000 });
await page.waitForFunction(() => window.CaptainAdventure && window.CASfx && window.CAWorldCovered);
const sound = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  document.getElementById("intro")?.classList.add("hidden");
  let plays = 0;
  const orig = HTMLAudioElement.prototype.play;
  HTMLAudioElement.prototype.play = function () { plays += 1; return Promise.resolve(); };
  document.getElementById("sound").click();
  const muted = CASfx.muted();
  CASfx.play("right");
  const whileMuted = plays;
  document.getElementById("sound").click();
  CASfx.play("coin");
  HTMLAudioElement.prototype.play = orig;
  return { muted, whileMuted, after: plays };
});
check("mute blocks every cue", sound.muted === true && sound.whileMuted === 0, JSON.stringify(sound));
check("sound on plays a cue", sound.after === 1, JSON.stringify(sound));

const how = await page.evaluate(() => {
  const layer = document.getElementById("howto");
  const text = layer ? layer.innerText : "";
  const word = document.querySelector("#howto .walk b");
  const key = document.querySelector("#howto .walk kbd");
  const same = word && key && Math.abs(word.getBoundingClientRect().top - key.getBoundingClientRect().top) < 8;
  return {
    shown: !!(layer && layer.classList.contains("show")),
    walk: /Walk/.test(text) && /W/.test(text) && /Z/.test(text) && /A/.test(text) && /S/.test(text),
    sameLine: !!same,
    glow: /glow/.test(text) && /E/.test(text),
    flag: window.CaptainAdventure.state().howPlayed === 1
  };
});
check("the iPad how-to shows walk keys and the glow", how.shown && how.walk && how.sameLine && how.glow && how.flag, JSON.stringify(how));
const outDir = "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });
await page.screenshot({ path: path.join(outDir, "qw-howto.png") });
await page.evaluate(() => document.getElementById("howto-x").click());
await page.waitForFunction(() => !document.getElementById("howto").classList.contains("show"));

const prefs = await page.evaluate(() => {
  document.getElementById("settings").classList.remove("hidden");
  document.getElementById("big-text").click();
  document.getElementById("reduce-motion").click();
  const s = window.CaptainAdventure.state();
  const card = document.querySelector("#howto .card");
  document.getElementById("howto").classList.add("show");
  const h2 = card.querySelector("h2");
  const zoom = getComputedStyle(card).zoom;
  const titleH = h2.getBoundingClientRect().height;
  const motion = getComputedStyle(document.body).animationDuration;
  return {
    big: s.bigText === true && document.body.classList.contains("ca-big-text"),
    motionOn: s.reduceMotion === true && document.body.classList.contains("ca-reduce-motion"),
    zoom, titleH, motion,
    labels: document.getElementById("big-text").textContent + " | " + document.getElementById("reduce-motion").textContent
  };
});
check("bigger text and reduce motion stay on the save", prefs.big && prefs.motionOn && (Number(prefs.zoom) > 1 || prefs.titleH >= 36), JSON.stringify(prefs));
await page.evaluate(() => document.getElementById("howto").classList.remove("show"));
await page.screenshot({ path: path.join(outDir, "qw-settings.png") });
await page.evaluate(() => {
  document.getElementById("settings").classList.add("hidden");
  document.getElementById("howto").classList.add("show");
});
await page.screenshot({ path: path.join(outDir, "qw-big-text.png") });
await page.evaluate(() => {
  document.getElementById("howto").classList.remove("show");
  document.getElementById("big-text").click();
  document.getElementById("reduce-motion").click();
});

const pace = await page.evaluate(() => new Promise((resolve) => {
  const C = window.CaptainAdventure;
  const panel = document.getElementById("panel");
  const orig = C.renderer.render.bind(C.renderer);
  let paints = 0;
  C.renderer.render = function () { paints += 1; return orig.apply(C.renderer, arguments); };
  panel.classList.add("hidden");
  paints = 0;
  let n = 0;
  function live() {
    n += 1;
    if (n < 12) requestAnimationFrame(live);
    else {
      const livePaints = paints;
      paints = 0;
      panel.classList.remove("hidden");
      let m = 0;
      function held() {
        m += 1;
        if (m < 12) requestAnimationFrame(held);
        else {
          C.renderer.render = orig;
          panel.classList.add("hidden");
          resolve({ livePaints, pausedPaints: paints, covered: CAWorldCovered() });
        }
      }
      requestAnimationFrame(held);
    }
  }
  requestAnimationFrame(live);
}));
check("the world render stops while a lesson covers the screen", pace.livePaints > 4 && pace.pausedPaints === 0, JSON.stringify(pace));

const imported = await page.evaluate(() => {
  document.getElementById("grown-open").click();
  const ans = document.getElementById("grown-ans");
  ans.value = "96";
  document.getElementById("grown-go").click();
  const sample = {
    format: "princess-explorer-save",
    formatVersion: 1,
    game: "captain-adventure",
    exportedAt: "2026-12-01T12:00:00.000Z",
    save: { score: 88, shop: { owned: { "hat-captain": true }, equip: { hat: "hat-captain" } }, badges: { volcano: true }, prizes: ["yacht"], fuel: { yacht: 0.8 } }
  };
  document.getElementById("save-in").value = JSON.stringify(sample, null, 2);
  document.getElementById("save-check").click();
  const box = document.getElementById("save-confirm");
  const text = box.innerText;
  const yes = document.getElementById("save-yes").getBoundingClientRect();
  const keep = document.getElementById("save-no").getBoundingClientRect();
  const exp = document.getElementById("save-export").getBoundingClientRect();
  return {
    text,
    raw: /hat-captain/.test(text),
    hat: /Captain's Hat/.test(text),
    yacht: /Huge Yacht/.test(text),
    coins: /88 coins/.test(text),
    princess: /Garden Sun Hat/.test(text),
    yesH: Math.round(yes.height),
    keepH: Math.round(keep.height),
    expH: Math.round(exp.height),
    onScreen: yes.top >= 8 && yes.bottom <= window.innerHeight - 8 && keep.bottom <= window.innerHeight - 8
  };
});
check("import confirm uses Captain's hat and the yacht", imported.hat && imported.yacht && imported.coins && !imported.raw && !imported.princess && imported.yesH >= 44 && imported.keepH >= 44 && imported.expH >= 44 && imported.onScreen, JSON.stringify({ yesH: imported.yesH, keepH: imported.keepH, expH: imported.expH, onScreen: imported.onScreen, text: imported.text.slice(0, 180) }));
await page.screenshot({ path: path.join(outDir, "qw-grown-import.png") });
await page.evaluate(() => document.getElementById("grown-x").click());

await page.evaluate(() => {
  const C = window.CaptainAdventure;
  C.state().gatePlays.baseball = 1;
  C.setScore(400);
  C.save();
  document.body.classList.add("touch");
  C.openMG("baseball");
});
await page.waitForSelector("#mg .mg-start", { timeout: 8000 });
await page.evaluate(() => document.querySelector("#mg .mg-start").click());
await page.waitForFunction(() => window.CaptainAdventure.mg.phase === "play", { timeout: 8000 });
await page.evaluate(() => window.CAHomeRun.game.debugPose(window.CaptainAdventure.mg.game, "pitch"));
await page.waitForFunction(() => /FASTBALL/.test(document.getElementById("sport-pill")?.textContent || ""), { timeout: 4000 });
const pad = await page.evaluate(() => {
  const btn = document.querySelector('#mg .mg-pad button[data-k="up"]');
  const wide = document.querySelector('#mg .mg-pad button.wide');
  const pill = document.getElementById("sport-pill");
  const b = btn.getBoundingClientRect();
  const w = wide.getBoundingClientRect();
  const p = pill.getBoundingClientRect();
  return {
    bw: Math.round(b.width), bh: Math.round(b.height),
    ww: Math.round(w.width), wh: Math.round(w.height),
    pill: pill.textContent, pillTop: Math.round(p.top), shown: pill.classList.contains("show")
  };
});
check("iPad sport buttons are large and the pill names the pitch", pad.bw >= 90 && pad.bh >= 90 && pad.ww >= 140 && pad.shown && /FASTBALL/.test(pad.pill), JSON.stringify(pad));
await page.screenshot({ path: path.join(outDir, "qw-baseball-pad.png") });

check("no page error", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const failed = failures.filter((f) => !f.ok);
console.log(`${failures.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
