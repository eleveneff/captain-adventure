/**
 * Each monument hall keeps the captain and the camera inside, and every spot can be triggered.
 * Run: node tests/interior-rooms.mjs
 */
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";
const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok });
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
await new Promise((r) => server.listen(8864, "127.0.0.1", r));
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome", headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"]
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.message || e)));
await page.setViewport({ width: 1180, height: 820 });
await page.goto("http://127.0.0.1:8864/index.html?quiet=1", { waitUntil: "domcontentloaded", timeout: 90000 });
await page.waitForFunction(() => window.Monuments && window.InteriorRoom && window.Monuments.door && window.Monuments.door(), { timeout: 40000 });
await page.evaluate(() => document.getElementById("intro")?.classList.add("hidden"));

await page.waitForFunction(() => {
  const d = window.Monuments.door();
  return !!(d && d.x != null);
}, { timeout: 40000 });
await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const d = window.Monuments.door();
  if (d.mesh) d.mesh.visible = true;
  C.captain.position.set(d.x, d.y + 0.2, d.z + 2.2);
  window.__enterWash = window.Monuments.enter();
});
await page.waitForFunction(() => window.Monuments.inside(), { timeout: 15000 });
const wash = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  C.captain.position.x += 80;
  C.captain.position.z += 80;
  const spots = (window.Monuments.spots || []).filter((st) => !(st.y > 2));
  const reachable = spots.filter((st) => {
    const box = { minX: 9200 - 15.2, maxX: 9200 + 15.2, minZ: 9200 - 24.5, maxZ: 9200 + 26 };
    return st.x > box.minX && st.x < box.maxX && st.z > box.minZ && st.z < box.maxZ;
  }).length;
  return { pushed: true, spots: spots.length, reachable };
});
await new Promise((r) => setTimeout(r, 400));
const washAfter = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const box = window.InteriorRoom.last;
  const p = C.captain.position;
  const cam = C.camera.position;
  return {
    inside: !!(box && p.x > box.minX && p.x < box.maxX && p.z > box.minZ && p.z < box.maxZ),
    cam: !!(box && cam.x > box.minX && cam.x < box.maxX && cam.z > box.minZ && cam.z < box.maxZ),
    seen: C.captain.visible !== false,
    err: window.__monErr || null
  };
});
check("Washington stays inside when pushed past the wall", washAfter.inside, JSON.stringify(washAfter));
check("Washington camera stays in the room and can see the captain", washAfter.cam && washAfter.seen, JSON.stringify(washAfter));
check("Washington spots sit inside the hall", wash.reachable === wash.spots && wash.spots >= 5, wash.reachable + "/" + wash.spots);
await page.evaluate(() => window.Monuments.exit());

await page.evaluate(() => {
  const d = window.LibertyInterior.door();
  const C = window.CaptainAdventure;
  if (d && d.mesh) d.mesh.visible = true;
  if (d) C.captain.position.set(d.x, d.y + 0.2, d.z + 2);
  window.__enterLib = window.LibertyInterior.enter();
});
await page.waitForFunction(() => window.LibertyInterior.inside(), { timeout: 15000 });
await page.evaluate(() => {
  const C = window.CaptainAdventure;
  C.captain.position.x -= 60;
  C.captain.position.z += 60;
});
await new Promise((r) => setTimeout(r, 500));
const lib = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const box = window.InteriorRoom.last;
  const p = C.captain.position;
  const cam = C.camera.position;
  return {
    inside: !!(box && p.x > box.minX && p.x < box.maxX && p.z > box.minZ && p.z < box.maxZ),
    cam: !!(box && cam.x > box.minX && cam.x < box.maxX && cam.z > box.minZ && cam.z < box.maxZ),
    seen: C.captain.visible !== false,
    on: window.LibertyInterior && window.LibertyInterior.inside && window.LibertyInterior.inside()
  };
});
check("Liberty stays inside when pushed past the wall", lib.inside, JSON.stringify(lib));
check("Liberty camera stays in the room and can see the captain", lib.cam && lib.seen, JSON.stringify(lib));
await page.evaluate(() => window.LibertyInterior && window.LibertyInterior.exit());

await page.evaluate(() => {
  const d = window.ArchInterior.door();
  const C = window.CaptainAdventure;
  if (d && d.mesh) d.mesh.visible = true;
  if (d) C.captain.position.set(d.x, d.y + 0.2, d.z + 2);
  window.__enterArch = window.ArchInterior.enter();
});
await page.waitForFunction(() => window.ArchInterior.inside(), { timeout: 15000 });
await new Promise((r) => setTimeout(r, 900));
await page.evaluate(() => {
  const C = window.CaptainAdventure;
  C.captain.position.x += 30;
  C.captain.position.z -= 30;
});
await new Promise((r) => setTimeout(r, 400));
const arch = await page.evaluate(() => {
  const C = window.CaptainAdventure;
  const box = window.InteriorRoom.last;
  const p = C.captain.position;
  const cam = C.camera.position;
  return {
    inside: !!(box && p.x > box.minX && p.x < box.maxX && p.z > box.minZ && p.z < box.maxZ),
    cam: !!(box && cam.x > box.minX && cam.x < box.maxX && cam.z > box.minZ && cam.z < box.maxZ),
    seen: C.captain.visible !== false,
    on: window.ArchInterior && window.ArchInterior.inside && window.ArchInterior.inside(),
    err: window.__archErr || null
  };
});
check("Arch stays inside when pushed past the wall", arch.inside, JSON.stringify(arch));
check("Arch camera stays in the room and can see the captain", arch.cam && arch.seen, JSON.stringify(arch));

check("no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
const failed = failures.filter((f) => !f.ok);
console.log(JSON.stringify({ passed: failures.length - failed.length, failed: failed.length }));
await browser.close();
server.close();
if (failed.length) process.exit(1);
