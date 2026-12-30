import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outlyingSrc = fs.readFileSync(path.join(ROOT, "outlying.js"), "utf8");
const v50Src = fs.readFileSync(path.join(ROOT, "v50.js"), "utf8");

function makeElement(tag = "div") {
  const el = {
    tagName: tag.toUpperCase(),
    id: "",
    textContent: "",
    _innerHTML: "",
    style: { cssText: "", display: "" },
    children: [],
    dataset: {},
    attrs: {},
    onclick: null,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {},
    removeEventListener() {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    appendChild(child) { this.children.push(child); return child; },
    remove() {},
    querySelectorAll(sel) {
      if (sel !== "button") return [];
      const out = [];
      const re = /<button([^>]*)>([\s\S]*?)<\/button>/g;
      let m;
      while ((m = re.exec(this._innerHTML)) !== null) {
        const b = makeElement("button");
        const attrStr = m[1];
        for (const am of attrStr.matchAll(/([\w-]+)="([^"]*)"/g)) {
          b.setAttribute(am[1], am[2]);
          if (am[1] === "id") b.id = am[2];
        }
        b.textContent = m[2].replace(/<[^>]+>/g, "");
        out.push(b);
      }
      this._buttons = out;
      return out;
    },
    get innerHTML() { return this._innerHTML; },
    set innerHTML(val) {
      this._innerHTML = String(val);
      this._buttons = null;
    }
  };
  return el;
}

function makeHarness({ hasParrot = false, score = 50 } = {}) {
  const byId = new Map();
  const state = { score, v43: { isles: hasParrot ? { parrot: 1 } : {}, visits: 0 }, v52: { ver: 1, cleared: {}, tries: {}, lamp: 0 } };
  const body = makeElement("body");
  body.appendChild = (el) => {
    body.children.push(el);
    if (el.id) byId.set(el.id, el);
    return el;
  };
  const doc = {
    body,
    head: makeElement("head"),
    createElement: (tag) => makeElement(tag),
    getElementById(id) {
      if (byId.has(id)) return byId.get(id);
      for (const el of byId.values()) {
        const btns = el._buttons || el.querySelectorAll("button");
        for (const b of btns) {
          if (b.id === id) return b;
        }
      }
      return null;
    },
    addEventListener() {},
    removeEventListener() {}
  };

  function makeDummy() {
    const obj = {
      position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { set() {} },
      visible: true,
      userData: {},
      children: [],
      material: {},
      rotateX() {},
      setMatrixAt() {},
      instanceMatrix: { needsUpdate: false },
      geometry: { rotateX() {}, dispose() {} },
      matrix: { constructor: function Mat() { this.makeTranslation = () => {}; this.makeScale = () => {}; this.setPosition = () => {}; } },
      add(c) { this.children.push(c); },
      traverse() {},
      getObjectByName(name) { return name === "lighthouse" ? tower : null; }
    };
    return obj;
  }
  const tower = makeDummy();
  const scene = makeDummy();
  const makeKitCtor = () => function () { return makeDummy(); };
  const CA = {
    scene,
    camera: makeDummy(),
    captain: makeDummy(),
    mode: "walk",
    keys: {},
    state: () => state,
    setScore: (n) => { state.score = n; },
    save: () => {},
    walkRects: [],
    walkCircles: [],
    obstacles: [],
    rocks: [],
    deep: { SIGHTS: [], groundAt: () => 0 },
    isl: {
      L: [{ id: "parrot", cx: 0, cz: 0, R: 18, ground: () => 0.5 }],
      found: (id) => !!(state.v43 && state.v43.isles && state.v43.isles[id])
    },
    gfxKit: new Proxy({}, { get: () => makeKitCtor() })
  };

  const sandbox = {
    window: { CaptainAdventure: CA, performance: { now: () => 0 } },
    document: doc,
    performance: { now: () => 0 },
    requestAnimationFrame: () => 0,
    console
  };
  sandbox.window.document = doc;
  sandbox.window.window = sandbox.window;
  vm.runInNewContext(outlyingSrc, sandbox, { filename: "outlying.js" });
  return { Outlying: sandbox.window.Outlying, state, doc, tower, getCard: () => byId.get("outlying-card") };
}

function getChoiceButtons(card) {
  return (card._buttons || card.querySelectorAll("button")).filter((b) => { const v = b.getAttribute("data-i"); return v !== null && v !== "close"; });
}

function checkBalancedLengths(choices, label) {
  const lens = choices.map((c) => c.length);
  const min = Math.min(...lens);
  const max = Math.max(...lens);
  const ratio = max / Math.max(1, min);
  assert.ok(ratio <= 1.6, `${label}: unbalanced choice lengths ${JSON.stringify(lens)} (ratio ${ratio.toFixed(2)})`);
}

// 1. Secret-card gate blocks parrot-listen when secret is not owned
{
  const h = makeHarness({ hasParrot: false, score: 50 });
  h.Outlying.openSet("parrot-listen");
  const card = h.getCard();
  assert.ok(card, "card should be rendered when blocked");
  assert.equal(card.style.display, "block", "gate card should be visible");
  assert.match(card.innerHTML, /Talking parrot/i, "gate message should mention Talking parrot secret card");
  assert.match(card.innerHTML, /secret card/i, "gate message should tell kids to find the secret card first");
  assert.equal(getChoiceButtons(card).length, 0, "blocked parrot-listen must not show quiz answer buttons");
  assert.equal(h.state.score, 50, "blocked parrot-listen must not deduct coins");
  assert.equal(h.state.v52.cleared["parrot-listen"], undefined, "blocked parrot-listen must not mark cleared");
  const okBtn = h.doc.getElementById("outlying-gate-ok");
  assert.ok(okBtn && typeof okBtn.onclick === "function", "gate card must provide an Okay close button");
  okBtn.onclick();
  assert.equal(card.style.display, "none", "Okay button should close gate card");
  console.log("PASS 1 parrot-listen gated behind Parrot Palms Talking parrot secret card");
}

// 2. Secret-card owned unlocks parrot-listen and grades/pays accurately
{
  const h = makeHarness({ hasParrot: true, score: 50 });
  h.Outlying.openSet("parrot-listen");
  const card = h.getCard();
  const qs = h.Outlying.SETS["parrot-listen"].questions;
  const displayedCorrectPositions = [];
  for (let i = 0; i < qs.length; i++) {
    const btns = getChoiceButtons(card);
    assert.equal(btns.length, 4, `Q${i + 1} should show 4 choices`);
    const pos = btns.findIndex((b) => Number(b.getAttribute("data-i")) === qs[i].answer);
    assert.ok(pos >= 0, `Q${i + 1} should contain the correct answer button`);
    displayedCorrectPositions.push(pos);
    btns[pos].onclick();
  }
  assert.ok(displayedCorrectPositions.some((p) => p !== 0), `choices must be shuffled, got positions ${displayedCorrectPositions}`);
  assert.ok(displayedCorrectPositions.every((p) => p >= 0 && p <= 3), `correct answer must land in slots A-D, got ${displayedCorrectPositions}`);
  assert.equal(h.state.score, 70, "first-try perfect parrot-listen should pay +20 coins");
  assert.equal(h.state.v52.cleared["parrot-listen"], 1);
  // Replay pays 0 coins
  h.Outlying.openSet("parrot-listen");
  for (let i = 0; i < qs.length; i++) {
    const btns = getChoiceButtons(card);
    const rightBtn = btns.find((b) => Number(b.getAttribute("data-i")) === qs[i].answer);
    rightBtn.onclick();
  }
  assert.equal(h.state.score, 70, "replay of parrot-listen must pay 0 coins");
  console.log("PASS 2 parrot-listen unlocked with secret card, shuffled choices graded accurately, payout 20/0");
}

// 3. Practice mode grades wrong picks instead of advancing blindly and avoids leaked explanation/unrelated boating distractors
{
  const h = makeHarness({ hasParrot: true, score: 50 });
  h.Outlying.openSet("parrot-listen");
  const card = h.getCard();
  const qs = h.Outlying.SETS["parrot-listen"].questions;
  // Intentionally miss Q1 -> enter practice mode
  const wrongAsk = getChoiceButtons(card).find((b) => Number(b.getAttribute("data-i")) !== qs[0].answer);
  wrongAsk.onclick();
  assert.match(card.innerHTML, /Practice · 0 coins/, "wrong answer should open practice mode");
  assert.ok(!card.innerHTML.includes(qs[0].explanation), "practice prompt must not leak explanation verbatim");
  for (const banned of [
    "Turn away from the markers and guess",
    "Ignore the buoy colors in open water",
    "Sail straight without checking the chart"
  ]) {
    assert.ok(!card.innerHTML.includes(banned), `practice choices must not include unrelated distractor: ${banned}`);
  }
  // Wrong pick inside practice must NOT advance back to the graded question
  const wrongPractice = getChoiceButtons(card).find((b) => Number(b.getAttribute("data-i")) !== qs[0].practice.answer);
  wrongPractice.onclick();
  assert.match(card.innerHTML, /Practice · 0 coins/, "wrong practice pick must stay in practice mode");
  assert.match(card.innerHTML, /try again/i, "wrong practice pick should show retry hint");
  // Right pick inside practice returns to the graded question
  const rightPractice = getChoiceButtons(card).find((b) => Number(b.getAttribute("data-i")) === qs[0].practice.answer);
  rightPractice.onclick();
  assert.match(card.innerHTML, /Listen first/, "right practice pick should return to graded question");
  // Finish round with all right answers -> retry payout (10 coins, not 20)
  for (let i = 0; i < qs.length; i++) {
    const rightBtn = getChoiceButtons(card).find((b) => Number(b.getAttribute("data-i")) === qs[i].answer);
    rightBtn.onclick();
  }
  assert.equal(h.state.score, 60, "round with a miss should pay SET_RETRY (10 coins)");
  console.log("PASS 3 practice mode grades wrong picks, keeps retry hint, avoids leaked explanation & unrelated distractors");
}

// 4. Question content quality checks across outlying.js (parrot-listen, parrot-tide)
{
  const h = makeHarness({ hasParrot: true });
  assert.ok(!/Retieing/.test(outlyingSrc), "Retieing typo must be removed from outlying.js");
  assert.ok(!/Parrots do not eat/.test(outlyingSrc), "banned joke distractor must be removed");
  assert.ok(!/The shells were the food/.test(outlyingSrc), "banned joke distractor must be removed");
  for (const id of ["parrot-listen", "parrot-tide"]) {
    const qs = h.Outlying.SETS[id].questions;
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      const maxLen = Math.max(...q.choices.map((c) => c.length));
      if (maxLen >= 10) checkBalancedLengths(q.choices, `${id} Q${i + 1}`);
      assert.ok(!q.choices.includes("Yes") && !q.choices.includes("No"), `${id} Q${i + 1} should not be a Yes/No question`);
    }
  }
  console.log("PASS 4 outlying.js parrot-listen & parrot-tide content, typo, balance, and banned distractors clean");
}

// 5. v50.js loreFor("parrot") balanced lengths, genuine inference, no banned distractor
{
  assert.ok(!/The shells were a buried chest of coins\./.test(v50Src), "v50.js must remove absurd buried-chest distractor");
  const mMain = v50Src.match(/const pack = \{[\s\S]*?parrot: (\[[^\n]+\])/);
  const mInfer = v50Src.match(/const infer = \{[\s\S]*?parrot: (\[[^\n]+\])/);
  const mDetail = v50Src.match(/const detail = \{[\s\S]*?parrot: (\[[^\n]+\])/);
  assert.ok(mMain && mInfer && mDetail, "could not extract loreFor parrot arrays from v50.js");
  const mainArr = vm.runInNewContext(mMain[1]);
  const inferArr = vm.runInNewContext(mInfer[1]);
  const detailArr = vm.runInNewContext(mDetail[1]);
  checkBalancedLengths(mainArr, "v50 loreFor(parrot).main");
  checkBalancedLengths(inferArr, "v50 loreFor(parrot).infer");
  checkBalancedLengths(detailArr, "v50 loreFor(parrot).detail");
  assert.ok(!/hunting for fruit/i.test(inferArr[0]), "inference answer must not repeat the explicitly stated fruit fact");
  console.log("PASS 5 v50.js loreFor(parrot) balanced lengths, genuine inference, no banned distractor");
}

// 6. Lighthouse Rock light-lamp matches LAMP_PRICE (19) with zero 19 vs 25 contradiction
{
  const h = makeHarness({ hasParrot: true });
  const lampSet = h.Outlying.SETS["light-lamp"];
  assert.equal(lampSet.price, 19, "light-lamp price must remain LAMP_PRICE = 19");
  assert.ok(lampSet.blurb.includes("19 coins") && !lampSet.blurb.includes("25"), "light-lamp blurb must say 19 coins, not 25");
  const q2 = lampSet.questions[1];
  assert.ok(q2.fact.includes("19 coins"), "light-lamp Q2 fact must state 19 coins");
  assert.equal(q2.choices[q2.answer], "19", "light-lamp Q2 answer must be 19");
  assert.ok(q2.explanation.includes("19-coin") && !q2.explanation.includes("25"), "light-lamp Q2 explanation must say 19-coin, not 25");
  console.log("PASS 6 Lighthouse Rock light-lamp aligned to LAMP_PRICE (19 coins) with zero 19 vs 25 contradiction");
}

// 7. Other-island banned joke distractors, Yes/No removal, and balanced lengths across outlying.js & v50.js
{
  const bannedOutlying = [
    "The rock is made of cake",
    "We saw a dragon",
    "The sea is a road",
    "The tide stops",
    "The log writes itself",
    "The sandbar's length",
    "A parrot's shells",
    "The home garage",
    "To carry the boat",
    "Parrots do not eat",
    "The shells were the food"
  ];
  for (const phrase of bannedOutlying) {
    assert.ok(!outlyingSrc.includes(phrase), `outlying.js must not contain banned distractor: ${phrase}`);
  }
  assert.ok(!v50Src.includes("The shells were a buried chest of coins."), "v50.js must not contain banned buried-chest distractor");
  assert.ok(!v50Src.includes("send the boat back to the dock"), "v50.js harbor infer should match LORE.harbor 'waits and looks again'");

  const h = makeHarness({ hasParrot: true });
  for (const id of ["parrot-listen", "parrot-tide", "light-log", "light-lamp", "dolphin-count", "treasure-code", "treasure-bearing"]) {
    const qs = h.Outlying.SETS[id].questions;
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      const maxLen = Math.max(...q.choices.map((c) => c.length));
      if (maxLen >= 10) checkBalancedLengths(q.choices, `${id} Q${i + 1}`);
      assert.ok(!q.choices.includes("Yes") && !q.choices.includes("No"), `${id} Q${i + 1} should not be a Yes/No question`);
    }
  }

  const loreMatch = v50Src.match(/function loreFor\(id\) \{[\s\S]*?\n  \}/);
  assert.ok(loreMatch, "could not extract loreFor(id) from v50.js");
  const loreFnSrc = loreMatch[0];
  const loreMapMatch = v50Src.match(/const LORE = \{[\s\S]*?\n  \};/);
  assert.ok(loreMapMatch, "could not extract LORE from v50.js");
  const loreCtx = vm.runInNewContext(`${loreMapMatch[0]}; const wordCount = (t) => t.split(/\s+/).length; (${loreFnSrc})`);
  for (const isle of ["harbor", "turtle", "parrot", "pirate", "lighthouse"]) {
    const entry = loreCtx(isle);
    assert.ok(entry, `loreFor(${isle}) returned null`);
    for (const blockName of ["main", "infer", "detail"]) {
      checkBalancedLengths(entry[blockName].choices, `v50 loreFor(${isle}).${blockName}`);
    }
  }
  console.log("PASS 7 zero banned distractors, no Yes/No traps, and balanced lengths across outlying.js & all 5 v50 loreFor islands");
}

// 8. v50.js orderOf(q) can place source index 0 in slot A (0) as well as B/C/D
{
  const m = v50Src.match(/function orderOf\(q\) \{[\s\S]*?\n  \}/);
  assert.ok(m, "could not extract orderOf(q) from v50.js");
  const orderOf = vm.runInNewContext(`(${m[0]})`);
  const seenSlots = new Set();
  for (let i = 0; i < 40; i++) {
    const q = { prompt: `Question ${i}` };
    const perm = orderOf(q);
    seenSlots.add(perm.indexOf(0));
  }
  assert.ok(seenSlots.has(0), `v50.js orderOf(q) must place index 0 in slot A (0); saw slots ${[...seenSlots].sort()}`);
  assert.equal(seenSlots.size, 4, `v50.js orderOf(q) should cover all 4 slots; saw ${[...seenSlots].sort()}`);
  console.log("PASS 8 v50.js orderOf(q) distributes index 0 across all 4 slots including slot A (0)");
}

function capPattern(text) {
  const t = String(text).trim();
  const trail = (t.match(/[.!?]+$/) || [""])[0];
  const first = t[0] || "";
  const cap = /[A-Z]/.test(first) ? "upper" : /[a-z]/.test(first) ? "lower" : "other";
  return cap + "|" + trail;
}

function assertNoGiveaway(choices, answerIdx, label) {
  const trimmed = choices.map((c) => String(c).trim());
  const lens = trimmed.map((c) => c.length);
  const correctLen = lens[answerIdx];
  const maxOther = Math.max(...lens.filter((_, i) => i !== answerIdx));
  const extra = correctLen - maxOther;
  const thresh = Math.max(0.15 * maxOther, 4);
  assert.ok(
    !(correctLen > maxOther && extra > thresh),
    `${label}: correct answer is uniquely longest by ${extra} chars (limit ${thresh.toFixed(2)}); lengths ${JSON.stringify(lens)}`
  );
  const patterns = trimmed.map(capPattern);
  const uniquePattern = patterns.filter((_, i) => i !== answerIdx).every((p) => p !== patterns[answerIdx]);
  assert.ok(!uniquePattern, `${label}: correct answer is the only choice with pattern ${patterns[answerIdx]} (${JSON.stringify(patterns)})`);
}

function loreBundle() {
  const loreMatch = v50Src.match(/function loreFor\(id\) \{[\s\S]*?\n  \}/);
  assert.ok(loreMatch, "could not extract loreFor(id) from v50.js");
  const loreMapMatch = v50Src.match(/const LORE = \{[\s\S]*?\n  \};/);
  assert.ok(loreMapMatch, "could not extract LORE from v50.js");
  return vm.runInNewContext(`${loreMapMatch[0]}; const wordCount = (t) => t.split(/\\s+/).length; (${loreMatch[0]})`);
}

// 9. Edited questions must not give away the answer by unique length or punctuation
{
  const h = makeHarness({ hasParrot: true });
  const edited = ["parrot-listen", "parrot-tide", "light-log", "light-lamp", "dolphin-count", "treasure-code", "treasure-bearing"];
  for (const id of edited) {
    h.Outlying.SETS[id].questions.forEach((q, i) => assertNoGiveaway(q.choices, q.answer, `${id} Q${i + 1}`));
  }
  const loreFor = loreBundle();
  for (const isle of ["harbor", "turtle", "parrot", "pirate", "lighthouse"]) {
    const entry = loreFor(isle);
    for (const block of ["main", "infer", "detail"]) {
      assertNoGiveaway(entry[block].choices, entry[block].answer, `lore ${isle}.${block}`);
    }
  }
  console.log("PASS 9 edited outlying and loreFor choices have no unique-length or unique-punctuation giveaway");
}

// 10. Displayed correct slot can land on A, B, C, and D for outlying and loreFor
{
  const h = makeHarness({ hasParrot: true });
  const edited = ["parrot-listen", "parrot-tide", "light-log", "light-lamp", "dolphin-count", "treasure-code", "treasure-bearing"];
  const outSlots = new Set();
  for (const id of edited) {
    h.Outlying.openSet(id);
    const card = h.getCard();
    const qs = h.Outlying.SETS[id].questions;
    for (let i = 0; i < qs.length; i++) {
      const btns = getChoiceButtons(card);
      const pos = btns.findIndex((b) => Number(b.getAttribute("data-i")) === qs[i].answer);
      assert.ok(pos >= 0, `${id} Q${i + 1} missing correct button`);
      outSlots.add(pos);
      btns[pos].onclick();
    }
    const done = h.doc.getElementById("outlying-done");
    if (done && typeof done.onclick === "function") done.onclick();
  }
  assert.deepEqual([...outSlots].sort(), [0, 1, 2, 3], `outlying edited sets must use slots A-D, saw ${[...outSlots].sort()}`);

  const orderMatch = v50Src.match(/function orderOf\(q\) \{[\s\S]*?\n  \}/);
  const orderOf = vm.runInNewContext(`(${orderMatch[0]})`);
  const loreFor = loreBundle();
  const loreSlots = new Set();
  for (const isle of ["harbor", "turtle", "parrot", "pirate", "lighthouse"]) {
    const entry = loreFor(isle);
    for (const block of ["main", "infer", "detail"]) {
      const q = entry[block];
      loreSlots.add(orderOf({ prompt: q.prompt, choices: q.choices }).indexOf(q.answer));
    }
  }
  assert.deepEqual([...loreSlots].sort(), [0, 1, 2, 3], `v50 loreFor must use slots A-D, saw ${[...loreSlots].sort()}`);
  console.log("PASS 10 displayed correct slots cover A, B, C, and D for outlying and loreFor");
}

// 11. parrot-listen questions are answerable from the fact shown on the card
{
  const h = makeHarness({ hasParrot: true });
  const qs = h.Outlying.SETS["parrot-listen"].questions;
  assert.match(qs[0].fact, /\brope\b/i, "parrot-listen Q1 fact must name the word the parrot said");
  assert.match(qs[2].fact, /palms were healthy/i, "parrot-listen Q3 fact must include the notebook facts");
  assert.match(qs[2].fact, /path was dry/i, "parrot-listen Q3 fact must include the notebook facts");
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const parrotDef = html.match(/id:"parrot"[\s\S]{0,280}fact:"([^"]+)"/);
  assert.ok(parrotDef, "Parrot Palms secret-card definition must exist in index.html");
  assert.match(parrotDef[1], /\brope\b/i, "Talking parrot secret-card fact must name the word rope");
  console.log("PASS 11 parrot-listen facts and Talking parrot secret card name the word rope");
}

console.log("tests/parrot-palms-quiz.test.mjs: ALL 11/11 TESTS PASSED");
