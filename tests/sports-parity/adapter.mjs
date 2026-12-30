/**
 * Selects the sports implementation under test.
 *   JOH-128 PR 4: core (CASportsCore) is the default and only shipped path.
 */
import { createWorld, ROOT } from "./harness.mjs";
import fs from "node:fs";
import path from "node:path";

export function sportsImpl() {
  const raw = String(process.env.CA_SPORTS_IMPL || "core").toLowerCase();
  if (raw !== "core") {
    throw new Error("CA_SPORTS_IMPL must be core (legacy module bodies removed in JOH-128 PR 4), got " + raw);
  }
  return raw;
}

export function loadSports(opts = {}) {
  const impl = sportsImpl();
  const world = createWorld(opts);
  const corePath = process.env.CA_SPORTS_CORE || "sports-core.js";
  const abs = path.isAbsolute(corePath) ? corePath : path.join(ROOT, corePath);
  if (!fs.existsSync(abs)) {
    throw new Error("sports-core.js not found at " + abs);
  }
  world.load("arcade/teamColors.js");
  world.load("sports-feel.js");
  world.load(path.relative(ROOT, abs));
  world.load("ballpark3d.js");
  world.load("sports-stadium.js");
  if (!world.window.CASportsCore) {
    throw new Error("core impl did not install CASportsCore");
  }
  if (world.window.CASportsCore.impl() !== "core") {
    throw new Error("CASportsCore did not default to core");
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
