#!/usr/bin/env node
/**
 * Check 1 — Automated Quiz-Integrity Check (JOH-156)
 * Pure Node (18/20/22 compatible), zero browser, zero external dependencies, target < 1 s.
 *
 * Auto-discovers quiz definitions across Captain Adventure:
 *   - outlying.js (SETS + secret-card gate + choiceOrder shuffler)
 *   - v50.js (BANK + ACT.log + LORE / loreFor + orderOf shuffler)
 *   - monument-data.js (QUESTIONS)
 *   - landmarks-v2.js (Mount Rushmore & Liberty Bell questions + practice)
 *   - liberty-interior.js (QUESTIONS)
 *   - pearl-harbor-island.js (QUESTIONS)
 *   - v82-toboggan.js (ENTRY, PRACTICE, LANES)
 *   - sports-core.js (inline football quiz questions)
 *
 * Flags:
 *   --write-baseline   Write current findings to tests/quiz-integrity-baseline.json
 *   --json             Print machine-readable JSON report
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASELINE_REL = "tests/quiz-integrity-baseline.json";

const JOKE_RE = /\b(on the moon|made-up explorer|skip the map|coin on the river|storybook ocean|gold mine in california|rules of a baseball game|baseball team|free yacht)\b/i;
const PLACEHOLDER_RE = /\b(TODO|TBD|FIXME|\[object Object\]|\bundefined\b|\bNaN\b)\b/;
const DUP_WORD_RE = /\b(the|and|to|of|in|is|a|an|for|that|with)\s+\1\b/i;
const YES_NO_RE = /^(yes|no)\b[.,!?\s-]*/i;

function norm(s) {
  return String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

function readIf(root, relPath) {
  const full = path.join(root, relPath);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null;
}

/**
 * Extract a balanced JS literal ([...] or {...}) starting at openIdx.
 */
function extractBalanced(src, openIdx, openCh, closeCh) {
  let depth = 0;
  let inStr = null;
  let inLine = false;
  let inBlock = false;
  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];
    if (inLine) {
      if (ch === "\n") inLine = false;
      continue;
    }
    if (inBlock) {
      if (ch === "*" && next === "/") { inBlock = false; i++; }
      continue;
    }
    if (inStr) {
      if (ch === "\\") { i++; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === "/" && next === "/") { inLine = true; i++; continue; }
    if (ch === "/" && next === "*") { inBlock = true; i++; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { inStr = ch; continue; }
    if (ch === openCh) depth++;
    else if (ch === closeCh) {
      depth--;
      if (depth === 0) return src.slice(openIdx, i + 1);
    }
  }
  return null;
}

function safeEval(expr, sandbox, label) {
  try {
    return vm.runInNewContext("(" + expr + ")", sandbox, { filename: label, timeout: 250 });
  } catch (err) {
    throw new Error(`quiz-integrity: failed to evaluate ${label}: ${err.message}`);
  }
}

function hasShufflerNear(src) {
  return /choiceOrder\s*\(|orderOf\s*\(|SHUFFLE_CHOICES|_perm\s*=|perm\.indexOf/.test(src);
}

function detectSlotAExclusion(src, fnName) {
  const re = new RegExp(`function\\s+${fnName}\\s*\\([\\s\\S]{0,600}\\}`);
  const m = src.match(re);
  if (!m) return { found: false, excludesSlotA: false, fnBody: "" };
  const body = m[0];
  const excludes =
    /shift\s*=\s*1\s*\+/.test(body) ||
    /\(\s*shift\s*\|\|\s*1\s*\)/.test(body) ||
    /if\s*\(\s*shift\s*===?\s*0\s*\)\s*shift\s*=\s*[1-9]/.test(body);
  return { found: true, excludesSlotA: excludes, fnBody: body };
}

function discoverOutlying(root) {
  const src = readIf(root, "outlying.js");
  if (!src) return { groups: [], gates: {}, shufflers: [] };
  const m = src.match(/const\s+SETS\s*=\s*\{/);
  if (!m) return { groups: [], gates: {}, shufflers: [] };
  const openIdx = src.indexOf("{", m.index);
  const literal = extractBalanced(src, openIdx, "{", "}");
  if (!literal) return { groups: [], gates: {}, shufflers: [] };
  const lampMatch = src.match(/const\s+LAMP_PRICE\s*=\s*(\d+)/);
  const LAMP_PRICE = lampMatch ? Number(lampMatch[1]) : 19;
  const qFn = (fact, question, choices, answer, explanation) => ({
    fact,
    question,
    choices,
    answer,
    explanation,
    practice: {
      fact,
      question: "Practice, for 0 coins. " + question,
      choices: choices.slice(),
      answer,
      explanation
    }
  });
  const sets = safeEval(literal, { LAMP_PRICE, q: qFn }, "outlying.js:SETS");
  const shuf = detectSlotAExclusion(src, "choiceOrder");
  const parrotGated = /id\s*===\s*["']parrot-listen["']\s*&&\s*!\s*hasParrotSecret\s*\(/.test(src);
  const groups = [];
  for (const [id, def] of Object.entries(sets)) {
    const qs = (def.questions || []).map((item, idx) => ({
      id: `${id}#${idx + 1}`,
      prompt: item.question || "",
      fact: item.fact || "",
      passage: "",
      choices: Array.isArray(item.choices) ? item.choices.slice() : [],
      answer: item.answer,
      explanation: item.explanation || ""
    }));
    groups.push({
      file: "outlying.js",
      group: `SETS.${id}`,
      questions: qs,
      hasShuffler: shuf.found,
      shufflerMode: shuf.found ? "seed-rotate" : "none",
      gatedBySecret: id === "parrot-listen" ? parrotGated : false
    });
  }
  return {
    groups,
    gates: { "outlying.js:parrot-listen": parrotGated },
    shufflers: shuf.found ? [{ file: "outlying.js", fn: "choiceOrder", excludesSlotA: shuf.excludesSlotA }] : []
  };
}

function discoverV50(root) {
  const src = readIf(root, "v50.js");
  if (!src) return { groups: [], shufflers: [] };
  const groups = [];
  const shuf = detectSlotAExclusion(src, "orderOf");
  const itemFn = (skill, level, prompt, choices, answer, hint, explain, visual, extra) =>
    Object.assign({ skill, level, prompt, choices, answer, hint, explain, visual: visual || "line" }, extra || {});

  // Extract BANK
  const bankMatch = src.match(/const\s+BANK\s*=\s*\[/);
  if (bankMatch) {
    const openIdx = src.indexOf("[", bankMatch.index);
    const literal = extractBalanced(src, openIdx, "[", "]");
    if (literal) {
      const bank = safeEval(literal, { item: itemFn }, "v50.js:BANK");
      groups.push({
        file: "v50.js",
        group: "BANK",
        questions: bank.map((q, idx) => ({
          id: `${q.theme || q.skill}#${idx + 1}`,
          prompt: q.prompt || "",
          fact: q.passage || "",
          passage: q.passage || "",
          choices: Array.isArray(q.choices) ? q.choices.slice() : [],
          answer: q.answer,
          explanation: q.explain || ""
        })),
        hasShuffler: shuf.found,
        shufflerMode: shuf.found ? "v50-rotate" : "none",
        gatedBySecret: false
      });
    }
  }

  // Extract LORE and loreFor
  const loreMatch = src.match(/const\s+LORE\s*=\s*\{/);
  const loreForMatch = src.match(/function\s+loreFor\s*\(\s*id\s*\)\s*\{/);
  if (loreMatch && loreForMatch) {
    const loreLit = extractBalanced(src, src.indexOf("{", loreMatch.index), "{", "}");
    const fnBody = extractBalanced(src, src.indexOf("{", loreForMatch.index), "{", "}");
    if (loreLit && fnBody) {
      const LORE = safeEval(loreLit, {}, "v50.js:LORE");
      const loreFor = safeEval(`function loreFor(id) ${fnBody}`, { LORE, wordCount: (s) => String(s || "").trim().split(/\s+/).filter(Boolean).length }, "v50.js:loreFor");
      for (const id of Object.keys(LORE)) {
        const pack = loreFor(id);
        if (!pack) continue;
        const qs = ["main", "detail", "infer"].map((k) => ({
          id: `${id}:${k}`,
          prompt: pack[k].prompt || "",
          fact: pack.text || "",
          passage: pack.text || "",
          choices: Array.isArray(pack[k].choices) ? pack[k].choices.slice() : [],
          answer: pack[k].answer,
          explanation: ""
        }));
        groups.push({
          file: "v50.js",
          group: `loreFor(${id})`,
          questions: qs,
          hasShuffler: shuf.found,
          shufflerMode: shuf.found ? "v50-rotate" : "none",
          gatedBySecret: false
        });
      }
    }
  }
  return {
    groups,
    shufflers: shuf.found ? [{ file: "v50.js", fn: "orderOf", excludesSlotA: shuf.excludesSlotA }] : []
  };
}

function discoverMonumentData(root) {
  const src = readIf(root, "monument-data.js");
  if (!src) return { groups: [] };
  const m = src.match(/const\s+QUESTIONS\s*=\s*\[/);
  if (!m) return { groups: [] };
  const lit = extractBalanced(src, src.indexOf("[", m.index), "[", "]");
  if (!lit) return { groups: [] };
  const qs = safeEval(lit, {}, "monument-data.js:QUESTIONS");
  const passageMatch = src.match(/const\s+PASSAGE\s*=\s*\[/);
  let passage = "";
  if (passageMatch) {
    const pLit = extractBalanced(src, src.indexOf("[", passageMatch.index), "[", "]");
    if (pLit) passage = safeEval(pLit, {}, "monument-data.js:PASSAGE").join(" ");
  }
  // Check whether monuments.js shuffles choices when rendering MonumentData.QUESTIONS
  const monSrc = readIf(root, "monuments.js") || "";
  return {
    groups: [{
      file: "monument-data.js",
      group: "QUESTIONS",
      questions: qs.map((q, i) => ({
        id: `wash#${i + 1}`,
        prompt: q.question || "",
        fact: q.fact || "",
        passage,
        choices: Array.isArray(q.choices) ? q.choices.slice() : [],
        answer: q.answer,
        explanation: q.explanation || ""
      })),
      hasShuffler: hasShufflerNear(monSrc),
      shufflerMode: hasShufflerNear(monSrc) ? "external" : "none",
      gatedBySecret: false
    }]
  };
}

function discoverLandmarksV2(root) {
  const src = readIf(root, "landmarks-v2.js");
  if (!src) return { groups: [] };
  const groups = [];
  const re = /questions\s*:\s*\[/g;
  let m;
  let idx = 0;
  while ((m = re.exec(src))) {
    idx++;
    const lit = extractBalanced(src, src.indexOf("[", m.index), "[", "]");
    if (!lit) continue;
    const arr = safeEval(lit, {}, `landmarks-v2.js:questions#${idx}`);
    // Attempt to grab nearby room id/name and passage
    const back = src.slice(Math.max(0, m.index - 1200), m.index);
    const idMatch = [...back.matchAll(/\bid\s*:\s*["']([^"']+)["']/g)].pop();
    const passMatch = [...back.matchAll(/\bpassage\s*:\s*["']([^"']*)["']/g)].pop();
    const groupId = idMatch ? idMatch[1] : `room#${idx}`;
    const passage = passMatch ? passMatch[1] : "";
    const qs = [];
    arr.forEach((q, qi) => {
      qs.push({
        id: `${groupId}#${qi + 1}`,
        prompt: q.q || q.question || "",
        fact: q.fact || "",
        passage,
        choices: Array.isArray(q.choices) ? q.choices.slice() : [],
        answer: q.answer,
        explanation: q.explanation || ""
      });
      if (q.practice && Array.isArray(q.practice.choices)) {
        qs.push({
          id: `${groupId}#${qi + 1}:practice`,
          prompt: q.practice.q || q.practice.question || "",
          fact: q.fact || "",
          passage,
          choices: q.practice.choices.slice(),
          answer: q.practice.answer,
          explanation: q.explanation || ""
        });
      }
    });
    const roomRuntime = readIf(root, "room-runtime.js") || "";
    groups.push({
      file: "landmarks-v2.js",
      group: groupId,
      questions: qs,
      hasShuffler: hasShufflerNear(src) || hasShufflerNear(roomRuntime),
      shufflerMode: hasShufflerNear(src) || hasShufflerNear(roomRuntime) ? "external" : "none",
      gatedBySecret: false
    });
  }
  return { groups };
}

function discoverLibertyInterior(root) {
  const src = readIf(root, "liberty-interior.js");
  if (!src) return { groups: [] };
  const m = src.match(/const\s+QUESTIONS\s*=\s*\[/);
  if (!m) return { groups: [] };
  const lit = extractBalanced(src, src.indexOf("[", m.index), "[", "]");
  if (!lit) return { groups: [] };
  const qs = safeEval(lit, {}, "liberty-interior.js:QUESTIONS");
  const pMatch = src.match(/const\s+PASSAGE\s*=\s*\[/);
  let passage = "";
  if (pMatch) {
    const pLit = extractBalanced(src, src.indexOf("[", pMatch.index), "[", "]");
    if (pLit) passage = safeEval(pLit, {}, "liberty-interior.js:PASSAGE").join(" ");
  }
  return {
    groups: [{
      file: "liberty-interior.js",
      group: "QUESTIONS",
      questions: qs.map((q, i) => ({
        id: `liberty#${i + 1}`,
        prompt: q.question || "",
        fact: q.fact || "",
        passage,
        choices: Array.isArray(q.choices) ? q.choices.slice() : [],
        answer: q.answer,
        explanation: q.explanation || ""
      })),
      hasShuffler: hasShufflerNear(src),
      shufflerMode: hasShufflerNear(src) ? "external" : "none",
      gatedBySecret: false
    }]
  };
}

function discoverPearlHarbor(root) {
  const src = readIf(root, "pearl-harbor-island.js");
  if (!src) return { groups: [] };
  const m = src.match(/const\s+QUESTIONS\s*=\s*Object\.freeze\(\s*\[/);
  if (!m) return { groups: [] };
  const lit = extractBalanced(src, src.indexOf("[", m.index), "[", "]");
  if (!lit) return { groups: [] };
  const qs = safeEval(lit, {}, "pearl-harbor-island.js:QUESTIONS");
  return {
    groups: [{
      file: "pearl-harbor-island.js",
      group: "QUESTIONS",
      questions: qs.map((q, i) => ({
        id: q.id || `ph#${i + 1}`,
        prompt: q.question || "",
        fact: q.fact || "",
        passage: "",
        choices: Array.isArray(q.choices) ? q.choices.slice() : [],
        answer: q.answer,
        explanation: q.explanation || ""
      })),
      hasShuffler: true,
      shufflerMode: "pre-balanced",
      gatedBySecret: false
    }]
  };
}

function discoverToboggan(root) {
  const src = readIf(root, "v82-toboggan.js");
  if (!src) return { groups: [] };
  const groups = [];
  const hasOrder = /order\s*=\s*/.test(src) && /correct\s*=\s*/.test(src);
  for (const name of ["ENTRY", "LANES"]) {
    const m = src.match(new RegExp(`const\\s+${name}\\s*=\\s*\\[`));
    if (!m) continue;
    const lit = extractBalanced(src, src.indexOf("[", m.index), "[", "]");
    if (!lit) continue;
    const arr = safeEval(lit, {}, `v82-toboggan.js:${name}`);
    groups.push({
      file: "v82-toboggan.js",
      group: name,
      questions: arr.map((q, i) => ({
        id: `${name}#${i + 1}`,
        prompt: q.q || "",
        fact: q.fact || "",
        passage: "",
        choices: Array.isArray(q.choices) ? q.choices.slice() : [],
        answer: q.a,
        explanation: q.why || ""
      })),
      hasShuffler: name === "LANES" ? hasOrder : hasShufflerNear(src),
      shufflerMode: hasShufflerNear(src) ? "external" : "none",
      gatedBySecret: false
    });
  }
  const pm = src.match(/const\s+PRACTICE\s*=\s*\{/);
  if (pm) {
    const lit = extractBalanced(src, src.indexOf("{", pm.index), "{", "}");
    if (lit) {
      const p = safeEval(lit, {}, "v82-toboggan.js:PRACTICE");
      groups.push({
        file: "v82-toboggan.js",
        group: "PRACTICE",
        questions: [{
          id: "PRACTICE#1",
          prompt: p.q || "",
          fact: p.fact || "",
          passage: "",
          choices: Array.isArray(p.choices) ? p.choices.slice() : [],
          answer: p.a,
          explanation: p.why || ""
        }],
        hasShuffler: hasShufflerNear(src),
        shufflerMode: hasShufflerNear(src) ? "external" : "none",
        gatedBySecret: false
      });
    }
  }
  return { groups };
}

function discoverSportsCore(root) {
  const src = readIf(root, "sports-core.js");
  if (!src) return { groups: [] };
  const idx = src.indexOf("One quarter is 90 seconds.");
  if (idx < 0) return { groups: [] };
  const start = src.lastIndexOf("[", idx);
  if (start < 0) return { groups: [] };
  const lit = extractBalanced(src, start, "[", "]");
  if (!lit) return { groups: [] };
  const arr = safeEval(lit, {}, "sports-core.js:football-quiz");
  return {
    groups: [{
      file: "sports-core.js",
      group: "football-quiz",
      questions: arr.map((q, i) => ({
        id: `fb#${i + 1}`,
        prompt: q.prompt || "",
        fact: "",
        passage: "",
        choices: Array.isArray(q.choices) ? q.choices.slice() : [],
        answer: q.answer,
        explanation: q.why || ""
      })),
      hasShuffler: hasShufflerNear(src),
      shufflerMode: hasShufflerNear(src) ? "external" : "none",
      gatedBySecret: false
    }]
  };
}

function auditGroup(g) {
  const issues = [];
  const push = (rule, qId, msg) => {
    issues.push({
      key: `${g.file}|${g.group}|${qId}|${rule}`,
      file: g.file,
      group: g.group,
      question: qId,
      rule,
      msg
    });
  };

  for (const q of g.questions) {
    const prompt = String(q.prompt || "").trim();
    if (!prompt) push("empty-prompt", q.id, "Prompt is empty");
    if (!Array.isArray(q.choices) || q.choices.length < 2) {
      push("bad-choices", q.id, `Expected >= 2 choices, got ${Array.isArray(q.choices) ? q.choices.length : 0}`);
      continue;
    }
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) {
      push("answer-out-of-range", q.id, `answer=${q.answer} out of range for ${q.choices.length} choices`);
      continue;
    }
    const trimmed = q.choices.map((c) => String(c ?? "").trim());
    if (trimmed.some((c) => !c)) push("empty-choice", q.id, "One or more choices are blank");

    // Duplicate choices
    const seen = new Set();
    for (const c of trimmed) {
      const k = norm(c);
      if (seen.has(k)) {
        push("duplicate-choice", q.id, `Duplicate choice "${c}"`);
        break;
      }
      seen.add(k);
    }

    // Length giveaway (correct choice strongly longer than distractors)
    const correct = trimmed[q.answer];
    const distractors = trimmed.filter((_, i) => i !== q.answer);
    const avgD = distractors.reduce((s, d) => s + d.length, 0) / distractors.length;
    const maxD = Math.max(...distractors.map((d) => d.length));
    if (
      correct.length >= 18 &&
      ((correct.length > avgD * 1.65 && correct.length - maxD >= 10) ||
        correct.length >= avgD * 2.1)
    ) {
      push(
        "length-giveaway",
        q.id,
        `Correct choice (${correct.length}ch) much longer than distractors (avg ${avgD.toFixed(1)}ch, max ${maxD}ch)`
      );
    }

    // Joke / absurd distractors
    for (let i = 0; i < trimmed.length; i++) {
      if (i === q.answer) continue;
      if (JOKE_RE.test(trimmed[i]) && !JOKE_RE.test(q.passage + " " + q.fact)) {
        push("joke-distractor", q.id, `Absurd/joke distractor "${trimmed[i]}"`);
        break;
      }
    }

    // Yes/No trap with non-parallel choices
    const ynFlags = trimmed.map((c) => YES_NO_RE.test(c));
    if (ynFlags.some(Boolean) && ynFlags.some((f) => !f)) {
      push("yes-no-trap", q.id, "Mixes Yes/No choice(s) with non-Yes/No choice(s)");
    } else if (ynFlags.every(Boolean)) {
      const lens = trimmed.map((c) => c.length);
      if (Math.max(...lens) > Math.min(...lens) * 2.5) {
        push("yes-no-trap", q.id, "Yes/No choices have strongly unbalanced explanation lengths");
      }
    }

    // Placeholders / obvious typos
    const textBlob = [prompt, ...trimmed, q.explanation || ""].join(" ");
    if (PLACEHOLDER_RE.test(textBlob)) {
      push("placeholder-text", q.id, "Contains placeholder or invalid token (TODO/TBD/undefined/NaN)");
    }
    if (DUP_WORD_RE.test(prompt) || trimmed.some((c) => DUP_WORD_RE.test(c))) {
      push("repeated-word", q.id, "Repeated adjacent common word detected");
    }

    // Explanation numeric mismatch (simple exact "a op b = N" check)
    if (q.explanation) {
      const expStr = String(q.explanation);
      const eqAll = [...expStr.matchAll(/=\s*\$?(-?\d+(?:,\d{3})*(?:\.\d+)?)(?:\s*(?:\.|[a-z]+|$))/ig)];
      const eq = eqAll.length ? eqAll[eqAll.length - 1] : null;
      const ansNum = correct.match(/^\$?(-?\d+(?:,\d{3})*(?:\.\d+)?)\b/);
      if (eq && ansNum && distractors.every((d) => /^\$?-?\d+(?:,\d{3})*(?:\.\d+)?\b/.test(d))) {
        const expVal = Number(eq[1].replace(/,/g, ""));
        const ansVal = Number(ansNum[1].replace(/,/g, ""));
        // Also recognize multi-step prose totals like "Together that is 13,200."
        const isAll = [...expStr.matchAll(/(?:together that is|that is|total is|equals?|is)\s+\$?(-?\d+(?:,\d{3})*(?:\.\d+)?)\b/ig)];
        const isMatch = isAll.length ? Number(isAll[isAll.length - 1][1].replace(/,/g, "")) : null;
        const proseMatchesAns = isMatch !== null && Number.isFinite(isMatch) && Math.abs(isMatch - ansVal) <= 1e-6;
        if (Number.isFinite(expVal) && Number.isFinite(ansVal) && Math.abs(expVal - ansVal) > 1e-6 && !proseMatchesAns) {
          push("explanation-mismatch", q.id, `Explanation ends with = ${expVal}, but answer choice is "${correct}"`);
        }
      }
    }

    // Ungated secret-card / lore fact check (e.g., Parrot Palms secret card phrase)
    const refsParrotLore = /\b(said the word rope|hand-fed birds may stop hunting)\b/i.test(
      prompt + " " + correct + " " + (q.explanation || "")
    );
    if (refsParrotLore && g.file === "outlying.js" && !g.gatedBySecret) {
      const statedInFact = /\b(said the word rope|twelve shells|left food on the boat|left every one)\b/i.test(q.fact || "");
      if (!statedInFact) {
        push("ungated-lore-fact", q.id, "References Parrot Palms secret-card/LORE fact without stating it or gating access");
      }
    }
  }

  // Stuck-slot check: all answers at the same raw index with no verified shuffler
  if (g.questions.length >= 3 && !g.hasShuffler) {
    const indices = new Set(g.questions.map((q) => q.answer));
    if (indices.size === 1) {
      const [only] = indices;
      push("answer-stuck-slot", "GROUP", `All ${g.questions.length} answers stuck at raw index ${only} with no shuffler`);
    }
  }

  // Deterministic rotation reachability check for seed-rotated shufflers
  if (g.questions.length >= 3 && g.shufflerMode === "seed-rotate") {
    const slots = g.questions.map((q) => {
      const n = q.choices.length;
      if (n <= 1) return 0;
      const seed = [...String(q.prompt || q.fact || "")].reduce((a, ch) => a + ch.charCodeAt(0), 0);
      const shift = seed % n;
      const perm = Array.from({ length: n }, (_, i) => (i + shift) % n);
      return perm.indexOf(q.answer);
    });
    const counts = new Map();
    for (const s of slots) counts.set(s, (counts.get(s) || 0) + 1);
    if (slots.length >= 3 && new Set(slots).size === 1) {
      push("displayed-slot-stuck", "GROUP", `All ${slots.length} rotated answers land on displayed slot ${slots[0]}`);
    }
  }

  return issues;
}

export function runQuizIntegrity(root = DEFAULT_ROOT, { writeBaseline = false } = {}) {
  const t0 = performance.now();
  const discovered = [
    discoverOutlying(root),
    discoverV50(root),
    discoverMonumentData(root),
    discoverLandmarksV2(root),
    discoverLibertyInterior(root),
    discoverPearlHarbor(root),
    discoverToboggan(root),
    discoverSportsCore(root)
  ];

  const groups = discovered.flatMap((d) => d.groups);
  const shufflers = discovered.flatMap((d) => d.shufflers || []);
  const issues = [];

  for (const s of shufflers) {
    if (s.excludesSlotA) {
      issues.push({
        key: `${s.file}|shuffler|${s.fn}|slot-a-excluded`,
        file: s.file,
        group: `shuffler:${s.fn}`,
        question: "FUNCTION",
        rule: "slot-a-excluded",
        msg: `${s.fn}() excludes shift=0 (slot A unreachable for answer=0)`
      });
    }
  }

  // Verify Parrot Palms secret-card gate stays wired
  const outlyingGates = discovered[0].gates || {};
  if ("outlying.js:parrot-listen" in outlyingGates && !outlyingGates["outlying.js:parrot-listen"]) {
    issues.push({
      key: "outlying.js|SETS.parrot-listen|GATE|ungated-lore-fact",
      file: "outlying.js",
      group: "SETS.parrot-listen",
      question: "GATE",
      rule: "ungated-lore-fact",
      msg: "parrot-listen is missing its hasParrotSecret() gate in openSet()"
    });
  }

  for (const g of groups) {
    issues.push(...auditGroup(g));
  }

  const baselinePath = path.join(root, BASELINE_REL);
  if (writeBaseline) {
    const payload = {
      _note: "Pre-existing known quiz-integrity findings frozen at Check 1 introduction (JOH-156). Fix in owning waves; do not add new regressions here.",
      count: issues.length,
      keys: issues.map((i) => ({ key: i.key, rule: i.rule, msg: i.msg })).sort((a, b) => a.key.localeCompare(b.key))
    };
    fs.writeFileSync(baselinePath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  }

  let baselineKeys = new Set();
  if (fs.existsSync(baselinePath)) {
    const raw = JSON.parse(fs.readFileSync(baselinePath, "utf8"));
    const list = Array.isArray(raw.keys) ? raw.keys : [];
    baselineKeys = new Set(list.map((x) => (typeof x === "string" ? x : x.key)));
  }

  const currentKeys = new Set(issues.map((i) => i.key));
  const regressions = issues.filter((i) => !baselineKeys.has(i.key));
  const baselined = issues.filter((i) => baselineKeys.has(i.key));
  const fixed = [...baselineKeys].filter((k) => !currentKeys.has(k));
  const totalQuestions = groups.reduce((s, g) => s + g.questions.length, 0);
  const ms = performance.now() - t0;

  return {
    ok: regressions.length === 0,
    ms,
    groups: groups.map((g) => ({ file: g.file, group: g.group, count: g.questions.length, hasShuffler: g.hasShuffler })),
    totalQuestions,
    totalIssues: issues.length,
    baselinedCount: baselined.length,
    regressions,
    fixed
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = new Set(process.argv.slice(2));
  const res = runQuizIntegrity(DEFAULT_ROOT, { writeBaseline: args.has("--write-baseline") });
  if (args.has("--json")) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(
      `quiz-integrity: ${res.groups.length} groups, ${res.totalQuestions} questions audited in ${res.ms.toFixed(0)} ms ` +
      `(${res.baselinedCount} baselined, ${res.regressions.length} new regression(s), ${res.fixed.length} fixed)`
    );
    if (res.fixed.length) {
      console.log(`NOTE: ${res.fixed.length} baselined issue(s) appear FIXED — consider removing from ${BASELINE_REL}:`);
      for (const k of res.fixed) console.log("  FIXED " + k);
    }
    if (res.regressions.length) {
      for (const r of res.regressions) console.log(`  FAIL [${r.rule}] ${r.file} ${r.group} ${r.question}: ${r.msg}`);
      process.exit(1);
    }
    console.log("PASS quiz-integrity");
  }
}
