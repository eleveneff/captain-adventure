/**
 * Shared club colors for Gridiron Blitz and baseball.
 * Run: node tests/team-colors.mjs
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
for (const file of ["arcade/teamColors.js", "sports-feel.js", "gridiron.js", "homerun.js", "ballgame.js", "ballpark3d.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}
const { CATeamColors, CASports, CAGridiron, CAHomeRun, CABallgame, CABallpark3D } = context;

const FIELDS = ["name", "short", "primary", "secondary", "helmet", "number", "pants"];
const ids = CATeamColors.ids();
check("eight clubs share one table", ids.length === 8 && ids.length === CASports.CLUBS.length, ids.join(","));

const primaries = [];
ids.forEach((id) => {
  const k = CATeamColors.kit(id);
  const club = CASports.club(id);
  const complete = FIELDS.every((f) => typeof k[f] === "string" && k[f].length > 0);
  const hexes = ["primary", "secondary", "helmet", "number", "pants"].every((f) => /^#[0-9a-f]{6}$/.test(k[f]));
  check(id + " has a complete scheme", complete && hexes, JSON.stringify(k));
  check(id + " keeps its name", k.name === club.name && k.short === club.short && club.jersey === k.primary && club.helmet === k.helmet && club.number === k.number && club.pants === k.pants && club.trim === k.secondary);
  check(id + " numbers read on the jersey", CATeamColors.contrast(k.primary, k.number) >= 4.5, CATeamColors.contrast(k.primary, k.number).toFixed(2));
  primaries.push(k.primary.toLowerCase());
});
check("no two clubs share a primary", new Set(primaries).size === primaries.length, primaries.join(" "));

let closest = 99;
let closestPair = "";
for (let i = 0; i < ids.length; i++) {
  for (let j = i + 1; j < ids.length; j++) {
    const d = CATeamColors.apart(CATeamColors.kit(ids[i]).primary, CATeamColors.kit(ids[j]).primary);
    if (d < closest) {
      closest = d;
      closestPair = ids[i] + "/" + ids[j];
    }
  }
}
check("every matchup's jerseys stay apart", closest >= 0.2, closestPair + " " + closest.toFixed(3));

function rgbNear(rgb, hex) {
  const n = parseInt(hex.slice(1), 16);
  const e = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  return rgb && Math.abs(rgb[0] - e[0]) < 0.002 && Math.abs(rgb[1] - e[1]) < 0.002 && Math.abs(rgb[2] - e[2]) < 0.002;
}
function meshIs(kitRgb, scheme) {
  return rgbNear(kitRgb.jersey, scheme.primary) && rgbNear(kitRgb.pants, scheme.pants) && rgbNear(kitRgb.helmet, scheme.helmet) && rgbNear(kitRgb.number, scheme.number);
}

function gridMatch(home, away, label) {
  const st = CAGridiron.create({ team: home, visitor: away, seed: 3 });
  const hk = CATeamColors.kit(home);
  const ak = CATeamColors.kit(away);
  const off = st.players.filter((p) => p.side === "o");
  const def = st.players.filter((p) => p.side === "d");
  const offOk = off.length === 9 && off.every((p) => p.color === hk.primary && p.helmet === hk.helmet && p.pants === hk.pants && p.numInk === hk.number && p.trim === hk.secondary);
  const defOk = def.length === 9 && def.every((p) => p.color === ak.primary && p.helmet === ak.helmet && p.pants === ak.pants && p.numInk === ak.number && p.trim === ak.secondary);
  check(label + " blitz kits match the clubs on the field", offOk && defOk, "off " + off.length + " def " + def.length);
  const hud = CAGridiron.hudColors(st);
  check(label + " blitz HUD uses those colors", hud.player.fill === hk.primary && hud.player.ink === hk.number && hud.cpu.fill === ak.primary && hud.cpu.ink === ak.number);
  st.offense = "cpu";
  CAGridiron.paintRoster(st);
  const flipped = st.players.filter((p) => p.side === "o").every((p) => p.color === ak.primary) && st.players.filter((p) => p.side === "d").every((p) => p.color === hk.primary);
  check(label + " blitz follows a change of possession", flipped);
  CAGridiron.paintRoster(st);
  const again = st.players.filter((p) => p.side === "o").every((p) => p.color === ak.primary && p.numInk === ak.number);
  check(label + " blitz rematch keeps the same kits", again);
}

gridMatch("gulls", "gladiators", "gulls-gladiators");
gridMatch("torches", "rockets", "torches-rockets");

const switched = CAGridiron.create({ team: "gulls", visitor: "gladiators", seed: 1 });
switched.playerClub = CASports.club("coconuts");
switched.cpuClub = CASports.club("outlaws");
CAGridiron.paintRoster(switched);
const coco = CATeamColors.kit("coconuts");
const law = CATeamColors.kit("outlaws");
check(
  "switching clubs repaints the blitz field",
  switched.players.filter((p) => p.side === "o").every((p) => p.color === coco.primary && p.pants === coco.pants) &&
    switched.players.filter((p) => p.side === "d").every((p) => p.color === law.primary && p.helmet === law.helmet)
);
const switchHud = CAGridiron.hudColors(switched);
check("switching clubs repaints the blitz HUD", switchHud.player.fill === coco.primary && switchHud.cpu.fill === law.primary);

function ballMatch(home, away, label) {
  const hk = CATeamColors.kit(home);
  const ak = CATeamColors.kit(away);
  const st = CABallgame.create({ team: home, visitor: away, seed: 2 });
  st.phase = "pitch";
  st.half = "top";
  let mats = CABallpark3D.materials(st);
  check(label + " top: pitcher wears the home kit and the batter wears the visitor", mats.mode === "plate" && meshIs(mats.pitcher, hk) && meshIs(mats.batter, ak), mats.pitcherId + " / " + mats.batterId);
  st.half = "bot";
  st.phase = "bat";
  mats = CABallpark3D.materials(st);
  check(label + " bottom: the home club is now the batter", mats.mode === "plate" && meshIs(mats.batter, hk) && meshIs(mats.pitcher, ak));
  st.phase = "live";
  st.cam = "follow";
  mats = CABallpark3D.materials(st);
  check(label + " in the field the defense stays the visiting club", mats.mode === "field" && meshIs(mats.fielders, ak) && meshIs(mats.batter, hk) && meshIs(mats.runners, hk));
  const hud = CABallgame.hudColors(st);
  check(label + " baseball HUD matches the clubs", hud.home.fill === hk.primary && hud.home.ink === hk.number && hud.away.fill === ak.primary && hud.away.ink === ak.number);
  const derby = CAHomeRun.create({ team: home, visitor: away, seed: 2 });
  const uni = CAHomeRun.uniforms(derby);
  check(label + " derby wears the same two schemes", uni.batter.primary === hk.primary && uni.batter.pants === hk.pants && uni.batter.number === hk.number && uni.field.primary === ak.primary && uni.field.helmet === ak.helmet && uni.field.pants === ak.pants);
}

ballMatch("gulls", "gladiators", "gulls-gladiators");
ballMatch("torches", "rockets", "torches-rockets");

const moved = CABallgame.create({ team: "gulls", visitor: "gladiators", seed: 8 });
moved.clubId = "explorers";
moved.oppId = "minutemen";
moved.phase = "pitch";
moved.half = "top";
const movedMats = CABallpark3D.materials(moved);
check(
  "switching the baseball matchup repaints the meshes",
  meshIs(movedMats.pitcher, CATeamColors.kit("explorers")) && meshIs(movedMats.batter, CATeamColors.kit("minutemen"))
);
const movedHud = CABallgame.hudColors(moved);
check("switching the baseball matchup repaints the HUD", movedHud.home.fill === "#4c1d95" && movedHud.away.fill === "#0e7490");

const same = CABallgame.create({ team: "explorers", visitor: "minutemen", seed: 8 });
same.phase = "pitch";
same.half = "top";
const rematch = CABallpark3D.materials(same);
check("a baseball rematch keeps the mesh colors", meshIs(rematch.pitcher, CATeamColors.kit("explorers")) && meshIs(rematch.batter, CATeamColors.kit("minutemen")));

function recordBody(p, frame) {
  const ops = [];
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    ellipse() {},
    arc() {},
    arcTo() {},
    translate() {},
    scale() {},
    setLineDash() {},
    fill() { ops.push({ op: "fill", style: String(ctx.fillStyle).toLowerCase() }); },
    stroke() { ops.push({ op: "stroke", style: String(ctx.strokeStyle).toLowerCase(), w: ctx.lineWidth }); },
    fillRect(x, y, w, h) { ops.push({ op: "rect", style: String(ctx.fillStyle).toLowerCase(), w: w, h: h }); },
    fillText() {},
    strokeText() {},
    measureText() { return { width: 20 }; }
  };
  CAGridiron.paintBody(ctx, p, frame);
  return ops;
}
function expectSolidJersey(st, side, scheme, label) {
  const poses = [
    ["crouch", -1, side === "o" ? "ol" : "dl"],
    ["ready", -2, side === "o" ? "qb" : "lb"],
    ["run", 0, side === "o" ? "wr" : "cb"]
  ];
  poses.forEach(function (pose) {
    const p = st.players.find((pl) => pl.side === side && pl.role === pose[2]);
    const ops = recordBody(p, pose[1]);
    const primary = scheme.primary.toLowerCase();
    const torso = ops.some((o) => o.op === "rect" && o.style === primary && o.w >= 28 && o.h >= 20);
    const sleeve = ops.some((o) => o.op === "stroke" && o.style === primary && o.w >= 7);
    check(label + " " + pose[0] + " jersey is the solid primary", torso && sleeve, primary);
  });
}
const paintGame = CAGridiron.create({ team: "gulls", visitor: "gladiators", seed: 3 });
expectSolidJersey(paintGame, "o", CATeamColors.kit("gulls"), "gulls offense");
expectSolidJersey(paintGame, "d", CATeamColors.kit("gladiators"), "gladiators defense");
paintGame.offense = "cpu";
CAGridiron.paintRoster(paintGame);
expectSolidJersey(paintGame, "o", CATeamColors.kit("gladiators"), "gladiators on offense");
expectSolidJersey(paintGame, "d", CATeamColors.kit("gulls"), "gulls on defense");
const torchGame = CAGridiron.create({ team: "torches", visitor: "rockets", seed: 4 });
expectSolidJersey(torchGame, "o", CATeamColors.kit("torches"), "torches offense");
expectSolidJersey(torchGame, "d", CATeamColors.kit("rockets"), "rockets defense");

const catchTop = CABallgame.create({ team: "gulls", visitor: "gladiators", seed: 2 });
catchTop.phase = "pitch";
catchTop.half = "top";
const topMats = CABallpark3D.materials(catchTop);
check("top: the catcher wears the fielding club", meshIs(topMats.catcher, CATeamColors.kit("gulls")) && topMats.catcher.primary === topMats.pitcher.primary);
catchTop.half = "bot";
const botMats = CABallpark3D.materials(catchTop);
check("bottom: the catcher wears the fielding club", meshIs(botMats.catcher, CATeamColors.kit("gladiators")) && botMats.catcher.primary === botMats.fielders.primary);
const catchSwitch = CABallgame.create({ team: "torches", visitor: "rockets", seed: 5 });
catchSwitch.phase = "pitch";
catchSwitch.half = "top";
check("a new fielding club repaints the catcher", meshIs(CABallpark3D.materials(catchSwitch).catcher, CATeamColors.kit("torches")));

const failed = failures.filter((f) => !f.ok);
console.log(`\n${failures.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
