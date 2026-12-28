import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const comfort = fs.readFileSync(path.join(root, 'comfort.js'), 'utf8');

// 1. Tablet/desktop #shop-btn right-rail docking exists
const min701 = html.match(/@media \(min-width: 701px\)\s*\{([\s\S]*?)\}/);
assert(min701, 'Missing @media (min-width: 701px) rule for #shop-btn');
assert(
  min701[1].includes('#shop-btn') &&
    min701[1].includes('right: 12px !important') &&
    min701[1].includes('top: 268px !important'),
  '#shop-btn must dock cleanly at right: 12px, top: 268px on >= 701px'
);

// 2. iPad landscape media query exists in both index.html and comfort.js
const ipadBlock = html.match(/@media \(min-width: 900px\) and \(max-width: 1366px\)\s*\{([\s\S]*?)\n\}/);
assert(ipadBlock, 'Missing iPad landscape media query (900px-1366px) in index.html');
const css = ipadBlock[1];

// 3. All interactive right-rail buttons stay >= 48px on iPad landscape
for (const sel of ['.rbtn', '#v4-btn', '#shop-btn']) {
  const m = css.match(new RegExp(sel.replace('.', '\\.') + '\\s*\\{([^}]*)\\}'));
  assert(m, `Missing ${sel} rule in iPad media query`);
  const w = m[1].match(/width:\s*(\d+)px/);
  const h = m[1].match(/height:\s*(\d+)px/);
  assert(w && Number(w[1]) >= 48, `${sel} width must be >= 48px, got ${w?.[1]}`);
  assert(h && Number(h[1]) >= 48, `${sel} height must be >= 48px, got ${h?.[1]}`);
}

// 4. Right-rail vertical stack spacing (zero overlap: 48px + 8px gap = 56px step)
const tops = ['#gear', '#touch-toggle', '#zoom', '#v4-btn', '#shop-btn'].map((sel) => {
  const m = css.match(new RegExp(sel + '\\s*\\{[^}]*top:\\s*(\\d+)px'));
  assert(m, `Missing top for ${sel}`);
  return [sel, Number(m[1])];
});
for (let i = 1; i < tops.length; i++) {
  const gap = tops[i][1] - tops[i - 1][1];
  assert(gap >= 56, `Right rail overlap between ${tops[i - 1][0]} and ${tops[i][0]}: step=${gap}px`);
}

// 5. Key HUD banners/chips tightened with non-colliding offsets
assert(css.includes('#isl-goal { top: 12px !important;'), '#isl-goal must move to top: 12px on iPad');
assert(css.includes('body.boat #isl-goal { top: 96px !important; }'), 'boat #isl-goal offset missing');
assert(css.includes('#ph-quest-chip { top: 48px !important;'), '#ph-quest-chip must sit below #isl-goal');
assert(css.includes('body.boat #ph-quest-chip { top: 132px !important; }'), 'boat #ph-quest-chip offset missing');
assert(css.includes('#winter-banner { bottom: 54px;'), '#winter-banner must clear #hint');
assert(css.includes('#prompt { bottom: 102px;'), '#prompt must clear #winter-banner');
assert(css.includes('#lap-hud { top: 68px !important;'), '#lap-hud tightened offset missing');

// 6. Required HUD elements are NOT hidden in the iPad media query
assert(!/display:\s*none|visibility:\s*hidden/.test(css), 'iPad media query must not hide required HUD controls');

// 7. comfort.js iPad rules tighten #sport-pill and #settings
assert(comfort.includes('@media (min-width:900px) and (max-width:1366px){'), 'Missing iPad media query in comfort.js');
assert(comfort.includes('#sport-pill{top:62px;min-height:56px;'), 'Missing tightened #sport-pill rule');
assert(comfort.includes('#settings{width:288px}'), 'Missing tightened #settings width rule');

console.log('PASS joh119-ipad-hud.test.mjs');
