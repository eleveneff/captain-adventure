/**
 * Optional monument videos: the world pauses, and coins do not change.
 * Run: node tests/monument-video.mjs
 */
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const outDir = "/opt/cursor/artifacts/monument-video";
fs.mkdirSync(outDir, { recursive: true });

const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const server = http.createServer((req, res) => {
  const file = req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0];
  const full = path.join(root, decodeURIComponent(file));
  if (!full.startsWith(root) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404); res.end("no"); return;
  }
  res.writeHead(200); fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(8822, "127.0.0.1", r));

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"]
});
const errors = [];
const page = await browser.newPage();
page.on("pageerror", (err) => errors.push(String(err.message || err)));
await page.evaluateOnNewDocument((raw) => {
  localStorage.setItem("captain-adventure-save-v1", raw);
}, JSON.stringify({
  score: 80, layoutVer: 4, hat: "captain", prizes: ["yacht"],
  fuel: { motorboat: 0.5, yacht: 0.8 },
  v51: {
    ver: 1, placed: [], flags: {}, postcards: [],
    landmarks: { liberty: 1, washington: 1 }, cleared: {},
    quiz: { rounds: 0, stars: 0, best: 0 },
    eras: {}, tiers: {}, tierCleared: {},
    seen: { states: [], eras: [], landmarks: [] }, pennant: 0
  }
}));
await page.setViewport({ width: 1180, height: 820 });
await page.goto("http://127.0.0.1:8822/index.html?quiet=1", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.evaluate(() => document.getElementById("intro")?.classList.add("hidden"));
await page.waitForFunction(() => window.LibertyInterior && window.LibertyInterior.door && window.LibertyInterior.door() && window.MonumentVideo, { timeout: 30000 });

const entered = await page.evaluate(() => window.LibertyInterior.enter());
check("the liberty door still opens", entered);
await page.waitForFunction(() => {
  const b = document.getElementById("vid-watch");
  return b && b.style.display === "block" && b.dataset.monument === "liberty";
}, { timeout: 3000 });
await page.screenshot({ path: path.join(outDir, "watch-button.png") });

const paused = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const before = C.state().score;
  const frame = C.renderer.info.render.frame;
  document.getElementById("vid-watch").click();
  return new Promise((resolve) => {
    setTimeout(() => {
      const modal = document.getElementById("vid-modal");
      const card = document.getElementById("vid-card");
      const close = document.getElementById("vid-close");
      const frameBox = document.getElementById("vid-frame").getBoundingClientRect();
      const cardBox = card.getBoundingClientRect();
      const closeBox = close.getBoundingClientRect();
      const src = document.getElementById("vid-embed").src;
      resolve({
        before,
        score: C.state().score,
        pause: window.MonumentVideo.paused(),
        frames: C.renderer.info.render.frame - frame,
        title: document.getElementById("vid-title").textContent,
        src,
        shown: modal.classList.contains("show"),
        closeH: closeBox.height,
        cardRight: cardBox.right,
        cardBottom: cardBox.bottom,
        wide: frameBox.width / Math.max(frameBox.height, 1),
        view: { w: innerWidth, h: innerHeight }
      });
    }, 450);
  });
});
check("opening the video pauses the world", paused.pause && paused.frames <= 1, JSON.stringify({ pause: paused.pause, frames: paused.frames }));
check("opening the video does not change coins", paused.score === paused.before && paused.score === 80, String(paused.score));
check("the modal names the Statue of Liberty", paused.title === "Statue of Liberty" && paused.shown);
check("the embed uses the nocookie player", paused.src.indexOf("https://www.youtube-nocookie.com/embed/H5tncvdWyeU") === 0 && paused.src.indexOf("enablejsapi=1") >= 0, paused.src);
const rate = await page.evaluate(() => {
  const calls = [];
  const stub = {
    getAvailablePlaybackRates: () => [0.25, 0.5, 1, 1.25, 1.5, 2],
    setPlaybackRate: (n) => calls.push(n)
  };
  window.MonumentVideo.onReady({ target: stub });
  window.MonumentVideo.onState({ data: 1, target: stub });
  window.MonumentVideo.onState({ data: 1, target: stub });
  const missing = {
    getAvailablePlaybackRates: () => [1, 1.5],
    setPlaybackRate: (n) => calls.push(n)
  };
  const fell = window.MonumentVideo.applyPlaybackRate(missing);
  return { calls, fell };
});
check("the player is asked for 1.25x, then 1x if that rate is missing", rate.calls[0] === 1.25 && rate.calls[1] === 1.25 && rate.calls.length === 3 && rate.calls[2] === 1 && rate.fell === 1, JSON.stringify(rate));
const comfort = await page.evaluate(() => {
  const calls = [];
  const stub = {
    getAvailablePlaybackRates: () => [0.25, 0.5, 1, 1.25, 1.5, 2],
    setPlaybackRate: (n) => calls.push(n)
  };
  document.body.classList.add("ca-reduce-motion");
  const calm = window.MonumentVideo.applyPlaybackRate(stub);
  document.body.classList.remove("ca-reduce-motion");
  document.body.classList.add("ca-big-text");
  const zoom = getComputedStyle(document.getElementById("vid-card")).zoom;
  document.body.classList.remove("ca-big-text");
  const covered = window.CAWorldCovered && CAWorldCovered();
  return { calm, calls, zoom, covered };
});
check("reduce motion stays at 1x and bigger text zooms the video card", comfort.calm === 1 && comfort.calls[0] === 1 && Number(comfort.zoom) > 1 && comfort.covered === true, JSON.stringify(comfort));
check("the close button is big and the card fits an iPad", paused.closeH >= 56 && paused.cardRight <= paused.view.w && paused.cardBottom <= paused.view.h && paused.wide > 1.5, JSON.stringify(paused));
await page.screenshot({ path: path.join(outDir, "watch-modal.png") });

const fallback = await page.evaluate(() => {
  document.getElementById("vid-embed").dispatchEvent(new Event("error"));
  const box = document.getElementById("vid-fallback");
  const link = document.getElementById("vid-open");
  return {
    shown: box.classList.contains("show"),
    href: link.href,
    text: link.textContent
  };
});
check("a blocked embed offers Open on YouTube", fallback.shown && fallback.href === "https://www.youtube.com/watch?v=H5tncvdWyeU" && fallback.text === "Open on YouTube", JSON.stringify(fallback));
await page.screenshot({ path: path.join(outDir, "watch-fallback.png") });

const resumed = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const before = C.state().score;
  document.getElementById("vid-close").click();
  const frame = C.renderer.info.render.frame;
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        pause: window.MonumentVideo.paused(),
        frames: C.renderer.info.render.frame - frame,
        score: C.state().score,
        before
      });
    }, 400);
  });
});
check("closing the video lets the world run again", !resumed.pause && resumed.frames >= 2, JSON.stringify(resumed));
check("closing the video does not change coins", resumed.score === resumed.before, String(resumed.score));

const places = await page.evaluate(() => {
  const V = window.MonumentVideo;
  window.LibertyInterior.goEllis();
  V.refresh();
  const ellis = document.getElementById("vid-watch").dataset.monument;
  window.LibertyInterior.exit();
  V.refresh();
  const arch = V.available("arch");
  const ids = Object.keys(V.VIDEOS);
  return { ellis, arch, ids, interior: !!window.ArchInterior };
});
check("Ellis Island has its own video at that gallery", places.ellis === "ellis", places.ellis);
check("the Arch button waits until an Arch interior exists", places.arch === false && !places.interior && places.ids.indexOf("arch") >= 0, JSON.stringify(places));

check("no page errors", errors.length === 0, errors.join(" | "));

await browser.close();
server.close();
const failed = failures.filter((f) => !f.ok);
console.log(JSON.stringify({ passed: failures.length - failed.length, failed: failed.length }, null, 2));
if (failed.length) process.exit(1);
