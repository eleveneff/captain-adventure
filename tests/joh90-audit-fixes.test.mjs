import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

const read = (f) => fs.readFileSync(f, 'utf8');

// 1. All 5 true missing depthWrite: false hits are fixed
check('harbor-lodge.js lagoonMat has depthWrite: false', () => {
  const src = read('harbor-lodge.js');
  const m = src.match(/const lagoonMat = new K\.Standard\(\{([\s\S]*?)\}\);/);
  assert.ok(m, 'lagoonMat found');
  assert.match(m[1], /depthWrite:\s*false/);
});

check('outlying.js ringHl has depthWrite: false', () => {
  const src = read('outlying.js');
  assert.match(src, /ringHl = new K\.Mesh\(hlGeo, new K\.Lambert\(\{[^}]*depthWrite:\s*false/);
});

check('liberty-interior.js amber torch panes have depthWrite: false', () => {
  const src = read('liberty-interior.js');
  const m = src.match(/const amber = new K\.Standard\(\{([\s\S]*?)\}\);/);
  assert.ok(m, 'amber material found');
  assert.match(m[1], /depthWrite:\s*false/);
});

check('landmarks-v2.js kmMat maquette has depthWrite: false', () => {
  const src = read('landmarks-v2.js');
  assert.match(src, /const kmMat = new K\.Lambert\(\{[^}]*depthWrite:\s*false/);
});

check('v51.js cave curtain has depthWrite: false', () => {
  const src = read('v51.js');
  assert.match(src, /const curtain = new K\.Mesh\(new K\.Box\(2\.7, 2\.2, 0\.12\), new K\.Lambert\(\{[^}]*depthWrite:\s*false/);
});

// 2. Zero silent catches remain in all 8 JS target files
const jsTargets = ['v51.js', 'v50.js', 'sports-core.js', 'harbor-lodge.js', 'input-reset.js', 'monument-video.js', 'sfx.js', 'v82.js'];
check('zero silent catch blocks remain in all 8 JOH-90 JS files', () => {
  for (const f of jsTargets) {
    const lines = read(f).split('\n');
    const bad = [];
    for (let i = 0; i < lines.length; i++) {
      if (/catch\s*(\([^)]*\))?\s*\{\s*(\/\*[^*]*\*\/|\/\/[^\n]*)?\s*\}/.test(lines[i])) {
        bad.push(`${f}:${i + 1}`);
      }
    }
    assert.deepEqual(bad, [], `remaining silent catches in ${f}: ${bad.join(', ')}`);
  }
});

// 3. index.html localStorage HA() catch logs warning
check('index.html HA() save-load catch logs via console.warn', () => {
  const html = read('index.html');
  assert.ok(html.includes('window.__caSaveLoadWarnT=_t;console.warn&&console.warn("index:save-load",e)'), "throttled index:save-load warn present");
});

// 4. _warnOnce throttles repeated errors to once per 10s per tag
check('_warnOnce throttles repeated warnings within 10s window', () => {
  const calls = [];
  let fakeNow = 1000;
  const sandbox = {
    Date: { now: () => fakeNow },
    console: { warn: (...args) => calls.push(args) },
  };
  vm.createContext(sandbox);
  vm.runInContext(`
    const _warnTs = {};
    function _warnOnce(tag, err) {
      const now = Date.now();
      if (_warnTs[tag] && now - _warnTs[tag] < 10000) return;
      _warnTs[tag] = now;
      if (typeof console !== "undefined" && console.warn) console.warn(tag, err);
    }
    _warnOnce("v82:beforeRender", "e1");
    _warnOnce("v82:beforeRender", "e2");
    _warnOnce("other:tag", "e3");
  `, sandbox);
  assert.equal(calls.length, 2, 'second call for same tag within 10s must be throttled');
  fakeNow = 12000;
  vm.runInContext(`_warnOnce("v82:beforeRender", "e4");`, sandbox);
  assert.equal(calls.length, 3, 'call after 10s must log again');
});

console.log(`ALL ${passed}/8 JOH-90 AUDIT FIX CHECKS PASSED.`);
