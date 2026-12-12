/**
 * Gridiron Blitz special teams must finish.
 * A punt, a kickoff, and a field goal each return to the next play
 * within a few seconds, with no console errors.
 * Run: node tests/blitz-kicks.mjs
 * Needs http://127.0.0.1:8765
 */
import { createRequire } from "module";
import fs from "fs";
import path from "path";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const outDir = "/cursor/stores/self/artifacts/blitz";
fs.mkdirSync(outDir, { recursive: true });

const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  protocolTimeout: 120000,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"],
});
const errors = [];
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(String(e.message || e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.setViewport({ width: 1024, height: 768, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
await page.goto("http://127.0.0.1:8765/index.html?debug=nogate", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForFunction(() => window.CAGridiron && window.CAFieldGoal && window.CaptainAdventure, { timeout: 30000 });
await page.evaluate(() => document.getElementById("intro")?.classList.add("hidden"));

const result = await page.evaluate(() => {
  const G = window.CAGridiron;
  const coins = window.CaptainAdventure.state().score;
  function finite(st) {
    const b = st.ball || {};
    return [b.x, b.y, b.h, st.camX, st.los].every((n) => Number.isFinite(n));
  }
  function play(setup, press) {
    const st = G.create({ diff: "easy", seed: 7 });
    st.playerClub = window.CASports.CLUBS[0];
    st.cpuClub = window.CASports.CLUBS[1];
    setup(st);
    const seen = [];
    let err = "";
    for (let i = 0; i < 420; i++) {
      const hit = press(st, i) ? { action: true } : {};
      try { G.step(st, 1 / 60, { held: {}, hit: hit }); }
      catch (e) { err = String(e && e.message || e); break; }
      if (!finite(st)) { err = "NaN"; break; }
      if (i === 8 || i === 40 || st.phase === "pick") seen.push({ i, phase: st.phase, msg: st.msg, x: +st.ball.x.toFixed(1) });
      if (st.phase === "pick" || st.phase === "fourth" || st.phase === "quarter") break;
    }
    return { phase: st.phase, msg: st.msg, err, seen, sec: (seen.length ? seen[seen.length - 1].i : 420) / 60, coins: window.CaptainAdventure.state().score };
  }
  const punt = play((st) => {
    st.los = 40; st.down = 4; st.phase = "fourth"; st.cursor = 1; st.offense = "player";
  }, (st, i) => i === 0);
  const kickoff = play((st) => {
    st.los = 35; st.offense = "player";
    G.scriptPunt(st, { yards: 50, y: 0.4, returnYards: 10, kickoff: true });
    st.msg = "KICKOFF";
  }, () => false);
  const fg = play((st) => {
    st.los = 72; st.down = 4; st.phase = "fourth"; st.cursor = 2; st.offense = "player";
  }, (st, i) => st.phase === "fourth" ? i === 0 : !!(st.kickSim && (st.kickSim.phase === "aim" || st.kickSim.phase === "power") && i % 10 === 0));
  const miss = play((st) => {
    st.los = 40; st.down = 4; st.offense = "player";
    st.phase = "kick";
    st.kickKind = "fg";
    st.kickDone = false;
    st.kickSim = window.CAFieldGoal.create({ diff: "easy", seed: 1 });
    st.kickSim.phase = "flight";
    st.kickSim.good = false;
    st.kickSim.pow = 0.1;
  }, () => false);
  const made = play((st) => {
    st.los = 72; st.down = 4; st.offense = "player";
    st.phase = "kick";
    st.kickKind = "fg";
    st.kickDone = false;
    st.kickSim = window.CAFieldGoal.create({ diff: "easy", seed: 2 });
    st.kickSim.phase = "flight";
    st.kickSim.good = true;
    st.kickSim.pow = 0.9;
  }, () => false);
  function png(st) {
    const c = document.createElement("canvas");
    c.width = 960; c.height = 600;
    G.game.draw({ sim: st }, c.getContext("2d"));
    return c.toDataURL("image/png");
  }
  const puntShot = G.create({ diff: "easy", seed: 4 });
  puntShot.los = 40; puntShot.down = 4; puntShot.phase = "fourth"; puntShot.cursor = 1;
  G.step(puntShot, 1 / 60, { held: {}, hit: { action: true } });
  for (let i = 0; i < 30; i++) G.step(puntShot, 1 / 60, { held: {}, hit: {} });
  const puntAir = png(puntShot);
  for (let i = 0; i < 200 && puntShot.phase !== "pick"; i++) G.step(puntShot, 1 / 60, { held: {}, hit: {} });
  const puntDone = png(puntShot);
  const kickShot = G.create({ diff: "easy", seed: 5 });
  kickShot.los = 75; kickShot.offense = "player";
  kickShot.phase = "kick";
  kickShot.kickKind = "fg";
  kickShot.kickDone = false;
  kickShot.kickSim = window.CAFieldGoal.create({ diff: "easy", seed: 2 });
  kickShot.kickSim.phase = "flight";
  kickShot.kickSim.good = true;
  kickShot.kickSim.pow = 0.9;
  G.step(kickShot, 1 / 60, { held: {}, hit: {} });
  for (let i = 0; i < 36; i++) G.step(kickShot, 1 / 60, { held: {}, hit: {} });
  const kickAir = png(kickShot);
  for (let i = 0; i < 300 && kickShot.phase !== "pick"; i++) G.step(kickShot, 1 / 60, { held: {}, hit: {} });
  const kickDone = png(kickShot);
  return {
    coins, after: window.CaptainAdventure.state().score,
    punt, kickoff, fg, miss, made,
    puntPhase: puntShot.phase, kickPhase: kickShot.phase,
    puntAir, puntDone, kickAir, kickDone
  };
});

function savePng(name, url) {
  const buf = Buffer.from(url.split(",")[1], "base64");
  fs.writeFileSync(path.join(outDir, name), buf);
}
savePng("punt-in-air.png", result.puntAir);
savePng("punt-next-play.png", result.puntDone);
savePng("kick-in-air.png", result.kickAir);
savePng("kick-next-play.png", result.kickDone);

function settled(row) {
  return !row.err && row.phase === "pick" && row.sec < 6;
}
check("a punt returns to the next play", settled(result.punt), JSON.stringify(result.punt));
check("a kickoff returns to the next play", settled(result.kickoff), JSON.stringify(result.kickoff));
check("a field goal returns to the next play", settled(result.fg), JSON.stringify(result.fg));
check("a missed field goal returns to the next play", settled(result.miss), JSON.stringify(result.miss));
check("a made field goal kicks off and returns to the next play", settled(result.made) && result.made.seen.some((s) => s.msg === "KICKOFF" || s.msg === "FIELD GOAL"), JSON.stringify(result.made));
check("the punt picture is the play after the kick", result.puntPhase === "pick", result.puntPhase);
check("the kick picture is the play after the kickoff", result.kickPhase === "pick", result.kickPhase);
check("special teams do not change coins", result.coins === result.after, result.coins + " -> " + result.after);
const real = errors.filter((e) => !/favicon/i.test(e));
check("no console errors", real.length === 0, real.slice(0, 3).join(" | "));

await browser.close();
const summary = { passed: failures.filter((f) => f.ok).length, failed: failures.filter((f) => !f.ok).length };
console.log(JSON.stringify(summary));
if (summary.failed) process.exit(1);
