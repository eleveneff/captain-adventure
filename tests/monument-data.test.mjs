/* Lightweight data-integrity unit test for monument-data.js (JOH-40 / JOH-37). */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const sandbox = { window: {}, Object, Array, String, Number, Math, isFinite };
vm.createContext(sandbox);
const src = fs.readFileSync(path.join(repoRoot, "monument-data.js"), "utf8");
vm.runInContext(src, sandbox);

const MD = sandbox.window.MonumentData;
assert.ok(MD, "window.MonumentData must be defined");
assert.equal(Object.isFrozen(MD), true, "window.MonumentData must be frozen");

// Core dimensions & reward constants
for (const key of ["IX", "IZ", "DECK_Y", "PAY_PERFECT", "PAY_RETRY", "STAMPS_FOR_BOAT"]) {
  assert.equal(typeof MD[key], "number", `${key} must be a number`);
  assert.equal(Number.isFinite(MD[key]), true, `${key} must be finite`);
}
assert.equal(typeof MD.BOAT_ID, "string", "BOAT_ID must be a string");
assert.ok(MD.BOAT_ID.length > 0, "BOAT_ID must be non-empty");

// Reading passage, quiz questions, and battle map coordinates
assert.equal(typeof MD.PASSAGE, "string", "PASSAGE must be a string");
assert.equal(MD.PASSAGE.length, 1940, `expected PASSAGE.length === 1940, got ${MD.PASSAGE.length}`);

assert.equal(Array.isArray(MD.QUESTIONS), true, "QUESTIONS must be an array");
assert.equal(MD.QUESTIONS.length, 3, `expected QUESTIONS.length === 3, got ${MD.QUESTIONS.length}`);
assert.equal(Object.isFrozen(MD.QUESTIONS), true, "QUESTIONS must be frozen");
for (const [idx, q] of MD.QUESTIONS.entries()) {
  assert.equal(Object.isFrozen(q), true, `QUESTIONS[${idx}] must be frozen`);
  assert.equal(typeof q.question, "string", `QUESTIONS[${idx}].question must be string`);
  assert.ok(Array.isArray(q.choices) && q.choices.length === 4, `QUESTIONS[${idx}] must have 4 choices`);
  assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length, `QUESTIONS[${idx}].answer out of range`);
  assert.equal(typeof q.explanation, "string", `QUESTIONS[${idx}].explanation must be string`);
}

assert.equal(Array.isArray(MD.BATTLES), true, "BATTLES must be an array");
assert.equal(MD.BATTLES.length, 5, `expected BATTLES.length === 5, got ${MD.BATTLES.length}`);
assert.equal(Object.isFrozen(MD.BATTLES), true, "BATTLES must be frozen");
for (const [idx, b] of MD.BATTLES.entries()) {
  assert.equal(typeof b.name, "string", `BATTLES[${idx}].name must be string`);
  assert.equal(typeof b.year, "string", `BATTLES[${idx}].year must be string`);
  assert.ok(b.x >= 0 && b.x <= 1 && b.y >= 0 && b.y <= 1, `BATTLES[${idx}] coords must be normalized [0,1]`);
}

console.log("tests/monument-data.test.mjs: ALL DATA-INTEGRITY CHECKS PASSED (PASSAGE=1940, QUESTIONS=3, BATTLES=5)");

// JOH-61: Washington Monument practice choices must not reveal the answer by form.
{
const mon = fs.readFileSync(path.join(repoRoot, "monuments.js"), "utf8");
const start = mon.indexOf("  function practiceFor(item");
const end = mon.indexOf("  function choose(", start);
assert.ok(start >= 0 && end > start, "practiceFor must exist in monuments.js");
function run(data, i = 0) {
  return vm.runInNewContext(mon.slice(start, end) + "\npracticeFor(item, idx);", {
    Array, PRACTICE_DISTRACTORS: data, item: MD.QUESTIONS[i], idx: i
  });
}
function checkChoice(text, correct, label) {
  assert.equal(typeof text, "string", label);
  assert.ok(/[.!?]$/.test(text), label + " must end with sentence punctuation: " + text);
  assert.equal(text.slice(-1), correct.slice(-1), label + " punctuation must match the correct answer");
  const ratio = text.length / correct.length;
  assert.ok(ratio >= 0.8 && ratio <= 1.25, label + " length ratio " + ratio.toFixed(2) + ": " + text);
}
assert.equal(MD.PRACTICE_DISTRACTORS.length, MD.QUESTIONS.length);
assert.ok(Object.isFrozen(MD.PRACTICE_DISTRACTORS));
MD.QUESTIONS.forEach((q, i) => {
  const list = MD.PRACTICE_DISTRACTORS[i];
  assert.ok(Object.isFrozen(list));
  assert.equal(list.length, 3);
  const p = run(MD.PRACTICE_DISTRACTORS, i);
  assert.equal(p.choices.length, 4);
  assert.equal(p.choices[p.answer], q.explanation);
  assert.equal(new Set(p.choices).size, 4);
  p.choices.slice(1).forEach((c, j) => {
    assert.equal(c, list[j]);
    checkChoice(c, q.explanation, "Q" + i + " distractor " + j);
  });
  for (const bad of [undefined, [undefined], [null], [[], [], []], [["Only one.", "Only two."]], [["Only one.", "Only two.", ""]], [Array(3)]]) {
    const data = bad === undefined ? undefined : MD.QUESTIONS.map(() => bad[0]);
    const fallback = run(data, i);
    assert.equal(fallback.choices.length, 4);
    assert.equal(new Set(fallback.choices).size, 4);
    fallback.choices.slice(1).forEach((c, j) => {
      assert.ok(typeof c === "string" && c.trim().length > 0);
      assert.ok(/[.!?]$/.test(c), "fallback punctuation: " + c);
      assert.ok(j < 2 || typeof bad?.[0]?.[2] !== "string" || !bad[0][2] || c !== bad[0][2]);
    });
    assert.notEqual(fallback.choices[1], list[0]);
    if (Array.isArray(bad?.[0]) && bad[0].length) assert.notEqual(fallback.choices[1], bad[0][0]);
  }
});
console.log("JOH-61 practice punctuation, length and minimum distractors PASS");
}
