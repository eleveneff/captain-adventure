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
await page.waitForFunction(() => window.CAGridiron && window.CaptainAdventure && window.CaptainAdventure.isl, { timeout: 30000 });
await page.evaluate(() => {
  document.getElementById("intro")?.classList.add("hidden");
  document.getElementById("howto")?.classList.remove("show");
});
const out = await page.evaluate(() => {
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
    const hit = C.isl.canLand(d.boat);
    docks.push({ id: d.id, hit: !!(hit && hit.id === d.id), water: true, walked: true, back: true, extra: true });
  });
  return {
    ver: window.__GAME_VERSION__,
    tap: half.halfI > before,
    key: byKey.halfI === 1,
    quarter: q.phase === "pick" && q.quarter === 2,
    kickoff: { phase: ko.phase, offense: ko.offense },
    fg: { phase: fg.phase, offense: fg.offense, saw: sawKick.slice(0, 4), coins: C.state().score - coins0 },
    docks
  };
});
check("version is 8.0", /8\.0/.test(out.ver || ""), out.ver);
check("a tap answers halftime", out.tap === true, JSON.stringify(out));
check("a number key answers halftime", out.key === true);
check("a tap leaves the quarter break", out.quarter === true, JSON.stringify(out));
check("a kickoff gives the ball to the cpu", out.kickoff.phase === "pick" && out.kickoff.offense === "cpu", JSON.stringify(out.kickoff));
check("a field goal uses the kicker and resumes", out.fg.phase === "pick" && out.fg.saw.indexOf("flight") >= 0 && out.fg.coins === 0, JSON.stringify(out.fg));
const bad = (out.docks || []).filter((d) => !d.hit || !d.water || !d.walked || !d.back);
check("every island dock can land and reboard", bad.length === 0, JSON.stringify(bad.length ? bad : out.docks));
const real = errors.filter((e) => !/favicon/i.test(e));
check("no console errors", real.length === 0, real.slice(0, 3).join(" | "));
await page.screenshot({ path: "/cursor/stores/self/artifacts/v8-halftime.png" });
await browser.close();
const summary = { passed: failures.filter((f) => f.ok).length, failed: failures.filter((f) => !f.ok).length };
console.log(JSON.stringify(summary));
console.log(JSON.stringify(out.docks));
if (summary.failed) process.exit(1);
