/**
 * Stuck keys and dead taps. The helper is checked without the world,
 * then the real page holds a key, blurs, and opens and closes every mini-game.
 * Run: node tests/input-reset.mjs
 */
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const context = { console };
context.window = context;
context.globalThis = context;
context.addEventListener = function () {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, "input-reset.js"), "utf8"), context);
let held = { KeyW: true };
context.CAInput.watch({
  down: function () { return !!held.KeyW; },
  release: function () { held.KeyW = false; }
});
check("a watched key is down before reset", context.CAInput.anyDown() === true);
context.CAInput.reset("blur");
check("reset drops the watched key", context.CAInput.anyDown() === false && held.KeyW === false);

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox"]
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.message || e)));
await page.setViewport({ width: 1024, height: 768, isMobile: true, hasTouch: true });
await page.goto("http://127.0.0.1:8765/index.html", { waitUntil: "domcontentloaded", timeout: 90000 });
await page.waitForFunction(() => window.CaptainAdventure && window.CAInput, { timeout: 30000 });
await page.evaluate(() => {
  document.getElementById("intro")?.classList.add("hidden");
  const C = window.CaptainAdventure;
  C.setScore(400);
  C.save();
});
await page.evaluate(() => {
  window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w", bubbles: true }));
});
const before = await page.evaluate(() => window.CAInput.anyDown());
check("holding W is visible to the shared reset", before === true, String(before));
const pos0 = await page.evaluate(() => {
  const p = window.CaptainAdventure.captain.position;
  return { x: p.x, z: p.z };
});
await page.evaluate(() => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("blur"));
});
const afterHide = await page.evaluate(() => window.CAInput.anyDown());
check("blur and hiding the page drop the stuck key", afterHide === false, String(afterHide));
await new Promise((r) => setTimeout(r, 400));
const pos1 = await page.evaluate(() => {
  const p = window.CaptainAdventure.captain.position;
  return { x: p.x, z: p.z };
});
const moved = Math.hypot(pos1.x - pos0.x, pos1.z - pos0.z);
check("the captain does not keep walking after the reset", moved < 0.75, moved.toFixed(2));

const ids = await page.evaluate(() => Object.keys(window.CaptainAdventure.mg.defs || {}));
check("mini-games are listed", ids.length >= 4, ids.join(","));
for (const id of ids) {
  const stuck = await page.evaluate((gameId) => {
    const C = window.CaptainAdventure;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w", bubbles: true }));
    const held = window.CAInput.anyDown();
    C.state().gatePlays = Object.assign({}, C.state().gatePlays, { [gameId]: 1 });
    C.openMG(gameId);
    const opened = !document.getElementById("mg").classList.contains("hidden");
    document.querySelector("#mg .mg-x")?.click();
    const closed = document.getElementById("mg").classList.contains("hidden");
    return { held, opened, closed, down: window.CAInput.anyDown() };
  }, id);
  check(id + " close leaves no stuck key", stuck.held && stuck.opened && stuck.closed && stuck.down === false, JSON.stringify(stuck));
}

const quiz = await page.evaluate(() => {
  window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w", bubbles: true }));
  const held = window.CAInput.anyDown();
  window.CaptainAdventure.enterVehicle("motorboat");
  const open = !document.getElementById("panel").classList.contains("hidden");
  document.getElementById("panel").classList.add("hidden");
  window.CAInput.reset("panel-test");
  return { held, open, down: window.CAInput.anyDown() };
});
check("the boarding quiz does not leave a stuck key", quiz.held && quiz.open && quiz.down === false, JSON.stringify(quiz));

const tap = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  C.state().gatePlays = Object.assign({}, C.state().gatePlays, { tecmo: 1 });
  C.openMG("tecmo");
  document.querySelector("#mg .mg-start")?.click();
  const canvas = document.querySelector("#mg canvas");
  const r = canvas.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + Math.min(r.height / 2, 200);
  canvas.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, bubbles: true, pointerId: 4, pointerType: "touch" }));
  const down = window.CAInput.anyDown();
  canvas.dispatchEvent(new PointerEvent("pointerup", { clientX: x, clientY: y, bubbles: true, pointerId: 4, pointerType: "touch" }));
  const up = window.CAInput.anyDown();
  document.querySelector("#mg .mg-x")?.click();
  return { down, up, closed: document.getElementById("mg").classList.contains("hidden") };
});
check("a tap on the mini-game canvas registers and releases", tap.down === true && tap.up === false && tap.closed, JSON.stringify(tap));

await page.evaluate(() => document.getElementById("howto-x")?.click());
const cover = await page.evaluate(() => {
  const blockers = [];
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let gy = 1; gy <= 4; gy++) {
    for (let gx = 1; gx <= 4; gx++) {
      const x = Math.round(w * gx / 5);
      const y = Math.round(h * gy / 5);
      const el = document.elementFromPoint(x, y);
      if (!el) { blockers.push(x + "," + y + " none"); continue; }
      const box = el.getBoundingClientRect();
      const covers = box.width > w * 0.8 && box.height > h * 0.8;
      const canvas = el.tagName === "CANVAS" || el.id === "view";
      if (covers && !canvas) blockers.push(el.id || el.className || el.tagName);
    }
  }
  return { blockers: [...new Set(blockers)] };
});
check("no invisible layer covers the view", cover.blockers.length === 0, cover.blockers.join(" | "));
check("the page boots without an input exception", errors.length === 0, errors.join(" | "));

await browser.close();
const failed = failures.filter((f) => !f.ok);
console.log(`\n${failures.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
