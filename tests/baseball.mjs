/**
 * Three-inning baseball. Steps the real sim. Does not boot the 3D world.
 * Run: node tests/baseball.mjs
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
for (const file of ["arcade/teamColors.js", "sports-feel.js", "homerun.js", "ballgame.js", "ballpark3d.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}
const { CASports, CAHomeRun, CABallgame, CABallpark3D } = context;

check("a game is three innings", CABallgame.INNINGS === 3);
check("eight clubs have baseball ratings", Object.keys(CABallgame.RATINGS).length === 8);
check("explorers make more contact than outlaws", CABallgame.RATINGS.explorers.contact > CABallgame.RATINGS.outlaws.contact);
check("rockets are faster than gladiators", CABallgame.RATINGS.rockets.speed > CABallgame.RATINGS.gladiators.speed);
check("gladiators hit harder than coconuts", CABallgame.RATINGS.gladiators.power > CABallgame.RATINGS.coconuts.power);
check(
  "overall is the rounded share of 25",
  CABallgame.overall("gladiators") === 76 && CABallgame.overall("minutemen") === 72 && CABallgame.overall("rockets") === 68 && CABallgame.overall("torches") === 64 && CABallgame.overall("gulls") === 60 && CABallgame.overall("explorers") === 60 && CABallgame.overall("outlaws") === 56 && CABallgame.overall("coconuts") === 56
);
check(
  "the cpu club is within four overall points",
  Object.keys(CABallgame.RATINGS).every(function (id) {
    var opp = CABallgame.nearestOpp(id);
    return opp !== id && Math.abs(CABallgame.overall(opp) - CABallgame.overall(id)) <= 4;
  })
);
check("minutemen field better than rockets", CABallgame.RATINGS.minutemen.def > CABallgame.RATINGS.rockets.def);
check("derby still exports the pitch book", CAHomeRun.KINDS.length === 4 && CAHomeRun.DURS.fastball > 0);

const save = { score: 77, badges: { volcano: true }, prizes: ["yacht"], fuel: { yacht: 0.8 }, mg: { best: { baseball: 4 }, plays: {} } };
CASports.ensureArcade(save);
check("a new game does not wipe the derby best", save.mg.best.baseball === 4 && save.score === 77 && save.badges.volcano === true && save.prizes[0] === "yacht" && save.fuel.yacht === 0.8);
check("the game ladder is separate from the derby", save.mg.arcade.diff.baseball === "easy" && save.mg.arcade.diff.ballgame === "easy" && save.mg.arcade.ballclub === "gulls");

const seatsA = CABallgame.create({ seed: 9 });
const seatsB = CABallgame.create({ seed: 9 });
const crowdA = [];
const crowdB = [];
for (let i = 0; i < 5; i++) { crowdA.push(seatsA.seatRand()); crowdB.push(seatsB.seatRand()); }
check("seat scatter keeps its own stream", crowdA.join(",") === crowdB.join(","));

const foul = CABallgame.create({ diff: "easy", seed: 1, team: "gulls", visitor: "gladiators" });
foul.phase = "bat";
foul.half = "bot";
foul.strikes = 2;
foul.windT = 0.5;
foul.dur = CAHomeRun.DURS.fastball;
foul.pitchT = foul.dur - 0.24;
foul.aimX = 0;
foul.aimY = 0;
foul.locX = 0;
foul.locY = 0;
foul.buf = { action: 0.1 };
CABallgame.step(foul, 1 / 60, { held: {}, hit: {} });
check("a foul with two strikes stays at two", foul.strikes === 2 && foul.msg === "FOUL", foul.msg + " strikes " + foul.strikes);

const early = CABallgame.create({ diff: "easy", seed: 1, team: "gulls", visitor: "gladiators" });
early.phase = "bat";
early.half = "bot";
early.windT = 0.5;
early.dur = CAHomeRun.DURS.fastball;
early.pitchT = early.dur - 0.08;
early.buf = { action: 0.08 };
CABallgame.step(early, 1 / 60, { held: {}, hit: {} });
check("a swing 80 ms early still swings", early.swung === true, early.msg);

const late = CABallgame.create({ diff: "easy", seed: 1, team: "gulls", visitor: "gladiators" });
late.phase = "bat";
late.half = "bot";
late.windT = 0.2;
late.dur = 0.75;
late.pitchT = 0;
late.buf = { action: 0.1 };
for (let i = 0; i < 8; i++) CABallgame.step(late, 1 / 60, { held: {}, hit: {} });
check("a swing 400 ms early does not swing yet", late.swung !== true && late.buf.action === 0, "swung " + late.swung);

function drive(st) {
  const hit = {};
  const held = {};
  if (st.phase === "teams") hit.action = true;
  else if (st.phase === "pitch") hit.action = st.windT > 0.25;
  else if (st.phase === "bat") {
    if (st.pitchT > st.dur * 0.92) hit.action = true;
  } else if (st.phase === "live") {
    held.up = true;
    if (st.ball && st.ball.t >= (st.ball.ft || 1)) hit.n1 = true;
  } else if (st.phase === "between" || st.phase === "replay" || st.phase === "celebrate") hit.action = true;
  return { hit, held };
}

const game = CABallgame.create({ diff: "easy", seed: 3, team: "rockets", visitor: "gladiators" });
let frames = 0;
while (game.phase !== "final" && frames < 20000) {
  CABallgame.step(game, 1 / 60, drive(game));
  frames++;
}
check("a full game reaches the final card", game.phase === "final" && game.inning === 3, game.phase + " inning " + game.inning + " frames " + frames);
check("the game pays 0", game.paid === 0 && game.home + game.away >= 0, "paid " + game.paid);
check("the cpu showed more than one pitch", Object.keys(game.seenPitch).length >= 2, Object.keys(game.seenPitch).join(","));
const withD = CABallgame.create({ diff: "easy", seed: 5, team: "gulls", visitor: "gladiators" });
const noD = CABallgame.create({ diff: "easy", seed: 5, team: "gulls", visitor: "gladiators" });
CABallgame.step(withD, 1 / 60, { held: {}, hit: { action: true } });
CABallgame.step(noD, 1 / 60, { held: {}, hit: { action: true } });
for (let i = 0; i < 20; i++) {
  CABallgame.step(withD, 1 / 60, { held: { d: true, up: true }, hit: {} });
  CABallgame.step(noD, 1 / 60, { held: { up: true }, hit: {} });
}
check("D does not change a baseball game", withD.pitchT === noD.pitchT && withD.phase === noD.phase, withD.phase + " " + withD.pitchT);

const fly = CABallgame.create({ seed: 2 });
CABallgame.pose({ sim: fly }, "fly");
check("the fly ball marks the nearest fielder", fly.fielders[fly.you] && fly.cam === "follow", "you " + fly.you);
const placed = {};
CABallgame.spriteBoxes(fly).forEach((b) => { placed[b.id] = b; });
check("outfielders play beyond the infield", placed.cf.top + 40 < placed["2b"].top && placed.lf.top < placed["3b"].top && placed.rf.top < placed["1b"].top, "cf " + Math.round(placed.cf.top) + " 2b " + Math.round(placed["2b"].top));
const before = fly.you;
fly.fielders.forEach((f, i) => { if (i !== before) { f.x = fly.land.x; f.y = fly.land.y; } });
fly.fielders[before].x = fly.land.x + 180;
fly.fielders[before].y = fly.land.y + 180;
CABallgame.step(fly, 1 / 60, { held: {}, hit: { b: true } });
check("switch hands you the fielder nearest the ball", fly.you !== before);

const replay = CABallgame.create({ seed: 1 });
CABallgame.pose({ sim: replay }, "replay");
check("the home run replay does not say press B", replay.phase === "replay" && replay.msg === "HOME RUN");

const pitchView = CABallgame.pose({ sim: CABallgame.create({ seed: 4, team: "gulls", visitor: "gladiators" }) }, "pitch");
const frame = CABallpark3D.plateFrame(pitchView);
const chrome = CABallgame.chrome("pitch");
function onScreen(box) {
  return box && box.left > 0 && box.right < frame.w && box.top > 0 && box.bottom < frame.h;
}
function overlaps(a, b) {
  if (!a || !b) return false;
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
function midThird(box) {
  const cy = (box.top + box.bottom) / 2;
  return cy > frame.h / 3 && cy < (frame.h * 2) / 3;
}
check(
  "the pitcher stays about 30% of the frame and clear of the batter",
  frame.pitcher.h >= frame.h * 0.27 && frame.pitcher.h <= frame.h * 0.34 && !overlaps(frame.pitcher, frame.batter) && onScreen(frame.pitcher) && onScreen(frame.batter) && onScreen(frame.catcher) && onScreen(frame.umpire),
  "pitcher " + Math.round(frame.pitcher.h) + " batter " + Math.round(frame.batter.left) + "," + Math.round(frame.batter.top)
);
check(
  "the pitcher and the batter stay off the scoreboard and the pitch cards",
  !overlaps(frame.pitcher, chrome.hud) && !overlaps(frame.batter, chrome.hud) && !overlaps(frame.pitcher, chrome.cards) && !overlaps(frame.batter, chrome.cards) && frame.pitcher.bottom < chrome.cards.top && midThird(frame.batter) && midThird(frame.catcher) && midThird(frame.umpire),
  "pitcher bottom " + Math.round(frame.pitcher.bottom) + " cards " + chrome.cards.top
);
const batFrame = CABallpark3D.plateFrame(CABallgame.pose({ sim: CABallgame.create({ seed: 4 }) }, "bat"));
const replayFrame = CABallpark3D.plateFrame(CABallgame.pose({ sim: CABallgame.create({ seed: 4 }) }, "replay"));
check(
  "the stands hold a few thousand fans",
  CABallpark3D.fans() >= 2000 && CABallpark3D.fans() <= 4500,
  String(CABallpark3D.fans())
);
check(
  "the batter fills about a quarter of the bat and replay views",
  batFrame.batter.h >= batFrame.h * 0.25 && batFrame.batter.h <= batFrame.h * 0.31 && replayFrame.batter.h >= replayFrame.h * 0.25 && replayFrame.batter.h <= replayFrame.h * 0.31,
  "bat " + Math.round(batFrame.batter.h) + " replay " + Math.round(replayFrame.batter.h)
);

function watchBall(kind) {
  const st = CABallgame.create({ seed: 6, team: "torches", visitor: "explorers" });
  st.half = "bot";
  CABallgame.scriptHit(st, kind);
  const bad = [];
  let prev = st.camEye.slice();
  let seen = 0;
  for (let i = 0; i < 140; i++) {
    CABallgame.step(st, 1 / 60, { held: {}, hit: {} });
    const live = st.phase === "live" || st.phase === "celebrate" || st.phase === "replay";
    if (!live) break;
    seen++;
    const p = CABallpark3D.ballPoint(st);
    const jump = Math.max(Math.abs(st.camEye[0] - prev[0]), Math.abs(st.camEye[1] - prev[1]), Math.abs(st.camEye[2] - prev[2]));
    prev = st.camEye.slice();
    if (!p || p.x < 64 || p.x > 960 || p.y < 64 || p.y > 704 || jump > 12) {
      bad.push(i + " " + (p ? Math.round(p.x) + "," + Math.round(p.y) : "off") + " jump " + jump.toFixed(1) + " " + st.phase);
      if (bad.length > 3) break;
    }
  }
  return { bad, seen, phase: st.phase };
}
for (const kind of ["ground", "fly", "hr"]) {
  const watched = watchBall(kind);
  check("the " + kind + " stays on the iPad", watched.bad.length === 0 && watched.seen > 12, watched.bad.join(" | ") || "frames " + watched.seen);
}
const named = CABallgame.create({ team: "torches", visitor: "explorers" });
named.home = 2;
check("the chosen club name is on the baseball board", CABallgame.screenName(named).indexOf("LIBERTY TORCHES") === 0 && CABallgame.screenName(named).indexOf("GATEWAY ARCH EXPLORERS") > 0, CABallgame.screenName(named));
const playerHr = CABallgame.create({ seed: 3, team: "torches", visitor: "gladiators" });
playerHr.half = "bot";
CABallgame.scriptHit(playerHr, "hr");
for (let i = 0; i < 120 && playerHr.phase === "live"; i++) CABallgame.step(playerHr, 1 / 60, { held: {}, hit: {} });
check("a player home run celebrates with the club name", playerHr.phase === "celebrate" && (playerHr.banner || "").indexOf("LIBERTY TORCHES") >= 0, playerHr.phase + " " + playerHr.banner);
CABallgame.step(playerHr, 1 / 60, { held: {}, hit: { action: true } });
check("the home run celebration skip opens the replay", playerHr.phase === "replay", playerHr.phase);
const cpuHr = CABallgame.create({ seed: 4, team: "gulls", visitor: "gladiators" });
cpuHr.half = "top";
CABallgame.scriptHit(cpuHr, "hr");
for (let i = 0; i < 120 && cpuHr.phase === "live"; i++) CABallgame.step(cpuHr, 1 / 60, { held: {}, hit: {} });
check("a cpu home run does not celebrate", cpuHr.phase !== "celebrate" && cpuHr.phase !== "replay", cpuHr.phase);

const failed = failures.filter((f) => !f.ok);
console.log(`\n${failures.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
