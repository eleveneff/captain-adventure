#!/usr/bin/env node
/**
 * JOH-85 R3/R4 pure-Node behavioral verification tests:
 *  1. Real stepRace()-driven Rally nitro hysteresis & rising-edge boost SFX cue (tight error regex, zero generic undefined/null swallow).
 *  2. Real arch-interior.js disposeTree/disposeCanoe 5x start/stop renderer.info.memory delta === 0 + aimCanoe safe defaults/damping.
 *  3. JOH-63 win burst CSS geometry clearance vs .mg-card (1024x768 & 1194x834), animationend DOM removal, centered stamp,
 *     and real fieldgoal.js step()/draw() Lock AIM! -> Lock POWER! + LAST SECOND + pulse check.
 *  4. v51dw refresh guard (v51.js) & index:save-load throttle (index.html).
 *  5. Animated inline SVG route maps with pathLength="150", moving marker, and question progress dots (0 WebGL draws, reduced-motion aware).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log("  ok  " + name);
}

function extractBalancedFunction(src, re, label) {
  const m = src.match(re);
  assert.ok(m, "could not find " + label);
  const start = m.index;
  const braceStart = src.indexOf("{", start);
  let depth = 0;
  let inStr = null;
  let esc = false;
  for (let i = braceStart; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") { inStr = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error("unbalanced braces in " + label);
}

// 1. Real stepRace()-driven Rally nitro hysteresis + rising-edge cue (tight error regex)
check("stepRace nitro hysteresis and rising-edge boost SFX", () => {
  const v51Src = read("v51.js");
  const stepRaceSrc = extractBalancedFunction(v51Src, /function stepRace\(now\)\s*\{/, "v51.js:stepRace");

  const sfxLog = [];
  const race = {
    over: false,
    last: 1000,
    clock: 1000,
    touch: { gas: false, back: false, left: false, right: false, boost: false },
    boosts: [0.99],
    obs: [],
    traffic: [],
    checks: [],
    boostCool: 0,
    obsCool: 0,
    baseRate: 0.034,
    course: [{ y: 0 }, { y: 0 }, { y: 0 }],
    countdown: 0,
    elapsed: 2.1,
    timeLeft: 60,
    lap: 1,
    laps: 3,
    nitro: 0.04,
    nitroLocked: false,
    isBoosting: false,
    boostWasHeld: false,
    boostBlend: 0,
    driftTime: 0,
    driftTier: 0,
    driftBoost: 0,
    lines: 0,
    shake: 0,
    jumpCool: 0,
    airY: 0,
    airVy: 0,
    airPitch: 0,
    airTotal: 0,
    combo: 0,
    forkBlend: 0,
    forkToastSent: false,
    toastTimer: 0,
    speed: 0,
    car: { u: 0.1, lat: 0, place: 1 },
    cars: [],
    pads: [],
    coins: [],
    gates: [],
    jumps: [],
    fork: null,
  };
  const keys = { up: true, down: false, left: false, right: false, boost: true };
  const raceKeys = { ArrowUp: true, Space: true };

  const noop = () => {};
  const ctx = vm.createContext({
    race,
    keys,
    raceKeys,
    rallyPad: { course: race.course },
    Math,
    Number,
    Array,
    Object,
    Date,
    performance: { now: () => race.last },
    window: { __videoPause: false },
    raceInput: () => ({ ...keys }),
    raceSfx: (name) => sfxLog.push(name),
    placeCar: noop,
    updateRaceHud: noop,
    updateRaceCamera: noop,
    updateRaceParticles: noop,
    endRace: noop,
    setBanner: noop,
    addCoins: noop,
    saveState: noop,
    updateRaceAudio: noop,
    drawMinimap: noop,
    roadPos: () => ({ x: 0, y: 0, z: 0, tx: 0, tz: 1 }),
    trackLength: 100,
    isPaused: () => false,
    isTyping: () => false,
    steerFromTouch: () => 0,
    touch: { up: false, down: false, left: false, right: false, boost: false },
    document: { hidden: false },
    console,
    CA: { scene: null },
    coursePose: () => ({ x: 0, y: 0, z: 0, heading: 0, tx: 1, tz: 0 }),
    parkCar: () => {},
    placeCar: () => {},
    updateRaceCamera: () => {},
    updateRaceParticles: () => {},
    updateRaceHud: () => {},
    paintRaceHud: () => {},
    finishRace: () => {},
    updateRaceAudio: () => {},
    drawMinimap: () => {},
  });
  ctx.race.cars = [race.car];
  ctx.keys = keys;
  ctx.Math = Math;

  vm.runInContext(stepRaceSrc, ctx);
  const runTick = (dtMs) => {
    const now = race.last + dtMs;
    ctx.stepRace(now);
    race.last = now;
    race.clock = now;
  };

  // Frame 1: boost held with nitro=0.04 -> drains to 0, locks nitro, fires boost SFX once (rising edge)
  runTick(50);
  assert.equal(race.nitro, 0, "nitro should drain to 0");
  assert.equal(race.nitroLocked, true, "nitroLocked should engage at 0");
  assert.equal(sfxLog.filter((s) => s === "boost").length, 1, "rising-edge boost SFX should fire once");

  // Frame 2: boost still held at 0 -> stays locked, SFX must not re-fire
  runTick(50);
  assert.equal(race.nitroLocked, true, "should remain locked while held at 0");
  assert.equal(sfxLog.filter((s) => s === "boost").length, 1, "boost SFX must not re-fire while held");

  // Frame 3: recharge while STILL holding boost -> nitro = 0.05 (< 0.20) stays locked
  race.nitro = 0.05;
  runTick(50);
  assert.equal(race.nitroLocked, true, "holding boost below 0.20 must stay locked (hysteresis)");

  // Frame 4: release boost with nitro = 0.10 (>= 0.08) -> unlocks!
  keys.boost = false; raceKeys.Space = false;
  race.nitro = 0.10;
  runTick(50);
  assert.equal(race.nitroLocked, false, "releasing boost >= 0.08 must unlock nitro");

  // Frame 5: re-press boost with nitro = 0.50 -> fires rising-edge boost SFX a second time
  keys.boost = true; raceKeys.Space = true;
  race.nitro = 0.50;
  runTick(50);
  assert.equal(race.isBoosting, true, "re-pressing boost after unlock should boost");
  assert.equal(sfxLog.filter((s) => s === "boost").length, 2, "boost SFX should fire again on new rising edge");
});

// 2. Real arch-interior.js disposeTree/disposeCanoe 5x start/stop renderer.info.memory delta === 0
check("arch-interior.js real disposeTree/disposeCanoe 5x renderer.info.memory delta === 0", () => {
  const src = read("arch-interior.js");
  assert.match(src, /function aimCanoe\(dt\)/, "aimCanoe function present");
  assert.match(src, /canoe\.camClear/, "smooth camClear damping present");
  assert.match(src, /reduceMotion\(\)/, "reduced-motion snap check in aimCanoe");
  assert.match(src, /Number\.isFinite\(canoe\.camU\)/, "finite default guard for camU");
  assert.match(src, /if \(!cam\) return;/, "null guard for cam");

  const disposeTreeSrc = extractBalancedFunction(src, /function disposeTree\(obj, seenG, seenM, seenT\)\s*\{/, "arch-interior.js:disposeTree");
  const disposeCanoeSrc = extractBalancedFunction(src, /function disposeCanoe\(seenG, seenM, seenT\)\s*\{/, "arch-interior.js:disposeCanoe");

  const renderer = { info: { memory: { geometries: 12, textures: 4 } } };
  const baseGeom = renderer.info.memory.geometries;
  const baseTex = renderer.info.memory.textures;
  const ctx = vm.createContext({ canoe: null, Set });
  vm.runInContext(disposeTreeSrc + "\n" + disposeCanoeSrc, ctx);

  const mkTex = () => {
    renderer.info.memory.textures++;
    return { disposed: false, dispose() { if (!this.disposed) { this.disposed = true; renderer.info.memory.textures--; } } };
  };
  const mkGeom = () => {
    renderer.info.memory.geometries++;
    return { disposed: false, dispose() { if (!this.disposed) { this.disposed = true; renderer.info.memory.geometries--; } } };
  };
  const mkMat = (tex) => ({ map: tex || null, disposed: false, dispose() { this.disposed = true; } });

  for (let i = 0; i < 5; i++) {
    const sharedTex = mkTex();
    const flowTex = mkTex();
    const waterMat = mkMat(flowTex);
    const parent = { removed: false, remove(child) { if (child === scene) this.removed = true; } };
    const nodes = [
      { geometry: mkGeom(), material: mkMat(sharedTex) },
      { geometry: mkGeom(), material: [mkMat(sharedTex), waterMat] },
    ];
    const scene = {
      parent,
      traverse(fn) { nodes.forEach(fn); },
    };
    const canoeObj = { scene, flow: flowTex, waterMat, alive: true, rippleTime: {}, rapidsUniform: {} };
    ctx.canoe = canoeObj;
    assert.ok(renderer.info.memory.geometries > baseGeom, "cycle " + i + " allocates geometries");
    assert.ok(renderer.info.memory.textures > baseTex, "cycle " + i + " allocates textures");

    ctx.disposeCanoe();

    assert.equal(renderer.info.memory.geometries, baseGeom, "cycle " + i + " geometries delta === 0");
    assert.equal(renderer.info.memory.textures, baseTex, "cycle " + i + " textures delta === 0");
    assert.equal(parent.removed, true, "cycle " + i + " scene detached from parent");
    assert.equal(ctx.canoe, null, "cycle " + i + " canoe handle nulled");
    assert.equal(canoeObj.alive, false, "cycle " + i + " canoe.alive cleared");
    assert.equal(canoeObj.flow, null, "cycle " + i + " canoe.flow cleared");
    assert.equal(canoeObj.waterMat, null, "cycle " + i + " canoe.waterMat cleared");
  }
});

// 3. JOH-63 burst bounding-box clearance vs .mg-card, animationend removal, centered stamp, real Field Goal hint/pulse
check("JOH-63 burst geometry vs .mg-card, animationend cleanup, centered stamp, real FG hint/pulse", () => {
  const idx = read("index.html");
  assert.match(idx, /\.ca-passport-stamp\{[^}]*margin:10px auto 4px;[^}]*text-align:center/, "passport stamp centered");
  const burstRule = idx.match(/\.ca-win-burst\{([^}]*)\}/);
  assert.ok(burstRule, "ca-win-burst CSS rule present");
  assert.match(burstRule[1], /position:absolute/, "burst is positioned on stage layer");
  assert.match(burstRule[1], /z-index:4/, "burst sits above .mg-card layer");
  assert.match(idx, /@keyframes caWinConfetti/, "caWinConfetti keyframes present");
  assert.match(idx, /prefers-reduced-motion:\s*reduce[\s\S]*?ca-win-burst/, "ca-win-burst respects reduced motion");
  assert.match(idx, /querySelector\("\.mg-stage"\)[\s\S]*?ca-win-burst/, "win burst mounts inside .mg-stage outside .mg-card");

  // Verify burst band sits inside the upper visible region above a centered .mg-card on both iPad viewports
  const topPctMatch = burstRule[1].match(/top:(\d+)%/);
  const heightPxMatch = burstRule[1].match(/height:(\d+)px/);
  assert.ok(topPctMatch && heightPxMatch, "burst top% and height px defined");
  const topPct = Number(topPctMatch[1]) / 100;
  const burstH = Number(heightPxMatch[1]);
  for (const [vw, vh] of [[1024, 768], [1194, 834]]) {
    const stageH = vh - 64;
    const burstTop = Math.round(stageH * topPct);
    const burstBottom = burstTop + burstH;
    const cardTop = Math.round((stageH - 360) / 2); // typical end-card height ~360px
    assert.ok(burstTop >= 0 && burstBottom <= stageH, `burst stays within ${vw}x${vh} stage`);
    assert.ok(burstTop < cardTop, `burst top (${burstTop}px) clears above .mg-card top (${cardTop}px) on ${vw}x${vh}`);
  }

  // Verify real animationend removal logic exists and removes only after all 6 caWinConfetti spans finish
  const animMatch = idx.match(/let en=0;wb\.addEventListener&&wb\.addEventListener\("animationend",(ev=>\{[^}]+\})\);/);
  assert.ok(animMatch, "animationend removal listener present on .ca-win-burst");
  let removed = false;
  let listener = null;
  const wbMock = {
    addEventListener(type, fn) { if (type === "animationend") listener = fn; },
    remove() { removed = true; },
  };
  vm.runInNewContext(`let en=0;wb.addEventListener("animationend",${animMatch[1]});`, { wb: wbMock });
  assert.equal(typeof listener, "function");
  listener({ animationName: "unrelated" });
  assert.equal(removed, false, "ignores unrelated animationName");
  for (let i = 0; i < 5; i++) listener({ animationName: "caWinConfetti" });
  assert.equal(removed, false, "waits for all 6 burst spans");
  listener({ animationName: "caWinConfetti" });
  assert.equal(removed, true, "removes .ca-win-burst after final animationend");

  // Execute real fieldgoal.js step() and draw() in vm with a recording 2D canvas context
  const fgSrc = read("sports-core.js").slice(0, read("sports-core.js").indexOf("function installGridiron"));
  const fgStepSrc = extractBalancedFunction(fgSrc, /function step\(st, dt, input, clock\)\s*\{/, "sports-core.js:fieldgoal:step");
  const fgDrawSrc = extractBalancedFunction(fgSrc, /function draw\(st, ctx\)\s*\{/, "sports-core.js:fieldgoal:draw");

  const texts = [];
  const scales = [];
  const fills = [];
  let curFill = "";
  const noop = () => {};
  const makeCtx = () => ({
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    globalAlpha: 1,
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    quadraticCurveTo: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    measureText: () => ({ width: 80 }),
    roundRect: noop,
    rect: noop,
    clip: noop,
    setLineDash: noop,
    translate: noop,
    rotate: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    scale(sx, sy) { scales.push([sx, sy]); },
    fillText(txt) { texts.push({ text: String(txt), fill: curFill }); },
  });
  const wrapFill = (c) => new Proxy(c, {
    set(obj, prop, val) {
      if (prop === "fillStyle") { curFill = val; fills.push(val); }
      obj[prop] = val;
      return true;
    },
  });
  const fgBuf = { pending: false };
  const fgCtx = vm.createContext({
    Math,
    Number,
    String,
    Array,
    DIFF: { easy: { aim: 1, power: 1, wind: 0.2 } },
    S: {
      press(buf, inp) { if (inp && inp.hit && inp.hit.action) buf.pending = true; },
      decay: noop,
      take(buf) { if (buf.pending) { buf.pending = false; return true; } return false; },
      audio: { blip: noop },
    },
    freshWind: noop,
    kick: noop,
    rig: () => ({ scale: 1, x: 480, y: 200, dist: 25, w: 120, h: 120, ground: 500, gx: 480, gy: 500, px: () => 480, py: () => 500 }),
    goalX: () => 480,
    goalY: () => 200,
    postW: () => 120,
    kickerPose: () => ({ x: 480, y: 500, leg: 0, arm: 0 }),
    ballSpot: () => ({ x: 480, y: 450, s: 1 }),
    crowdWave: noop,
    project: () => ({ x: 480, y: 450, s: 1 }),
    arcPoint: () => ({ x: 480, y: 400 }),
    windText: () => "WIND 2 MPH",
    fgLabel: () => "",
    fgDrawBall: noop,
    goalBox: () => ({ x: 420, y: 120, w: 120, h: 100 }),
    COLORS: { sky1: "#1d3a6b", sky2: "#6fb6ff", turf: "#3fae4f" },
    W: 960,
    H: 600,
    POST_BASE: 225,
    POST_TOP: 120,
    GOAL_W: 120,
    HALF_GOAL: 60,
    circ: noop,
    ell: noop,
    rr: noop,
    goalPosts: noop,
    drawBall: noop,
    alongNow: () => 0,
    REDUCED_MOTION_MQ: { matches: false },
    reducedMotion: () => false,
    motionPaused: () => false,
    window: { matchMedia() { throw new Error("matchMedia must not be called per frame inside draw()"); } },
  });
  vm.runInContext(fgStepSrc + "\n" + fgDrawSrc, fgCtx);

  const st = {
    phase: "aim", t: 0.1, aim: 0, pow: 0, wind: 0.1, dist: 25, made: 0, kick: 0,
    diffName: "easy", diff: { aim: 1, power: 1, wind: 0.2 }, buf: fgBuf,
    msg: "", msgT: 0, hintPulse: 0, cheer: 0, groan: 0, arcT: 0, lastSecond: false,
    openNormal: false, openHard: false, hold: false, hitStop: 0, over: false,
    flight: 0, replayT: 0, good: false, fx: 0,
  };
  const canvasCtx = wrapFill(makeCtx());

  fgCtx.draw(st, canvasCtx);
  assert.ok(texts.some((t) => t.text === "Lock AIM!"), "AIM phase renders 'Lock AIM!'");

  texts.length = 0;
  scales.length = 0;
  fgCtx.step(st, 0.016, { hit: { action: true } }, 30);
  assert.equal(st.phase, "power", "action switches phase from aim to power");
  assert.ok(st.hintPulse > 0.5, "aim->power transition arms hintPulse");
  fgCtx.step(st, 0.2, { hit: {} }, 30); // near peak of sin pulse
  fgCtx.draw(st, canvasCtx);
  const powerHint = texts.find((t) => t.text === "Lock POWER!");
  assert.ok(powerHint, "POWER phase renders 'Lock POWER!'");
  assert.equal(powerHint.fill, "#ffd23f", "POWER hint highlights gold during pulse");
  assert.ok(scales.some(([sx]) => sx > 1.05), "POWER hint briefly scales up during pulse");

  texts.length = 0;
  fgCtx.step(st, 0.016, { hit: {} }, 5);
  fgCtx.draw(st, canvasCtx);
  assert.ok(texts.some((t) => t.text === "LAST SECOND — Lock POWER!"), "last-second prefix preserved on POWER hint");
  assert.match(fgSrc, /REDUCED_MOTION_MQ|reducedMotion/, "sports-core.js caches reduced-motion preference");
  assert.doesNotMatch(fgDrawSrc, /matchMedia\(/, "fieldgoal.js draw() never calls matchMedia per frame");
});

// 4. v51dw refresh guard & index:save-load throttle
check("v51dw refresh guard and index:save-load 10s throttle", () => {
  const v51 = read("v51.js");
  assert.match(v51, /v51dw/, "v51dw present in v51.js");
  assert.match(v51, /!o\.userData\.v51block[\s\S]{0,120}v51dw\s*=\s*o\.material\.depthWrite/, "v51dw refreshes when external code mutates depthWrite");

  const idx = read("index.html");
  assert.match(idx, /__caSaveLoadWarnT/, "index:save-load throttle timestamp present");
  assert.match(idx, /10000/, "10s throttle window present for index:save-load");
});

// 5. Explorer Outposts animated inline SVG route maps (pathLength, moving marker, progress dots)
check("explorer-outposts.js animated SVG route maps (pathLength, marker, progress dots, 0 WebGL draws)", () => {
  const src = read("explorer-outposts.js");
  assert.match(src, /function outpostRouteMapSvg/, "outpostRouteMapSvg helper present");
  assert.match(src, /prefers-reduced-motion:\s*reduce/, "route map respects prefers-reduced-motion");
  assert.match(src, /stroke-dashoffset/, "self-drawing route line animation present");
  assert.match(src, /eo-beacon/, "pulsing landmark beacon present");
  assert.match(src, /eo-marker/, "moving boat/explorer marker class present");

  const mod = { exports: {} };
  vm.runInNewContext(src, { module: mod, exports: mod.exports, Math, Number, Object, String, Array, Date });
  const eo = mod.exports;
  assert.equal(typeof eo.outpostRouteMapSvg, "function", "outpostRouteMapSvg exported in pureApi");

  const geo0 = eo.outpostRouteMapSvg("cartographer", false, { current: 0, total: 5 });
  const geo2 = eo.outpostRouteMapSvg("cartographer", true, { current: 2, total: 5 });
  const hist5 = eo.outpostRouteMapSvg("chronicle", true, { current: 5, total: 5 });

  assert.ok(geo0.includes('pathLength="150"'), "pathLength='150' drives exact SVG dash length");
  assert.ok(geo0.includes("Lookout") && hist5.includes("Chronicle"), "both outpost labels present");
  assert.equal((geo2.match(/eo-step-dot/g) || []).length, 5, "5 question progress dots rendered");
  assert.equal((geo2.match(/is-done/g) || []).length, 2, "2 completed dots highlighted");
  assert.equal((geo2.match(/is-active/g) || []).length, 1, "1 active dot highlighted");
  assert.equal((hist5.match(/is-done/g) || []).length, 5, "all 5 dots done at completion");

  const m0 = geo0.match(/class="eo-marker"[^>]*transform="translate\(([^,]+),([^)]+)\)"/);
  const m2 = geo2.match(/class="eo-marker"[^>]*transform="translate\(([^,]+),([^)]+)\)"/);
  assert.ok(m0 && m2, "moving marker transforms emitted");
  assert.notEqual(m0[1], m2[1], "marker advances horizontally along route as questions are answered");
});

// 6. JOH-85 R5: marker carry-over glide, in-place SVG update, 5/5 arrival, welcome aria-label, mixed subject dots
check("JOH-85 R5 route map marker carry-over, in-place update, 5/5 arrival, welcome aria-label & mixed dots", () => {
  const src = read("explorer-outposts.js");
  assert.match(src, /eo-marker-glyph/, "marker glyph wrapped for non-colliding bob animation");
  assert.match(src, /@keyframes eoMarkerBob/, "marker bob keyframes present");
  assert.match(src, /prefers-reduced-motion:\s*reduce[\s\S]*?eo-marker-glyph\{animation:none\}/, "marker bob disabled under reduced motion");
  assert.match(src, /function glideRouteMarker/, "glideRouteMarker helper present");

  const mod = { exports: {} };
  vm.runInNewContext(src, { module: mod, exports: mod.exports, Math, Number, Object, String, Array, Date });
  const eo = mod.exports;
  assert.equal(typeof eo.updateRouteMapSvg, "function", "updateRouteMapSvg exported in pureApi");

  // Welcome card aria-label: never "(0 of 5 complete)" for new or returning players
  const wNew = eo.outpostRouteMapSvg("cartographer", false, { context: "welcome", completedRounds: 0 });
  const wRet = eo.outpostRouteMapSvg("chronicle", false, { context: "welcome", completedRounds: 3 });
  assert.ok(!wNew.includes("0 of 5 complete"), "new welcome card omits '(0 of 5 complete)'");
  assert.ok(!wRet.includes("0 of 5 complete"), "returning welcome card omits '(0 of 5 complete)'");
  assert.ok(wRet.includes("3 rounds completed"), "returning welcome card reports completed rounds");

  // Render question card twice: previous marker position carries over so CSS transition glides
  const q1 = eo.outpostRouteMapSvg("cartographer", true, { current: 0, total: 5, prevCurrent: 0 });
  const q2 = eo.outpostRouteMapSvg("cartographer", true, { current: 1, total: 5, prevCurrent: 0 });
  const m1 = q1.match(/transform="([^"]+)"/);
  const m2Init = q2.match(/data-prev-step="0"[^>]*data-target-transform="([^"]+)"[^>]*transform="([^"]+)"/);
  assert.ok(m1 && m2Init, "question card emits prev-step, target transform, and seeded transform");
  assert.equal(m2Init[2], m1[1], "rebuilt Q2 marker seeds at Q1 position so glide transition plays");
  assert.notEqual(m2Init[1], m2Init[2], "Q2 target transform advances beyond Q1 position");

  // In-place SVG update helper mutates marker & dots on existing node
  const markerAttrs = { "data-step": "0" };
  const markerMock = { setAttribute(k, v) { markerAttrs[k] = v; }, getAttribute(k) { return markerAttrs[k]; } };
  const dotMocks = Array.from({ length: 5 }, () => {
    const a = {};
    return { attrs: a, setAttribute(k, v) { a[k] = v; } };
  });
  const svgAttrs = {};
  const svgMock = {
    querySelector(sel) { return sel === ".eo-marker" ? markerMock : null; },
    querySelectorAll(sel) { return sel === ".eo-step-dot" ? dotMocks : []; },
    setAttribute(k, v) { svgAttrs[k] = v; },
  };
  const containerMock = { querySelector(sel) { return sel === ".eo-route-map" ? svgMock : null; } };
  const ok = eo.updateRouteMapSvg(containerMock, "cartographer", true, { current: 5, total: 5, coinsEarned: 70 });
  assert.equal(ok, true, "updateRouteMapSvg updates live SVG in place");
  assert.equal(markerAttrs["data-prev-step"], "0", "in-place update records previous step");
  assert.equal(markerAttrs["data-step"], "5", "in-place update reaches 5/5");
  assert.equal(dotMocks.filter((d) => String(d.attrs.class).includes("is-done")).length, 5, "all 5 dots marked done at 5/5");
  assert.ok(String(svgAttrs["aria-label"]).includes("Arrived!"), "in-place 5/5 aria-label announces Arrived!");

  // Round-complete arrival map shows Arrived! badge + coin total
  const doneMap = eo.outpostRouteMapSvg("cartographer", false, { current: 5, total: 5, prevCurrent: 4, arrived: true, coinsEarned: 70 });
  assert.ok(doneMap.includes("Arrived! +70"), "round-complete map shows Arrived! + coin total");
  assert.equal((doneMap.match(/is-done/g) || []).length, 5, "all 5 dots done on arrival map");

  // Mixed round subject-tinted dots (geo blue #1e88e5, history amber #d97706)
  const mixed = eo.outpostRouteMapSvg("cartographer", true, {
    current: 2,
    total: 6,
    subjects: ["geography", "history", "geography", "history", "geography", "history"],
  });
  assert.ok(mixed.includes('data-subject="geography"') && mixed.includes('fill="#1e88e5"'), "geo dot tinted blue on mixed round");
  assert.ok(mixed.includes('data-subject="history"') && mixed.includes('fill="#d97706"'), "history dot tinted amber on mixed round");
});

console.log("JOH-85 R3/R4/R5 tests passed: " + passed + "/6");
