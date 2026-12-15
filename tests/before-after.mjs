/**
 * Side-by-side iPad renders of the standard views: dock, each room entry, and each mini-game camera.
 * Left is the PR base ref. Right is the working tree. Writes review/before-after/.
 * Run: node tests/before-after.mjs
 */
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const outDir = path.join(root, "review/before-after");
const views = ["dock", "washington", "liberty", "arch", "canoe", "toboggan", "rally", "tecmo", "baseball", "football"];

function serve(dir, port) {
  const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".bin": "application/octet-stream", ".jpg": "image/jpeg", ".png": "image/png" };
  const server = http.createServer((req, res) => {
    const file = req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0];
    const full = path.join(dir, decodeURIComponent(file));
    if (!full.startsWith(dir)) { res.writeHead(403); res.end(); return; }
    fs.readFile(full, (err, buf) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { "content-type": types[path.extname(full)] || "application/octet-stream" });
      res.end(buf);
    });
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

const baseRef = process.env.REVIEW_BASE || "origin/main";
spawnSync("git", ["fetch", "origin", "main"], { cwd: root, stdio: "inherit" });
const baseDir = "/tmp/ca-base-7710";
spawnSync("git", ["worktree", "remove", "--force", baseDir], { cwd: root, stdio: "ignore" });
const added = spawnSync("git", ["worktree", "add", "--detach", baseDir, baseRef], { cwd: root, stdio: "inherit" });
if (added.status) {
  console.error("could not check out " + baseRef);
  process.exit(1);
}

const showView = async (page, view) => page.evaluate(async (name) => {
  const C = window.CaptainAdventure;
  const frames = (n) => new Promise((resolve) => {
    let i = 0;
    const step = () => { if (++i >= n) resolve(); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  const hideChrome = () => {
    document.getElementById("intro")?.classList.add("hidden");
    document.getElementById("howto")?.classList.remove("show");
    document.getElementById("panel")?.classList.add("hidden");
  };
  const leave = () => {
    hideChrome();
    try { if (window.ArchInterior && window.ArchInterior.canoe && window.ArchInterior.canoe.stop) window.ArchInterior.canoe.stop(true); } catch (err) {}
    try { if (window.CAV82 && window.CAV82.toboggan && window.CAV82.toboggan.stop) window.CAV82.toboggan.stop(); } catch (err) {}
    try { if (window.Monuments && window.Monuments.inside && window.Monuments.inside()) window.Monuments.exit(); } catch (err) {}
    try { if (window.LibertyInterior && window.LibertyInterior.inside && window.LibertyInterior.inside()) window.LibertyInterior.exit(); } catch (err) {}
    try { if (window.ArchInterior && window.ArchInterior.inside && window.ArchInterior.inside()) window.ArchInterior.exit(); } catch (err) {}
    try { if (C.liberty && C.liberty.close) C.liberty.close(); } catch (err) {}
    document.querySelector("#mg .mg-x")?.click();
    window.__libertyCam = null;
  };
  async function enter(apiName) {
    const api = window[apiName];
    if (!api || !api.enter || !api.door) return false;
    const door = api.door();
    if (!door) return false;
    if (door.mesh) door.mesh.visible = true;
    C.captain.position.set(door.x, (door.y || 0) + 0.2, door.z + 2.2);
    api.enter();
    const t0 = performance.now();
    while (api.inside && !api.inside() && performance.now() - t0 < 8000) await frames(1);
    await frames(3);
    return !!(api.inside && api.inside());
  }
  function grab() {
    const canvas = C.renderer && C.renderer.domElement;
    if (!canvas || !canvas.toDataURL) return "";
    try { return canvas.toDataURL("image/png"); } catch (err) { return ""; }
  }
  leave();
  await frames(2);
  if (name === "dock") {
    const dock = (window.CADocks || []).find((d) => d.id === "home");
    if (dock && C.boatAt) C.boatAt(dock.boat.x, dock.boat.z, 0);
    if (C.snapCamera) C.snapCamera();
    await frames(4);
    return { ok: true, url: "" };
  }
  if (name === "washington" || name === "liberty" || name === "arch") {
    const api = name === "washington" ? "Monuments" : name === "liberty" ? "LibertyInterior" : "ArchInterior";
    const ok = await enter(api);
    return { ok, url: "" };
  }
  if (name === "canoe") {
    const ok = await enter("ArchInterior");
    const canoe = window.ArchInterior && window.ArchInterior.canoe;
    if (!ok || !canoe) return { ok: false, url: "" };
    if (canoe.prepare) canoe.prepare();
    else {
      const att = window.ArchInterior.attempt && window.ArchInterior.attempt();
      if (att && att.done) att.done[0] = true;
      if (canoe.start) canoe.start("apprentice");
    }
    if (canoe.render) canoe.render();
    return { ok: true, url: grab() };
  }
  if (name === "toboggan") {
    const sled = window.CAV82 && window.CAV82.toboggan;
    if (!sled || !sled.prepare) return { ok: false, url: "" };
    sled.prepare();
    if (sled.render) sled.render();
    return { ok: true, url: grab() };
  }
  if (name === "rally") {
    if (!C.liberty || !C.liberty.start) return { ok: false, url: "" };
    if (C.setScore) C.setScore(80);
    const st = C.liberty.stations().find((s) => s.id === "rally");
    if (st && C.teleport) C.teleport(st.x, st.z);
    let started = null;
    try { C.liberty.open("rally"); started = C.liberty.start(); } catch (err) { return { ok: false, url: "" }; }
    if (!started || !started.ok) return { ok: false, url: "" };
    for (let i = 0; i < 40; i++) C.liberty.drive({ gas: true, dt: 0.05 });
    const pose = C.liberty.race() && C.liberty.race().pose;
    if (pose) {
      const hx = Math.sin(pose.heading || 0), hz = Math.cos(pose.heading || 0);
      window.__libertyCam = { x: pose.x - hx * 8, y: pose.y + 3.2, z: pose.z - hz * 8, lx: pose.x + hx * 6, ly: pose.y + 0.8, lz: pose.z + hz * 6 };
    }
    document.getElementById("panel")?.classList.add("hidden");
    document.getElementById("liberty-layer")?.classList.remove("show");
    await frames(3);
    return { ok: true, url: "" };
  }
  if (name === "tecmo" || name === "baseball" || name === "football") {
    if (!C.openMG) return { ok: false, url: "" };
    if (C.setScore) C.setScore(200);
    try { C.openMG(name); } catch (err) { return { ok: false, url: "" }; }
    await frames(3);
    const shown = !!document.getElementById("mg") && !document.getElementById("mg").classList.contains("hidden");
    return { ok: shown, url: "" };
  }
  return { ok: false, url: "" };
}, view);

async function shoot(dir, port, label) {
  const server = await serve(dir, port);
  const browser = await puppeteer.launch({
    executablePath: "/usr/bin/google-chrome", headless: "new",
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"]
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1194, height: 834, deviceScaleFactor: 1 });
  const shots = {};
  try {
    await page.goto("http://127.0.0.1:" + port + "/index.html?debug=nogate,nofuel", { waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForFunction(() => window.CaptainAdventure && window.Monuments && window.Monuments.door && window.Monuments.door(), { timeout: 40000 });
    await page.evaluate(() => {
      document.getElementById("intro")?.classList.add("hidden");
      document.getElementById("howto")?.classList.remove("show");
    });
    for (const view of views) {
      const result = await showView(page, view);
      const file = path.join(outDir, label + "-" + view + ".png");
      if (result.url && result.url.startsWith("data:image")) {
        fs.writeFileSync(file, Buffer.from(result.url.split(",")[1], "base64"));
      } else if (result.ok) {
        await page.screenshot({ path: file });
      } else {
        shots[view] = "missing";
        continue;
      }
      shots[view] = file;
    }
  } finally {
    await browser.close();
    server.close();
  }
  return shots;
}

fs.mkdirSync(outDir, { recursive: true });
console.log("base", baseRef);
const before = await shoot(baseDir, 8876, "before");
console.log("working tree");
const after = await shoot(root, 8877, "after");

const py = spawnSync("python3", ["-c", "import PIL"], { encoding: "utf8" });
if (py.status !== 0) spawnSync("pip", ["install", "pillow", "-q"], { stdio: "inherit" });
const stitch = spawnSync("python3", ["-c", `
from PIL import Image, ImageDraw
import json, os
out = ${JSON.stringify(outDir)}
views = ${JSON.stringify(views)}
W, H = 1194, 834
for view in views:
    left = os.path.join(out, "before-" + view + ".png")
    right = os.path.join(out, "after-" + view + ".png")
    def load(p):
        if os.path.exists(p):
            im = Image.open(p).convert("RGB")
            return im.resize((W, H))
        im = Image.new("RGB", (W, H), (40, 44, 52))
        d = ImageDraw.Draw(im)
        d.text((40, H // 2), "not on this ref", fill=(230, 230, 230))
        return im
    a, b = load(left), load(right)
    sheet = Image.new("RGB", (W * 2 + 8, H + 36), (16, 22, 36))
    d = ImageDraw.Draw(sheet)
    d.text((16, 8), "before  ${baseRef}", fill=(255, 220, 120))
    d.text((W + 24, 8), "after  working tree", fill=(255, 220, 120))
    sheet.paste(a, (0, 36))
    sheet.paste(b, (W + 8, 36))
    sheet.save(os.path.join(out, view + ".png"))
print("paired", len(views))
`], { encoding: "utf8" });
if (stitch.status !== 0) {
  console.error(stitch.stderr || stitch.stdout);
  process.exit(stitch.status || 1);
}
console.log(stitch.stdout.trim());
const made = views.filter((v) => fs.existsSync(path.join(outDir, v + ".png")));
console.log(JSON.stringify({ folder: outDir, views: made.length, before: Object.keys(before).length, after: Object.keys(after).length }));
spawnSync("git", ["worktree", "remove", "--force", baseDir], { cwd: root, stdio: "ignore" });
if (made.length !== views.length) process.exit(1);
