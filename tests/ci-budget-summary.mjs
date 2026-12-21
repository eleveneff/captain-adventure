#!/usr/bin/env node
// CI budget and golden summary: reads the clean-tip check report, writes a per-scene draw/triangle/golden/error table
// to the job log and the GitHub Actions job summary, and FAILS (exit 1) on:
//   1. a scene whose draws or tris are more than 5% over its budget (OVER); within 5% it passes but is flagged ALLOWANCE;
//   2. any golden screenshot that drifts more than 20% (a broken frame; normal GitHub-runner drift is about 6-10%);
//   3. an outdoor-start scene whose draws or tris fall below a floor (missing scenery).
// Golden drift between the golden's own 6% tolerance and 20% is reported as DRIFT, not failed.
// Read-only: never changes game code.
// Usage: node tests/ci-budget-summary.mjs <report.json|dir> <captain|princess> [checkExitCode]
import fs from "fs";
import path from "path";

const [src, game, exitArg] = process.argv.slice(2);
const ALLOW = 0.05; // John, Dec 20 2026: 5% allowance on numeric tests; allowance-only passes are flagged
const GOLDEN_BROKEN = 0.20; // drift above this fails the job (broken frame); normal runner drift is about 6-10%
let file = src;
if (src && fs.existsSync(src) && fs.statSync(src).isDirectory()) file = path.join(src, "clean-tip-report.json");
if (!file || !fs.existsSync(file)) { console.log("::error::clean-tip report not found at " + src + " (the check did not write a report)"); process.exit(1); }
const report = JSON.parse(fs.readFileSync(file, "utf8"));
const results = report.results || [];
const failures = [];

// Budgets. Captain: 400 draws / 300k tris per scene (iPad Pro 12.9, 2732x2048 @1.5).
// Princess: home (outdoor start) at most 400 draws; other scenes about 250 draws / 150k tris (iPad 9).
// Princess home triangles: the repo's own regression ceiling is 1,000,000 (baseline spec);
// the 300k figure is a later target, so home tris are judged against 1,000,000 and 300k is shown for info.
function limits(name) {
  if (game === "captain") return { draws: 400, tris: 300000, label: "400 / 300k" };
  if (/outdoor start/i.test(name)) return { draws: 400, tris: 1000000, label: "400 / 1,000k (home)" };
  return { draws: 250, tris: 150000, label: "250 / 150k" };
}
// Missing-scenery floors for the outdoor-start views: fail if draws or tris drop below these.
// Normal ranges measured on GitHub runners, Dec 20 2026 (3 runs each, same game code):
//   Captain outdoor 1194x834: 317-319 draws / 288.0k tris  -> floors 250 draws / 200k tris (about 21% / 30% below normal)
//   Captain outdoor 2732x2048: 246-309 draws / 207.6k-283.6k tris (varies run to run) -> floors 180 draws / 140k tris
//                              (about 27% / 33% below the lowest normal run)
//   Princess outdoor (both sizes): 361 draws / 847.9k tris -> floors 280 draws / 500k tris (about 22% / 41% below normal)
//   The broken Princess outdoor frame (Dec 20, 33.62% golden drift, fences and bushes missing) measured 319 draws / 99.9k tris.
const FLOORS = {
  captain: [
    { re: /outdoor start.*1194x834/, draws: 250, tris: 200000 },
    { re: /outdoor start.*2732x2048/, draws: 180, tris: 140000 },
  ],
  princess: [
    { re: /outdoor start/, draws: 280, tris: 500000 },
  ],
};
function nums(detail) {
  let m = /(\d+) draws \/ (\d+) tris \(peak (\d+) \/ (\d+)/.exec(detail);
  if (m) return { draws: +m[1], tris: +m[2], peakDraws: +m[3], peakTris: +m[4] };
  m = /peak (\d+) draws \/ (\d+) tris/.exec(detail);
  if (m) return { draws: +m[1], tris: +m[2], peakDraws: +m[1], peakTris: +m[2] };
  return null;
}
function judge(v, lim) {
  if (v <= lim) return "OK";
  if (v <= lim * (1 + ALLOW)) return "ALLOWANCE";
  return "OVER";
}
const rows = [];
for (const r of results.filter((r) => r.group === "budget")) {
  const n = nums(r.detail || "");
  if (!n) { rows.push({ name: r.name, note: r.detail }); continue; }
  // Judge the scene's own last-frame counts; the rolling peak can include frames from the previous scene
  // (e.g. Princess throne room right after outdoor start), so the peak is shown but not judged.
  const lim = limits(r.name);
  const jd = judge(n.draws, lim.draws), jt = judge(n.tris, lim.tris);
  let worst = [jd, jt].includes("OVER") ? "OVER" : [jd, jt].includes("ALLOWANCE") ? "ALLOWANCE" : "OK";
  if (worst === "OVER") failures.push("BUDGET OVER: " + r.name + " has " + n.draws + " draws / " + n.tris + " tris, more than 5% over its budget " + lim.label);
  const floor = (FLOORS[game] || []).find((f) => f.re.test(r.name));
  let low = "";
  if (floor) {
    low = "floor " + floor.draws + " / " + Math.round(floor.tris / 1000) + "k";
    if (n.draws < floor.draws || n.tris < floor.tris) {
      worst = "MISSING SCENERY?";
      failures.push("OUTDOOR DROP: " + r.name + " has " + n.draws + " draws / " + n.tris + " tris, below the missing-scenery " + low + " (normal outdoor counts are well above it)");
    }
  }
  rows.push({ name: r.name, ...n, lim, jd, jt, worst, low });
}
// Golden screenshots
const goldens = [];
for (const r of results.filter((r) => r.group === "golden")) {
  const m = /([\d.]+)% pixels drifted/.exec(r.detail || "");
  const frac = m ? +m[1] / 100 : null;
  let verdict = r.status;
  if (frac !== null && frac > GOLDEN_BROKEN) {
    verdict = "BROKEN FRAME";
    failures.push("GOLDEN BROKEN: " + r.name + " drifted " + (frac * 100).toFixed(2) + "% (fail above " + GOLDEN_BROKEN * 100 + "%; normal runner drift is about 6-10%)");
  }
  goldens.push({ name: r.name, status: r.status, detail: r.detail || "", verdict });
}
const errChecks = results.filter((r) => /404|page error|console error|boot errors|zero_page_errors/i.test(r.name));
const fails = results.filter((r) => r.status === "FAIL");
const k = (x) => (x >= 1000 ? Math.round(x / 1000) + "k" : String(x));
const lines = [];
lines.push("## WebGL CI budget summary (" + game + ")");
lines.push("");
lines.push("Source: tests/clean-tip-check.mjs report (headless Chrome, SwiftShader). Allowance: 5%: up to 5% over budget passes but is flagged ALLOWANCE; more than 5% over is OVER and fails the job. Golden drift up to 20% is reported only; above 20% fails the job as a broken frame. An outdoor-start view below its missing-scenery floor fails the job.");
lines.push("");
lines.push("| Scene | Draws | Tris | Peak draws / tris | Budget (draws / tris) | Draws | Tris | Scene |");
lines.push("|---|---:|---:|---|---|---|---|---|");
for (const r of rows) {
  if (r.note !== undefined) { lines.push("| " + r.name + " | | | | | | | " + r.note + " |"); continue; }
  lines.push("| " + r.name + " | " + r.draws + " | " + k(r.tris) + " | " + r.peakDraws + " / " + k(r.peakTris) + " | " + r.lim.label + (r.low ? "; " + r.low : "") + " | " + r.jd + " | " + r.jt + " | " + r.worst + " |");
}
lines.push("");
lines.push("### Golden screenshots");
if (!goldens.length) lines.push("- No golden results recorded.");
for (const g of goldens) lines.push("- " + g.verdict + " [" + g.status + "] " + g.name + (g.detail ? " — " + g.detail : ""));
lines.push("");
lines.push("### Runtime errors");
if (!errChecks.length) lines.push("- No error checks recorded.");
for (const e of errChecks) lines.push("- " + e.status + " [" + e.group + "] " + e.name + (e.detail ? " — " + e.detail : ""));
lines.push("");
lines.push("### Clean-tip check");
const counts = {};
for (const r of results) counts[r.status] = (counts[r.status] || 0) + 1;
lines.push("- Exit code: " + (exitArg ?? "n/a") + " | " + Object.entries(counts).map(([s, c]) => s + " " + c).join(" | "));
for (const f of fails) lines.push("- FAIL [" + f.group + "] " + f.name + (f.detail ? " — " + f.detail : ""));
const flagged = rows.filter((r) => r.worst && r.worst !== "OK");
lines.push("");
const checkOver = results.filter((r) => r.group === "budget" && r.status === "OVER");
lines.push("The clean-tip check's own OVER flags (its fixed 400 draws / 300k tris line): " + (checkOver.length ? checkOver.map((r) => r.name).join("; ") : "none"));
lines.push("Flagged scenes: " + (flagged.length ? flagged.map((r) => r.name + " (" + r.worst + ")").join("; ") : "none"));
lines.push("");
lines.push("### Summary verdict: " + (failures.length ? "FAIL (" + failures.length + ")" : "PASS"));
for (const f of failures) lines.push("- " + f);
const md = lines.join("\n") + "\n";
console.log(md);
for (const r of flagged) console.log("::warning title=Budget " + r.worst + "::" + r.name + ": " + r.draws + " draws / " + r.tris + " tris (budget " + r.lim.label + ")");
for (const e of errChecks.filter((e) => e.status === "FAIL")) console.log("::error title=Runtime errors::" + e.name + (e.detail ? " — " + e.detail : ""));
for (const f of failures) console.log("::error title=WebGL CI summary::" + f);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
if (failures.length) { console.log("Summary FAILED: " + failures.length + " problem(s)."); process.exit(1); }
