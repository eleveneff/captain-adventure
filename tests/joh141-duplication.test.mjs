/**
 * JOH-141 Check 3: Locked duplication % check (JOH-144 / JOH-142 formula).
 * Formula: all trimmed non-blank lines (keep comments, braces, case; no >3-char filter;
 * 1-to-1 unused line match vs merge base; 100 * matched / new nonblank, 2 decimals).
 * Fails loudly if merge base (origin/main or main) is unavailable (never falls back to HEAD).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DECL_PATH = path.join(ROOT, "tests", "precheck-declarations.json");

export function nonBlankLines(src) {
  return String(src).split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
}

export function measureDuplication(newSrc, baseSrc) {
  const newLines = nonBlankLines(newSrc);
  const baseCounts = new Map();
  for (const line of nonBlankLines(baseSrc)) {
    baseCounts.set(line, (baseCounts.get(line) || 0) + 1);
  }
  let matched = 0;
  for (const line of newLines) {
    const avail = baseCounts.get(line) || 0;
    if (avail > 0) {
      matched++;
      baseCounts.set(line, avail - 1);
    }
  }
  const pct = newLines.length ? Number(((100 * matched) / newLines.length).toFixed(2)) : 0;
  return { matched, total: newLines.length, pct };
}

export function resolveMergeBase(cwd = ROOT) {
  const candidates = ["origin/main", "main"];
  for (const ref of candidates) {
    try {
      const sha = execFileSync("git", ["merge-base", "HEAD", ref], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
      if (/^[0-9a-f]{40}$/.test(sha)) return { ref, sha };
    } catch {
      // try next explicit base ref; never fall back to HEAD
    }
  }
  throw new Error("merge base unavailable: neither origin/main nor main resolved via git merge-base (refusing to fall back to HEAD)");
}

export function evaluateDeclarations(pairs, threshold, getFileSrc) {
  const failures = [];
  for (const pair of pairs) {
    const { newFile, baseFile, declaredPct, deletionTicket } = pair;
    const newSrc = getFileSrc(newFile);
    const baseSrc = getFileSrc(baseFile);
    const m = measureDuplication(newSrc, baseSrc);
    if (m.pct > threshold) {
      if (typeof declaredPct !== "number" || !deletionTicket || !String(deletionTicket).trim()) {
        failures.push(`${newFile} vs ${baseFile}: ${m.pct.toFixed(2)}% > ${threshold}% without declaredPct + deletionTicket`);
      } else if (Math.abs(m.pct - declaredPct) > 0.001) {
        failures.push(`${newFile} vs ${baseFile}: measured ${m.pct.toFixed(2)}% != declared ${declaredPct.toFixed(2)}%`);
      }
    }
  }
  return { ok: failures.length === 0, failures };
}

function listAddedRuntimeFiles(baseSha) {
  const out = execFileSync("git", ["diff", "--name-only", "--diff-filter=A", `${baseSha}..HEAD`], { cwd: ROOT, encoding: "utf8" });
  return out.split(/\r?\n/).map((s) => s.trim()).filter((f) => f && f.endsWith(".js") && !f.startsWith("tests/") && !f.startsWith("scripts/") && !f.startsWith("vendor/"));
}

function listExistingRuntimeFiles(baseSha) {
  const out = execFileSync("git", ["ls-tree", "--name-only", baseSha], { cwd: ROOT, encoding: "utf8" });
  return out.split(/\r?\n/).map((s) => s.trim()).filter((f) => f && f.endsWith(".js"));
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("PASS " + name);
}

test("formula self-tests & mutation proofs (5/10=50.00%, repeated lines 1-to-1, wrong %/missing ticket, valid declaration)", () => {
  // Mutation 1: 5/10 = 50.00% fails undeclared
  const base10 = ["{", "}", "a", "b", "c", "1", "2", "3", "4", "5"].join("\n");
  const new10 = ["{", "}", "a", "b", "c", "x1", "x2", "x3", "x4", "x5"].join("\n");
  const m1 = measureDuplication(new10, base10);
  assert.equal(m1.matched, 5);
  assert.equal(m1.total, 10);
  assert.equal(m1.pct, 50.00);
  assert.equal(evaluateDeclarations([{ newFile: "n.js", baseFile: "b.js" }], 40, (f) => f === "n.js" ? new10 : base10).ok, false);

  // Mutation 2: repeated lines cannot over-match (1-to-1 unused line match)
  const mRep = measureDuplication(["}", "}", "}", "}"].join("\n"), "}");
  assert.equal(mRep.matched, 1);
  assert.equal(mRep.total, 4);
  assert.equal(mRep.pct, 25.00);

  // Mutation 3: wrong declared % fails
  const wrongPct = evaluateDeclarations(
    [{ newFile: "n.js", baseFile: "b.js", declaredPct: 49.99, deletionTicket: "JOH-128" }],
    40,
    (f) => f === "n.js" ? new10 : base10
  );
  assert.equal(wrongPct.ok, false);

  // Mutation 4: missing deletion ticket fails
  const noTicket = evaluateDeclarations(
    [{ newFile: "n.js", baseFile: "b.js", declaredPct: 50.00 }],
    40,
    (f) => f === "n.js" ? new10 : base10
  );
  assert.equal(noTicket.ok, false);

  // Valid declaration passes
  const good = evaluateDeclarations(
    [{ newFile: "n.js", baseFile: "b.js", declaredPct: 50.00, deletionTicket: "JOH-128" }],
    40,
    (f) => f === "n.js" ? new10 : base10
  );
  assert.equal(good.ok, true);
});

test("declared legacy/core sports pairs match live measurements & merge base resolves loudly", () => {
  const { ref, sha } = resolveMergeBase(ROOT);
  const decl = JSON.parse(fs.readFileSync(DECL_PATH, "utf8"));
  const threshold = decl.standards.duplicationThresholdPct;
  const pairs = decl.duplication.pairs;
  const res = evaluateDeclarations(pairs, threshold, (f) => fs.readFileSync(path.join(ROOT, f), "utf8"));
  assert.equal(res.ok, true, res.failures.join(" | "));

  // Check any newly added runtime files vs existing runtime files at merge base
  const added = listAddedRuntimeFiles(sha);
  const existing = listExistingRuntimeFiles(sha);
  const declaredNew = new Set(pairs.map((p) => p.newFile));
  const undeclaredHits = [];
  for (const nf of added) {
    if (declaredNew.has(nf)) continue;
    const nSrc = fs.readFileSync(path.join(ROOT, nf), "utf8");
    for (const ef of existing) {
      if (ef === nf) continue;
      let eSrc = "";
      try { eSrc = execFileSync("git", ["show", `${sha}:${ef}`], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); }
      catch { continue; }
      const m = measureDuplication(nSrc, eSrc);
      if (m.pct > threshold) {
        undeclaredHits.push(`${nf} vs ${ef}: ${m.pct.toFixed(2)}%`);
      }
    }
  }
  assert.equal(undeclaredHits.length, 0, "Undeclared duplicated runtime files: " + undeclaredHits.join(", "));
  console.log(`     merge-base=${ref}(${sha.slice(0, 7)}) verified ${pairs.length} declared pairs, ${added.length} new runtime files`);
});

console.log(`tests/joh141-duplication.test.mjs: ALL ${passed}/2 TESTS PASSED`);
