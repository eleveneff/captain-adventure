/**
 * Room and mini-game inventory. Compares the live scene to tests/baselines/inventory.json.
 * A missing baseline spot id fails. Named meshes or triangles dropping more than 15% fails.
 * The only way to accept a drop is to review and replace the baseline:
 *   WRITE_BASELINE=1 node tests/room-inventory.mjs
 * Run: node tests/room-inventory.mjs
 */
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/cap-tools/node_modules/puppeteer-core");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const baselinePath = path.join(root, "tests/baselines/inventory.json");
const writeBaseline = process.env.WRITE_BASELINE === "1";
const failures = [];
function check(name, ok, detail = "") {
  failures.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".bin": "application/octet-stream", ".jpg": "image/jpeg", ".png": "image/png" };
const server = http.createServer((req, res) => {
  const file = req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0];
  const full = path.join(root, decodeURIComponent(file));
  if (!full.startsWith(root)) { res.writeHead(403); res.end(); return; }
  fs.readFile(full, (err, buf) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": types[path.extname(full)] || "application/octet-stream" });
    res.end(buf);
  });
});
await new Promise((r) => server.listen(8875, "127.0.0.1", r));
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome", headless: "new",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"]
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (err) => errors.push(String(err).slice(0, 180)));
await page.setViewport({ width: 1194, height: 834, deviceScaleFactor: 1 });
await page.goto("http://127.0.0.1:8875/index.html?debug=nogate,nofuel", { waitUntil: "domcontentloaded", timeout: 90000 });
await page.waitForFunction(() => window.Monuments && window.Monuments.door && window.Monuments.door() && window.LibertyInterior && window.ArchInterior && window.CAV82, { timeout: 40000 });
await page.evaluate(() => {
  document.getElementById("intro")?.classList.add("hidden");
  document.getElementById("howto")?.classList.remove("show");
  document.getElementById("panel")?.classList.add("hidden");
});

const live = await page.evaluate(async () => {
  const C = window.CaptainAdventure;
  const frames = (n) => new Promise((resolve) => {
    let i = 0;
    const step = () => { if (++i >= n) resolve(); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  function measure(root) {
    let named = 0;
    let tris = 0;
    if (root && root.traverse) {
      root.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        const g = o.geometry;
        const base = g.index ? g.index.count / 3 : (g.attributes && g.attributes.position ? g.attributes.position.count / 3 : 0);
        const copies = o.isInstancedMesh ? Math.max(0, o.count || 0) : 1;
        tris += base * copies;
        if (o.name) named += 1;
      });
    }
    return { namedMeshes: named, tris: Math.round(tris) };
  }
  function spotIds(list) {
    const ids = [];
    (list || []).forEach((s) => {
      const id = s && typeof s === "object" ? s.id : s;
      if (typeof id === "string" && id) ids.push(id);
    });
    return [...new Set(ids)].sort();
  }
  async function enterRoom(apiName) {
    const api = window[apiName];
    const door = api.door && api.door();
    if (door && door.mesh) door.mesh.visible = true;
    if (door) C.captain.position.set(door.x, (door.y || 0) + 0.2, door.z + 2.2);
    api.enter();
    const t0 = performance.now();
    while (!api.inside() && performance.now() - t0 < 8000) await frames(1);
    await frames(2);
    return api.inside();
  }
  const scenes = {};
  const notes = {};
  const rooms = [
    ["washington", "Monuments", "mon-interior"],
    ["liberty", "LibertyInterior", "lib-interior"],
    ["arch", "ArchInterior", "arch-interior"]
  ];
  for (const [id, apiName, group] of rooms) {
    const inside = await enterRoom(apiName);
    const api = window[apiName];
    const root = C.scene.getObjectByName(group);
    const counts = measure(root);
    scenes[id] = { kind: "room", ...counts, spots: spotIds(api.spots) };
    notes[id] = inside ? "inside" : "not inside";
    if (id === "arch" && window.ArchInterior.canoe && window.ArchInterior.canoe.prepare) {
      const ready = window.ArchInterior.canoe.prepare();
      const canoe = measure(window.ArchInterior.canoe.scene && window.ArchInterior.canoe.scene());
      scenes.canoe = { kind: "minigame", ...canoe, spots: ["canoe"] };
      notes.canoe = ready ? "built" : "not built";
    }
    if (api.exit) api.exit();
    await frames(1);
  }
  const sled = window.CAV82 && window.CAV82.toboggan;
  if (sled && sled.prepare) {
    const ready = sled.prepare();
    const counts = measure(sled.world && sled.world());
    const gates = (sled.gates && sled.gates()) || [];
    scenes.toboggan = { kind: "minigame", ...counts, spots: ["sled"].concat(gates.map((g) => "z" + g.z)) };
    notes.toboggan = ready ? "built" : "not built";
    if (sled.stop) sled.stop();
  }
  if (C.setScore) C.setScore(80);
  const st = C.liberty && C.liberty.stations && C.liberty.stations().find((s) => s.id === "rally");
  if (st && C.teleport) C.teleport(st.x, st.z);
  let race = null;
  try { C.liberty.open("rally"); race = C.liberty.start(); } catch (err) { notes.rally = String(err.message || err); }
  await frames(2);
  if (race && race.ok) {
    const group = C.scene.getObjectByName("v51-race");
    const road = C.scene.getObjectByName("v51-rally-road");
    const cars = measure(group);
    const ribbon = measure(road);
    const info = C.liberty.race && C.liberty.race();
    const checks = (info && info.checks ? info.checks.map((c) => c.name) : []).filter(Boolean).sort();
    scenes.rally = { kind: "minigame", namedMeshes: cars.namedMeshes + ribbon.namedMeshes, tris: cars.tris + ribbon.tris, spots: checks };
    notes.rally = "started";
  } else notes.rally = notes.rally || "not started";
  try { C.liberty.close(); } catch (err) {}
  if (C.setScore) C.setScore(200);
  const arcade = [
    ["tecmo", () => (window.CAGridiron && window.CAGridiron.playList ? window.CAGridiron.playList().map((p) => p.id) : [])],
    ["baseball", () => (window.CAHomeRun && window.CAHomeRun.KINDS ? window.CAHomeRun.KINDS.slice() : [])],
    ["football", () => (window.CAFieldGoal && window.CAFieldGoal.DIFF ? Object.keys(window.CAFieldGoal.DIFF) : [])]
  ];
  for (const [id, ids] of arcade) {
    let opened = false;
    try { C.openMG(id); opened = true; } catch (err) { notes[id] = String(err.message || err); }
    await frames(2);
    const spots = ids().filter((s) => typeof s === "string").sort();
    const panel = document.getElementById("mg");
    const hud = document.getElementById("hud");
    const open = opened && ((panel && !panel.classList.contains("hidden")) || (hud && getComputedStyle(hud).visibility === "hidden"));
    scenes[id] = { kind: "minigame", namedMeshes: open ? 1 : 0, tris: open ? 1 : 0, spots };
    if (!notes[id]) notes[id] = opened ? "open" : "closed";
    const close = document.querySelector("#mg .mg-x");
    if (close) close.click();
    await frames(1);
  }
  return { scenes, notes, errors: window.__archErr || null };
});

await browser.close();
server.close();

const order = ["washington", "liberty", "arch", "canoe", "toboggan", "rally", "tecmo", "baseball", "football"];
function tidy(scenes) {
  const out = {};
  order.forEach((id) => { if (scenes[id]) out[id] = scenes[id]; });
  return out;
}
const got = tidy(live.scenes);
if (writeBaseline) {
  fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
  fs.writeFileSync(baselinePath, JSON.stringify({ scenes: got }, null, 2) + "\n");
  console.log("wrote " + path.relative(root, baselinePath));
  order.forEach((id) => {
    const row = got[id];
    console.log(id, row ? `${row.namedMeshes} named, ${row.tris} tris, spots ${row.spots.join(",")}` : "MISSING");
  });
  process.exit(order.every((id) => got[id] && got[id].spots.length) ? 0 : 1);
}

check("inventory baseline file is present", fs.existsSync(baselinePath), baselinePath);
const base = fs.existsSync(baselinePath) ? JSON.parse(fs.readFileSync(baselinePath, "utf8")).scenes || {} : {};
check("inventory covers every baseline scene", order.every((id) => base[id] && got[id]), order.filter((id) => !got[id]).join(",") || "all");

function holds(liveN, baseN) {
  if (!(baseN > 0)) return liveN >= 0;
  return liveN >= baseN * 0.85 - 1e-9;
}
for (const id of order) {
  const b = base[id];
  const g = got[id];
  if (!b || !g) {
    check(id + " inventory holds", false, JSON.stringify({ note: live.notes[id], have: !!g, baseline: !!b }));
    continue;
  }
  const missing = b.spots.filter((spot) => g.spots.indexOf(spot) < 0);
  check(id + " spots stay", missing.length === 0, missing.join(",") || b.spots.join(","));
  check(id + " named meshes stay within 15%", holds(g.namedMeshes, b.namedMeshes), g.namedMeshes + " vs " + b.namedMeshes);
  check(id + " triangles stay within 15%", holds(g.tris, b.tris), g.tris + " vs " + b.tris);
}
check("room inventory has no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));

const failed = failures.filter((f) => !f.ok);
console.log(JSON.stringify({
  passed: failures.length - failed.length,
  failed: failed.length,
  scenes: order.map((id) => {
    const g = got[id];
    return g ? { id, namedMeshes: g.namedMeshes, tris: g.tris, spots: g.spots.length } : { id, missing: true };
  })
}));
if (failed.length) process.exit(1);
