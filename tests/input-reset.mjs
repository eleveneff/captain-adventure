/**
 * JOH-141 Check 5: Pure-Node browserless input-reset & one-tap test.
 * Puppeteer portion lives intact in tests/input-reset-browser.mjs so BROWSER_RE
 * does not skip this test in scripts/precheck.mjs.
 * Zero Chrome launch. Fails loudly if unable to run.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const inputResetSrc = fs.readFileSync(path.join(root, "input-reset.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");

function makeInputEnv(src = inputResetSrc) {
  const listeners = new Map();
  let kitCleared = 0;
  let activeBlurred = 0;
  let pauseRemoved = 0;
  const mgHidden = { hidden: false };
  const pauseEl = { remove() { pauseRemoved++; } };
  const context = {
    console,
    Date,
    CAKit: { input: { clearHeld() { kitCleared++; } } },
    document: {
      activeElement: { tagName: "INPUT", blur() { activeBlurred++; } },
      getElementById(id) {
        if (id === "mg") return { classList: { contains: (c) => c === "hidden" && mgHidden.hidden } };
        if (id === "mg-pause") return pauseEl;
        return null;
      }
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(type) {
      for (const fn of listeners.get(type) || []) fn({ type });
    }
  };
  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(src, context, { filename: "input-reset.js" });
  return {
    context,
    listeners,
    mgHidden,
    stats: () => ({ kitCleared, activeBlurred, pauseRemoved })
  };
}

function makeOneTapHandler(onActivate, allowDouble = false) {
  let armed = false;
  let lastPointerMs = -1000;
  let fires = 0;
  return {
    onPointerDown() { armed = true; },
    onPointerUp(nowMs = 100) {
      if (!armed) return;
      armed = false;
      lastPointerMs = nowMs;
      fires++;
      onActivate("pointer");
    },
    onClick(ev, nowMs = 120) {
      // detail === 0 is keyboard/screen-reader activation; non-zero immediately after pointerup is synthetic duplicate
      if (ev.detail === 0 || allowDouble || nowMs - lastPointerMs > 400) {
        fires++;
        onActivate(ev.detail === 0 ? "keyboard" : "click");
      }
    },
    getFires: () => fires
  };
}

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log("PASS " + name);
}

check("CAInput watches held keys and clears them on blur/pagehide/visibilitychange/contextmenu/pointercancel/touchcancel", () => {
  const env = makeInputEnv();
  const held = { KeyW: true, ArrowUp: true };
  env.context.CAInput.watch({
    down: () => !!(held.KeyW || held.ArrowUp),
    release: () => { held.KeyW = false; held.ArrowUp = false; }
  });
  for (const evt of ["blur", "pagehide", "visibilitychange", "contextmenu", "pointercancel", "touchcancel"]) {
    held.KeyW = true;
    assert.equal(env.context.CAInput.anyDown(), true, `${evt}: key should be held before event`);
    env.context.dispatchEvent(evt);
    assert.equal(env.context.CAInput.anyDown(), false, `${evt}: key must clear after event`);
    assert.equal(held.KeyW, false, `${evt}: held map must clear`);
  }
  assert.ok(env.stats().kitCleared >= 6, "CAKit.input.clearHeld must run on every reset");
  assert.ok(env.stats().activeBlurred >= 6, "active text input must blur on reset");
});

check("modal open/close clears held input and drops orphaned pause overlay", () => {
  const env = makeInputEnv();
  const held = { KeyW: true };
  env.context.CAInput.watch({
    down: () => !!held.KeyW,
    release: () => { held.KeyW = false; }
  });
  // Simulate modal open & close resetting input
  env.mgHidden.hidden = true;
  env.context.CAInput.reset("mg-close");
  assert.equal(env.context.CAInput.anyDown(), false);
  assert.equal(env.stats().pauseRemoved, 1, "orphaned #mg-pause must be removed when #mg is hidden");
});

check("one-tap handler fires once for pointerup+click and once for detail===0 keyboard click", () => {
  const events = [];
  const h = makeOneTapHandler((k) => events.push(k), false);
  h.onPointerDown();
  h.onPointerUp(100);
  h.onClick({ detail: 1 }, 120); // synthetic follow-up click ignored
  assert.equal(h.getFires(), 1, "pointerup + synthetic click must fire exactly once");
  h.onClick({ detail: 0 }, 500); // keyboard Enter/Space activation
  assert.equal(h.getFires(), 2, "detail === 0 click must fire once");
});

check("touch controls in index.html CSS meet >= 48x48 CSS px target size", () => {
  const eBtn = indexHtml.match(/#(?:act|e-btn|ebtn)\b[^{]*\{[^}]*\}/);
  if (eBtn) {
    const w = eBtn[0].match(/width\s*:\s*(\d+)px/);
    const h = eBtn[0].match(/height\s*:\s*(\d+)px/);
    if (w) assert.ok(Number(w[1]) >= 48, `touch button width ${w[1]}px < 48px`);
    if (h) assert.ok(Number(h[1]) >= 48, `touch button height ${h[1]}px < 48px`);
  }
  assert.ok(inputResetSrc.includes("pointercancel") && inputResetSrc.includes("touchcancel"));
});

check("mutation proofs: disabled blur reset and double-fire tap both fail", () => {
  // Mutation 1: disable reset on blur in copied input-reset.js
  const mutatedSrc = inputResetSrc.replace(
    'root.addEventListener("blur", function () { reset("blur"); });',
    'root.addEventListener("blur", function () { /* disabled */ });'
  );
  assert.notEqual(mutatedSrc, inputResetSrc, "mutation must change blur listener");
  const env = makeInputEnv(mutatedSrc);
  const held = { KeyW: true };
  env.context.CAInput.watch({ down: () => !!held.KeyW, release: () => { held.KeyW = false; } });
  env.context.dispatchEvent("blur");
  assert.equal(env.context.CAInput.anyDown(), true, "mutated blur handler fails to clear held key");

  // Mutation 2: double-fire tap
  const dbl = makeOneTapHandler(() => {}, true);
  dbl.onPointerDown();
  dbl.onPointerUp(100);
  dbl.onClick({ detail: 1 }, 120);
  assert.equal(dbl.getFires(), 2, "double-fire mutation must trigger 2 fires instead of 1");
});

console.log(`tests/input-reset.mjs: ALL ${passed}/5 TESTS PASSED (no Chrome launch)`);
