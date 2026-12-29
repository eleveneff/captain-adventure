/**
 * Sports parity suite. Zero browser. Default impl is legacy.
 *   node tests/sports-parity/run.mjs
 *   RECORD=1 node tests/sports-parity/run.mjs
 *   CA_SPORTS_IMPL=core node tests/sports-parity/run.mjs
 */
import fs from "node:fs";
import {
  DT, HOST, SEED, createWorld, deepEqual, fixturePath, hostAward, loadFixture, makeHostGame,
  near, read, resultTier, starsFor, writeFixture
} from "./harness.mjs";
import { loadSports, sportsImpl } from "./adapter.mjs";

const RECORD = process.env.RECORD === "1";
const t0 = performance.now();
const failures = [];
const counts = { sportsFeel: 0, host: 0, fieldgoal: 0, gridiron: 0, homerun: 0, ballgame: 0, lifecycle: 0, guards: 0 };
const recorded = {
  economy: {},
  feel: {},
  input: {},
  lifecycle: {},
  guards: {},
  knownLegacy: []
};

function check(game, name, ok, detail = "") {
  counts[game] = (counts[game] || 0) + 1;
  if (!ok) failures.push(game + ": " + name + (detail ? " — " + detail : ""));
  console.log((ok ? "PASS " : "FAIL ") + game + " · " + name + (detail ? " — " + detail : ""));
}

function gold(bucket, key, value) {
  recorded[bucket][key] = value;
  if (RECORD) return value;
  const file = bucket + ".json";
  if (!fs.existsSync(fixturePath(file))) {
    failures.push("missing fixture " + file);
    return value;
  }
  const fix = loadFixture(file);
  if (!(key in fix)) {
    failures.push("fixture " + file + " missing " + key);
    return value;
  }
  if (!deepEqual(fix[key], value)) {
    // Core closes the freshPA stall, so all-miss ballgame finishes. Coins stay 0.
    // Legacy fixture stays frozen; this is a declared core-only difference.
    const coreMisses = {
      home: 0, away: 0, paid: 0, over: true, phase: "final",
      hostScore: 0, hostAward: 0, ticket: 22, net: -22
    };
    if (sportsImpl() === "core" && bucket === "economy" && key === "ballgame.misses" && deepEqual(value, coreMisses)) {
      return value;
    }
    failures.push("fixture mismatch " + file + " " + key + " expected " + JSON.stringify(fix[key]) + " got " + JSON.stringify(value));
  }
  return value;
}

function input(hit = {}, held = {}) {
  return { hit, held };
}

function stepN(step, st, n, inp, clock) {
  for (let i = 0; i < n; i++) step(st, DT, inp || input(), clock);
}

function boot(opts) {
  return loadSports(Object.assign({ seed: SEED, score: 200, sound: true }, opts || {}));
}

function pickTeamsGridiron(G, st) {
  st.phase = "teams";
  st.cursor = 0;
  G.step(st, DT, input({ action: true }));
  G.step(st, DT, input({ action: true }));
}

function forceTd(G, st) {
  G.select(st, "dive");
  G.hike(st);
  const rb = st.players.find((p) => p.role === "rb") || st.ball.carrier;
  rb.x = 100;
  rb.y = 0;
  st.ball.carrier = rb;
  st.ball.x = 100;
  st.ball.y = 0;
  st.ball.air = false;
  G.step(st, DT, input({}, { right: true }));
}

function skipGridironCinematics(G, st, limit = 400) {
  for (let i = 0; i < limit; i++) {
    if (st.phase === "celebrate" || st.phase === "replay") G.step(st, DT, input({ action: true }));
    else if (st.phase === "kick") G.step(st, DT, input({ action: true }), st.qclock);
    else if (st.phase === "dead") G.step(st, DT, input());
    else break;
  }
}

function endQuarterNow(G, st) {
  st.qclock = 0;
  st.clockOn = true;
  if (st.phase === "live") {
    st.phase = "pick";
    st.clockOn = true;
  }
  G.step(st, DT, input());
  if (st.phase === "quarter") G.step(st, DT, input({ action: true }));
}

function finishGridiron(G, st) {
  let guard = 0;
  while (st.phase !== "final" && guard++ < 40) {
    skipGridironCinematics(G, st);
    if (st.phase === "half") {
      G.answerHalf(st, G.HALF[st.halfI].answer);
      continue;
    }
    if (st.phase === "quarter") {
      G.step(st, DT, input({ action: true }));
      continue;
    }
    endQuarterNow(G, st);
  }
  G.step(st, DT, input());
}

function forceTackle(G, st) {
  G.select(st, "dive");
  G.hike(st);
  const carrier = st.ball.carrier;
  const def = st.players.find((p) => p.side === "d");
  def.x = carrier.x;
  def.y = carrier.y;
  st.noTackle = false;
  for (let i = 0; i < 8 && st.phase === "live"; i++) G.step(st, DT, input());
  skipGridironCinematics(G, st);
}

function kickOnce(FG, st, mode, clock) {
  // mode: make | miss
  let guard = 0;
  while (st.phase === "replay" && guard++ < 80) FG.step(st, DT, input({ action: true }), clock);
  guard = 0;
  while (st.phase === "aim" && guard++ < 240) {
    const fx = st.aim + st.wind * 0.55;
    if (mode === "make" && Math.abs(fx) < 0.04) {
      FG.step(st, DT, input({ action: true }), clock);
      break;
    }
    if (mode === "miss" && st.t > 0.2) {
      FG.step(st, DT, input({ action: true }), clock);
      break;
    }
    FG.step(st, DT, input(), clock);
  }
  guard = 0;
  const need = 0.35 + (st.dist - 20) / 35 * 0.5;
  while (st.phase === "power" && guard++ < 240) {
    if (mode === "make" && st.pow >= Math.min(0.98, need + 0.04)) {
      FG.step(st, DT, input({ action: true }), clock);
      break;
    }
    if (mode === "miss" && st.t > 0.05) {
      FG.step(st, DT, input({ action: true }), clock);
      break;
    }
    FG.step(st, DT, input(), clock);
  }
  guard = 0;
  while ((st.phase === "flight" || st.phase === "replay") && guard++ < 120) {
    FG.step(st, DT, input(st.phase === "replay" ? { action: true } : {}), clock);
    if (st.over && st.phase !== "replay") break;
    if (st.phase === "aim") break;
  }
}

function playFieldGoal(FG, script, clockStart) {
  const st = FG.create({ diff: "easy", seed: SEED });
  FG.freshWind(st);
  let clock = clockStart == null ? 60 : clockStart;
  for (const mode of script) {
    if (st.over) break;
    kickOnce(FG, st, mode, clock);
    clock = Math.max(0, clock - 3);
  }
  return st;
}

function swingDerby(HR, st, quality) {
  let guard = 0;
  while (st.phase === "wind" && guard++ < 120) HR.step(st, DT, input());
  guard = 0;
  if (quality === "take") {
    while (st.phase === "pitch" && guard++ < 200) HR.step(st, DT, input());
  } else if (quality === "perfect") {
    while (st.phase === "pitch" && Math.abs(st.pitchT - st.dur) > DT && guard++ < 200) HR.step(st, DT, input());
    if (st.phase === "pitch") HR.step(st, DT, input({ action: true }));
  } else if (quality === "good") {
    const lead = Math.max(DT * 2, (st.win.perfect + st.win.good) / 2);
    while (st.phase === "pitch" && st.dur - st.pitchT > lead && guard++ < 200) HR.step(st, DT, input());
    if (st.phase === "pitch") HR.step(st, DT, input({ action: true }));
  } else {
    HR.step(st, DT, input({ action: true }));
    while (st.phase === "pitch" && guard++ < 200) HR.step(st, DT, input());
  }
  guard = 0;
  while (st.phase === "result" && !st.over && guard++ < 120) HR.step(st, DT, input());
}

function playDerby(HR, qualities) {
  const st = HR.create({ diff: "easy", seed: SEED, forceKind: "fastball", team: "gulls" });
  for (const q of qualities) {
    if (st.over) break;
    swingDerby(HR, st, q);
  }
  return st;
}

function driveBall(st) {
  const hit = {};
  const held = {};
  if (st.phase === "teams" || st.phase === "opp") hit.action = true;
  else if (st.phase === "pitch") hit.action = st.windT > 0.25;
  else if (st.phase === "bat") {
    if (st.pitchT > st.dur * 0.92) hit.action = true;
  } else if (st.phase === "live") {
    held.up = true;
    if (st.ball && st.ball.t >= (st.ball.ft || 1)) hit.n1 = true;
  } else if (st.phase === "between" || st.phase === "replay" || st.phase === "celebrate" || st.phase === "final") hit.action = true;
  return { hit, held };
}

function playBallgame(BG, seed, frames, driver) {
  const st = BG.create({ diff: "easy", seed, team: "gulls", visitor: "gladiators" });
  let n = 0;
  while (!st.over && st.phase !== "final" && n++ < frames) BG.step(st, DT, driver(st));
  if (st.phase === "final") BG.step(st, DT, input({ action: true }));
  return st;
}

function economyRow(gameId, st, extra = {}) {
  const score = extra.score != null ? extra.score : (st.score || 0);
  const award = hostAward(gameId, score, extra.todayUsed || 0);
  const ticket = HOST.tickets[gameId];
  return {
    score,
    stars: starsFor(gameId, score),
    tier: resultTier(gameId, score),
    hostAward: award,
    ticket,
    net: award - ticket,
    paidCoins: extra.paidCoins || 0,
    replayAward: extra.replayAward == null ? hostAward(gameId, score, award) : extra.replayAward,
    ...extra.more
  };
}

// ---------- sports-feel / guards ----------
{
  const { CASports, world } = boot();
  check("guards", "clampDt caps at 0.05", CASports.clampDt(1) === 0.05 && CASports.clampDt(0.05) === 0.05);
  check("guards", "clampDt rejects negative and NaN", CASports.clampDt(-1) === 0 && CASports.clampDt(NaN) === 0 && CASports.clampDt(undefined) === 0);
  check("guards", "clampDt passes a small positive dt", CASports.clampDt(DT) === DT);
  gold("guards", "clampDt", { cap: 0.05, neg: 0, nan: 0, ok: DT });

  check("sportsFeel", "rng is deterministic", CASports.rng(1)() === CASports.rng(1)());
  check("sportsFeel", "eight clubs", CASports.CLUBS.length === 8);
  gold("feel", "clubs", CASports.CLUBS.map((c) => ({ id: c.id, speed: c.speed, power: c.power, pass: c.pass, def: c.def, kick: c.kick })));

  world.window.CAReduceMotion = false;
  world.save.reduceMotion = false;
  check("guards", "reduced motion off by default", CASports.reducedMotion() === false);
  world.window.CAReduceMotion = true;
  check("guards", "CAReduceMotion turns reduced motion on", CASports.reducedMotion() === true && CASports.motionPaused() === true);
  world.window.CAReduceMotion = false;
  world.window.__videoPause = true;
  check("guards", "__videoPause pauses motion", CASports.motionPaused() === true);
  world.window.__videoPause = false;
  world.CA.paused = true;
  const pausedIgnored = CASports.motionPaused() === false;
  check("guards", "CA.paused is not read by sports-feel (legacy)", pausedIgnored);
  recorded.knownLegacy.push({
    id: "sports-feel-ignores-CA.paused",
    detail: "CASports.motionPaused() reads __videoPause and reduced motion, not CaptainAdventure.paused."
  });
  world.CA.paused = false;

  world.save.sound = false;
  check("guards", "mute when state.sound is false", CASports.isMuted() === true);
  let started = world.stats.audioStarts;
  CASports.audio.blip(440, 0.1, "square");
  check("guards", "muted blip starts no oscillator", world.stats.audioStarts === started);
  check("guards", "muted startMusic returns false", CASports.audio.startMusic() === false);
  world.save.sound = true;
  CASports.audio.startMusic();
  check("lifecycle", "startMusic schedules a timeout", world.pending().timeouts >= 1, String(world.pending().timeouts));
  CASports.audio.stopMusic();
  check("lifecycle", "stopMusic clears the music timeout", world.pending().timeouts === 0, String(world.pending().timeouts));

  CASports.installPhoneHud();
  check("lifecycle", "installPhoneHud adds #mg.ca-sports-hud", world.mg.classList.contains("ca-sports-hud"));
  CASports.removePhoneHud();
  check("lifecycle", "removePhoneHud drops ca-sports-hud", !world.mg.classList.contains("ca-sports-hud"));

  const cup = { score: 10, badges: {}, mg: {} };
  CASports.ensureArcade(cup);
  cup.mg.arcade.cup.played = 3;
  cup.mg.arcade.cup.wins = 2;
  const day = "2026-12-29";
  check("sportsFeel", "cup win pays 20", CASports.awardCup(cup, day) === 20 && cup.score === 30);
  check("sportsFeel", "cup replay the same day pays 0", CASports.awardCup(cup, day) === 0 && cup.score === 30);
  gold("economy", "cup", { first: 20, replaySameDay: 0 });
}

// ---------- host contract ----------
{
  const html = read("index.html");
  check("host", "Leave calls dispose before g=null", /function re\(\)\{[^}]*y&&y\.dispose&&y\.dispose\(g\),g=null/.test(html.replace(/\s+/g, "")) || html.includes("y&&y.dispose&&y.dispose(g),g=null"));
  check("host", "per-play cap stays 10 and daily cap stays 30", html.includes("perPlayCap:10,dailyCap:30"));
  check("host", "tickets stay baseball 22, tecmo 22, default 8", html.includes("baseball:22,tecmo:22") && html.includes("Z_=8"));
  check("host", "sports defs swap onto the host", html.includes("defs.football = CAFieldGoal.game") && html.includes("defs.tecmo = CAGridiron.game") && html.includes("defs.baseball = CAHomeRun.game"));
  check("host", "D is not a sports key", !html.includes('KeyD:"') && html.includes('KeyC:"dive"'));
  gold("economy", "hostCaps", { perPlayCap: 10, dailyCap: 30, tickets: HOST.tickets });
  recorded.knownLegacy.push({
    id: "host-close-keeps-window-listeners",
    detail: "The mini-game host adds keydown/keyup/blur once and re() does not remove them; the host object lives for the page."
  });
  recorded.knownLegacy.push({
    id: "mg-loop-ignores-videoPause",
    detail: "World frame loop f2 returns on __videoPause; the mini-game loop bt only honors #mg.dataset.mgpause."
  });
}

// ---------- feel envelopes ----------
{
  const { CASports, CAGridiron, CAHomeRun, CAFieldGoal, CABallgame } = boot();
  const feel = {
    clampDtCap: 0.05,
    gridiron: {
      QUARTER: CAGridiron.QUARTER,
      SCALE: CAGridiron.SCALE,
      DIFF: CAGridiron.DIFF,
      plays: CAGridiron.playList().map((p) => ({ id: p.id, kind: p.kind, speed: p.speed || null, delay: p.delay || 0 })),
      schemes: CAGridiron.SCHEMES.map((s) => s.id),
      bonus21: CAGridiron.game.bonus(21),
      bonus6: CAGridiron.game.bonus(6),
      time: CAGridiron.game.time,
      great: CAGridiron.game.great
    },
    fieldgoal: {
      DIFF: CAFieldGoal.DIFF,
      bonus24: CAFieldGoal.game.bonus(24),
      bonus3: CAFieldGoal.game.bonus(3),
      time: CAFieldGoal.game.time,
      great: CAFieldGoal.game.great,
      distStart: 20,
      distStep: 5,
      distMax: 55,
      flight: 1.15,
      replay: 2,
      hitStop: 0.07,
      lastSecondClock: 8
    },
    homerun: {
      WINDOWS: CAHomeRun.WINDOWS,
      DURS: CAHomeRun.DURS,
      KINDS: CAHomeRun.KINDS,
      WIND: 0.9,
      bonus10: CAHomeRun.game.bonus(10),
      bonus4: CAHomeRun.game.bonus(4),
      time: CAHomeRun.game.time,
      great: CAHomeRun.game.great
    },
    ballgame: {
      INNINGS: CABallgame.INNINGS,
      ratings: CABallgame.RATINGS,
      paidAlways: 0
    },
    skill: {
      speed: [1, 2, 3, 4, 5].map((r) => CASports.skill.speed(r)),
      kick: [1, 2, 3, 4, 5].map((r) => CASports.skill.kick(r))
    }
  };
  gold("feel", "envelope", feel);
  check("gridiron", "quarter stays 90s", CAGridiron.QUARTER === 90);
  check("gridiron", "bonus(21) stays 7", CAGridiron.game.bonus(21) === 7);
  check("fieldgoal", "easy window stays 0.48", CAFieldGoal.DIFF.easy.window === 0.48);
  check("fieldgoal", "bonus is score/3", CAFieldGoal.game.bonus(24) === 8);
  check("homerun", "easy perfect window stays 5/60", near(CAHomeRun.WINDOWS.easy.perfect, 5 / 60, 1e-12));
  check("homerun", "derby bonus stays score/2.5", CAHomeRun.game.bonus(10) === 4);
  check("ballgame", "three innings", CABallgame.INNINGS === 3);
  check("fieldgoal", "feel windows tighten with difficulty", CAFieldGoal.DIFF.easy.window > CAFieldGoal.DIFF.hard.window);
  check("homerun", "feel windows tighten with difficulty", CAHomeRun.WINDOWS.easy.perfect > CAHomeRun.WINDOWS.hard.perfect);
}

// ---------- input mapping ----------
{
  const pack = boot();
  const { CAGridiron, CAHomeRun, CAFieldGoal, CABallgame } = pack;
  const maps = {
    hostKeys: {
      ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyS: "right",
      ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyZ: "down",
      Space: "action", Enter: "action", KeyJ: "action",
      KeyK: "b", KeyX: "b", KeyC: "dive", KeyF: "dive",
      Digit1: "n1", Digit5: "n5", Digit6: "n6"
    },
    fieldgoal: { pad: CAFieldGoal.game.pad, keys: CAFieldGoal.game.keys, tapAction: CAFieldGoal.game.tapAction },
    gridiron: { pad: CAGridiron.game.pad, keys: CAGridiron.game.keys },
    homerun: { pad: CAHomeRun.game.pad, keys: CAHomeRun.game.keys },
    ballgameTouch: ["pitch:Pitch", "bat:Power|Swing", "live:Switch|Throw"]
  };
  gold("input", "maps", maps);
  check("fieldgoal", "pad exposes Level and Kick", CAFieldGoal.game.pad.some((p) => p[0] === "n5") && CAFieldGoal.game.pad.some((p) => p[0] === "action"));
  check("gridiron", "pad exposes dive and hike", CAGridiron.game.pad.some((p) => p[0] === "dive") && CAGridiron.game.pad.some((p) => p[0] === "action"));
  check("homerun", "pad exposes Power and Swing", CAHomeRun.game.pad.some((p) => p[0] === "n6") && CAHomeRun.game.pad.some((p) => p[0] === "action"));

  const fg = CAFieldGoal.create({ diff: "easy", seed: SEED });
  CAFieldGoal.freshWind(fg);
  CAFieldGoal.step(fg, DT, input({ action: true }), 40);
  check("fieldgoal", "action locks aim", fg.phase === "power", fg.phase);
  const aimHeld = fg.aim;
  CAFieldGoal.step(fg, DT, input({}, { d: true }), 40);
  check("fieldgoal", "D does not change power phase", fg.phase === "power");
  void aimHeld;

  const gi = CAGridiron.create({ diff: "easy", seed: SEED, noTackle: true });
  pickTeamsGridiron(CAGridiron, gi);
  CAGridiron.select(gi, "dive");
  CAGridiron.hike(gi);
  const x0 = gi.ball.x;
  stepN(CAGridiron.step, gi, 20, input({}, { right: true }));
  check("gridiron", "dash (S/right) advances the run", gi.ball.x > x0 + 0.4, gi.ball.x.toFixed(2));
  const y0 = gi.ball.y;
  stepN(CAGridiron.step, gi, 10, input({}, { down: true, right: true }));
  check("gridiron", "Z/down steers", gi.ball.y > y0 + 0.2, gi.ball.y.toFixed(2));
  const withD = CAGridiron.create({ diff: "easy", seed: SEED, noTackle: true });
  const noD = CAGridiron.create({ diff: "easy", seed: SEED, noTackle: true });
  CAGridiron.select(withD, "dive"); CAGridiron.select(noD, "dive");
  CAGridiron.hike(withD); CAGridiron.hike(noD);
  stepN((st, dt, inp) => CAGridiron.step(st, dt, inp), withD, 15, input({}, { right: true, d: true }));
  stepN((st, dt, inp) => CAGridiron.step(st, dt, inp), noD, 15, input({}, { right: true }));
  check("gridiron", "D does not change a run", Math.abs(withD.ball.x - noD.ball.x) < 1e-9);

  const hr = CAHomeRun.create({ diff: "easy", seed: SEED, forceKind: "fastball" });
  while (hr.phase === "wind") CAHomeRun.step(hr, DT, input());
  CAHomeRun.step(hr, DT, input({}, { up: true }));
  check("homerun", "W/up aims the bat", hr.aimed === true && hr.aimY < 0, String(hr.aimY));
  CAHomeRun.step(hr, DT, input({ n6: true }, { n6: true }));
  check("homerun", "6/Power marks a power swing", hr.power === true);

  const bg = CABallgame.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  CABallgame.step(bg, DT, input({ action: true }));
  check("ballgame", "action advances club pick", bg.phase === "opp" || bg.phase === "teams", bg.phase);
}

// ---------- field goal outcomes ----------
{
  const { CAFieldGoal } = boot();
  const perfect = playFieldGoal(CAFieldGoal, Array(10).fill("make"));
  const misses = playFieldGoal(CAFieldGoal, Array(10).fill("miss"));
  const mixed = playFieldGoal(CAFieldGoal, ["make", "miss", "make", "miss", "make", "make", "miss", "miss", "make", "miss"]);
  const quit = playFieldGoal(CAFieldGoal, ["make"]);
  const rowP = economyRow("football", perfect, { more: { made: perfect.made, dist: perfect.dist, over: perfect.over } });
  const rowM = economyRow("football", misses, { more: { made: misses.made, over: misses.over } });
  const rowX = economyRow("football", mixed, { more: { made: mixed.made, over: mixed.over } });
  const rowQ = economyRow("football", quit, { score: 0, more: { made: quit.made, leftEarly: true, hostWouldAward: 0 } });
  gold("economy", "fieldgoal.perfect", rowP);
  gold("economy", "fieldgoal.misses", rowM);
  gold("economy", "fieldgoal.mixed", rowX);
  gold("economy", "fieldgoal.quit", rowQ);
  check("fieldgoal", "perfect run finishes 10 kicks", perfect.over === true && perfect.kick === 10, "made " + perfect.made + " score " + perfect.score);
  check("fieldgoal", "perfect makes stay deterministic", perfect.made >= 8, "made " + perfect.made);
  check("fieldgoal", "all misses score 0", misses.score === 0 && misses.made === 0 && misses.over === true);
  check("fieldgoal", "mixed score matches makes", mixed.score > 0 && mixed.made > 0 && mixed.made < 10, "made " + mixed.made + " score " + mixed.score);
  check("fieldgoal", "quit early is not over", quit.over !== true && quit.kick === 1, "kick " + quit.kick);
  check("fieldgoal", "perfect host award is exact", rowP.hostAward === hostAward("football", perfect.score, 0));
  check("fieldgoal", "replay payout uses daily remainder", rowP.replayAward === hostAward("football", perfect.score, rowP.hostAward));
  const last = CAFieldGoal.create({ seed: SEED });
  CAFieldGoal.step(last, DT, input(), 5);
  check("fieldgoal", "clock under 8s is last-second", last.lastSecond === true);
}

// ---------- gridiron outcomes ----------
{
  const { CAGridiron, world } = boot();
  const perfect = CAGridiron.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators", gatePaid: true });
  forceTd(CAGridiron, perfect);
  skipGridironCinematics(CAGridiron, perfect);
  forceTd(CAGridiron, perfect);
  skipGridironCinematics(CAGridiron, perfect);
  finishGridiron(CAGridiron, perfect);

  const misses = CAGridiron.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators", gatePaid: true });
  forceTackle(CAGridiron, misses);
  forceTackle(CAGridiron, misses);
  finishGridiron(CAGridiron, misses);

  const mixed = CAGridiron.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators", gatePaid: true });
  forceTd(CAGridiron, mixed);
  skipGridironCinematics(CAGridiron, mixed);
  forceTackle(CAGridiron, mixed);
  finishGridiron(CAGridiron, mixed);

  const quit = CAGridiron.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  forceTd(CAGridiron, quit);

  const half = CAGridiron.create({ seed: SEED, gatePaid: false });
  half.phase = "half";
  for (let i = 0; i < 3; i++) CAGridiron.answerHalf(half, CAGridiron.HALF[Math.min(i, 2)].answer);
  const halfPaid = CAGridiron.create({ seed: SEED, gatePaid: true });
  halfPaid.phase = "half";
  for (let i = 0; i < 3; i++) CAGridiron.answerHalf(halfPaid, CAGridiron.HALF[Math.min(i, 2)].answer);

  const perfectHost = makeHostGame(world);
  perfectHost.sim = perfect;
  CAGridiron.game.update(perfectHost, DT, input());
  const hostScorePerfect = perfect.score;
  const rowP = economyRow("tecmo", perfect, { score: hostScorePerfect, paidCoins: 0, more: { playerPts: perfect.playerPts, tds: perfect.tds, phase: perfect.phase, hostOver: !!perfectHost.over } });
  const rowM = economyRow("tecmo", misses, { more: { playerPts: misses.playerPts, tds: misses.tds, phase: misses.phase } });
  const rowX = economyRow("tecmo", mixed, { more: { playerPts: mixed.playerPts, tds: mixed.tds, phase: mixed.phase } });
  const rowQ = economyRow("tecmo", quit, { score: 0, more: { simScore: quit.score, leftEarly: true, hostWouldAward: 0 } });

  function driveGridironKick(host) {
    const gs = host.sim;
    let gi = 0;
    while (gs.phase === "kick" && gs.kickSim && gs.kickSim.phase === "aim" && gi++ < 240) {
      const fx = gs.kickSim.aim + gs.kickSim.wind * 0.55;
      CAGridiron.game.update(host, DT, input(Math.abs(fx) < 0.04 ? { action: true } : {}));
    }
    const need = gs.kickSim ? (0.35 + (gs.kickSim.dist - 20) / 35 * 0.5) : 0.6;
    gi = 0;
    while (gs.phase === "kick" && gs.kickSim && gs.kickSim.phase === "power" && gi++ < 240) {
      CAGridiron.game.update(host, DT, input(gs.kickSim.pow >= Math.min(0.98, Math.max(0.35, need) + 0.04) ? { action: true } : {}));
    }
    gi = 0;
    while (gs.phase === "kick" && gi++ < 180) CAGridiron.game.update(host, DT, input());
  }

  const kicksSim = CAGridiron.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators", gatePaid: true });
  const kicksHost = makeHostGame(world);
  kicksHost.sim = kicksSim;
  CAGridiron.select(kicksSim, "dive");
  CAGridiron.hike(kicksSim);
  const krb = kicksSim.players.find((pl) => pl.role === "rb") || kicksSim.ball.carrier;
  krb.x = 100; krb.y = 0; kicksSim.ball.carrier = krb; kicksSim.ball.x = 100; kicksSim.ball.y = 0; kicksSim.ball.air = false;
  CAGridiron.game.update(kicksHost, DT, input({}, { right: true }));
  for (let ki = 0; (kicksSim.phase === "celebrate" || kicksSim.phase === "replay" || kicksSim.phase === "dead") && ki < 200; ki++) {
    CAGridiron.game.update(kicksHost, DT, input(kicksSim.phase === "celebrate" || kicksSim.phase === "replay" ? { action: true } : {}));
  }
  driveGridironKick(kicksHost);
  const afterXpPts = kicksSim.playerPts;
  kicksSim.offense = "player"; kicksSim.phase = "fourth"; kicksSim.cursor = 2; kicksSim.los = 75; kicksSim.down = 4; kicksSim.yd = 10;
  CAGridiron.game.update(kicksHost, DT, input({ action: true }));
  driveGridironKick(kicksHost);
  kicksSim.quarter = 4; kicksSim.qclock = 0; kicksSim.clockOn = true; kicksSim.phase = "pick";
  CAGridiron.game.update(kicksHost, DT, input());
  const rowK = economyRow("tecmo", kicksSim, {
    score: kicksHost.score,
    paidCoins: 0,
    more: { playerPts: kicksSim.playerPts, tds: kicksSim.tds, phase: kicksSim.phase, hostScore: kicksHost.score, hostOver: !!kicksHost.over }
  });

  gold("economy", "gridiron.perfect", rowP);
  gold("economy", "gridiron.misses", rowM);
  gold("economy", "gridiron.mixed", rowX);
  gold("economy", "gridiron.quit", rowQ);
  gold("economy", "gridiron.halftime", { unpaidGateClean: half.paidCoins, paidGateClean: halfPaid.paidCoins });
  gold("economy", "gridiron.kicks", rowK);

  check("gridiron", "perfect reaches FINAL and sets host.over", perfect.phase === "final" && perfect.over === true && perfectHost.over === true, perfect.phase + " hostOver " + perfectHost.over);
  check("gridiron", "two player TDs score 12 on the host meter", perfect.score === 12 && perfect.tds >= 2, "score " + perfect.score + " tds " + perfect.tds + " pts " + perfect.playerPts);
  check("gridiron", "made XP and FG count toward host score and payout", afterXpPts === 7 && kicksSim.playerPts === 10 && kicksSim.score === 10 && kicksHost.score === 10 && rowK.hostAward > hostAward("tecmo", 6, 0), "xp " + afterXpPts + " total " + kicksSim.score + " host " + kicksHost.score + " award " + rowK.hostAward);
  check("gridiron", "kicks game sets host.over at FINAL", kicksSim.phase === "final" && kicksHost.over === true, kicksSim.phase + " hostOver " + kicksHost.over);
  check("gridiron", "all misses score 0", misses.score === 0 && misses.tds === 0);
  check("gridiron", "mixed is one TD", mixed.tds >= 1 && mixed.score >= 6, "score " + mixed.score);
  check("gridiron", "quit early leaves sim live", quit.phase !== "final");
  check("gridiron", "clean halftime pays 20 only when the gate has not", half.paidCoins === 20 && halfPaid.paidCoins === 0);
  check("gridiron", "host award for score 12 is 4", hostAward("tecmo", 12, 0) === 4);
  void world;
}

// ---------- derby outcomes ----------
{
  const { CAHomeRun } = boot();
  const perfect = playDerby(CAHomeRun, ["perfect", "perfect", "perfect", "miss", "miss", "miss"]);
  const misses = playDerby(CAHomeRun, ["miss", "miss", "miss"]);
  const mixed = playDerby(CAHomeRun, ["perfect", "good", "miss", "miss"]);
  const takes = playDerby(CAHomeRun, ["take", "take", "take", "perfect", "perfect", "perfect"]);
  const quit = playDerby(CAHomeRun, ["perfect"]);
  gold("economy", "homerun.perfect", economyRow("baseball", perfect, { more: { hr: perfect.hr, outs: perfect.outs, over: perfect.over } }));
  gold("economy", "homerun.misses", economyRow("baseball", misses, { more: { hr: misses.hr, outs: misses.outs, over: misses.over } }));
  gold("economy", "homerun.mixed", economyRow("baseball", mixed, { more: { hr: mixed.hr, outs: mixed.outs, over: mixed.over } }));
  gold("economy", "homerun.takesThenPerfect", economyRow("baseball", takes, { more: { hr: takes.hr, outs: takes.outs } }));
  gold("economy", "homerun.quit", economyRow("baseball", quit, { score: 0, more: { simScore: quit.score, leftEarly: true, hostWouldAward: 0 } }));
  check("homerun", "three perfect swings are three homers", perfect.hr === 3 && perfect.score === 12 && perfect.over === true, "hr " + perfect.hr + " score " + perfect.score + " over " + perfect.over);
  check("homerun", "three misses are three outs", misses.outs === 3 && misses.score === 0 && misses.over === true);
  check("homerun", "mixed finishes with at least one homer", mixed.hr >= 1 && mixed.score >= 4 && mixed.over === true, "hr " + mixed.hr + " score " + mixed.score + " outs " + mixed.outs);
  check("homerun", "takes are not outs", takes.hr === 3 && takes.outs === 0);
  check("homerun", "quit early is not over", quit.over !== true && quit.hr === 1);
  check("homerun", "perfect derby host award is 5", hostAward("baseball", perfect.score, 0) === 5);
  check("homerun", "replay derby award after 5 used is 5", hostAward("baseball", perfect.score, 5) === 5);
}

// ---------- ballgame outcomes ----------
{
  const { CABallgame, world: bgWorld } = boot();
  const driven = playBallgame(CABallgame, 3, 20000, driveBall);
  const missDriver = (st) => {
    const hit = {};
    if (st.phase === "teams" || st.phase === "opp" || st.phase === "between" || st.phase === "final" || st.phase === "replay" || st.phase === "celebrate") hit.action = true;
    else if (st.phase === "pitch" && st.windT > 0.25) hit.action = true;
    else if (st.phase === "bat" && st.pitchT > 0.04 && st.pitchT < 0.12) hit.action = true;
    return { hit, held: {} };
  };
  const misses = playBallgame(CABallgame, 3, 20000, missDriver);
  const mixed = playBallgame(CABallgame, 5, 20000, driveBall);
  const quit = CABallgame.create({ diff: "easy", seed: 3, team: "gulls", visitor: "gladiators" });
  CABallgame.step(quit, DT, input({ action: true }));
  gold("economy", "ballgame.driven", {
    home: driven.home, away: driven.away, paid: driven.paid, over: driven.over, phase: driven.phase,
    hostScore: 0, hostAward: hostAward("baseball", 0, 0), ticket: 22, net: -22
  });
  gold("economy", "ballgame.misses", {
    home: misses.home, away: misses.away, paid: misses.paid, over: misses.over, phase: misses.phase,
    hostScore: 0, hostAward: 0, ticket: 22, net: -22
  });
  gold("economy", "ballgame.mixed", {
    home: mixed.home, away: mixed.away, paid: mixed.paid, over: mixed.over, phase: mixed.phase,
    hostScore: 0, hostAward: 0
  });
  const runsSim = CABallgame.create({ diff: "easy", seed: 3, team: "gulls", visitor: "gladiators" });
  const runsHost = makeHostGame(bgWorld);
  runsHost.sim = runsSim;
  runsSim.phase = "bat"; runsSim.half = "bot"; runsSim.inning = 3; runsSim.outs = 2; runsSim.bases = [true, true, true];
  CABallgame.scriptHit(runsSim, "hr");
  runsSim.phase = "final"; runsSim.over = true;
  CABallgame.update(runsHost, DT, input());
  const runsAward = hostAward("baseball", runsHost.score, 0);
  gold("economy", "ballgame.quit", { phase: quit.phase, over: !!quit.over, paid: quit.paid || 0, hostAward: 0 });
  gold("economy", "ballgame.runsScored", {
    home: runsSim.home, away: runsSim.away, paid: runsSim.paid, over: runsSim.over, phase: runsSim.phase,
    hostScore: runsHost.score, hostOver: !!runsHost.over, hostAward: runsAward, ticket: HOST.tickets.baseball, net: runsAward - HOST.tickets.baseball
  });
  check("ballgame", "driven game reaches FINAL", driven.phase === "final" || driven.over === true, driven.phase);
  check("ballgame", "all-miss session finishes or stays unpaid", misses.paid === 0);
  check("ballgame", "runs feed host score and pay at derby rate", runsSim.home === 4 && runsHost.score === 4 && runsHost.over === true && runsAward === hostAward("baseball", 4, 0) && runsAward > 0, "home " + runsSim.home + " host " + runsHost.score + " award " + runsAward);

  // Live baseball transfer checks (mid-game, final flush, CPU-only, no double counting)
  {
    const makeTrackedHost = () => {
      const h = makeHostGame(bgWorld);
      const adds = [];
      const origAdd = h.add;
      h.add = function (se) {
        adds.push(se);
        return origAdd.apply(this, arguments);
      };
      return { host: h, adds };
    };

    const resolveLivePlay = (st, half, bases, preBases) => {
      st.half = half;
      st.phase = "live";
      st.playKind = "single";
      st.land = { x: 300, y: 300 };
      st.ball = { x: 300, y: 300, t: 1.2, ft: 1.15, air: false, kind: "single" };
      st.hitStop = 0;
      st.liveT = 2.5;
      st.throwTo = 0;
      st.bases = bases.slice();
      st.preBases = preBases.slice();
      st.fielders = [];
      st.you = 0;
      st.over = false;
    };

    // a) Mid-game run updates host score live before st.over
    const live = makeTrackedHost();
    const liveSim = CABallgame.create({ diff: "easy", seed: 3, team: "gulls", visitor: "gladiators" });
    live.host.sim = liveSim;
    resolveLivePlay(liveSim, "bot", [false, false, true], [false, false, true]);
    CABallgame.update(live.host, DT, input());
    const afterFirst = live.host.score;
    const midSum = live.adds.reduce((a, b) => a + b, 0);
    resolveLivePlay(liveSim, "bot", [false, true, true], [false, true, true]);
    CABallgame.update(live.host, DT, input());
    const afterSecond = live.host.score;
    const midSum2 = live.adds.reduce((a, b) => a + b, 0);
    check("ballgame", "mid-game runs update host score live",
      !liveSim.over && !live.host.over && liveSim.home > 0 && afterFirst === 1 && midSum === 1 && afterSecond === liveSim.home && midSum2 === liveSim.home && afterSecond > afterFirst,
      "first " + afterFirst + " second " + afterSecond + " home " + liveSim.home + " adds " + JSON.stringify(live.adds));

    // b) No double counting when both mid-game and final-flush paths run
    const countBeforeFlush = live.adds.length;
    liveSim.phase = "final";
    liveSim.over = true;
    CABallgame.update(live.host, DT, input());
    const totalAdded = live.adds.reduce((a, b) => a + b, 0);
    check("ballgame", "no double counting across mid-game and final flush",
      live.host.over === true && live.host.score === liveSim.home && totalAdded === liveSim.home && live.adds.length === countBeforeFlush,
      "home " + liveSim.home + " host " + live.host.score + " added " + totalAdded + " adds " + JSON.stringify(live.adds));

    // c) Final flush on st.over catches runs not yet seen by update()
    const flush = makeTrackedHost();
    const flushSim = CABallgame.create({ diff: "easy", seed: 3, team: "gulls", visitor: "gladiators" });
    flush.host.sim = flushSim;
    flushSim.half = "bot";
    flushSim.home = 3;
    flushSim.phase = "final";
    flushSim.over = true;
    CABallgame.update(flush.host, DT, input());
    check("ballgame", "final flush transfers unseen runs on st.over",
      flush.host.over === true && flush.host.score === 3 && flush.adds.reduce((a, b) => a + b, 0) === 3,
      "host " + flush.host.score + " adds " + JSON.stringify(flush.adds));

    // d) CPU-only runs pay 0
    const cpu = makeTrackedHost();
    const cpuSim = CABallgame.create({ diff: "easy", seed: 3, team: "gulls", visitor: "gladiators" });
    cpu.host.sim = cpuSim;
    resolveLivePlay(cpuSim, "top", [false, false, true], [false, false, true]);
    CABallgame.update(cpu.host, DT, input());
    cpuSim.phase = "final";
    cpuSim.over = true;
    CABallgame.update(cpu.host, DT, input());
    const cpuAward = hostAward("baseball", cpu.host.score, 0);
    check("ballgame", "CPU-only runs pay 0",
      cpuSim.away > 0 && cpuSim.home === 0 && cpu.host.score === 0 && cpuAward === 0 && cpu.adds.length === 0,
      "away " + cpuSim.away + " home " + cpuSim.home + " host " + cpu.host.score + " award " + cpuAward);
  }
  for (const renderer of ["3d", "2d"]) {
    const p = boot({ seed: 3 });
    const st = p.CABallgame.create({ diff: "easy", seed: 3, team: "gulls", visitor: "gladiators" });
    st.phase = "final"; st.home = 4; st.away = 0;
    p.world.window.CABallpark3D = { ...p.CABallpark3D, render: () => renderer === "3d" };
    const texts = [];
    const base = p.world.document.createElement("canvas").getContext("2d");
    base.fillText = (t) => texts.push(String(t));
    base.strokeText = (t) => texts.push(String(t));
    const ctx = new Proxy(base, {
      get(target, key) { return key in target ? target[key] : () => {}; },
      set(target, key, value) { target[key] = value; return true; }
    });
    p.CABallgame.draw(st, ctx);
    check("ballgame", "final text (" + renderer + ") does not claim 0 COINS",
      texts.some((t) => /FINAL/.test(t)) && !texts.some((t) => /(^|[^0-9])0[ ]*COINS/i.test(t)),
      texts.filter((t) => /FINAL|COIN/i.test(t)).join(" | "));
  }
  check("ballgame", "host award for a 0-score baseball session is 0", hostAward("baseball", 0, 0) === 0);
  check("ballgame", "quit early stays unpaid", !quit.over && (quit.paid || 0) === 0);
  recorded.knownLegacy.push({
    id: "ballgame-freshPA-resets-count",
    detail: "After a strike, ball, or foul the sim enters between, then freshPA() zeros balls and strikes before the next pitch. A take-only or whiff-only half never reaches three strikes, so an all-miss batting session can stall in phase bat."
  });
}

// ---------- lifecycle ----------
{
  function cycle(gameKey, start) {
    const pack = boot();
    const game = start(pack);
    const host = makeHostGame(pack.world);
    host.left = game.time || 60;
    game.init(host);
    check("lifecycle", gameKey + " init installs phone HUD", pack.world.mg.classList.contains("ca-sports-hud"));
    game.update(host, DT, input());
    try { game.draw(host, pack.world.canvas.getContext("2d")); } catch (e) {
      check("lifecycle", gameKey + " draw does not throw", false, String(e.message || e));
    }
    const musicPending = pack.world.pending().timeouts;
    game.dispose(host);
    game.dispose(host);
    check("lifecycle", gameKey + " dispose is idempotent", true);
    check("lifecycle", gameKey + " dispose clears phone HUD", !pack.world.mg.classList.contains("ca-sports-hud"));
    check("lifecycle", gameKey + " dispose stops music timeouts", pack.world.pending().timeouts === 0, "was " + musicPending + " now " + pack.world.pending().timeouts);
    return pack;
  }

  cycle("fieldgoal", (p) => p.CAFieldGoal.game);
  cycle("gridiron", (p) => p.CAGridiron.game);
  cycle("homerun", (p) => p.CAHomeRun.game);

  const leak = boot();
  const canvases0 = leak.world.stats.canvases;
  for (let i = 0; i < 3; i++) {
    const host = makeHostGame(leak.world);
    leak.CAGridiron.game.init(host);
    leak.CAGridiron.game.update(host, DT, input());
    leak.CAGridiron.game.draw(host, leak.world.canvas.getContext("2d"));
    leak.CAGridiron.game.dispose(host);
    leak.CAHomeRun.game.init(host);
    leak.CAHomeRun.game.update(host, DT, input());
    leak.CAHomeRun.game.dispose(host);
    leak.CAFieldGoal.game.init(host);
    leak.CAFieldGoal.game.update(host, DT, input());
    leak.CAFieldGoal.game.dispose(host);
  }
  check("lifecycle", "three start/stop rounds leave no music timeouts", leak.world.pending().timeouts === 0);
  check("lifecycle", "three start/stop rounds leave HUD class off", !leak.world.mg.classList.contains("ca-sports-hud"));
  check("lifecycle", "sports modules add no window listeners of their own", leak.world.stats.listeners.length === 0, String(leak.world.stats.listeners.length));
  gold("lifecycle", "triple", {
    timeouts: leak.world.pending().timeouts,
    hud: leak.world.mg.classList.contains("ca-sports-hud"),
    listeners: leak.world.stats.listeners.length,
    canvasesCreated: leak.world.stats.canvases - canvases0,
    three: { create: leak.world.stats.threeCreate, dispose: leak.world.stats.threeDispose }
  });

  const parkSrc = read("ballpark3d.js");
  const creates = (parkSrc.match(/gl\.createBuffer\(/g) || []).length;
  const deletes = (parkSrc.match(/gl\.deleteBuffer\(/g) || []).length;
  check("lifecycle", "ballpark3d dispose does not delete GL buffers (legacy)", deletes === 0 && creates > 0, "create " + creates + " delete " + deletes);
  const hrDisp = read("homerun.js");
  check("lifecycle", "homerun dispose does not call CABallpark3D.dispose (legacy)", !/CABallpark3D\.dispose/.test(hrDisp));
  recorded.knownLegacy.push({
    id: "ballpark3d-dispose-nulls-gl-only",
    detail: "CABallpark3D.dispose sets gl=null and bootError=null. It never calls deleteBuffer/deleteTexture/deleteProgram. Homerun/ballgame dispose never call CABallpark3D.dispose."
  });
  gold("lifecycle", "ballpark3d", { createBufferCalls: creates, deleteBufferCalls: deletes, disposeNullsGl: /dispose: function \(\) \{ gl = null; bootError = null; \}/.test(parkSrc) });

  const giDisp = read("gridiron.js");
  check("lifecycle", "gridiron dispose clears turf and sprite caches", giDisp.includes("TURF = null") && giDisp.includes("SPRITES = {}"));
}

// ---------- pause / mute / reduced motion on games ----------
{
  const muted = boot({ sound: false });
  const host = makeHostGame(muted.world);
  muted.CAFieldGoal.game.init(host);
  check("guards", "field goal init with mute starts no music timeout", muted.world.pending().timeouts === 0);
  muted.CAFieldGoal.game.dispose(host);

  const paused = boot({ videoPause: true });
  const hr = paused.CAHomeRun.create({ diff: "easy", seed: SEED, forceKind: "fastball" });
  while (hr.phase === "wind") paused.CAHomeRun.step(hr, DT, input());
  while (hr.phase === "pitch" && Math.abs(hr.pitchT - hr.dur) > DT) paused.CAHomeRun.step(hr, DT, input());
  paused.CAHomeRun.step(hr, DT, input({ action: true }));
  check("guards", "video pause still lets a derby swing resolve", hr.result === "perfect" || hr.swung === true, String(hr.result));

  const reduced = boot({ CAReduceMotion: true });
  check("guards", "game boot sees CAReduceMotion", reduced.CASports.reducedMotion() === true);

  const hostPaused = boot({ CAPaused: true });
  const st = hostPaused.CAFieldGoal.create({ diff: "easy", seed: SEED });
  hostPaused.CAFieldGoal.freshWind(st);
  const t0aim = st.t;
  hostPaused.CAFieldGoal.step(st, DT, input(), 40);
  check("guards", "CA.paused does not freeze field-goal sim (legacy)", st.t > t0aim);
  recorded.knownLegacy.push({
    id: "games-ignore-CA.paused",
    detail: "Sports sims step whenever the mini-game host calls update. They do not read CaptainAdventure.paused."
  });
  gold("guards", "pauseMute", {
    muteBlocksMusic: true,
    videoPauseStillStepsSim: true,
    CAPausedIgnored: true,
    reduceMotion: true
  });
}

if (RECORD) {
  writeFixture("economy.json", recorded.economy);
  writeFixture("feel.json", recorded.feel);
  writeFixture("input.json", recorded.input);
  writeFixture("lifecycle.json", recorded.lifecycle);
  writeFixture("guards.json", recorded.guards);
  writeFixture("known-legacy.json", recorded.knownLegacy);
  console.log("RECORD wrote fixtures");
} else {
  const legacy = loadFixture("known-legacy.json");
  const expectedIds = Array.isArray(legacy) ? legacy.map((x) => x.id).sort() : [];
  const actualIds = recorded.knownLegacy.map((x) => x.id).sort();
  check("host", "known-legacy fixture matches exact sorted IDs",
    Array.isArray(legacy) && deepEqual(actualIds, expectedIds),
    "expected " + JSON.stringify(expectedIds) + " got " + JSON.stringify(actualIds));
}

if (sportsImpl() === "core") {
  const coreBoot = boot();
  check("fieldgoal", "core impl installed CASportsCore Field Goal",
    !!coreBoot.world.window.CASportsCore && coreBoot.CAFieldGoal.impl === "core",
    "impl=" + String(coreBoot.CAFieldGoal.impl));

  // Verify ?sports=core query param and default legacy resolution
  const qCoreWorld = boot();
  delete qCoreWorld.world.window.CA_SPORTS_IMPL;
  qCoreWorld.world.window.location = { search: "?sports=core" };
  check("guards", "query param ?sports=core enables core impl",
    qCoreWorld.world.window.CASportsCore.impl() === "core");
  qCoreWorld.world.window.location = { search: "" };
  check("guards", "absent ?sports flag defaults to legacy",
    qCoreWorld.world.window.CASportsCore.impl() === "legacy");

  // Verify game.update respects CaptainAdventure.paused and __videoPause
  const fgPause = boot({ CAPaused: true });
  const hPause = makeHostGame(fgPause.world);
  fgPause.CAFieldGoal.game.init(hPause);
  const tBeforeCap = hPause.sim.t;
  fgPause.CAFieldGoal.game.update(hPause, DT, input());
  check("guards", "core field-goal game.update pauses on CaptainAdventure.paused",
    hPause.sim.t === tBeforeCap, `t ${tBeforeCap} -> ${hPause.sim.t}`);
  fgPause.CAFieldGoal.game.dispose(hPause);

  const fgVideo = boot({ videoPause: true });
  const hVideo = makeHostGame(fgVideo.world);
  fgVideo.CAFieldGoal.game.init(hVideo);
  const tBeforeVid = hVideo.sim.t;
  fgVideo.CAFieldGoal.game.update(hVideo, DT, input());
  check("guards", "core field-goal game.update pauses on __videoPause",
    hVideo.sim.t === tBeforeVid, `t ${tBeforeVid} -> ${hVideo.sim.t}`);
  fgVideo.CAFieldGoal.game.dispose(hVideo);

  // Verify bindKeyListeners cleans up cleanly on dispose
  const fgKey = boot();
  const hKey = makeHostGame(fgKey.world);
  const beforeListeners = fgKey.world.stats.listeners.length;
  fgKey.CAFieldGoal.game.init(hKey);
  const cleanup = fgKey.world.window.CASportsCore.bindKeyListeners(fgKey.world.window, {
    keydown() {},
    keyup() {}
  });
  hKey._fgKeyCleanup = cleanup;
  const duringListeners = fgKey.world.stats.listeners.length;
  fgKey.CAFieldGoal.game.dispose(hKey);
  const afterListeners = fgKey.world.stats.listeners.length;
  check("lifecycle", "core bindKeyListeners removes all attached key listeners on dispose",
    duringListeners === beforeListeners + 2 && afterListeners === beforeListeners,
    `before=${beforeListeners} during=${duringListeners} after=${afterListeners}`);

  // Gridiron core slice checks (JOH-128 PR 2)
  check("gridiron", "core impl installed CASportsCore Gridiron",
    !!coreBoot.world.window.CASportsCore && coreBoot.CAGridiron.impl === "core",
    "impl=" + String(coreBoot.CAGridiron.impl));
  check("homerun", "core impl installed CASportsCore Home Run",
    !!coreBoot.world.window.CASportsCore && coreBoot.world.window.CASportsCore.useCore("homerun") && coreBoot.CAHomeRun.impl === "core",
    "impl=" + String(coreBoot.CAHomeRun.impl));
  check("ballgame", "core impl installed CASportsCore Ballgame",
    !!coreBoot.world.window.CASportsCore && coreBoot.world.window.CASportsCore.useCore("ballgame") && coreBoot.CABallgame.impl === "core",
    "impl=" + String(coreBoot.CABallgame.impl));

  // Gridiron game.update respects CaptainAdventure.paused and __videoPause
  const giPause = boot({ CAPaused: true });
  const giHPause = makeHostGame(giPause.world);
  giPause.CAGridiron.game.init(giHPause);
  const giSimPause = giPause.CAGridiron.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  giSimPause.phase = "play";
  giHPause.sim = giSimPause;
  giPause.CAGridiron.select(giSimPause, "dive");
  giPause.CAGridiron.hike(giSimPause);
  const giClockBeforeCap = giSimPause.qclock;
  giPause.CAGridiron.game.update(giHPause, DT, input({}, { right: true }));
  check("guards", "core gridiron game.update pauses on CaptainAdventure.paused",
    giSimPause.qclock === giClockBeforeCap, `qclock ${giClockBeforeCap} -> ${giSimPause.qclock}`);
  giPause.CAGridiron.game.dispose(giHPause);

  const giVideo = boot({ videoPause: true });
  const giHVideo = makeHostGame(giVideo.world);
  giVideo.CAGridiron.game.init(giHVideo);
  const giSimVid = giVideo.CAGridiron.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  giHVideo.sim = giSimVid;
  giVideo.CAGridiron.select(giSimVid, "dive");
  giVideo.CAGridiron.hike(giSimVid);
  const giClockBeforeVid = giSimVid.qclock;
  giVideo.CAGridiron.game.update(giHVideo, DT, input({}, { right: true }));
  check("guards", "core gridiron game.update pauses on __videoPause",
    giSimVid.qclock === giClockBeforeVid, `qclock ${giClockBeforeVid} -> ${giSimVid.qclock}`);
  giVideo.CAGridiron.game.dispose(giHVideo);

  // Gridiron bindKeyListeners cleans up on dispose
  const giKey = boot();
  const giHKey = makeHostGame(giKey.world);
  const giBeforeL = giKey.world.stats.listeners.length;
  giKey.CAGridiron.game.init(giHKey);
  giHKey._giKeyCleanup = giKey.world.window.CASportsCore.bindKeyListeners(giKey.world.window, {
    keydown() {},
    keyup() {}
  });
  const giDuringL = giKey.world.stats.listeners.length;
  giKey.CAGridiron.game.dispose(giHKey);
  const giAfterL = giKey.world.stats.listeners.length;
  check("lifecycle", "core gridiron bindKeyListeners removes attached key listeners on dispose",
    giDuringL === giBeforeL + 2 && giAfterL === giBeforeL,
    `before=${giBeforeL} during=${giDuringL} after=${giAfterL}`);

  // Render-parity check: compare recorded 2D canvas draw-call counts (legacy vs core)
  function recordCanvasOps(baseCtx) {
    const ops = [
      "fill", "stroke", "fillRect", "strokeRect", "clearRect",
      "fillText", "strokeText", "drawImage", "beginPath", "closePath",
      "moveTo", "lineTo", "arc", "ellipse", "roundRect",
      "quadraticCurveTo", "bezierCurveTo", "save", "restore",
      "translate", "rotate", "scale", "createPattern"
    ];
    const countsByOp = {};
    let totalOps = 0;
    const proxy = Object.create(baseCtx);
    for (const op of ops) {
      countsByOp[op] = 0;
      const orig = typeof baseCtx[op] === "function" ? baseCtx[op].bind(baseCtx) : (op === "createPattern" ? () => null : null);
      proxy[op] = function (...args) {
        countsByOp[op]++;
        totalOps++;
        return orig ? orig(...args) : undefined;
      };
    }
    return { ctx: proxy, summary: () => ({ total: totalOps, ops: countsByOp }) };
  }

  function loadLegacyForRender() {
    const w = createWorld({ seed: SEED });
    w.window.CA_SPORTS_IMPL = "legacy";
    for (const f of ["arcade/teamColors.js", "sports-feel.js", "gridiron.js", "homerun.js", "ballpark3d.js", "ballgame.js", "fieldgoal.js"]) {
      w.load(f);
    }
    return { world: w, CAFieldGoal: w.window.CAFieldGoal, CAGridiron: w.window.CAGridiron, CAHomeRun: w.window.CAHomeRun, CABallgame: w.window.CABallgame };
  }

  const legPack = loadLegacyForRender();
  const fgLegSt = legPack.CAFieldGoal.create({ diff: "easy", seed: SEED });
  legPack.CAFieldGoal.freshWind(fgLegSt);
  const fgCoreSt = coreBoot.CAFieldGoal.create({ diff: "easy", seed: SEED });
  coreBoot.CAFieldGoal.freshWind(fgCoreSt);
  const fgLegRec = recordCanvasOps(legPack.world.canvas.getContext("2d"));
  const fgCoreRec = recordCanvasOps(coreBoot.world.canvas.getContext("2d"));
  legPack.CAFieldGoal.game.draw({ sim: fgLegSt }, fgLegRec.ctx);
  coreBoot.CAFieldGoal.game.draw({ sim: fgCoreSt }, fgCoreRec.ctx);
  const fgLegSum = fgLegRec.summary();
  const fgCoreSum = fgCoreRec.summary();
  check("fieldgoal", "render parity: 2D canvas draw-call counts match legacy",
    deepEqual(fgCoreSum, fgLegSum),
    `legacy=${fgLegSum.total} core=${fgCoreSum.total}`);

  const giLegSt = legPack.CAGridiron.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  const giCoreSt = coreBoot.CAGridiron.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  legPack.CAGridiron.select(giLegSt, "dive"); legPack.CAGridiron.hike(giLegSt);
  coreBoot.CAGridiron.select(giCoreSt, "dive"); coreBoot.CAGridiron.hike(giCoreSt);
  const giLegRec = recordCanvasOps(legPack.world.canvas.getContext("2d"));
  const giCoreRec = recordCanvasOps(coreBoot.world.canvas.getContext("2d"));
  legPack.CAGridiron.game.draw({ sim: giLegSt }, giLegRec.ctx);
  coreBoot.CAGridiron.game.draw({ sim: giCoreSt }, giCoreRec.ctx);
  const giLegSum = giLegRec.summary();
  const giCoreSum = giCoreRec.summary();
  check("gridiron", "render parity: 2D canvas draw-call counts match legacy",
    deepEqual(giCoreSum, giLegSum),
    `legacy=${giLegSum.total} core=${giCoreSum.total}`);

  // Also verify same-seed kick parity via CAFieldGoal
  const gkLeg = legPack.CAGridiron.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  const gkCore = coreBoot.CAGridiron.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  legPack.CAGridiron.pose({ sim: gkLeg }, "kick");
  coreBoot.CAGridiron.pose({ sim: gkCore }, "kick");
  const gkLegRec = recordCanvasOps(legPack.world.canvas.getContext("2d"));
  const gkCoreRec = recordCanvasOps(coreBoot.world.canvas.getContext("2d"));
  legPack.CAGridiron.game.draw({ sim: gkLeg }, gkLegRec.ctx);
  coreBoot.CAGridiron.game.draw({ sim: gkCore }, gkCoreRec.ctx);
  const gkLegSum = gkLegRec.summary();
  const gkCoreSum = gkCoreRec.summary();
  check("gridiron", "render parity: kick pose (CAFieldGoal) draw-call counts match legacy",
    deepEqual(gkCoreSum, gkLegSum),
    `legacy=${gkLegSum.total} core=${gkCoreSum.total}`);

  // Home Run core pause checks (JOH-128 PR 3)
  const hrPause = boot({ CAPaused: true });
  const hrHPause = makeHostGame(hrPause.world);
  hrPause.CAHomeRun.game.init(hrHPause);
  hrHPause.sim.phase = "pitch";
  const hrTBeforeCap = hrHPause.sim.pitchT;
  hrPause.CAHomeRun.game.update(hrHPause, DT, input());
  check("guards", "core homerun game.update pauses on CaptainAdventure.paused",
    hrHPause.sim.pitchT === hrTBeforeCap, `pitchT ${hrTBeforeCap} -> ${hrHPause.sim.pitchT}`);
  hrPause.CAHomeRun.game.dispose(hrHPause);

  const hrVideo = boot({ videoPause: true });
  const hrHVideo = makeHostGame(hrVideo.world);
  hrVideo.CAHomeRun.game.init(hrHVideo);
  hrHVideo.sim.phase = "pitch";
  const hrTBeforeVid = hrHVideo.sim.pitchT;
  hrVideo.CAHomeRun.game.update(hrHVideo, DT, input());
  check("guards", "core homerun game.update pauses on __videoPause",
    hrHVideo.sim.pitchT === hrTBeforeVid, `pitchT ${hrTBeforeVid} -> ${hrHVideo.sim.pitchT}`);
  hrVideo.CAHomeRun.game.dispose(hrHVideo);

  // Home Run bindKeyListeners cleanup on dispose
  const hrKey = boot();
  const hrHKey = makeHostGame(hrKey.world);
  const hrBeforeL = hrKey.world.stats.listeners.length;
  hrKey.CAHomeRun.game.init(hrHKey);
  hrHKey._hrKeyCleanup = hrKey.world.window.CASportsCore.bindKeyListeners(hrKey.world.window, {
    keydown() {},
    keyup() {}
  });
  const hrDuringL = hrKey.world.stats.listeners.length;
  hrKey.CAHomeRun.game.dispose(hrHKey);
  const hrAfterL = hrKey.world.stats.listeners.length;
  check("lifecycle", "core homerun bindKeyListeners removes attached key listeners on dispose",
    hrDuringL === hrBeforeL + 2 && hrAfterL === hrBeforeL,
    `before=${hrBeforeL} during=${hrDuringL} after=${hrAfterL}`);

  // Ballgame core pause checks (JOH-128 PR 3)
  const bgPause = boot({ CAPaused: true });
  const bgHPause = makeHostGame(bgPause.world);
  bgPause.CABallgame.init(bgHPause);
  const bgSimPause = bgPause.CABallgame.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  bgSimPause.phase = "pitch";
  bgHPause.sim = bgSimPause;
  const bgTBeforeCap = bgSimPause.pitchT;
  bgPause.CABallgame.update(bgHPause, DT, input());
  check("guards", "core ballgame update pauses on CaptainAdventure.paused",
    bgSimPause.pitchT === bgTBeforeCap, `pitchT ${bgTBeforeCap} -> ${bgSimPause.pitchT}`);
  bgPause.CABallgame.dispose(bgHPause);

  const bgVideo = boot({ videoPause: true });
  const bgHVideo = makeHostGame(bgVideo.world);
  bgVideo.CABallgame.init(bgHVideo);
  const bgSimVid = bgVideo.CABallgame.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  bgSimVid.phase = "pitch";
  bgHVideo.sim = bgSimVid;
  const bgTBeforeVid = bgSimVid.pitchT;
  bgVideo.CABallgame.update(bgHVideo, DT, input());
  check("guards", "core ballgame update pauses on __videoPause",
    bgSimVid.pitchT === bgTBeforeVid, `pitchT ${bgTBeforeVid} -> ${bgSimVid.pitchT}`);
  bgVideo.CABallgame.dispose(bgHVideo);

  // Ballgame bindKeyListeners cleanup on dispose
  const bgKey = boot();
  const bgHKey = makeHostGame(bgKey.world);
  const bgBeforeL = bgKey.world.stats.listeners.length;
  bgKey.CABallgame.init(bgHKey);
  bgHKey._bgKeyCleanup = bgKey.world.window.CASportsCore.bindKeyListeners(bgKey.world.window, {
    keydown() {},
    keyup() {}
  });
  const bgDuringL = bgKey.world.stats.listeners.length;
  bgKey.CABallgame.dispose(bgHKey);
  const bgAfterL = bgKey.world.stats.listeners.length;
  check("lifecycle", "core ballgame bindKeyListeners removes attached key listeners on dispose",
    bgDuringL === bgBeforeL + 2 && bgAfterL === bgBeforeL,
    `before=${bgBeforeL} during=${bgDuringL} after=${bgAfterL}`);

  // Ballgame core freshPA/nextPitch count progression (closes stall)
  const bgCount = boot();
  const bgCSt = bgCount.CABallgame.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  bgCSt.half = "bot";
  bgCSt.phase = "between";
  bgCSt.hold = 0.01;
  bgCSt.preserveCount = true;
  bgCSt.strikes = 2;
  bgCSt.balls = 1;
  bgCount.CABallgame.step(bgCSt, DT, input());
  check("ballgame", "core nextPitch preserves balls/strikes across between phase",
    bgCSt.strikes === 2 && bgCSt.balls === 1 && bgCSt.phase === "bat",
    `balls=${bgCSt.balls} strikes=${bgCSt.strikes} phase=${bgCSt.phase}`);

  const bgLive = boot();
  const bgLiveSt = bgLive.CABallgame.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  bgLiveSt.half = "bot";
  bgLiveSt.phase = "between";
  bgLiveSt.hold = 0.01;
  bgLiveSt.strikes = 2;
  bgLiveSt.balls = 1;
  bgLiveSt.preserveCount = true;
  bgLive.CABallgame.step(bgLiveSt, DT, input());
  check("ballgame", "core default play preserves balls/strikes after a continuing count",
    bgLiveSt.strikes === 2 && bgLiveSt.balls === 1 && bgLiveSt.phase === "bat",
    `balls=${bgLiveSt.balls} strikes=${bgLiveSt.strikes} phase=${bgLiveSt.phase} preserve=${bgLiveSt.preserveCount}`);

  const bgStall = boot();
  const missDriverCore = (st) => {
    const hit = {};
    if (st.phase === "teams" || st.phase === "opp" || st.phase === "between" || st.phase === "final" || st.phase === "replay" || st.phase === "celebrate") hit.action = true;
    else if (st.phase === "pitch" && st.windT > 0.25) hit.action = true;
    else if (st.phase === "bat" && st.pitchT > 0.04 && st.pitchT < 0.12) hit.action = true;
    return { hit, held: {} };
  };
  const missCore = playBallgame(bgStall.CABallgame, 3, 20000, missDriverCore);
  check("ballgame", "core all-miss session finishes instead of stalling",
    missCore.over === true && missCore.phase === "final" && (missCore.home || 0) === 0 && (missCore.paid || 0) === 0,
    `over=${missCore.over} phase=${missCore.phase} home=${missCore.home} frames done`);

  // CABallpark3D.dispose real WebGL resource cleanup on mock GL
  const bpBoot = boot();
  const bpHost = makeHostGame(bpBoot.world);
  bpBoot.CABallgame.init(bpHost);
  const glCalls = { createBuffer: 0, createProgram: 0, createTexture: 0, deleteBuffer: 0, deleteProgram: 0, deleteTexture: 0 };
  const mockGl = {
    createBuffer() { glCalls.createBuffer++; return { id: glCalls.createBuffer }; },
    createProgram() { glCalls.createProgram++; return { id: glCalls.createProgram }; },
    createTexture() { glCalls.createTexture++; return { id: glCalls.createTexture }; },
    deleteBuffer() { glCalls.deleteBuffer++; },
    deleteProgram() { glCalls.deleteProgram++; },
    deleteTexture() { glCalls.deleteTexture++; }
  };
  bpBoot.CABallpark3D.trackGl(mockGl);
  mockGl.createBuffer();
  mockGl.createBuffer();
  mockGl.createProgram();
  mockGl.createTexture();
  bpBoot.CABallgame.dispose(bpHost);
  check("lifecycle", "core CABallpark3D.dispose deletes tracked GL buffers, programs, and textures",
    glCalls.deleteBuffer === 2 && glCalls.deleteProgram === 1 && glCalls.deleteTexture === 1,
    JSON.stringify(glCalls));

  const bpLive = boot();
  const bpLiveHost = makeHostGame(bpLive.world);
  const liveRounds = [];
  for (let i = 0; i < 3; i++) {
    bpLive.CAHomeRun.game.init(bpLiveHost);
    const st = bpLive.CABallgame.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
    st.phase = "bat";
    st.half = "bot";
    bpLiveHost.sim = st;
    bpLiveHost.sim.kind = "ballgame";
    try { bpLive.CABallgame.draw(st, bpLive.world.canvas.getContext("2d")); } catch (e) {
      // Harness GL stub is incomplete; real WebGL2 boot is measured in the browser.
    }
    const liveAfterDraw = bpLive.world.document._gl.live();
    bpLive.CAHomeRun.game.dispose(bpLiveHost);
    const liveAfterDispose = bpLive.world.document._gl.live();
    liveRounds.push({ i, liveAfterDraw, liveAfterDispose, created: { ...bpLive.world.stats.glCreate }, disposed: { ...bpLive.world.stats.glDispose } });
  }
  check("lifecycle", "core ballpark boot+dispose x3 frees GL buffers, programs, and textures",
    liveRounds.some((r) => r.liveAfterDraw.programs > 0 || r.liveAfterDraw.buffers > 0)
      && liveRounds.every((r) => r.liveAfterDispose.buffers === 0 && r.liveAfterDispose.programs === 0 && r.liveAfterDispose.textures === 0 && r.liveAfterDispose.shaders === 0),
    JSON.stringify(liveRounds.map((r) => ({ draw: r.liveAfterDraw, dispose: r.liveAfterDispose }))));

  // Render-parity checks: Home Run & Ballgame 2D canvas draw-call counts (legacy vs core)
  const hrLegSt = legPack.CAHomeRun.create({ diff: "easy", seed: SEED, forceKind: "fastball" });
  const hrCoreSt = coreBoot.CAHomeRun.create({ diff: "easy", seed: SEED, forceKind: "fastball" });
  const hrLegRec = recordCanvasOps(legPack.world.canvas.getContext("2d"));
  const hrCoreRec = recordCanvasOps(coreBoot.world.canvas.getContext("2d"));
  legPack.CAHomeRun.game.draw({ sim: hrLegSt }, hrLegRec.ctx);
  coreBoot.CAHomeRun.game.draw({ sim: hrCoreSt }, hrCoreRec.ctx);
  const hrLegSum = hrLegRec.summary();
  const hrCoreSum = hrCoreRec.summary();
  check("homerun", "render parity: 2D canvas draw-call counts match legacy",
    deepEqual(hrCoreSum, hrLegSum),
    `legacy=${hrLegSum.total} core=${hrCoreSum.total}`);

  const bgLegBp = legPack.world.window.CABallpark3D;
  const bgCoreBp = coreBoot.world.window.CABallpark3D;
  if (bgLegBp) legPack.world.window.CABallpark3D = { ...bgLegBp, render: () => false };
  if (bgCoreBp) coreBoot.world.window.CABallpark3D = { ...bgCoreBp, render: () => false };
  const bgLegSt = legPack.CABallgame.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  const bgCoreSt = coreBoot.CABallgame.create({ diff: "easy", seed: SEED, team: "gulls", visitor: "gladiators" });
  bgLegSt.phase = "pitch"; bgCoreSt.phase = "pitch";
  const bgLegRec = recordCanvasOps(legPack.world.canvas.getContext("2d"));
  const bgCoreRec = recordCanvasOps(coreBoot.world.canvas.getContext("2d"));
  legPack.CABallgame.draw(bgLegSt, bgLegRec.ctx);
  coreBoot.CABallgame.draw(bgCoreSt, bgCoreRec.ctx);
  if (bgLegBp) legPack.world.window.CABallpark3D = bgLegBp;
  if (bgCoreBp) coreBoot.world.window.CABallpark3D = bgCoreBp;
  const bgLegSum = bgLegRec.summary();
  const bgCoreSum = bgCoreRec.summary();
  check("ballgame", "render parity: 2D canvas draw-call counts match legacy",
    deepEqual(bgCoreSum, bgLegSum),
    `legacy=${bgLegSum.total} core=${bgCoreSum.total}`);
}

if (process.env.CA_SPORTS_PRINT_ECONOMY === "1") {
  console.log("ECONOMY_JSON " + JSON.stringify(recorded.economy));
}

const total = Object.values(counts).reduce((a, b) => a + b, 0);
const ms = performance.now() - t0;
console.log("\nCOUNTS " + JSON.stringify(counts) + " total " + total);
console.log("IMPL " + sportsImpl() + "  " + (failures.length ? "FAIL" : "PASS") + "  " + ms.toFixed(0) + " ms");
if (failures.length) {
  for (const f of failures) console.log("  " + f);
}
if (ms > 10000) {
  console.log("FAIL suite exceeded 10s");
  process.exit(1);
}
process.exit(failures.length ? 1 : 0);
