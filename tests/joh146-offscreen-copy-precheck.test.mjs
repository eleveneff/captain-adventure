/**
 * JOH-146 (Captain Adventure slice): Zero-browser pure-Node pre-check against
 * per-frame offscreen WebGL copies.
 *
 * Scans owned runtime JS files (top-level + nested *.js, excluding vendor/,
 * node_modules/, docs/, tests/, scripts/, screenshots/, concepts/, review/)
 * and inline <script> blocks in index.html.
 *
 * Fails on:
 *   1. webgl-canvas-drawImage: drawImage() whose source is a WebGL canvas
 *      (gl.canvas, renderer.domElement, or a variable/canvas bound to a WebGL
 *      context or WebGLRenderer).
 *   2. preserve-drawing-buffer: runtime `preserveDrawingBuffer: true` (or `!0`).
 *   3. render-target-screen-copy: `new WebGLRenderTarget(...)` (or
 *      `WebGLMultipleRenderTargets`) paired with a screen copy/blit/readback
 *      (`setRenderTarget(null)`, `blitFramebuffer`, `copyFramebufferToTexture`,
 *      `copyTextureToTexture`, `readRenderTargetPixels`, `drawImage`), or a
 *      direct `blitFramebuffer` / `copyFramebufferToTexture` call.
 *
 * Pre-existing legacy sites are frozen in a shrink-only file+snippet allowlist
 * in `tests/precheck-declarations.json` under `offscreenCopy.legacyBaseline`.
 * Each entry may be consumed at most once (swapping or duplicating a legacy hit
 * fails). Zero browser launches.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DECL_PATH = path.join(ROOT, "tests", "precheck-declarations.json");
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "vendor",
  "docs",
  "tests",
  "scripts",
  "screenshots",
  "concepts",
  "review",
]);

function walkJs(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.isDirectory()) {
      if (!SKIP_DIRS.has(ent.name)) walkJs(path.join(dir, ent.name), out);
    } else if (ent.name.endsWith(".js")) {
      out.push(path.join(dir, ent.name));
    }
  }
  return out;
}

/**
 * Strip JS line/block comments while preserving newlines and character offsets
 * for string literals, so commented-out prose (e.g. "zero drawImage blits")
 * never triggers false positives and line numbers stay exact.
 */
export function stripCommentsPreserveLines(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  let state = "code"; // code | sq | dq | tpl | slc | mlc
  while (i < n) {
    const ch = src[i];
    const next = i + 1 < n ? src[i + 1] : "";
    if (state === "code") {
      if (ch === "/" && next === "/") {
        out += "  ";
        i += 2;
        state = "slc";
      } else if (ch === "/" && next === "*") {
        out += "  ";
        i += 2;
        state = "mlc";
      } else if (ch === "'") {
        out += ch;
        i++;
        state = "sq";
      } else if (ch === '"') {
        out += ch;
        i++;
        state = "dq";
      } else if (ch === "`") {
        out += ch;
        i++;
        state = "tpl";
      } else {
        out += ch;
        i++;
      }
    } else if (state === "slc") {
      if (ch === "\n") {
        out += "\n";
        i++;
        state = "code";
      } else {
        out += " ";
        i++;
      }
    } else if (state === "mlc") {
      if (ch === "*" && next === "/") {
        out += "  ";
        i += 2;
        state = "code";
      } else {
        out += ch === "\n" ? "\n" : " ";
        i++;
      }
    } else if (state === "sq" || state === "dq" || state === "tpl") {
      const q = state === "sq" ? "'" : state === "dq" ? '"' : "`";
      if (ch === "\\" && i + 1 < n) {
        out += ch + next;
        i += 2;
      } else if (ch === q) {
        out += ch;
        i++;
        state = "code";
      } else {
        out += ch;
        i++;
      }
    }
  }
  return out;
}

function lineNumberAt(src, idx) {
  let line = 1;
  for (let i = 0; i < idx && i < src.length; i++) {
    if (src.charCodeAt(i) === 10) line++;
  }
  return line;
}

function lineTextAt(rawLines, lineNo) {
  return (rawLines[lineNo - 1] || "").trim();
}

/**
 * Collect identifiers in `code` that are known to hold a WebGL canvas or WebGL
 * rendering context / renderer so aliased `ctx.drawImage(offCanvas, ...)` calls
 * are caught as well as direct `ctx.drawImage(gl.canvas, ...)`.
 */
function collectWebglBindings(code) {
  const glCanvases = new Set(["glCanvas", "webglCanvas", "stadiumCanvas", "offscreenGlCanvas"]);
  const glContexts = new Set(["gl"]);
  const glRenderers = new Set(["renderer"]);

  // var c = doc.createElement("canvas"); ... c.getContext("webgl"|"webgl2"|"experimental-webgl")
  for (const m of code.matchAll(/([A-Za-z_$][\w$]*)\s*\.getContext\s*\(\s*["'](?:experimental-)?webgl2?["']/g)) {
    glCanvases.add(m[1]);
  }
  // var gl = c.getContext("webgl"...)
  for (const m of code.matchAll(/\b(?:var|let|const)?\s*([A-Za-z_$][\w$]*)\s*=\s*([A-Za-z_$][\w$]*)\.getContext\s*\(\s*["'](?:experimental-)?webgl2?["']/g)) {
    glContexts.add(m[1]);
    glCanvases.add(m[2]);
  }
  // var r = new THREE.WebGLRenderer({ canvas: c, ... })
  for (const m of code.matchAll(/\b(?:var|let|const)?\s*([A-Za-z_$][\w$]*)\s*=\s*new\s+(?:[A-Za-z_$][\w$]*\.)?WebGLRenderer\s*\(([^)]*)\)/g)) {
    glRenderers.add(m[1]);
    const cm = m[2].match(/\bcanvas\s*:\s*([A-Za-z_$][\w$]*)/);
    if (cm) glCanvases.add(cm[1]);
  }
  // var src = gl.canvas | renderer.domElement
  for (const m of code.matchAll(/\b(?:var|let|const)?\s*([A-Za-z_$][\w$]*)\s*=\s*([A-Za-z_$][\w$]*)\.(canvas|domElement)\b/g)) {
    if ((m[3] === "canvas" && glContexts.has(m[2])) || (m[3] === "domElement" && glRenderers.has(m[2]))) {
      glCanvases.add(m[1]);
    }
  }
  return { glCanvases, glContexts, glRenderers };
}

/**
 * Scan a single file/snippet string for the 3 JOH-146 rules.
 * Returns an array of `{ rule, file, line, snippet }`.
 */
export function findOffscreenCopyViolations(relFile, rawSrc, opts = {}) {
  const skipBundledThree = !!opts.skipBundledThree;
  const lineOffset = opts.lineOffset || 0;
  const code = stripCommentsPreserveLines(rawSrc);
  const rawLines = rawSrc.split(/\r?\n/);
  const hits = [];

  // Rule 1: drawImage from a WebGL canvas
  const { glCanvases, glContexts, glRenderers } = collectWebglBindings(code);
  const drawRe = /\.drawImage\s*\(\s*([A-Za-z_$][\w$.]*)/g;
  let m;
  while ((m = drawRe.exec(code))) {
    const arg = m[1];
    const parts = arg.split(".");
    const rootId = parts[0];
    const lastId = parts[parts.length - 1];
    const isGlCanvasProp =
      (lastId === "canvas" && (glContexts.has(parts[parts.length - 2]) || /(?:^|\.)gl$/.test(arg.slice(0, -".canvas".length)))) ||
      (lastId === "domElement" && (glRenderers.has(parts[parts.length - 2]) || /renderer$/i.test(parts[parts.length - 2] || "")));
    const isGlCanvasVar = parts.length === 1 && glCanvases.has(rootId);
    const isNestedGlCanvas = parts.length > 1 && glCanvases.has(lastId);
    if (isGlCanvasProp || isGlCanvasVar || isNestedGlCanvas) {
      const localLine = lineNumberAt(code, m.index);
      hits.push({
        rule: "webgl-canvas-drawImage",
        file: relFile,
        line: localLine + lineOffset,
        snippet: lineTextAt(rawLines, localLine),
      });
    }
  }

  // Rule 2: runtime preserveDrawingBuffer with any value other than an explicit
  // false / !1. Covers quoted and computed keys, shorthand properties, variables
  // and later assignments. Bundled Three.js forwards this option internally.
  const pdbRe = skipBundledThree
    ? /\bpreserveDrawingBuffer\s*:\s*(?:true|!0)\b/g
    : /\bpreserveDrawingBuffer\b/g;
  function pdbFlagged(code, m) {
    if (skipBundledThree) return true;
    let before = code.slice(Math.max(0, m.index - 40), m.index);
    let rest = code.slice(m.index + m[0].length);
    const quote = before.slice(-1);
    if ((quote === '"' || quote === "'" || quote === String.fromCharCode(96)) && rest[0] === quote) {
      before = before.slice(0, -1);
      rest = rest.slice(1);
    }
    if (rest.trimStart().startsWith("]") && before.trimEnd().endsWith("[")) {
      rest = rest.trimStart().slice(1);
      before = before.trimEnd().slice(0, -1);
    }
    rest = rest.trimStart();
    let valueStart = -1;
    if (rest.startsWith(":")) valueStart = 1;
    else if (rest.startsWith("||=") || rest.startsWith("&&=") || rest.startsWith("??=")) valueStart = 3;
    else if (rest.startsWith("=") && !rest.startsWith("==") && !rest.startsWith("=>")) valueStart = 1;
    if (valueStart >= 0) {
      const value = rest.slice(valueStart).trimStart();
      const safe = value.match(/^(?:false|!1)/);
      if (!safe) return true;
      const tail = value.slice(safe[0].length).trimStart();
      return tail.length > 0 && ![",", "}", "]", ")", ";"].includes(tail[0]);
    }
    const prev = before.trimEnd().slice(-1);
    const next = rest[0];
    return (prev === "{" || prev === ",") && (next === "}" || next === ",");
  }
  while ((m = pdbRe.exec(code))) {
    if (!pdbFlagged(code, m)) continue;
    const localLine = lineNumberAt(code, m.index);
    hits.push({
      rule: "preserve-drawing-buffer",
      file: relFile,
      line: localLine + lineOffset,
      snippet: lineTextAt(rawLines, localLine),
    });
  }

  // Rule 3: per-frame WebGLRenderTarget copied/upscaled to screen (or direct blitFramebuffer/copyFramebufferToTexture)
  const hasScreenCopy =
    /\.setRenderTarget\s*\(\s*null\s*\)/.test(code) ||
    /\bblitFramebuffer\s*\(/.test(code) ||
    /\bcopyFramebufferToTexture\s*\(/.test(code) ||
    /\bcopyTextureToTexture\s*\(/.test(code) ||
    /\breadRenderTargetPixels\s*\(/.test(code) ||
    /\.drawImage\s*\(/.test(code);

  const rtRe = /\bnew\s+(?:[A-Za-z_$][\w$]*\.)?WebGL(?:Multiple)?RenderTarget\s*\(/g;
  while ((m = rtRe.exec(code))) {
    if (!hasScreenCopy) continue;
    const localLine = lineNumberAt(code, m.index);
    hits.push({
      rule: "render-target-screen-copy",
      file: relFile,
      line: localLine + lineOffset,
      snippet: lineTextAt(rawLines, localLine),
    });
  }

  if (!skipBundledThree) {
    const blitRe = /\.(blitFramebuffer|copyFramebufferToTexture)\s*\(/g;
    while ((m = blitRe.exec(code))) {
      const localLine = lineNumberAt(code, m.index);
      hits.push({
        rule: "render-target-screen-copy",
        file: relFile,
        line: localLine + lineOffset,
        snippet: lineTextAt(rawLines, localLine),
      });
    }
  }

  return hits;
}

/**
 * Scan repository runtime JS files + inline <script> blocks in index.html
 * against the shrink-only `file + snippet` baseline allowlist.
 */
export function scanRepoOffscreenCopies(repoRoot, baselineList) {
  if (!Array.isArray(baselineList)) {
    throw new Error("offscreenCopy.legacyBaseline missing or invalid in tests/precheck-declarations.json");
  }
  const left = new Map();
  for (const entry of baselineList) {
    if (!entry || !entry.file || !entry.snippet || !entry.rule) {
      throw new Error("offscreenCopy.legacyBaseline entry missing file, rule, or snippet");
    }
    const key = `${entry.file}\n${entry.rule}\n${entry.snippet.trim()}`;
    left.set(key, (left.get(key) || 0) + 1);
  }

  const allHits = [];
  const jsFiles = walkJs(repoRoot).sort();
  for (const abs of jsFiles) {
    const relFile = path.relative(repoRoot, abs).split(path.sep).join("/");
    const src = fs.readFileSync(abs, "utf8");
    for (const h of findOffscreenCopyViolations(relFile, src)) allHits.push(h);
  }

  let inlineBlocks = 0;
  const indexPath = path.join(repoRoot, "index.html");
  if (fs.existsSync(indexPath)) {
    const html = fs.readFileSync(indexPath, "utf8");
    const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
    let m;
    while ((m = re.exec(html))) {
      const attrs = m[1] || "";
      if (/\bsrc\s*=/.test(attrs)) continue;
      const tm = attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i);
      const type = tm ? tm[1].toLowerCase() : "";
      if (type && !["module", "text/javascript", "application/javascript", "text/ecmascript", "application/ecmascript"].includes(type)) {
        continue;
      }
      if (!m[2].trim()) continue;
      inlineBlocks++;
      const startLine = lineNumberAt(html, m.index) - 1;
      const isBundledThree = /revision:"186"/.test(m[2]) && /__THREE_DEVTOOLS__/.test(m[2]);
      for (const h of findOffscreenCopyViolations("index.html", m[2], { lineOffset: startLine, skipBundledThree: isBundledThree })) {
        allHits.push(h);
      }
    }
  }

  const newHits = [];
  const frozenHits = [];
  for (const h of allHits) {
    const key = `${h.file}\n${h.rule}\n${h.snippet.trim()}`;
    if ((left.get(key) || 0) > 0) {
      left.set(key, left.get(key) - 1);
      frozenHits.push(h);
    } else {
      newHits.push(h);
    }
  }

  const unusedAllowlist = [];
  for (const [key, count] of left.entries()) {
    if (count > 0) unusedAllowlist.push({ key, count });
  }

  return {
    ok: newHits.length === 0,
    filesScanned: jsFiles.length,
    inlineBlocksScanned: inlineBlocks,
    newHits,
    frozenHits,
    unusedAllowlist,
  };
}

// ---------- test runner ----------
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  let passed = 0;
  function test(name, fn) {
    fn();
    passed++;
    console.log("PASS " + name);
  }

  test("1 repo runtime JS + index.html inline scripts have zero new offscreen WebGL copy violations beyond shrink-only baseline", () => {
    const decl = JSON.parse(fs.readFileSync(DECL_PATH, "utf8"));
    const baseline = decl.offscreenCopy && decl.offscreenCopy.legacyBaseline;
    assert.ok(Array.isArray(baseline), "offscreenCopy.legacyBaseline must exist in tests/precheck-declarations.json");
    const res = scanRepoOffscreenCopies(ROOT, baseline);
    assert.equal(
      res.ok,
      true,
      "New offscreen WebGL copy violation(s): " +
        res.newHits.map((h) => `${h.file}:${h.line} [${h.rule}] ${h.snippet}`).join(" | ")
    );
    assert.equal(
      res.unusedAllowlist.length,
      0,
      "Stale shrink-only allowlist entry (remove once legacy site is deleted): " +
        res.unusedAllowlist.map((u) => `${u.key.replace(/\n/g, " :: ")} (x${u.count})`).join(" | ")
    );
    console.log(
      `     scanned ${res.filesScanned} runtime .js files + ${res.inlineBlocksScanned} inline <script> blocks; ${res.frozenHits.length} frozen legacy hit(s), 0 new`
    );
  });

  test("2 mutation proof (rule 1): per-frame drawImage from WebGL canvas fails", () => {
    const direct = findOffscreenCopyViolations("sports-stadium.js", "ctx.drawImage(renderer.domElement, 0, 0, 960, 600);");
    assert.equal(direct.length, 1);
    assert.equal(direct[0].rule, "webgl-canvas-drawImage");

    const glProp = findOffscreenCopyViolations("fake.js", "if (ctx) ctx.drawImage(gl.canvas, 0, 0, 960, 600);");
    assert.equal(glProp.length, 1);
    assert.equal(glProp[0].rule, "webgl-canvas-drawImage");

    const aliased = findOffscreenCopyViolations(
      "aliased.js",
      [
        'var off = document.createElement("canvas");',
        'var ctxGl = off.getContext("webgl2");',
        "hudCtx.drawImage(off, 0, 0, 960, 600);",
      ].join("\n")
    );
    assert.equal(aliased.length, 1);
    assert.equal(aliased[0].rule, "webgl-canvas-drawImage");

    // Plain 2D sprite drawImage and comment text must NOT trigger.
    const clean2d = findOffscreenCopyViolations(
      "clean.js",
      "// zero drawImage blits\nvar img = new Image();\nctx.drawImage(img, 0, 0);"
    );
    assert.equal(clean2d.length, 0);
  });

  test("3 mutation proof (rule 2): runtime preserveDrawingBuffer: true fails", () => {
    const hitTrue = findOffscreenCopyViolations(
      "new-scene.js",
      'var r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });'
    );
    assert.equal(hitTrue.length, 1);
    assert.equal(hitTrue[0].rule, "preserve-drawing-buffer");

    const hitMin = findOffscreenCopyViolations(
      "min-scene.js",
      "var gl = c.getContext('webgl2', { preserveDrawingBuffer: !0 });"
    );
    assert.equal(hitMin.length, 1);
    assert.equal(hitMin[0].rule, "preserve-drawing-buffer");

    const dynamicForms = [
      "new THREE.WebGLRenderer({ preserveDrawingBuffer: pdb });",
      "new THREE.WebGLRenderer({ preserveDrawingBuffer });",
      "new THREE.WebGLRenderer({ 'preserveDrawingBuffer': true });",
      "canvas.getContext('webgl2', { preserveDrawingBuffer: pdb });",
      "canvas.getContext('webgl2', { preserveDrawingBuffer });",
      "options.preserveDrawingBuffer = true;",
      "options['preserveDrawingBuffer'] = pdb;",
      "new THREE.WebGLRenderer({ preserveDrawingBuffer: false || pdb });"
    ];
    for (const form of dynamicForms) {
      const hits = findOffscreenCopyViolations("dynamic.js", form);
      assert.equal(hits.length, 1, form);
      assert.equal(hits[0].rule, "preserve-drawing-buffer", form);
    }
    assert.equal(findOffscreenCopyViolations("safe.js", "const a = { preserveDrawingBuffer: !1 }; options.preserveDrawingBuffer = false;").length, 0);

    const clean = findOffscreenCopyViolations(
      "clean.js",
      "// avoid preserveDrawingBuffer: true\nvar r = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: false });"
    );
    assert.equal(clean.length, 0);
  });

  test("4 mutation proof (rule 3): per-frame WebGLRenderTarget copied/upscaled to screen fails", () => {
    const rtCopy = findOffscreenCopyViolations(
      "post.js",
      [
        "var rt = new THREE.WebGLRenderTarget(720, 450);",
        "renderer.setRenderTarget(rt);",
        "renderer.render(scene, cam);",
        "renderer.setRenderTarget(null);",
        "renderer.render(quadScene, quadCam);",
      ].join("\n")
    );
    assert.equal(rtCopy.length, 1);
    assert.equal(rtCopy[0].rule, "render-target-screen-copy");

    const blit = findOffscreenCopyViolations(
      "blit.js",
      "gl.blitFramebuffer(0, 0, 720, 450, 0, 0, 960, 600, gl.COLOR_BUFFER_BIT, gl.LINEAR);"
    );
    assert.equal(blit.length, 1);
    assert.equal(blit[0].rule, "render-target-screen-copy");

    const noScreenCopy = findOffscreenCopyViolations(
      "rt-only.js",
      "var rt = new THREE.WebGLRenderTarget(256, 256);"
    );
    assert.equal(noScreenCopy.length, 0);
  });

  test("5 mutation proof (allowlist hygiene): empty baseline flags known legacy sites", () => {
    const res = scanRepoOffscreenCopies(ROOT, []);
    assert.equal(res.ok, false, "empty baseline must flag known legacy offscreen copy / preserveDrawingBuffer sites");
    assert.ok(res.newHits.length >= 3, `expected >= 3 legacy hits, got ${res.newHits.length}`);
  });

  console.log(`tests/joh146-offscreen-copy-precheck.test.mjs: ALL ${passed}/5 TESTS PASSED`);
}
