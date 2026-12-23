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
