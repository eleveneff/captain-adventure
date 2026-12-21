#!/usr/bin/env node
// CI budget summary: reads the clean-tip check report and writes a per-scene draw/triangle/error table
// to the job log and the GitHub Actions job summary. Read-only: never changes game code or the check's result.
// Usage: node tests/ci-budget-summary.mjs <report.json|dir> <captain|princess> [checkExitCode]
import fs from "fs";
import path from "path";

const [src, game, exitArg] = process.argv.slice(2);
const ALLOW = 0.05; // John, Dec 20 2026: 5% allowance on numeric tests; allowance-only passes are flagged
let file = src;
if (src && fs.existsSync(src) && fs.statSync(src).isDirectory()) file = path.join(src, "clean-tip-report.json");
if (!file || !fs.existsSync(file)) { console.log("::warning::clean-tip report not found at " + src); process.exit(0); }
const report = JSON.parse(fs.readFileSync(file, "utf8"));
const results = report.results || [];

// Budgets. Captain: 400 draws / 300k tris per scene (iPad Pro 12.9, 2732x2048 @1.5).
// Princess: home (outdoor start) at most 400 draws; other scenes about 250 draws / 150k tris (iPad 9).
// Princess home triangles: the repo's own regression ceiling is 1,000,000 (baseline spec);
// the 300k figure is a later target, so home tris are judged against 1,000,000 and 300k is shown for info.
function limits(name) {
  if (game === "captain") return { draws: 400, tris: 300000, label: "400 / 300k" };
  if (/outdoor start/i.test(name)) return { draws: 400, tris: 1000000, label: "400 / 1,000k (home)" };
  return { draws: 250, tris: 150000, label: "250 / 150k" };
}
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
  const worst = [jd, jt].includes("OVER") ? "OVER" : [jd, jt].includes("ALLOWANCE") ? "ALLOWANCE" : "OK";
  rows.push({ name: r.name, ...n, lim, jd, jt, worst });
}
const errChecks = results.filter((r) => /404|page error|console error|boot errors|zero_page_errors/i.test(r.name));
const fails = results.filter((r) => r.status === "FAIL");
const k = (x) => (x >= 1000 ? Math.round(x / 1000) + "k" : String(x));
const lines = [];
lines.push("## WebGL CI budget summary (" + game + ")");
lines.push("");
lines.push("Source: tests/clean-tip-check.mjs report (headless Chrome, SwiftShader). Allowance: 5%. Budgets are flagged only; this summary never fails the job and never changes game code.");
lines.push("");
lines.push("| Scene | Draws | Tris | Peak draws / tris | Budget (draws / tris) | Draws | Tris | Scene |");
lines.push("|---|---:|---:|---|---|---|---|---|");
for (const r of rows) {
  if (r.note !== undefined) { lines.push("| " + r.name + " | | | | | | | " + r.note + " |"); continue; }
  lines.push("| " + r.name + " | " + r.draws + " | " + k(r.tris) + " | " + r.peakDraws + " / " + k(r.peakTris) + " | " + r.lim.label + " | " + r.jd + " | " + r.jt + " | " + r.worst + " |");
}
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
const md = lines.join("\n") + "\n";
console.log(md);
for (const r of flagged) console.log("::warning title=Budget " + r.worst + "::" + r.name + ": " + r.draws + " draws / " + r.tris + " tris (budget " + r.lim.label + ")");
for (const e of errChecks.filter((e) => e.status === "FAIL")) console.log("::error title=Runtime errors::" + e.name + (e.detail ? " — " + e.detail : ""));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
