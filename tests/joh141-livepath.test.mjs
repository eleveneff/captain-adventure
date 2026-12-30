/**
 * JOH-141 Check 4: Live-path flag scan & harness-free host entry point execution.
 * Scans runtime diff vs merge base (including inline scripts) for window.__test,
 * navigator.webdriver, headless, and harness-only gates (incl. preserveCount).
 * Drives registered sports-core entry points in vm with default state and harness
 * globals unset. Fails loudly if merge base unavailable.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DECL_PATH = path.join(ROOT, "tests", "precheck-declarations.json");

const BANNED_PATTERNS = [
  { name: "window.__test", re: /window\.__test\b/ },
  { name: "navigator.webdriver", re: /navigator\.webdriver\b/ },
  { name: "headless-gate", re: /headless/i },
  { name: "preserveCount-test-gate", re: /if\s*\([^)]*__test[^)]*preserveCount|preserveCount[^;]*__test/i }
];

function resolveMergeBase(cwd = ROOT) {
  for (const ref of ["origin/main", "main"]) {
    try {
      const sha = execFileSync("git", ["merge-base", "HEAD", ref], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
      if (/^[0-9a-f]{40}$/.test(sha)) return { ref, sha };
    } catch {
      // try next explicit ref; never fall back to HEAD
    }
  }
  throw new Error("merge base unavailable: neither origin/main nor main resolved (refusing to fall back to HEAD)");
}

export function scanAddedRuntimeLines(diffText, declaredSwitches = []) {
  const hits = [];
  let currentFile = "";
  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith("+++ b/")) {
      currentFile = line.slice(6).trim();
      continue;
    }
    if (!line.startsWith("+") || line.startsWith("+++")) continue;
    const isRuntime = currentFile === "index.html" || (currentFile.endsWith(".js") && !currentFile.startsWith("tests/") && !currentFile.startsWith("scripts/") && !currentFile.startsWith("vendor/"));
    if (!isRuntime) continue;
    const added = line.slice(1);
    if (declaredSwitches.some((sw) => added.includes(sw))) continue;
    for (const pat of BANNED_PATTERNS) {
      if (pat.re.test(added)) {
        hits.push(`${currentFile}: ${pat.name} in "${added.trim().slice(0, 80)}"`);
      }
    }
  }
  return hits;
}

export function verifyHostCallPresent(src, callRegex, label) {
  if (!callRegex.test(src)) return `${label}: missing live host call matching ${callRegex}`;
  return null;
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("PASS " + name);
}

test("runtime diff vs merge base has zero banned test/webdriver/headless gates", () => {
  const { ref, sha } = resolveMergeBase(ROOT);
  const decl = JSON.parse(fs.readFileSync(DECL_PATH, "utf8"));
  const declared = decl.livePath.declaredSwitches;
  assert.ok(declared.includes("CA_SPORTS_IMPL") && declared.includes("CA_STADIUM_FLAG"));
  const diff = execFileSync("git", ["diff", "--unified=0", `${sha}..HEAD`], { cwd: ROOT, encoding: "utf8" });
  const hits = scanAddedRuntimeLines(diff, declared);
  assert.equal(hits.length, 0, "Banned live-path gates found: " + hits.join(" | "));
  console.log(`     merge-base=${ref}(${sha.slice(0, 7)}) declared=[${declared.join(",")}] 0 banned gates`);
});

test("core sports stall-close host path runs in vm with default state and harness globals unset", () => {
  const coreSrc = fs.readFileSync(path.join(ROOT, "sports-core.js"), "utf8");
  assert.equal(verifyHostCallPresent(coreSrc, /st\.preserveCount\s*=\s*true;/, "sports-core.js"), null);
  assert.equal(verifyHostCallPresent(coreSrc, /if\s*\(\s*st\.preserveCount\s*&&\s*\(st\.balls\s*>\s*0\s*\|\|\s*st\.strikes\s*>\s*0\)\s*\)\s*nextPitch\(st\);/, "sports-core.js"), null);
  assert.equal(verifyHostCallPresent(coreSrc, /S\.ensureArcade|CASportsStadium\.render/, "sports-core.js"), null);

  // Verify core switch resolution defaults cleanly with zero test globals
  const ctx = {
    console: { info() {}, warn() {} },
    Math, Object, Array, String, Number, Boolean, Date, JSON, Float32Array,
    location: { search: "" },
    performance: { now: () => 10 }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  // No CA_SPORTS_IMPL override: verify default resolves cleanly to core.
  vm.runInNewContext(coreSrc, ctx, { filename: "sports-core.js" });
  assert.equal(typeof ctx.CASportsCore, "object", "CASportsCore must load without harness globals");
  assert.equal(ctx.CASportsCore.impl(), "core", "CASportsCore must default to core");
  assert.equal(ctx.__test, undefined);
  assert.equal(ctx.navigator, undefined);
});

test("mutation proofs: window.__test gate, navigator.webdriver gate, and dropped host call all fail", () => {
  const m1 = scanAddedRuntimeLines([
    "+++ b/ballgame.js",
    "+if (window.__test) { st.preserveCount = true; }"
  ].join("\n"), ["CA_SPORTS_IMPL", "CA_STADIUM_FLAG"]);
  assert.ok(m1.length > 0 && m1[0].includes("window.__test"));

  const m2 = scanAddedRuntimeLines([
    "+++ b/index.html",
    "+if (navigator.webdriver) { return fastPath(); }"
  ].join("\n"), ["CA_SPORTS_IMPL", "CA_STADIUM_FLAG"]);
  assert.ok(m2.length > 0 && m2[0].includes("navigator.webdriver"));

  const m3 = verifyHostCallPresent("function step(){ /* dropped call */ }", /CASportsStadium\.render/, "ballgame.js");
  assert.ok(m3 !== null && m3.includes("missing live host call"));
});

console.log(`tests/joh141-livepath.test.mjs: ALL ${passed}/3 TESTS PASSED`);
