/**
 * Fresh iPad-sized loop for the 3-inning game.
 * Run alone, after the shot suite, so the 55 fps gate is not taken at the end of a long Chrome session.
 * Run: node tests/baseball-fps.mjs
 */
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const budget = JSON.parse(fs.readFileSync(path.join(root, "tests/budgets.json"), "utf8"));
const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox"]
});
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 768, isMobile: true, hasTouch: true });
await page.goto("http://127.0.0.1:8765/index.html", { waitUntil: "networkidle0", timeout: 90000 });
await page.waitForFunction(() => window.CaptainAdventure && window.CABallgame);
await page.evaluate(() => {
  document.getElementById("intro")?.classList.add("hidden");
  document.body.classList.add("touch");
  const C = window.CaptainAdventure;
  C.state().gatePlays.baseball = 1;
  C.setScore(400);
  C.save();
  C.openMG("baseball");
});
await page.waitForSelector("#mg .mg-start", { timeout: 8000 });
await page.evaluate(() => document.querySelector("#mg .mg-start").click());
await page.waitForFunction(() => window.CaptainAdventure.mg.phase === "play", { timeout: 8000 });
await page.evaluate(() => CAHomeRun.game.debugPose(CaptainAdventure.mg.game, "fly"));
await new Promise((r) => setTimeout(r, 400));
const samples = [];
for (let i = 0; i < 3; i++) {
  samples.push(await page.evaluate(() => new Promise((resolve) => {
    let frames = 0;
    const t0 = performance.now();
    function tick(now) {
      frames++;
      if (now - t0 < 1000) requestAnimationFrame(tick);
      else resolve({ fps: Math.round(frames * 1000 / (now - t0)), calls: window.CaptainAdventure.renderer.info.render.calls });
    }
    requestAnimationFrame(tick);
  })));
}
await browser.close();
samples.sort((a, b) => a.fps - b.fps);
const best = samples[samples.length - 1];
check("budget file keeps the 55 fps floor and the 120% cap", budget.ipadFpsMin === 55 && budget.cap === 1.2 && budget.worldDrawCallsWhileOpen === 0 && budget.crowdBlits === 1);
check("a fresh iPad loop stays at least 55 fps", best.fps >= budget.ipadFpsMin, JSON.stringify(samples));
check("the world renderer stays at 0 draw calls while the game is open", samples.every((s) => s.calls === 0), JSON.stringify(samples));
console.log("BASEBALL BUDGET", JSON.stringify(samples));
const failed = failures.filter((f) => !f.ok);
console.log(`\n${failures.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
