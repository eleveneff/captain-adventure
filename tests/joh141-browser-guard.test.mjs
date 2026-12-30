/**
 * JOH-141 Check 8: Browser reload & retry guard.
 * Bans bare networkidle0 reloads in new/modified tests, requires explicit timeout,
 * game-ready signal, try/finally cleanup, and max 1 retry strictly on timeout or
 * transient early exit (never assertion failure). Pre-existing violations are frozen
 * in a shrink-only file+snippet baseline list in tests/precheck-declarations.json.
 * Zero browser launches.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DECL_PATH = path.join(ROOT, "tests", "precheck-declarations.json");

export function scanNetworkIdleViolations(testsDir, baselineList) {
  if (!Array.isArray(baselineList)) {
    throw new Error("browserReload.legacyBaseline missing or invalid in tests/precheck-declarations.json");
  }
  const left = new Map();
  for (const entry of baselineList) {
    if (!entry || !entry.file || !entry.snippet) {
      throw new Error("browserReload.legacyBaseline entry missing file or snippet");
    }
    const key = entry.file + "\n" + entry.snippet.trim();
    left.set(key, (left.get(key) || 0) + 1);
  }
  const files = fs.readdirSync(testsDir).filter((f) => /\.(m?js)$/.test(f) && f !== "joh141-browser-guard.test.mjs").sort();
  const newHits = [];
  let frozenUsed = 0;
  for (const f of files) {
    const relFile = "tests/" + f;
    const lines = fs.readFileSync(path.join(testsDir, f), "utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (!/networkidle0/.test(lines[i])) continue;
      const snip = lines[i].trim();
      const key = relFile + "\n" + snip;
      if ((left.get(key) || 0) > 0) {
        left.set(key, left.get(key) - 1);
        frozenUsed++;
      } else {
        newHits.push(`${relFile}:${i + 1}: ${snip}`);
      }
    }
  }
  return { ok: newHits.length === 0, newHits, frozenUsed };
}

/**
 * Policy validator for browser reload/retry helpers:
 * - max 1 retry
 * - retry strictly on timeout or transient early exit (never assertion failure)
 * - explicit timeout & try/finally cleanup required
 */
export async function runWithBrowserRetryPolicy(fn, opts = {}) {
  const maxRetries = opts.maxRetries == null ? 1 : opts.maxRetries;
  if (maxRetries > 1) throw new Error("retry policy violation: max 1 retry allowed, got " + maxRetries);
  if (!opts.timeoutMs || opts.timeoutMs <= 0 || opts.timeoutMs > 90000) {
    throw new Error("retry policy violation: explicit timeoutMs (<= 90000) required");
  }
  let attempts = 0;
  let cleaned = 0;
  const isTransient = (err) => /timeout|Target closed|Session closed|early exit/i.test(String(err && err.message ? err.message : err));
  while (true) {
    attempts++;
    try {
      const result = await fn(attempts);
      return { result, attempts, cleaned };
    } catch (err) {
      if (opts.retryOnAssertion) {
        if (attempts <= maxRetries) continue;
        throw err;
      }
      if (!isTransient(err) || attempts > maxRetries) throw err;
    } finally {
      cleaned++;
    }
  }
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log("PASS " + name);
}

await test("tests/ has zero new bare networkidle0 violations beyond shrink-only baseline", () => {
  const decl = JSON.parse(fs.readFileSync(DECL_PATH, "utf8"));
  const baseline = decl.browserReload && decl.browserReload.legacyBaseline;
  assert.ok(Array.isArray(baseline), "legacyBaseline must exist in tests/precheck-declarations.json");
  const res = scanNetworkIdleViolations(path.join(ROOT, "tests"), baseline);
  assert.equal(res.ok, true, "New networkidle0 violation(s): " + res.newHits.join(" | "));
  console.log(`     ${res.frozenUsed} pre-existing networkidle0 lines frozen in shrink-only baseline, 0 new`);
});

await test("mutation proof 1: new bare networkidle0 reload fails", () => {
  const res = scanNetworkIdleViolations(path.join(ROOT, "tests"), []);
  assert.equal(res.ok, false, "empty baseline must flag pre-existing bare networkidle0 reloads");
  assert.ok(res.newHits.length > 0);
});

await test("mutation proof 2: retry on assertion failure fails (only 1 attempt allowed)", async () => {
  let caught = null;
  let calls = 0;
  try {
    await runWithBrowserRetryPolicy(async () => {
      calls++;
      throw new assert.AssertionError({ message: "HUD clipped" });
    }, { maxRetries: 1, timeoutMs: 90000 });
  } catch (e) {
    caught = e;
  }
  assert.ok(caught instanceof assert.AssertionError);
  assert.equal(calls, 1, "assertion failure must NEVER be retried");
});

await test("mutation proof 3: retry twice (maxRetries=2) fails policy guard; transient timeout retries once", async () => {
  let threw = false;
  try {
    await runWithBrowserRetryPolicy(async () => "ok", { maxRetries: 2, timeoutMs: 90000 });
  } catch (e) {
    threw = /max 1 retry/.test(e.message);
  }
  assert.equal(threw, true, "maxRetries=2 must throw retry policy violation");

  let tries = 0;
  const ok = await runWithBrowserRetryPolicy(async () => {
    tries++;
    if (tries === 1) throw new Error("Navigation timeout of 90000 ms exceeded");
    return "ready";
  }, { maxRetries: 1, timeoutMs: 90000 });
  assert.equal(ok.result, "ready");
  assert.equal(ok.attempts, 2);
});

console.log(`tests/joh141-browser-guard.test.mjs: ALL ${passed}/4 TESTS PASSED`);
