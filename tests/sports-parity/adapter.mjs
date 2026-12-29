/**
 * Selects the sports implementation under test.
 *   CA_SPORTS_IMPL=legacy|core   (default: legacy)
 *
 * legacy loads the shipped modules. core is reserved for the CASportsCore
 * rewrite: set CA_SPORTS_IMPL=core and provide sports-core.js (or the path in
 * CA_SPORTS_CORE) that installs the same globals the tests call.
 */
import { createWorld, ROOT } from "./harness.mjs";
import fs from "node:fs";
import path from "node:path";

export function sportsImpl() {
  const raw = String(process.env.CA_SPORTS_IMPL || "legacy").toLowerCase();
  if (raw !== "legacy" && raw !== "core") {
    throw new Error("CA_SPORTS_IMPL must be legacy or core, got " + raw);
  }
  return raw;
}

const LEGACY_FILES = [
  "arcade/teamColors.js",
  "sports-feel.js",
  "gridiron.js",
  "homerun.js",
  "ballpark3d.js",
  "ballgame.js",
  "fieldgoal.js"
];

export function loadSports(opts = {}) {
  const impl = sportsImpl();
  const world = createWorld(opts);
  world.window.CA_SPORTS_IMPL = impl;
  if (impl === "legacy") {
    for (const file of LEGACY_FILES) world.load(file);
  } else {
    const corePath = process.env.CA_SPORTS_CORE || "sports-core.js";
    const abs = path.isAbsolute(corePath) ? corePath : path.join(ROOT, corePath);
    if (!fs.existsSync(abs)) {
      throw new Error(
        "CA_SPORTS_IMPL=core requires " + corePath +
        " (or CA_SPORTS_CORE) exporting the same CASports / CAGridiron / CAHomeRun / CAFieldGoal / CABallgame surface"
      );
    }
    // PR 1 migrates Field Goal onto CASportsCore; Gridiron/HomeRun/Ballgame remain legacy until PR 2/3.
    world.load("arcade/teamColors.js");
    world.load("sports-feel.js");
    world.load(path.relative(ROOT, abs));
    world.load("gridiron.js");
    world.load("homerun.js");
    world.load("ballpark3d.js");
    world.load("ballgame.js");
    world.load("fieldgoal.js");
    if (!world.window.CASportsCore) {
      throw new Error("core impl did not install CASportsCore");
    }
  }
  const w = world.window;
  if (!w.CASports || !w.CAGridiron || !w.CAHomeRun || !w.CAFieldGoal || !w.CABallgame) {
    throw new Error(impl + " impl missing a sports global");
  }
  return {
    impl,
    world,
    CASports: w.CASports,
    CAGridiron: w.CAGridiron,
    CAHomeRun: w.CAHomeRun,
    CAFieldGoal: w.CAFieldGoal,
    CABallgame: w.CABallgame,
    CABallpark3D: w.CABallpark3D || null
  };
}
