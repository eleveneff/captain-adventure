/**
 * Opens the real sports games, checks the gate teach-it, and saves shots.
 * Run alone: node tests/arcade-play.mjs
 * Needs http://127.0.0.1:8765 and the puppeteer install used by smoke.
 */
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.env.SHOT_DIR || "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });

const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox"]
});
const errors = [];
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(String(e.message || e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.setViewport({ width: 1280, height: 720 });
await page.goto("http://127.0.0.1:8765/index.html", { waitUntil: "networkidle0", timeout: 90000 });
await page.waitForFunction(() => window.CaptainAdventure && window.CaptainAdventure.mg && window.CAGridiron && CaptainAdventure.mg.defs, { timeout: 30000 });
await page.evaluate(() => document.getElementById("intro")?.classList.add("hidden"));

const swapped = await page.evaluate(() => ({
  tecmo: CaptainAdventure.mg.defs.tecmo.blurb,
  baseball: CaptainAdventure.mg.defs.baseball.blurb,
  football: CaptainAdventure.mg.defs.football.blurb
}));
check("gridiron module is the live game", /Eight plays/.test(swapped.tecmo || ""), swapped.tecmo);
check("derby module is the live game", /Four pitches/.test(swapped.baseball || ""), swapped.baseball);
check("field goal module is the live game", /Aim, power/.test(swapped.football || ""), swapped.football);

async function skipGate(id) {
  await page.evaluate((gameId) => {
    const C = window.CaptainAdventure;
    const s = C.state();
    s.gatePlays = Object.assign({}, s.gatePlays, { [gameId]: 1 });
    C.setScore(400);
    C.save();
  }, id);
}

async function startGame(id) {
  await skipGate(id);
  await page.evaluate((gameId) => window.CaptainAdventure.openMG(gameId), id);
  await page.waitForSelector("#mg .mg-start", { timeout: 8000 });
  const before = await page.evaluate(() => window.CaptainAdventure.state().score);
  await page.evaluate(() => document.querySelector("#mg .mg-start").click());
  await page.waitForFunction(() => {
  const p = window.CaptainAdventure.mg.phase;
  return p === "count" || p === "play";
}, { timeout: 8000 });
  const after = await page.evaluate(() => window.CaptainAdventure.state().score);
  return { before, after };
}

async function dismissLearn() {
  await page.evaluate(() => {
    document.getElementById("learn-exit")?.click();
    document.getElementById("liberty-exit")?.click();
  });
}

async function shot(name) {
  await dismissLearn();
  const file = path.join(outDir, name);
  const canvas = await page.$("#mg canvas");
  if (canvas) await canvas.screenshot({ path: file });
  else await page.screenshot({ path: file });
  console.log("SHOT", name);
}

await skipGate("baseball");
await page.evaluate(() => {
  const C = window.CaptainAdventure;
  C.state().gatePlays.baseball = 0;
  C.setScore(400);
  C.openMG("baseball");
});
await page.waitForSelector("#mg .mg-start", { timeout: 8000 });
await page.click("#mg .mg-start");
await page.waitForSelector("#mg .gch button", { timeout: 8000 });
const taught = await page.evaluate(() => {
  const buttons = [...document.querySelectorAll("#mg .gch button")];
  const before = document.querySelector("#mg .gq")?.textContent || "";
  const score = window.CaptainAdventure.state().score;
  const marks = document.querySelectorAll("#mg .gmarks span").length;
  const gate = window.CaptainAdventure.mg.gateState();
  const right = gate.perm.indexOf(gate.q.answer_index);
  buttons[(right + 1) % buttons.length].click();
  const why = document.querySelector("#mg .gwhy")?.textContent || "";
  return { before, why, score, marks, buttons: buttons.length };
});
check("a gate set has at least 3 marks", taught.marks >= 3, "marks " + taught.marks);
check("a wrong answer shows a teach-it", taught.why.length > 8, taught.why.slice(0, 80));
await page.evaluate(() => document.querySelector("#mg .mg-next").click());
await new Promise((r) => setTimeout(r, 400));
const practice = await page.evaluate((prev) => {
  const prompt = document.querySelector("#mg .gq")?.textContent || "";
  return { prompt, score: window.CaptainAdventure.state().score, different: prompt !== prev };
}, taught.before);
check("the next question is a different practice item", practice.different, practice.prompt.slice(0, 60));
check("a miss pays 0 coins", practice.score === taught.score, String(practice.score));
await page.evaluate(() => document.querySelector("#mg .mg-x")?.click());
await dismissLearn();
await new Promise((r) => setTimeout(r, 200));

const grid = await startGame("tecmo");
check("gridiron ticket is still 30", grid.before - grid.after === 30, grid.before + " -> " + grid.after);
await page.waitForFunction(() => window.CaptainAdventure.mg.phase === "play", { timeout: 8000 });
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "teams"));
await shot("fb-r2-teams.png");
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "drive"));
await shot("fb-r2-1st-10.png");
await page.keyboard.press("Digit2");
await page.keyboard.press("Space");
await new Promise((r) => setTimeout(r, 250));
const hiked = await page.evaluate(() => CaptainAdventure.mg.game.sim.phase);
check("a real space bar hikes the drive", hiked === "live", hiked);
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "drive"));
const tapped = await page.evaluate(() => {
  const canvas = document.querySelector("#mg canvas");
  const r = canvas.getBoundingClientRect();
  const ye = Math.min(r.width / 960, r.height / 600);
  const left = r.left + (r.width - 960 * ye) / 2;
  const top = r.top + (r.height - 600 * ye) / 2;
  const x = left + 364 * ye;
  const y = top + 520 * ye;
  canvas.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, bubbles: true, pointerId: 1, pointerType: "touch" }));
  return true;
});
await new Promise((r) => setTimeout(r, 200));
const cursor = await page.evaluate(() => CaptainAdventure.mg.game.sim.cursor);
check("a real tap selects a play card", tapped && cursor === 1, "cursor " + cursor);
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "yac"));
await shot("fb-r2-yac.png");
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "fourth"));
await shot("fb-r2-fourth.png");
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "defense"));
await shot("fb-r2-defense.png");
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "half"));
await shot("fb-r2-halftime.png");
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "cup"));
await shot("fb-r2-cup.png");
const budget = await page.evaluate(() => new Promise((resolve) => {
  const C = window.CaptainAdventure;
  let frames = 0;
  const t0 = performance.now();
  function tick(now) {
    frames++;
    if (now - t0 < 1000) requestAnimationFrame(tick);
    else {
      const calls = C.renderer && C.renderer.info && C.renderer.info.render ? C.renderer.info.render.calls : null;
      resolve({ fps: Math.round(frames * 1000 / (now - t0)), calls: calls });
    }
  }
  requestAnimationFrame(tick);
}));
check("the tablet loop is drawing", budget.fps >= 30, JSON.stringify(budget));
console.log("BUDGET", JSON.stringify(budget));
await shot("r3-shot-gridiron-pick.png");
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "run"));
await new Promise((r) => setTimeout(r, 150));
await shot("r3-shot-gridiron-run.png");
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "pass"));
await new Promise((r) => setTimeout(r, 150));
await shot("r3-shot-gridiron-pass.png");
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "td"));
await new Promise((r) => setTimeout(r, 150));
await shot("r2-shot-gridiron-td.png");
await page.evaluate(() => document.querySelector("#mg .mg-x")?.click());

const derby = await startGame("baseball");
check("derby ticket is still 30", derby.before - derby.after === 30, derby.before + " -> " + derby.after);
await page.waitForFunction(() => window.CaptainAdventure.mg.phase === "play", { timeout: 8000 });
await page.evaluate(() => CAHomeRun.game.debugPose(CaptainAdventure.mg.game, "tell"));
await new Promise((r) => setTimeout(r, 150));
await shot("r2-shot-derby-tell.png");
await page.evaluate(() => CAHomeRun.game.debugPose(CaptainAdventure.mg.game, "contact"));
await new Promise((r) => setTimeout(r, 150));
await shot("r2-shot-derby-contact.png");
await page.evaluate(() => CAHomeRun.game.debugPose(CaptainAdventure.mg.game, "hr"));
await new Promise((r) => setTimeout(r, 150));
await shot("r2-shot-derby-hr.png");
await page.evaluate(() => document.querySelector("#mg .mg-x")?.click());

await page.evaluate(() => {
  const C = window.CaptainAdventure;
  C.state().gatePlays.football = 1;
  C.setScore(400);
  C.openMG("football");
});
await page.waitForSelector("#mg .opts button", { timeout: 8000 });
await page.evaluate(() => document.querySelector('#mg .opts button[data-id="football"]').click());
await page.waitForSelector("#mg .mg-start", { timeout: 8000 });
const fgBefore = await page.evaluate(() => window.CaptainAdventure.state().score);
await page.evaluate(() => document.querySelector("#mg .mg-start").click());
await page.waitForFunction(() => window.CaptainAdventure.mg.phase === "play", { timeout: 8000 });
const fgAfter = await page.evaluate(() => window.CaptainAdventure.state().score);
check("field goal ticket is still 10", fgBefore - fgAfter === 10, fgBefore + " -> " + fgAfter);
await page.evaluate(() => CAFieldGoal.game.debugPose(CaptainAdventure.mg.game, "kick"));
await new Promise((r) => setTimeout(r, 200));
await shot("r2-shot-field-goal-kick.png");
await page.evaluate(() => document.querySelector("#mg .mg-x")?.click());

async function fieldCover(width, height, pose, file) {
  await page.setViewport({ width, height, isMobile: true, hasTouch: true });
  await startGame("tecmo");
  await page.waitForFunction(() => window.CaptainAdventure.mg.phase === "play", { timeout: 8000 });
  await page.evaluate((kind) => {
    document.getElementById("intro")?.classList.add("hidden");
    document.body.classList.add("touch");
    CAGridiron.game.debugPose(CaptainAdventure.mg.game, kind);
  }, pose);
  await new Promise((r) => setTimeout(r, 300));
  const cover = await page.evaluate(() => {
    const canvas = document.querySelector("#mg canvas");
    const r = canvas.getBoundingClientRect();
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const buttons = [...document.querySelectorAll("#mg .mg-pad button")].filter((b) => b.getClientRects().length).map((b) => {
      const box = b.getBoundingClientRect();
      return {
        label: b.textContent.trim(),
        h: Math.round(box.height),
        w: Math.round(box.width),
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom
      };
    });
    const inside = buttons.every((b) => b.left >= -1 && b.right <= viewW + 1 && b.top >= -1 && b.bottom <= viewH + 1);
    const fitName = getComputedStyle(canvas).objectFit;
    const box = r.width / r.height;
    const intrinsic = 960 / 600;
    let contentW = r.width;
    let contentH = r.height;
    let contentLeft = r.left;
    let contentTop = r.top;
    if (fitName === "contain" || fitName === "scale-down") {
      if (box > intrinsic) {
        contentH = r.height;
        contentW = r.height * intrinsic;
        contentLeft = r.left + (r.width - contentW) / 2;
      } else {
        contentW = r.width;
        contentH = r.width / intrinsic;
        contentTop = r.top + (r.height - contentH) / 2;
      }
    }
    const scaleX = contentW / 960;
    const scaleY = contentH / 600;
    const joy = document.getElementById("joy");
    const joyOn = !!(joy && getComputedStyle(joy).display !== "none");
    const st = window.CaptainAdventure.mg.game.sim;
    const marks = window.CAGridiron.markLayout(st);
    const labelClear = Math.abs(marks.labelY - marks.numTop) > marks.numHalf + marks.labelHalf && Math.abs(marks.labelY - marks.numBot) > marks.numHalf + marks.labelHalf;
    return {
      fieldW: r.width / viewW,
      fieldH: r.height / viewH,
      distortion: Math.abs(scaleX / scaleY - 1),
      labelClear,
      joyOn,
      buttons,
      inside,
      level: buttons.some((b) => /level/i.test(b.label)),
      canvasButtons: window.__gridironCanvasButtons === true,
      pads: document.querySelectorAll("#mg .mg-pad").length,
      viewW,
      viewH,
      sprites: (() => {
        const st = window.CaptainAdventure.mg.game.sim;
        const s = window.CAGridiron.SCALE;
        const near = st.players.filter((p) => Math.abs(p.x - st.los) < 12);
        return near.map((p) => {
          const x = window.CAGridiron.screenX(st, p.x);
          const y = window.CAGridiron.screenY(st, p.y);
          const left = contentLeft + (x - 16 * s) * scaleX;
          const right = contentLeft + (x + 16 * s) * scaleX;
          const top = contentTop + (y - 64 * s) * scaleY;
          const bottom = contentTop + (y + 8) * scaleY;
          return { num: p.num, left, right, top, bottom, canvasLeft: x - 16 * s };
        });
      })()
    };
  });
  const spritesIn = cover.sprites.length > 0 && cover.sprites.every((b) => b.left >= 23 && b.right <= cover.viewW - 23 && b.top >= 23 && b.bottom <= cover.viewH - 23);
  check("sprites keep a margin on " + width + "x" + height, spritesIn, cover.sprites.map((b) => b.num + "@" + Math.round(b.canvasLeft)).join(" "));
  check("sprites keep their shape on " + width + "x" + height, cover.distortion <= 0.05, cover.distortion.toFixed(3));
  check("LINE and 1ST stay off the yard numbers on " + width + "x" + height, cover.labelClear, String(cover.labelClear));
  if (height > width) check("the walk stick stays hidden on " + width + "x" + height, !cover.joyOn, String(cover.joyOn));
  check("field covers 85% width on " + width + "x" + height, cover.fieldW >= 0.85, cover.fieldW.toFixed(2));
  if (width > height) check("landscape field is 70% of the height on " + width + "x" + height, cover.fieldH >= 0.7, cover.fieldH.toFixed(2));
  check("one touch bar and no canvas control row on " + width + "x" + height, cover.pads === 1 && cover.canvasButtons === false, JSON.stringify({ pads: cover.pads, canvas: cover.canvasButtons, labels: cover.buttons.map((b) => b.label) }));
  check("level stays hidden and buttons stay on screen on " + width + "x" + height, !cover.level && cover.inside && cover.buttons.length > 0 && cover.buttons.every((b) => b.h >= 60 && b.h <= 140), JSON.stringify(cover.buttons));
  if (pose === "defense") {
    check("defense can move up, down, left, and right on " + width + "x" + height, ["▲", "▼", "◀", "▶"].every((mark) => cover.buttons.some((b) => b.label === mark)), cover.buttons.map((b) => b.label).join(" "));
    if (height > width) {
      const up = cover.buttons.find((b) => b.label === "▲");
      const leftB = cover.buttons.find((b) => b.label === "◀");
      const rightB = cover.buttons.find((b) => b.label === "▶");
      const down = cover.buttons.find((b) => b.label === "▼");
      check("portrait arrows form a cross on " + width + "x" + height, up.bottom <= leftB.top + 8 && down.top >= leftB.bottom - 8 && Math.abs(leftB.top - rightB.top) < 16 && leftB.right <= up.left + 8, JSON.stringify({ up, leftB, rightB, down }));
    }
  }
  const mg = await page.$("#mg");
  await mg.screenshot({ path: path.join(outDir, file) });
  console.log("SHOT", file, "fieldH", cover.fieldH.toFixed(2));
}
await page.setViewport({ width: 1280, height: 800 });
await startGame("tecmo");
await page.waitForFunction(() => window.CaptainAdventure.mg.phase === "play", { timeout: 8000 });
await page.evaluate(() => {
  document.getElementById("intro")?.classList.add("hidden");
  document.body.classList.remove("touch");
  CAGridiron.game.debugPose(CaptainAdventure.mg.game, "drive");
});
await new Promise((r) => setTimeout(r, 250));
await (await page.$("#mg")).screenshot({ path: path.join(outDir, "fb-r4-desktop.png") });
const desktopShape = await page.evaluate(() => {
  const canvas = document.querySelector("#mg canvas");
  const r = canvas.getBoundingClientRect();
  const fitName = getComputedStyle(canvas).objectFit;
  const box = r.width / r.height;
  const intrinsic = 960 / 600;
  let contentW = r.width;
  let contentH = r.height;
  if (fitName === "contain" || fitName === "scale-down") {
    if (box > intrinsic) contentW = r.height * intrinsic;
    else contentH = r.width / intrinsic;
  }
  const st = window.CaptainAdventure.mg.game.sim;
  const marks = window.CAGridiron.markLayout(st);
  return {
    distortion: Math.abs((contentW / 960) / (contentH / 600) - 1),
    labelClear: Math.abs(marks.labelY - marks.numTop) > 34 && Math.abs(marks.labelY - marks.numBot) > 34
  };
});
check("sprites keep their shape on 1280x800", desktopShape.distortion <= 0.05, desktopShape.distortion.toFixed(3));
check("LINE and 1ST stay off the yard numbers on 1280x800", desktopShape.labelClear, String(desktopShape.labelClear));
console.log("SHOT fb-r4-desktop.png");
await page.evaluate(() => CAGridiron.game.debugPose(CaptainAdventure.mg.game, "defense"));
await new Promise((r) => setTimeout(r, 200));
await (await page.$("#mg")).screenshot({ path: path.join(outDir, "fb-r4-desktop-def.png") });
console.log("SHOT fb-r4-desktop-def.png");
await fieldCover(390, 844, "defense", "fb-r5-phone.png");
await fieldCover(844, 390, "defense", "fb-r5-phone-land.png");
await fieldCover(1024, 768, "drive", "fb-r5-ipad.png");
await fieldCover(768, 1024, "defense", "fb-r5-ipad-portrait.png");

async function schemeShot(width, height, kind, file, touch) {
  await page.setViewport({ width, height, isMobile: !!touch, hasTouch: !!touch });
  await startGame("tecmo");
  await page.waitForFunction(() => window.CaptainAdventure.mg.phase === "play", { timeout: 8000 });
  await page.evaluate((opts) => {
    document.getElementById("intro")?.classList.add("hidden");
    document.body.classList.toggle("touch", !!opts.touch);
    CAGridiron.game.debugPose(CaptainAdventure.mg.game, opts.kind);
  }, { kind, touch: !!touch });
  await new Promise((r) => setTimeout(r, 350));
  await (await page.$("#mg")).screenshot({ path: path.join(outDir, file) });
  console.log("SHOT", file);
}
await schemeShot(1280, 800, "defcall", "fb-r6-def-call.png", false);
await schemeShot(390, 844, "defcall", "fb-r6-def-call-phone.png", true);
const callPad = await page.evaluate(() => [...document.querySelectorAll("#mg .mg-pad button")].map((b) => b.textContent.trim()));
check("phone call pad offers the four schemes", ["Blitz", "Man", "Zone", "Prevent", "Call"].every((name) => callPad.includes(name)), callPad.join(" "));
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("#mg .mg-pad button")].find((b) => b.textContent.trim() === "Prevent");
  btn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 250));
const picked = await page.evaluate(() => {
  const st = window.CaptainAdventure.mg.game.sim;
  const deep = st.players.filter((p) => p.role === "s").map((p) => p.x - st.los);
  return { cursor: st.cursor, id: st.scheme && st.scheme.id, deep };
});
check("tapping Prevent lines up the deep shell", picked.cursor === 3 && picked.id === "prevent" && picked.deep.every((d) => d >= 15), JSON.stringify(picked));
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("#mg .mg-pad button")].find((b) => b.textContent.trim() === "Call");
  btn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 300));
const snapped = await page.evaluate(() => {
  const st = window.CaptainAdventure.mg.game.sim;
  const labels = [...document.querySelectorAll("#mg .mg-pad button")].map((b) => b.textContent.trim());
  return { phase: st.phase, labels };
});
check("calling the scheme snaps and brings back the d-pad", snapped.phase === "live" && ["▲", "◀", "▶", "▼", "Switch", "Tackle"].every((name) => snapped.labels.includes(name)), JSON.stringify(snapped));
await schemeShot(1280, 800, "blitz", "fb-r6-blitz.png", false);
await schemeShot(1280, 800, "man", "fb-r6-man.png", false);
await schemeShot(1280, 800, "zone", "fb-r6-zone.png", false);
await schemeShot(1280, 800, "prevent", "fb-r6-prevent.png", false);
await schemeShot(1280, 800, "zonelive", "fb-r6-zone-live.png", false);

async function bbShot(width, height, kind, file, touch) {
  await page.setViewport({ width, height, isMobile: !!touch, hasTouch: !!touch });
  await startGame("baseball");
  await page.waitForFunction(() => window.CaptainAdventure.mg.phase === "play", { timeout: 8000 });
  await page.evaluate((opts) => {
    document.getElementById("intro")?.classList.add("hidden");
    document.body.classList.toggle("touch", !!opts.touch);
    CAHomeRun.game.debugPose(CaptainAdventure.mg.game, opts.kind);
  }, { kind, touch: !!touch });
  await new Promise((r) => setTimeout(r, 300));
  await (await page.$("#mg")).screenshot({ path: path.join(outDir, file) });
  console.log("SHOT", file);
}
await page.setViewport({ width: 1280, height: 720 });
await page.evaluate(() => {
  const C = window.CaptainAdventure;
  C.state().gatePlays = Object.assign({}, C.state().gatePlays, { baseball: 0 });
  C.setScore(400);
  C.save();
  C.openMG("baseball");
});
await page.waitForSelector("#mg .mg-start", { timeout: 8000 });
await page.evaluate(() => document.querySelector("#mg .mg-start").click());
await page.waitForSelector("#mg .gch button", { timeout: 8000 });
await (await page.$("#mg")).screenshot({ path: path.join(outDir, "bb-shot-gate.png") });
console.log("SHOT bb-shot-gate.png");
await page.evaluate(() => document.querySelector("#mg .mg-back")?.click());

await bbShot(1280, 720, "teams", "bb-shot-teams.png", false);
await bbShot(1280, 720, "pitch", "bb-shot-pitch.png", false);
await bbShot(1280, 720, "bat", "bb-shot-bat.png", false);
await bbShot(1280, 720, "fly", "bb-shot-fly.png", false);
await bbShot(1280, 720, "run", "bb-shot-run.png", false);
await bbShot(1280, 720, "final", "bb-shot-final.png", false);
await bbShot(1280, 720, "replay", "bb-shot-replay.png", false);
await bbShot(1280, 720, "tell", "bb-shot-derby.png", false);
await bbShot(390, 844, "pitch", "bb-shot-phone.png", true);
await bbShot(844, 390, "fly", "bb-shot-phone-land.png", true);

for (const size of [[390, 844], [844, 390], [768, 1024], [1024, 768]]) {
  await page.setViewport({ width: size[0], height: size[1], isMobile: true, hasTouch: true });
  await startGame("baseball");
  await page.evaluate(() => {
    document.body.classList.add("touch");
    CAHomeRun.game.debugPose(CaptainAdventure.mg.game, "fly");
  });
  await new Promise((r) => setTimeout(r, 250));
  const cover = await page.evaluate((tall) => {
    const canvas = document.querySelector("#mg canvas");
    const rect = canvas.getBoundingClientRect();
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const buttons = [...document.querySelectorAll("#mg .mg-pad button")].filter((b) => b.getClientRects().length).map((b) => {
      const box = b.getBoundingClientRect();
      return { label: b.textContent.trim(), left: box.left, right: box.right, top: box.top, bottom: box.bottom, h: box.height };
    });
    const st = window.CaptainAdventure.mg.game.sim;
    const boxes = window.CABallgame.spriteBoxes(st);
    const scaleX = rect.width / 960;
    const scaleY = rect.height / 600;
    const sprites = boxes.map((b) => ({
      id: b.id,
      left: rect.left + b.left * scaleX,
      right: rect.left + b.right * scaleX,
      top: rect.top + b.top * scaleY,
      bottom: rect.top + b.bottom * scaleY
    }));
    const spritesIn = sprites.every((b) => b.left >= 23 && b.right <= viewW - 23 && b.top >= 23 && b.bottom <= viewH - 23);
    const hud = 62 * scaleY;
    const hudClear = sprites.every((b) => b.top >= rect.top + hud - 1);
    const up = buttons.find((b) => b.label === "▲");
    const leftB = buttons.find((b) => b.label === "◀");
    const rightB = buttons.find((b) => b.label === "▶");
    const down = buttons.find((b) => b.label === "▼");
    const crossGeom = !!(up && leftB && rightB && down && up.bottom <= leftB.top + 10 && down.top >= leftB.bottom - 10 && Math.abs(leftB.top - rightB.top) < 16 && leftB.right <= up.left + 12);
    const cross = tall ? crossGeom : true;
    const sample = canvas.getContext("2d").getImageData(0, 520, 960, 1).data;
    let fieldPx = 0;
    let n = 0;
    for (let i = 0; i < sample.length; i += 16) {
      n++;
      const r = sample[i];
      const g = sample[i + 1];
      const b = sample[i + 2];
      const white = r > 225 && g > 225 && b > 225;
      if (!white && g > 60) fieldPx++;
    }
    const thr = buttons.find((b) => b.label === "Throw");
    const sw = buttons.find((b) => b.label === "Switch");
    return {
      fieldH: rect.height / viewH,
      fieldW: rect.width / viewW,
      paint: fieldPx / n,
      inside: buttons.every((b) => b.left >= -1 && b.right <= viewW + 1 && b.top >= -1 && b.bottom <= viewH + 1),
      spritesIn,
      hudClear,
      cross,
      crossGeom,
      labels: buttons.map((b) => b.label),
      calls: window.CaptainAdventure.renderer.info.render.calls,
      overlay: !!(leftB && thr && leftB.left < viewW * 0.45 && thr.right > viewW * 0.55 && leftB.bottom > viewH * 0.62 && thr.bottom > viewH * 0.62 && leftB.top < rect.bottom - 4 && thr.top < rect.bottom - 4),
      pad: { left: leftB && leftB.left, thr: thr && thr.right, sw: sw && sw.left }
    };
  }, size[1] > size[0]);
  check("sprites keep 24px and clear the scoreboard on " + size[0] + "x" + size[1], cover.spritesIn && cover.hudClear, JSON.stringify({ sprites: cover.spritesIn, hud: cover.hudClear }));
  check("one touch set stays on screen on " + size[0] + "x" + size[1], cover.inside && cover.cross && cover.labels.includes("Throw"), cover.labels.join(" "));
  if (size[0] > size[1]) {
    check("landscape field is 70% of the height on " + size[0] + "x" + size[1], cover.fieldH >= 0.7 && cover.paint >= 0.7, JSON.stringify({ fieldH: cover.fieldH, paint: cover.paint }));
    if (size[1] <= 520) {
      check("landscape controls sit on the field corners on " + size[0] + "x" + size[1], cover.overlay, JSON.stringify(cover.pad));
      check("landscape arrows form a cross on " + size[0] + "x" + size[1], cover.crossGeom, cover.labels.join(" "));
    }
  }
  check("the world stays paused on " + size[0] + "x" + size[1], cover.calls === 0, String(cover.calls));
}
const kept = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const s = C.state();
  s.badges = Object.assign({}, s.badges, { volcano: true });
  s.prizes = Array.from(new Set([].concat(s.prizes || [], ["yacht"])));
  s.fuel = Object.assign({}, s.fuel, { yacht: 0.8 });
  C.setScore(88);
  C.save();
  return { score: 88 };
});
await page.reload({ waitUntil: "networkidle0", timeout: 90000 });
await page.waitForFunction(() => window.CaptainAdventure && window.CAGridiron, { timeout: 30000 });
const reloaded = await page.evaluate(() => {
  const s = window.CaptainAdventure.state();
  return {
    score: s.score,
    badge: !!(s.badges && s.badges.volcano),
    yacht: (s.prizes || []).includes("yacht"),
    fuel: s.fuel && s.fuel.yacht,
    diff: s.mg && s.mg.arcade && s.mg.arcade.diff && s.mg.arcade.diff.tecmo
  };
});
check("reload keeps coins, badge, prize, and fuel", reloaded.score === 88 && reloaded.badge && reloaded.yacht && reloaded.fuel === 0.8, JSON.stringify(reloaded));
check("a new arcade field defaults without clearing the save", reloaded.diff === "easy" || reloaded.diff == null, JSON.stringify(reloaded));

const noisy = errors.filter((e) => !/AudioContext|webkitAudio/.test(e));
check("no page errors", noisy.length === 0, noisy.slice(0, 3).join(" | "));

await browser.close();
const failed = failures.filter((f) => !f.ok);
console.log(`\n${failures.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
