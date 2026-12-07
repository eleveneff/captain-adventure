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
for (const file of ["arcade/teamColors.js", "sports-feel.js", "gridiron.js", "homerun.js", "fieldgoal.js"]) {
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

const hard = CAGridiron.create({ diff: "hard", seed: 9, visitor: "gulls" });
CAGridiron.select(hard, "dive");
CAGridiron.hike(hard);
const reacts = hard.players.filter((p) => p.side === "d").map((p) => p.reactLeft);
check(
  "hard reaction is 100-200 ms",
  reacts.every((r) => r >= 0.1 - 1e-6 && r <= 0.2 + 1e-6),
  reacts.map((r) => r.toFixed(3)).join(",")
);
const softD = CAGridiron.create({ diff: "hard", seed: 9, visitor: "coconuts" });
CAGridiron.select(softD, "dive");
CAGridiron.hike(softD);
const softReacts = softD.players.filter((p) => p.side === "d").map((p) => p.reactLeft);
check(
  "a low defense rating reacts a little slower",
  softReacts.every((r, i) => r > reacts[i] + 0.02),
  softReacts.map((r) => r.toFixed(3)).join(",")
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
check("sprites are about 15% smaller", Math.abs(CAGridiron.SCALE - 1.17) < 0.001);
context.__gridironPortrait = true;
const framed = CAGridiron.create({ diff: "easy", seed: 1 });
CAGridiron.pose({ sim: framed }, "drive");
for (let i = 0; i < 30; i++) CAGridiron.step(framed, 1 / 60, { held: {}, hit: {} });
function spriteBox(st, p) {
  const s = CAGridiron.SCALE;
  const x = CAGridiron.screenX(st, p.x);
  const y = CAGridiron.screenY(st, p.y);
  return { left: x - 16 * s, right: x + 16 * s, top: y - 64 * s, bottom: y + 8, num: p.num };
}
const boxes = framed.players.map((p) => spriteBox(framed, p));
const losX = CAGridiron.screenX(framed, framed.los);
check("the line of scrimmage sits about a quarter of the way in", losX > 960 * 0.24 && losX < 960 * 0.34, "los x " + Math.round(losX));
check("every sprite keeps a 24px margin", boxes.every((b) => b.left >= 24 && b.right <= 936 && b.top >= 24 && b.bottom <= 588), boxes.map((b) => b.num + ":" + Math.round(b.left)).join(" "));
const defenseFrame = CAGridiron.create({ diff: "easy", seed: 2 });
CAGridiron.armDefense(defenseFrame);
for (let i = 0; i < 20; i++) CAGridiron.step(defenseFrame, 1 / 60, { held: {}, hit: {} });
const defenseBoxes = defenseFrame.players.filter((p) => Math.abs(p.x - defenseFrame.los) < 12).map((p) => spriteBox(defenseFrame, p));
check("defense sprites keep a 24px margin", defenseBoxes.every((b) => b.left >= 24 && b.right <= 936), defenseBoxes.map((b) => b.num + ":" + Math.round(b.left)).join(" "));
const defenseLos = CAGridiron.screenX(defenseFrame, defenseFrame.los);
check("defense line of scrimmage sits about a quarter of the way in", defenseLos > 960 * 0.24 && defenseLos < 960 * 0.34, "los x " + Math.round(defenseLos));
context.__gridironPortrait = false;
for (const kind of ["pick", "run", "pass"]) {
  const g = { sim: CAGridiron.create({ diff: "easy", seed: 3, noTackle: true }) };
  CAGridiron.pose(g, kind);
  const top = Math.min(...g.sim.players.map((p) => spriteTop(g.sim, p.y, !g.sim.ball.air && g.sim.ball.carrier === p)));
  check(kind + " helmets stay on the grass", top >= 96, "top " + top.toFixed(1));
}
const sideline = CAGridiron.create({ seed: 1 });
sideline.phase = "live";
check("an outside route stays on the grass", spriteTop(sideline, -12, true) >= 96, "top " + spriteTop(sideline, -12, true).toFixed(1));

function yardsAfter(team) {
  const st = CAGridiron.create({ diff: "easy", seed: 4, team: team, visitor: "coconuts", noTackle: true });
  CAGridiron.select(st, "dive");
  CAGridiron.hike(st);
  for (let i = 0; i < 120; i++) CAGridiron.step(st, 1 / 60, { held: { right: true }, hit: {} });
  return st.ball.x;
}
check("rockets outrun gladiators on the same dive", yardsAfter("rockets") > yardsAfter("gladiators") + 0.5, yardsAfter("rockets").toFixed(2) + " vs " + yardsAfter("gladiators").toFixed(2));
const explorers = CAGridiron.create({ team: "explorers", diff: "easy" });
const outlaws = CAGridiron.create({ team: "outlaws", diff: "easy" });
check("explorers have a wider catch window than outlaws", CAGridiron.catchOpen(explorers) > CAGridiron.catchOpen(outlaws));
check(
  "football overall is the rounded share of 25",
  CASports.overall("gladiators") === 76 && CASports.overall("minutemen") === 72 && CASports.overall("rockets") === 68 && CASports.overall("torches") === 64 && CASports.overall("explorers") === 64 && CASports.overall("gulls") === 60 && CASports.overall("coconuts") === 60 && CASports.overall("outlaws") === 56
);
check(
  "the cpu club stays within four overall points",
  CASports.CLUBS.every((c) => {
    const opp = CASports.nearestClub(c.id);
    return opp.id !== c.id && Math.abs(CASports.overall(opp) - CASports.overall(c)) <= 4;
  })
);

const chain = CAGridiron.create({ diff: "easy", seed: 1 });
chain.phase = "live";
chain.play = { kind: "run", speed: 0, delay: 0 };
chain.ball.x = 39;
chain.ball.air = false;
CAGridiron.settle(chain);
check("a 9-yard gain is 2nd and 1", chain.down === 2 && Math.round(chain.firstAt - chain.los) === 1, "down " + chain.down + " to go " + (chain.firstAt - chain.los).toFixed(1));
const first = CAGridiron.create({ diff: "easy", seed: 1 });
first.phase = "live";
first.play = { kind: "run", speed: 0, delay: 0 };
first.ball.x = 40;
first.ball.air = false;
CAGridiron.settle(first);
check("a 10-yard gain is 1st and 10", first.down === 1 && Math.round(first.firstAt - first.los) === 10, "down " + first.down + " spot " + first.los);

const fourth = CAGridiron.create({ diff: "easy", seed: 1 });
fourth.phase = "live";
fourth.play = { kind: "run" };
fourth.down = 3;
fourth.los = 40;
fourth.firstAt = 50;
fourth.ball.x = 44;
fourth.ball.air = false;
CAGridiron.settle(fourth);
check("easy fourth down highlights the punt", fourth.phase === "fourth" && fourth.cursor === 1, fourth.phase + " cursor " + fourth.cursor);

const yac = CAGridiron.create({ diff: "easy", seed: 2, noTackle: true });
CAGridiron.select(yac, "slant");
CAGridiron.hike(yac);
for (let i = 0; i < 12; i++) CAGridiron.step(yac, 1 / 60, { held: {}, hit: {} });
CAGridiron.step(yac, 1 / 60, { held: {}, hit: { action: true } });
let guardY = 0;
while (yac.ball.air && guardY++ < 80) {
  yac.players.forEach((p) => { if (p.side === "d") p.x += 4; });
  CAGridiron.step(yac, 1 / 60, { held: {}, hit: {} });
}
const y0 = yac.ball.y;
for (let i = 0; i < 20; i++) CAGridiron.step(yac, 1 / 60, { held: { down: true }, hit: {} });
check("the receiver can run after the catch", yac.phase === "live" && yac.ball.y > y0 + 0.4, "y " + y0.toFixed(2) + " -> " + yac.ball.y.toFixed(2));

const def = CAGridiron.create({ diff: "easy", seed: 3 });
CAGridiron.armDefense(def);
const you0 = def.you;
const yYou = def.players[you0].y;
CAGridiron.step(def, 1 / 60, { held: { up: true }, hit: {} });
check("shade moves the defender", def.players[you0].y !== yYou);
const sw = CAGridiron.create({ diff: "easy", seed: 3 });
CAGridiron.armDefense(sw);
sw.players[sw.you].x = sw.ball.x + 8;
sw.players[sw.you].y = sw.ball.y + 6;
sw.players.forEach((p, i) => { if (p.side === "d" && i !== sw.you) { p.x = sw.ball.x + 6; p.y = sw.ball.y; } });
const keeper = sw.players.find((p, i) => p.side === "d" && i !== sw.you);
keeper.x = sw.ball.x;
keeper.y = sw.ball.y;
CAGridiron.step(sw, 1 / 60, { held: {}, hit: { b: true } });
check("switch hands you the defender nearest the ball", sw.players[sw.you] === keeper);

check("four defensive schemes", CAGridiron.SCHEMES.map((s) => s.id).join(",") === "blitz,man,zone,prevent");
check("prevent says stop the long pass", CAGridiron.SCHEMES[3].line === "Stop the long pass.");
function lined(id) {
  const st = CAGridiron.create({ diff: "easy", seed: 9 });
  CAGridiron.applyScheme(st, id);
  return st;
}
for (const id of ["blitz", "man", "zone", "prevent"]) {
  const count = lined(id).players.filter((p) => p.side === "d").length;
  check(id + " lines up 9 defenders", count === 9, String(count));
}
function sideCount(st) {
  return {
    o: st.players.filter((p) => p.side === "o").length,
    d: st.players.filter((p) => p.side === "d").length
  };
}
function nine(st) {
  const n = sideCount(st);
  return n.o === 9 && n.d === 9;
}
const playerSnap = CAGridiron.create({ diff: "easy", seed: 2 });
check("a player snap is 9 on 9", nine(playerSnap), JSON.stringify(sideCount(playerSnap)));
const cpuSnap = CAGridiron.create({ diff: "easy", seed: 2 });
CAGridiron.armDefense(cpuSnap);
check("a cpu snap is 9 on 9", nine(cpuSnap), JSON.stringify(sideCount(cpuSnap)));
for (const id of ["blitz", "man", "zone", "prevent"]) {
  check(id + " keeps 9 on 9", nine(lined(id)));
}
const kickSnap = { sim: CAGridiron.create({ diff: "easy", seed: 2 }) };
CAGridiron.pose(kickSnap, "kick");
check("a field goal lines up 9 on 9", nine(kickSnap.sim), JSON.stringify(sideCount(kickSnap.sim)));
const puntSnap = { sim: CAGridiron.create({ diff: "easy", seed: 2 }) };
puntSnap.sim.los = 40;
CAGridiron.pose(puntSnap, "fourth");
check("a punt choice lines up 9 on 9", nine(puntSnap.sim));
const offRoles = playerSnap.players.filter((p) => p.side === "o");
check(
  "offense is 4 linemen, a quarterback, a back, a tight end, and 2 receivers",
  offRoles.filter((p) => p.role === "ol").length === 4 &&
    offRoles.filter((p) => p.role === "qb").length === 1 &&
    offRoles.filter((p) => p.role === "rb").length === 1 &&
    offRoles.filter((p) => p.role === "te").length === 1 &&
    offRoles.filter((p) => p.role === "wr").length === 2
);
const defRoles = playerSnap.players.filter((p) => p.side === "d");
check(
  "defense is 3 linemen, 2 linebackers, 2 corners, and 2 safeties",
  defRoles.filter((p) => p.role === "dl").length === 3 &&
    defRoles.filter((p) => p.role === "lb").length === 2 &&
    defRoles.filter((p) => p.role === "cb").length === 2 &&
    defRoles.filter((p) => p.role === "s").length === 2
);
let snapGap = 99;
for (let a = 0; a < playerSnap.players.length; a++) {
  for (let b = a + 1; b < playerSnap.players.length; b++) {
    snapGap = Math.min(snapGap, Math.hypot(playerSnap.players[a].x - playerSnap.players[b].x, playerSnap.players[a].y - playerSnap.players[b].y));
  }
}
check("nobody stacks at the snap", snapGap > 0.8, snapGap.toFixed(2));
const blitz = lined("blitz");
const bdefs = blitz.players.filter((p) => p.side === "d");
const bman = bdefs.filter((p) => p.job === "man");
check("blitz sends extra rushers", bdefs.filter((p) => p.job === "rush").length >= 6, String(bdefs.filter((p) => p.job === "rush").length));
check("blitz keeps a corner and a safety in tight man", bman.filter((p) => p.role === "cb").length === 1 && bman.filter((p) => p.role === "s").length === 1);
check("blitz man is tight and nobody plays deep", bman.every((p) => {
  const mark = blitz.players.find((q) => q.num === p.man);
  return mark && Math.abs(p.y - mark.y) < 1.2 && p.x < blitz.los + 2.5;
}) && bdefs.every((p) => p.x < blitz.los + 4));
const manSt = lined("man");
const mcov = manSt.players.filter((p) => p.side === "d" && p.job === "man");
check("man assigns every coverage defender", mcov.length >= 6 && mcov.every((p) => {
  const mark = manSt.players.find((q) => q.num === p.man);
  return mark && Math.abs(p.y - mark.y) < 2.2;
}), String(mcov.length));
check("man rushers are the linemen", manSt.players.filter((p) => p.side === "d" && p.job === "rush").every((p) => p.role === "dl"));
const zoneSt = lined("zone");
const zsafe = zoneSt.players.filter((p) => p.role === "s");
check("zone safeties take the deep halves", zsafe.length === 2 && zsafe.every((p) => p.job === "zone" && p.x >= zoneSt.los + 9) && zsafe[0].y * zsafe[1].y < 0);
check("zone linebackers drop underneath", zoneSt.players.filter((p) => p.role === "lb").every((p) => p.job === "zone" && p.x >= zoneSt.los + 3 && p.x <= zoneSt.los + 7));
const prev = lined("prevent");
check("prevent rushes only three", prev.players.filter((p) => p.side === "d" && p.job === "rush").length === 3);
check("prevent corners and safeties sit 15 yards deep", prev.players.filter((p) => p.role === "cb" || p.role === "s").every((p) => p.x >= prev.los + 15));
check("prevent linebackers drop into short zones", prev.players.filter((p) => p.role === "lb").every((p) => p.job === "zone" && p.x >= prev.los + 3 && p.x <= prev.los + 8));

const zoneAi = CAGridiron.create({ diff: "easy", seed: 4, noTackle: true });
zoneAi.offense = "cpu";
CAGridiron.applyScheme(zoneAi, "zone");
CAGridiron.select(zoneAi, "slant");
CAGridiron.hike(zoneAi);
zoneAi.players.forEach((p) => { if (p.side === "d") p.reactLeft = 0; });
const safety = zoneAi.players.find((p) => p.role === "s");
const rusher = zoneAi.players.find((p) => p.job === "rush");
const rushStart = rusher.x;
for (let i = 0; i < 20; i++) CAGridiron.step(zoneAi, 1 / 60, { held: {}, hit: {} });
check("zone defenders hold a deep area before the throw", safety.x > zoneAi.los + 8, safety.x.toFixed(1));
check("rushers attack the quarterback", rusher.x < rushStart - 0.15, rushStart.toFixed(2) + " -> " + rusher.x.toFixed(2));

const mirror = CAGridiron.create({ diff: "normal", seed: 5, noTackle: true });
CAGridiron.applyScheme(mirror, "man");
CAGridiron.select(mirror, "out");
CAGridiron.hike(mirror);
mirror.players.forEach((p) => { if (p.side === "d") p.reactLeft = 0; });
const cb = mirror.players.find((p) => p.role === "cb" && p.man === 84);
const wr = mirror.players.find((p) => p.num === 84);
for (let i = 0; i < 45; i++) CAGridiron.step(mirror, 1 / 60, { held: {}, hit: {} });
check("a man defender mirrors his receiver", Math.abs(cb.y - wr.y) < 2.4, "gap " + Math.abs(cb.y - wr.y).toFixed(2));

const rally = CAGridiron.create({ diff: "easy", seed: 6, noTackle: true });
rally.offense = "cpu";
CAGridiron.applyScheme(rally, "prevent");
CAGridiron.select(rally, "dive");
CAGridiron.hike(rally);
rally.players.forEach((p) => { if (p.side === "d") p.reactLeft = 0; });
const deep = rally.players.find((p) => p.role === "s");
const deepStart = deep.x;
for (let i = 0; i < 45; i++) CAGridiron.step(rally, 1 / 60, { held: {}, hit: {} });
check("the defense rallies after the handoff", deep.x < deepStart - 0.8, deepStart.toFixed(1) + " -> " + deep.x.toFixed(1));

const variety = CAGridiron.create({ diff: "easy", seed: 1 });
const playSeen = [];
for (let i = 0; i < 8; i++) playSeen.push(CAGridiron.nextCpuPlay(variety));
check("cpu offense varies runs and passes", new Set(playSeen).size === 8 && playSeen.includes("dive") && playSeen.includes("bomb"), playSeen.join(","));
const close = CAGridiron.create({ diff: "easy", seed: 3 });
CAGridiron.armDefense(close);
close.buf.dive = 0.08;
CAGridiron.step(close, 1 / 60, { held: {}, hit: {} });
check("a dive 80 ms early still tackles", close.phase === "dead" && close.why === "tackle", close.phase + " " + close.why);
const late = CAGridiron.create({ diff: "easy", seed: 3 });
CAGridiron.armDefense(late);
late.players[late.you].x = late.ball.x + 8;
late.buf.dive = 0.1;
for (let i = 0; i < 30; i++) CAGridiron.step(late, 1 / 60, { held: {}, hit: {} });
late.players[late.you].x = late.ball.x;
late.players[late.you].y = late.ball.y;
CAGridiron.step(late, 1 / 60, { held: {}, hit: {} });
check("a dive 400 ms early does not tackle", late.why !== "tackle", late.why + " buf " + late.buf.dive.toFixed(2));

check("a quarter is 90 seconds", CAGridiron.QUARTER === 90);
check("a middle punt travels farther than an edge punt", CAGridiron.puntYards(0.5, 1) > CAGridiron.puntYards(0.05, 1));
const clock = CAGridiron.create({ seed: 1 });
clock.why = "inc";
clock.down = 2;
const c0 = clock.qclock;
CAGridiron.step(clock, 1, { held: {}, hit: {} });
check("an incompletion does not stop the clock", clock.qclock < c0 - 0.5, clock.qclock.toFixed(2));
clock.qclock = 0.01;
CAGridiron.step(clock, 1, { held: {}, hit: {} });
check("the quarter break writes a resume", clock.phase === "quarter" && clock.resumeBlob && clock.resumeBlob.next === 2, clock.phase);

const half = CAGridiron.create({ seed: 1, gatePaid: true });
half.phase = "half";
const prompt0 = CAGridiron.HALF[0].prompt;
CAGridiron.answerHalf(half, 1);
check("a halftime miss shows a teach-it and a new prompt", half.msg.length > 4 && CAGridiron.HALF[half.halfI].prompt !== prompt0, half.msg);
check("halftime pays 0 when the gate already paid", half.paidCoins === 0 || half.phase === "half");
const fresh = CAGridiron.create({ seed: 1, gatePaid: false });
fresh.phase = "half";
const cupSave = { score: 50, badges: { volcano: true }, prizes: ["yacht"], fuel: { yacht: 0.8 } };
CASports.ensureArcade(cupSave);
for (let i = 0; i < 3; i++) CAGridiron.answerHalf(fresh, CAGridiron.HALF[Math.min(i, 2)].answer);
check("a clean halftime set pays 20 only when the gate has not", fresh.paidCoins === 20, String(fresh.paidCoins));
check("the clean set did not touch an unrelated save", cupSave.score === 50 && cupSave.badges.volcano === true && cupSave.prizes[0] === "yacht");

cupSave.mg.arcade.cup.played = 3;
cupSave.mg.arcade.cup.wins = 2;
const day = "2026-11-29";
check("a cup win pays 20 and sets the badge", CASports.awardCup(cupSave, day) === 20 && cupSave.score === 70 && cupSave.badges["gridiron-cup"] === true && cupSave.prizes[0] === "yacht" && cupSave.fuel.yacht === 0.8);
check("a second cup the same day pays 0", CASports.awardCup(cupSave, day) === 0 && cupSave.score === 70);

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
check("tickets stay 22 and 22", html.includes("baseball:22,tecmo:22") && html.includes("Z_=8") && html.includes("Of=20") && html.includes("jc=3"));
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

function carrierWatch(st, frames, input) {
  const bad = [];
  let prev = st.camX;
  let seen = 0;
  for (let i = 0; i < frames; i++) {
    CAGridiron.step(st, 1 / 60, input);
    const live = st.phase === "live" || st.phase === "kick" || st.phase === "replay" || st.phase === "celebrate" || (st.ball && st.ball.air);
    if (!live) break;
    seen++;
    const p = CAGridiron.ipadOf(st);
    const jump = Math.abs(st.camX - prev);
    prev = st.camX;
    if (p.x < 64 || p.x > 960 || p.y < 64 || p.y > 704 || jump > 1.05) {
      bad.push(i + "@" + Math.round(p.x) + "," + Math.round(p.y) + " jump " + jump.toFixed(2) + " " + st.phase);
      if (bad.length > 3) break;
    }
  }
  return { bad, seen };
}
const runWatch = CAGridiron.create({ diff: "easy", seed: 2, noTackle: true, team: "torches" });
CAGridiron.select(runWatch, "pitch");
CAGridiron.hike(runWatch);
const runCam = carrierWatch(runWatch, 150, { held: { right: true }, hit: {} });
check("a run keeps the carrier on the iPad, including the pitch handoff", runCam.bad.length === 0 && runCam.seen > 40, runCam.bad.join(" | ") || "frames " + runCam.seen);

const passWatch = CAGridiron.create({ diff: "easy", seed: 3, noTackle: true });
CAGridiron.select(passWatch, "bomb");
CAGridiron.hike(passWatch);
for (let i = 0; i < 8; i++) CAGridiron.step(passWatch, 1 / 60, { held: {}, hit: {} });
passWatch.buf.action = 0.1;
const passCam = carrierWatch(passWatch, 160, { held: {}, hit: {} });
check("a long pass keeps the ball on the iPad", passCam.bad.length === 0 && passCam.seen > 20, passCam.bad.join(" | ") || "frames " + passCam.seen);

const puntWatch = CAGridiron.create({ diff: "easy", seed: 4, noTackle: true });
puntWatch.offense = "player";
puntWatch.los = 42;
puntWatch.down = 4;
CAGridiron.scriptPunt(puntWatch, { yards: 32, returnYards: 14, y: 0.5 });
const puntCam = carrierWatch(puntWatch, 220, { held: {}, hit: {} });
check("a cpu punt return keeps the ball on the iPad", puntCam.bad.length === 0 && puntCam.seen > 30, puntCam.bad.join(" | ") || "frames " + puntCam.seen + " " + puntWatch.phase);

const pickWatch = CAGridiron.create({ diff: "easy", seed: 5, noTackle: true });
CAGridiron.select(pickWatch, "bomb");
CAGridiron.hike(pickWatch);
pickWatch.forceInt = true;
for (let i = 0; i < 6; i++) CAGridiron.step(pickWatch, 1 / 60, { held: {}, hit: {} });
pickWatch.buf.action = 0.1;
const intCam = carrierWatch(pickWatch, 180, { held: {}, hit: {} });
check("an interception keeps the ball on the iPad", intCam.bad.length === 0 && intCam.seen > 20 && pickWatch.intercepted === true, intCam.bad.join(" | ") || "frames " + intCam.seen + " picked " + pickWatch.intercepted);

function puntCase(spec, qclock) {
  const st = CAGridiron.create({ diff: "easy", seed: spec.seed || 1 });
  st.offense = "cpu";
  st.down = 4;
  st.los = spec.los;
  st.qclock = qclock == null ? 40 : qclock;
  let err = "";
  try { CAGridiron.scriptPunt(st, spec); } catch (e) { err = String(e); }
  for (let i = 0; i < 400 && !err; i++) {
    try { CAGridiron.step(st, 1 / 60, { held: {}, hit: {} }); } catch (e) { err = String(e); break; }
    if (st.phase === "pick" || st.phase === "quarter" || st.phase === "final" || st.phase === "half") return { err, phase: st.phase, los: st.los, offense: st.offense };
  }
  return { err, phase: st.phase, los: st.los, offense: st.offense, stuck: true };
}
const puntMid = puntCase({ los: 40, yards: 28, y: 0, returnYards: 6, seed: 1 });
check("a midfield cpu punt returns and resets the down", !puntMid.err && !puntMid.stuck && puntMid.offense === "player" && puntMid.phase === "pick", JSON.stringify(puntMid));
const puntTb = puntCase({ los: 72, yards: 40, touchback: true, seed: 2 });
check("a punt into the end zone is a touchback at the 20", !puntTb.err && !puntTb.stuck && puntTb.los === 20, JSON.stringify(puntTb));
const puntOob = puntCase({ los: 35, yards: 25, oob: true, y: 14, seed: 3 });
check("a punt out of bounds spots the ball and moves on", !puntOob.err && !puntOob.stuck && puntOob.phase === "pick", JSON.stringify(puntOob));
const puntFair = puntCase({ los: 38, yards: 30, fair: true, seed: 4 });
check("a fair catch ends the punt", !puntFair.err && !puntFair.stuck && puntFair.phase === "pick", JSON.stringify(puntFair));
const puntClock = puntCase({ los: 40, yards: 20, seed: 5 }, 0.05);
check("a punt as the clock hits zero ends the quarter", !puntClock.err && puntClock.phase === "quarter", JSON.stringify(puntClock));

const clubGame = CAGridiron.create({ team: "torches", visitor: "explorers" });
clubGame.playerPts = 7;
clubGame.cpuPts = 3;
const board = CAGridiron.screenNames(clubGame);
check(
  "the chosen club name stays on the board",
  board.hud.indexOf("LIBERTY TORCHES") >= 0 && board.hud.indexOf("GATEWAY ARCH EXPLORERS") >= 0 && board.final.indexOf("LIBERTY TORCHES") >= 0,
  board.hud
);
const again = CAGridiron.create({ team: clubGame.playerClub.id, visitor: clubGame.cpuClub.id });
check("a new game keeps the chosen club", CAGridiron.screenNames(again).hud.indexOf("LIBERTY TORCHES") === 0);

const playerTd = CAGridiron.create({ team: "torches", noTackle: true });
CAGridiron.select(playerTd, "dive");
CAGridiron.hike(playerTd);
const scorer = playerTd.players.find((p) => p.role === "rb");
scorer.x = 100;
playerTd.ball.carrier = scorer;
playerTd.ball.x = 100;
playerTd.ball.air = false;
CAGridiron.step(playerTd, 1 / 60, { held: { right: true }, hit: {} });
check("a player touchdown celebrates with the club name", playerTd.phase === "celebrate" && (playerTd.banner || "").indexOf("LIBERTY TORCHES") >= 0, playerTd.phase + " " + playerTd.banner);
for (let i = 0; i < 20; i++) CAGridiron.step(playerTd, 1 / 60, { held: {}, hit: {} });
CAGridiron.step(playerTd, 1 / 60, { held: {}, hit: { action: true } });
check("the celebration skip opens the replay", playerTd.phase === "replay", playerTd.phase);
CAGridiron.step(playerTd, 1 / 60, { held: {}, hit: { action: true } });
check("the replay skip returns to the kick path", playerTd.phase === "dead" || playerTd.phase === "kick", playerTd.phase);
const cpuTd = CAGridiron.create({ noTackle: true });
cpuTd.offense = "cpu";
CAGridiron.armDefense(cpuTd);
cpuTd.noTackle = true;
const cpuBack = cpuTd.players.find((p) => p.role === "rb");
cpuBack.x = 100;
cpuTd.ball.carrier = cpuBack;
cpuTd.ball.x = 100;
cpuTd.play = { kind: "run", speed: 0, delay: 0 };
CAGridiron.step(cpuTd, 1 / 60, { held: {}, hit: {} });
check("a cpu touchdown does not celebrate", cpuTd.phase !== "celebrate" && cpuTd.phase !== "replay" && cpuTd.cpuPts === 6, cpuTd.phase + " cpu " + cpuTd.cpuPts);

const banned = ["Packers", "Cowboys", "Yankees", "Dodgers", "Patriots", "49ers", "Chiefs", "Steelers", "Lakers", "RBI Baseball"];
const sportsSrc = ["arcade/teamColors.js", "sports-feel.js", "gridiron.js", "homerun.js", "fieldgoal.js"].map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n");
const named = banned.filter((n) => sportsSrc.includes(n));
check("no real pro names in the sports modules", named.length === 0, named.join(","));

const failed = failures.filter((f) => !f.ok);
console.log(`\n${failures.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
