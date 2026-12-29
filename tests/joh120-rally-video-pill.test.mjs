import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mvSrc = fs.readFileSync(path.join(root, 'monument-video.js'), 'utf8');
const v51Src = fs.readFileSync(path.join(root, 'v51.js'), 'utf8');

// 1. Static CSS check: #vid-watch is hidden immediately during body.v51-racing (frame 0, no 250ms flash)
const hideRule = v51Src.match(/body\.v51-racing[^{]*\{[^}]*display:\s*none\s*!important[^}]*\}/);
assert(hideRule, 'Missing body.v51-racing display:none!important rule in v51.js');
assert(
  hideRule[0].includes('body.v51-racing #vid-watch'),
  'body.v51-racing display:none!important rule must include #vid-watch'
);
assert(
  hideRule[0].includes('pointer-events:none!important'),
  'body.v51-racing hide rule must also disable pointer-events'
);

// 2. Pedal guardrails: BRK / NITRO / GAS remain untouched and >= 48px wide
for (const [cls, minW] of [['brk', 68], ['boost', 84], ['gas', 86]]) {
  const m = v51Src.match(new RegExp(`#v51-race \\.pad button\\.${cls}\\{([^}]*)\\}`));
  assert(m, `Missing pedal rule for .${cls} in v51.js`);
  const wMatch = m[1].match(/min-width:(\d+)px/);
  assert(wMatch && Number(wMatch[1]) >= Math.max(48, minW), `.${cls} min-width changed unexpectedly: ${m[1]}`);
}

// 3. Video pill keeps >= 48px touch target height when shown
const vidCss = mvSrc.match(/#vid-watch\{([^}]*)\}/);
assert(vidCss, 'Missing #vid-watch CSS rule in monument-video.js');
const vidMinH = vidCss[1].match(/min-height:(\d+)px/);
assert(vidMinH && Number(vidMinH[1]) >= 48, `#vid-watch min-height must be >= 48px, got ${vidMinH?.[1]}`);

// 4. Behavioral check at both target viewports: iPad landscape (1194x834) and Desktop (1440x900)
function makeDom(width, height) {
  const classes = new Set();
  const byId = new Map();
  const attrs = (el) => ({
    setAttribute(k, v) { el._attrs[k] = String(v); },
    removeAttribute(k) {
      delete el._attrs[k];
      if (k === 'data-monument') delete el.dataset.monument;
    },
    getAttribute(k) { return el._attrs[k]; },
  });
  function createEl(tag) {
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      type: '',
      textContent: '',
      innerHTML: '',
      style: {},
      dataset: {},
      _attrs: {},
      children: [],
      firstChild: null,
      classList: {
        add(c) { el._cls.add(c); },
        remove(c) { el._cls.delete(c); },
        contains(c) { return el._cls.has(c); },
      },
      _cls: new Set(),
      addEventListener() {},
      appendChild(child) {
        el.children.push(child);
        if (!el.firstChild) el.firstChild = child;
        if (child.id) byId.set(child.id, child);
        return child;
      },
      insertBefore(child) { return el.appendChild(child); },
      querySelector(sel) {
        if (sel.startsWith('#')) return byId.get(sel.slice(1)) || createEl('div');
        return createEl('div');
      },
    };
    Object.assign(el, attrs(el));
    return el;
  }

  const head = createEl('head');
  const body = createEl('body');
  body.classList = {
    add(c) { classes.add(c); },
    remove(c) { classes.delete(c); },
    contains(c) { return classes.has(c); },
  };
  const doc = {
    hidden: false,
    head,
    body,
    createElement: createEl,
    getElementById(id) { return byId.get(id) || null; },
  };
  const win = {
    innerWidth: width,
    innerHeight: height,
    addEventListener() {},
    LibertyInterior: { inside: () => true, spots: [] },
    CaptainAdventure: { state: () => ({ score: 100 }), captain: { position: { x: 0, z: 0 } } },
  };
  const sandbox = {
    window: win,
    document: doc,
    location: { origin: 'http://localhost' },
    navigator: { onLine: true },
    console,
    setInterval: () => 1,
    clearInterval: () => {},
    Math, Date, Promise, Array, WeakSet, Number, encodeURIComponent,
  };
  vm.createContext(sandbox);
  vm.runInContext(mvSrc, sandbox, { filename: 'monument-video.js' });
  const btn = byId.get('vid-watch');
  assert(btn, 'monument-video.js must create #vid-watch button');
  return { win, body, btn, mv: win.MonumentVideo };
}

for (const [label, w, h] of [['iPad landscape 1194x834', 1194, 834], ['Desktop 1440x900', 1440, 900]]) {
  const { body, btn, mv } = makeDom(w, h);

  // Walking inside Liberty: video pill is shown
  mv.refresh();
  assert.equal(btn.style.display, 'block', `[${label}] #vid-watch should be visible when walking near a monument`);
  assert.equal(btn.dataset.monument, 'liberty', `[${label}] #vid-watch should bind to liberty`);

  // Active Rally race or driving/riding mini-game: video pill is hidden (zero pedal collision)
  for (const activeCls of ['v51-racing', 'driving', 'v82-riding']) {
    body.classList.add(activeCls);
    mv.refresh();
    assert.equal(btn.style.display, 'none', `[${label}] #vid-watch must be hidden during ${activeCls}`);
    assert.equal(btn.dataset.monument, undefined, `[${label}] #vid-watch data-monument must clear during ${activeCls}`);
    body.classList.remove(activeCls);
  }

  // Exiting Rally/driving: video pill restores when still at a monument
  mv.refresh();
  assert.equal(btn.style.display, 'block', `[${label}] #vid-watch should restore after exiting race/vehicle`);
  assert.equal(btn.dataset.monument, 'liberty', `[${label}] #vid-watch should re-bind liberty after exit`);

  mv.stopTimer();
}

console.log('PASS joh120-rally-video-pill.test.mjs');
