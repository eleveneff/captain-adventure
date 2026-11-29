/**
 * Gameplay tests for Gridiron Blitz, Home Run Derby, and Field Goal Kicker.
 * Steps the real sims. Does not boot the 3D world.
 * Run: node tests/arcade.mjs
 */
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const context = { Math, console, Date, setTimeout, clearTimeout, performance };
context.globalThis = context;
context.window = context;
vm.createContext(context);
for (const file of ["sports-feel.js", "gridiron.js", "homerun.js", "fieldgoal.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}
const { CASports, CAGridiron, CAHomeRun, CAFieldGoal } = context;
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

check("eight gridiron plays", CAGridiron.playList().length === 8, String(CAGridiron.playList().length));
const ids = CAGridiron.playList().map((p) => p.id);
check("play ids are unique", new Set(ids).size === 8);

for (const play of CAGridiron.playList()) {
  const st = CAGridiron.create({ diff: "easy", seed: 5, noTackle: true });
  CAGridiron.select(st, play.id);
  CAGridiron.hike(st);
  const x0 = st.ball.x;
  if (play.kind === "run") {
    for (let i = 0; i < 70; i++) CAGridiron.step(st, 1 / 60, { held: { right: true }, hit: {} });
    check(play.id + " gains yards", st.ball.x > x0 + 2, "x " + st.ball.x.toFixed(1));
  } else {
    for (let i = 0; i < 12; i++) CAGridiron.step(st, 1 / 60, { held: {}, hit: {} });
    CAGridiron.step(st, 1 / 60, { held: {}, hit: { action: true } });
    for (let i = 0; i < 4; i++) CAGridiron.step(st, 1 / 60, { held: {}, hit: {} });
    check(play.id + " puts the ball in the air", st.ball.air === true || st.phase === "dead", st.phase + " air=" + st.ball.air);
  }
}

const hard = CAGridiron.create({ diff: "hard", seed: 9 });
CAGridiron.select(hard, "dive");
CAGridiron.hike(hard);
const reacts = hard.players.filter((p) => p.side === "d").map((p) => p.reactLeft);
check(
  "hard reaction is 100-200 ms",
  reacts.every((r) => r >= 0.1 - 1e-6 && r <= 0.2 + 1e-6),
  reacts.map((r) => r.toFixed(3)).join(",")
);

let ints = 0;
for (let s = 0; s < 24; s++) {
  const st = CAGridiron.create({ diff: "easy", seed: 100 + s, noTackle: true });
  CAGridiron.select(st, "bomb");
  CAGridiron.hike(st);
  for (let i = 0; i < 20; i++) CAGridiron.step(st, 1 / 60, { held: {}, hit: {} });
  CAGridiron.step(st, 1 / 60, { held: {}, hit: { action: true } });
  for (let i = 0; i < 90; i++) CAGridiron.step(st, 1 / 60, { held: {}, hit: {} });
  if (st.intercepted) ints++;
}
check("easy does not intercept", ints === 0, "ints " + ints);

const spaced = CAGridiron.create({ diff: "hard", seed: 4 });
CAGridiron.select(spaced, "dive");
CAGridiron.hike(spaced);
for (let i = 0; i < 120; i++) CAGridiron.step(spaced, 1 / 60, { held: { right: true }, hit: {} });
const defs = spaced.players.filter((p) => p.side === "d");
let minD = 99;
for (let a = 0; a < defs.length; a++) {
  for (let b = a + 1; b < defs.length; b++) {
    minD = Math.min(minD, Math.hypot(defs[a].x - defs[b].x, defs[a].y - defs[b].y));
  }
}
check("defenders do not stack", minD > 0.5, "min " + minD.toFixed(2));

function spriteTop(st, y, arrow) {
  const s = CAGridiron.SCALE;
  const foot = CAGridiron.screenY(st, y);
  const helmet = foot - (52 + 11) * s;
  const mark = arrow ? foot - 62 * s : helmet;
  return Math.min(helmet, mark);
}
check("sprites are a little smaller on a wider window", CAGridiron.SCALE === 1.38 && CAGridiron.screenY({ phase: "live" }, 0) > 0);
for (const kind of ["pick", "run", "pass"]) {
  const g = { sim: CAGridiron.create({ diff: "easy", seed: 3, noTackle: true }) };
  CAGridiron.pose(g, kind);
  const top = Math.min(...g.sim.players.map((p) => spriteTop(g.sim, p.y, !g.sim.ball.air && g.sim.ball.carrier === p)));
  check(kind + " helmets stay on the grass", top >= 96, "top " + top.toFixed(1));
}
const sideline = CAGridiron.create({ seed: 1 });
sideline.phase = "live";
check("an outside route stays on the grass", spriteTop(sideline, -12, true) >= 96, "top " + spriteTop(sideline, -12, true).toFixed(1));

const early = CAGridiron.create({ diff: "easy", seed: 1 });
early.buf.action = 0.08;
CAGridiron.step(early, 1 / 60, { held: {}, hit: {} });
check("a 100 ms early hike still snaps", early.phase === "live", early.phase);

const withD = CAGridiron.create({ diff: "easy", seed: 3, noTackle: true });
const noD = CAGridiron.create({ diff: "easy", seed: 3, noTackle: true });
CAGridiron.select(withD, "dive");
CAGridiron.select(noD, "dive");
CAGridiron.hike(withD);
CAGridiron.hike(noD);
for (let i = 0; i < 40; i++) {
  CAGridiron.step(withD, 1 / 60, { held: { right: true, d: true }, hit: {} });
  CAGridiron.step(noD, 1 / 60, { held: { right: true }, hit: {} });
}
check("D does not change a run", Math.abs(withD.ball.x - noD.ball.x) < 0.001, withD.ball.x + " vs " + noD.ball.x);

check("easy home-run window is wider than hard", CAHomeRun.WINDOWS.easy.perfect > CAHomeRun.WINDOWS.hard.perfect && CAHomeRun.WINDOWS.easy.good > CAHomeRun.WINDOWS.hard.good);
const seen = {};
for (const kind of CAHomeRun.KINDS) {
  const st = CAHomeRun.create({ seed: 1, forceKind: kind });
  seen[st.kind] = true;
}
check("all four pitches can be thrown", CAHomeRun.KINDS.every((k) => seen[k]), Object.keys(seen).join(","));

const earlySwing = CAHomeRun.create({ diff: "normal", seed: 2, forceKind: "fastball" });
while (earlySwing.phase === "wind" && earlySwing.windT < 0.85) CAHomeRun.step(earlySwing, 1 / 60, { held: {}, hit: {} });
CAHomeRun.step(earlySwing, 1 / 60, { held: { action: true }, hit: { action: true } });
while (earlySwing.phase === "wind") CAHomeRun.step(earlySwing, 1 / 60, { held: {}, hit: {} });
check("a swing in the last 100 ms of the wind-up is not ignored", earlySwing.swung === true && earlySwing.result != null, earlySwing.result);

const take = CAHomeRun.create({ seed: 6, forceKind: "fastball" });
let guard = 0;
while (take.phase !== "result" && guard++ < 400) CAHomeRun.step(take, 1 / 60, { held: {}, hit: {} });
check("a take is not an out", take.result === "take" && take.outs === 0, take.result + " outs " + take.outs);

const contact = CAHomeRun.create({ diff: "easy", seed: 1, forceKind: "fastball" });
guard = 0;
while (contact.phase === "wind" && guard++ < 200) CAHomeRun.step(contact, 1 / 60, { held: {}, hit: {} });
contact.pitchT = contact.dur - 0.12;
contact.u = contact.pitchT / contact.dur;
CAHomeRun.step(contact, 1 / 60, { held: {}, hit: { action: true } });
check("a derby base hit is an out", contact.result === "good" && contact.outs === 1 && contact.score >= 1, contact.result + " outs " + contact.outs + " score " + contact.score);

const hr = CAHomeRun.create({ diff: "easy", seed: 1, forceKind: "fastball" });
guard = 0;
while (hr.phase === "wind" && guard++ < 200) CAHomeRun.step(hr, 1 / 60, { held: {}, hit: {} });
guard = 0;
while (hr.phase === "pitch" && Math.abs(hr.pitchT - hr.dur) > 0.02 && guard++ < 200) CAHomeRun.step(hr, 1 / 60, { held: {}, hit: {} });
CAHomeRun.step(hr, 1 / 60, { held: {}, hit: { action: true } });
check("a perfect easy swing is a home run and not an out", hr.result === "perfect" && hr.outs === 0 && hr.hr === 1, hr.result + " outs " + hr.outs);

const fg = CAFieldGoal.create({ diff: "normal", seed: 1 });
CAFieldGoal.freshWind(fg);
fg.buf.action = 0.08;
CAFieldGoal.step(fg, 1 / 60, { held: {}, hit: {} }, 30);
check("a buffered kick locks the aim", fg.phase === "power", fg.phase);
const last = CAFieldGoal.create({ seed: 2 });
CAFieldGoal.step(last, 1 / 60, { held: {}, hit: {} }, 5);
check("under eight seconds is a last-second kick", last.lastSecond === true);
check("field-goal windows get tighter", CAFieldGoal.DIFF.easy.window > CAFieldGoal.DIFF.normal.window && CAFieldGoal.DIFF.normal.window > CAFieldGoal.DIFF.hard.window);

const save = {
  score: 77,
  badges: { volcano: true },
  prizes: ["yacht"],
  fuel: { yacht: 0.8 },
  mg: { best: { baseball: 4 }, plays: { tecmo: 2 } }
};
CASports.ensureArcade(save);
check(
  "new arcade fields do not wipe a save",
  save.score === 77 && save.badges.volcano === true && save.prizes[0] === "yacht" && save.fuel.yacht === 0.8 && save.mg.best.baseball === 4 && save.mg.arcade.diff.tecmo === "easy"
);

check("gridiron bonus is still score/3", CAGridiron.game.bonus(21) === 7);
check("derby bonus is still score/2.5", CAHomeRun.game.bonus(10) === 4);
check("field-goal bonus is still score/3", CAFieldGoal.game.bonus(24) === 8);
check("tickets stay 30 and 30", html.includes("baseball:30,tecmo:30") && html.includes("Z_=10") && html.includes("Of=20") && html.includes("jc=3"));
check("per-play and daily caps stay 10 and 30", html.includes("perPlayCap:10,dailyCap:30"));
check("D is not a sports key", !html.includes('KeyD:"') && html.includes('KeyC:"dive"') && html.includes('KeyF:"dive"'));

let started = 0;
context.AudioContext = function () {
  return {
    currentTime: 0,
    destination: {},
    createOscillator() {
      started++;
      return { connect() {}, start() {}, stop() {}, frequency: { value: 0 }, type: "" };
    },
    createGain() {
      return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } };
    }
  };
};
CASports.audio.blip(440, 0.1, "square", () => false);
check("muted sports sounds do not start", started === 0, "started " + started);
CASports.audio.blip(440, 0.1, "square", () => true);
check("sound-on plays a tone", started === 1, "started " + started);

const banned = ["Packers", "Cowboys", "Yankees", "Dodgers", "Patriots", "49ers", "Chiefs", "Steelers", "Lakers", "RBI Baseball"];
const sportsSrc = ["sports-feel.js", "gridiron.js", "homerun.js", "fieldgoal.js"].map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n");
const named = banned.filter((n) => sportsSrc.includes(n));
check("no real pro names in the sports modules", named.length === 0, named.join(","));

const failed = failures.filter((f) => !f.ok);
console.log(`\n${failures.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
