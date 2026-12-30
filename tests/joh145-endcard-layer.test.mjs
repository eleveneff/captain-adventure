/* JOH-145: the mini-game card and win burst stay above the stadium HUD canvas. Zero browser launches. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(root, "sports-stadium.js"), "utf8");

function section(name, next) {
  const a = src.indexOf("function " + name + "(");
  const b = src.indexOf("function " + next + "(", a + 1);
  assert.ok(a >= 0 && b > a, "found " + name);
  return src.slice(a, b);
}

function element(cls) {
  return {
    style: { zIndex: "" },
    classList: { contains: (c) => c === cls },
    parentNode: null,
    setAttribute() {}
  };
}

const hud = element(""), card = element("mg-card"), burst = element("ca-win-burst");
card.style.zIndex = "";
const children = [hud, card, burst];
const stage = {
  appendChild(el) { el.parentNode = this; children.push(el); return el; },
  insertBefore(el, ref) { el.parentNode = this; children.splice(children.indexOf(ref), 0, el); return el; },
  removeChild(el) { children.splice(children.indexOf(el), 1); el.parentNode = null; },
  querySelector(sel) {
    if (sel === "canvas") return hud;
    if (sel === ".mg-card") return card;
    return null;
  },
  querySelectorAll(sel) {
    return [card, burst].filter((el) => sel.split(",").map((x) => x.trim()).some((x) => el.classList.contains(x.slice(1))));
  }
};
hud.nextSibling = card;
const doc = {
  querySelector: (sel) => sel === "#mg .mg-stage" ? stage : null,
  createElement: (tag) => element(tag)
};
const ctx = vm.createContext({ _state: {} });
vm.runInContext(section("mountVisibleCanvas", "numbers"), ctx);

const hudZ = () => Number(hud.style.zIndex);
function sheet() { return children.find((c) => c.parentNode === stage && typeof c.textContent === "string"); }

for (const previous of ["", "0"]) {
  card.style.zIndex = previous;
  burst.style.zIndex = previous;
  ctx.mountVisibleCanvas(doc, element(""));
  assert.equal(card.style.zIndex, "3", "mounted card gets z-index 3");
  assert.ok(Number(card.style.zIndex) > hudZ(), "card is above the HUD canvas");
  assert.ok(Number(burst.style.zIndex) > hudZ(), "win burst is above the HUD canvas");
  assert.ok(Number(burst.style.zIndex) >= Number(card.style.zIndex), "win burst stays above the card");

  // The host replaces the card's inline styles when it shows the end card.
  card.style.zIndex = "";
  const rule = sheet();
  assert.ok(rule, "stylesheet rule survives the host replacing the card's inline styles");
  for (const cls of ["mg-card", "ca-win-burst"]) {
    const prefix = "#mg .mg-stage > ." + cls + "{z-index:";
    const at = rule.textContent.indexOf(prefix);
    const m = at >= 0 ? [null, rule.textContent.slice(at + prefix.length).split("}")[0]] : null;
    assert.ok(m && Number(m[1]) > hudZ(), cls + " stylesheet z-index is above the HUD canvas");
  }

  ctx.unmountVisibleCanvas();
  assert.equal(card.style.zIndex, previous, "card z-index restored");
  assert.equal(burst.style.zIndex, previous, "win burst z-index restored");
  assert.equal(hud.style.zIndex, "", "HUD z-index restored");
  assert.equal(sheet(), undefined, "temporary stylesheet removed");
}
const disposeStart = src.indexOf("  function dispose() {");
assert.ok(disposeStart >= 0 && src.indexOf("unmountVisibleCanvas();", disposeStart) > disposeStart, "dispose unmounts the stadium canvas");
console.log("PASS JOH-145 end card and win burst stay above the HUD canvas and restore on dispose");
