/**
 * Pure-Node checks for the portable neon-fx module and toboggan wiring.
 * No browser. Does not change coin values, controls, or physics.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const THREE = await import(pathToFileURL(path.join(root, "vendor/three/three.module.js")).href);
const neon = await import(pathToFileURL(path.join(root, "neon-fx.js")).href);

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log("PASS " + name);
}

check("module stays free of Captain Adventure globals", () => {
  const src = fs.readFileSync(path.join(root, "neon-fx.js"), "utf8");
  assert.doesNotMatch(src, /window\.CA\b|CaptainAdventure|CAV82|v82-toboggan/);
  assert.match(src, /export function createNeonFx/);
  assert.match(src, /export function createNeonTheme/);
  assert.match(src, /export const NEON_PALETTE/);
  assert.match(src, /dispose\(\)/);
});

check("theme exposes palette, emissive, bloom, trail, sparks, floor, edges, streaks", () => {
  const theme = neon.createNeonTheme();
  assert.equal(theme.palette.cyan, 0x3cf6ff);
  assert.equal(theme.palette.magenta, 0xff3dce);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfe4f6, 280, 820);
  scene.background = new THREE.Color(0x7eb6ea);
  const camera = new THREE.PerspectiveCamera(65, 1.4, 0.1, 1300);
  const renderer = {
    toneMapping: 4,
    toneMappingExposure: 1.05,
    shadowMap: { enabled: true },
    getClearColor(c) { return c.setHex(0x0b5c9e); },
    getClearAlpha() { return 1; },
    setClearColor(hex, a) { this._hex = hex; this._a = a; }
  };
  const fx = neon.createNeonFx({ THREE, scene, camera, renderer, theme });
  assert.equal(typeof fx.emissiveMaterial, "function");
  assert.equal(typeof fx.fakeBloomMaterial, "function");
  assert.equal(typeof fx.glossyFloorMaterial, "function");
  assert.equal(typeof fx.makeNeonEdges, "function");
  assert.equal(typeof fx.burst, "function");
  assert.equal(typeof fx.update, "function");
  assert.equal(typeof fx.dispose, "function");
  const em = fx.emissiveMaterial({ color: theme.palette.cyan });
  assert.ok(em.emissive);
  const bloom = fx.fakeBloomMaterial();
  assert.equal(bloom.blending, THREE.AdditiveBlending);
  const floor = fx.glossyFloorMaterial({ color: theme.palette.glassHi });
  assert.ok(floor.shininess >= 64);
  fx.makeNeonEdges([{ x: 1, y: 0.2, z: 4, yaw: 0, pitch: 0 }], { name: "test-edges" });
  fx.enter();
  assert.equal(scene.fog.near, theme.fogNear);
  assert.equal(renderer.toneMappingExposure, theme.exposure);
  assert.equal(theme.exposure, 1.0);
  fx.burst(0, 1, 0, "boost");
  fx.burst(1, 1, 2, "coin");
  fx.burst(-1, 1, 3, "near");
  fx.update(0.016, { x: 0, y: 0.2, z: 12, yaw: 0, speed: 18, speed01: 0.8, time: 1, quiet: false });
  assert.equal(fx.trail.visible, true);
  fx.exit();
  assert.equal(scene.fog.near, 280);
  assert.equal(scene.background.getHex(), 0x7eb6ea);
  assert.equal(renderer.toneMappingExposure, 1.05);
  assert.equal(renderer.toneMapping, 4);
  const before = fx.ownedCount();
  fx.dispose();
  assert.ok(before > 0);
  assert.equal(scene.getObjectByName("neon-fx-trail"), undefined);
  assert.equal(scene.getObjectByName("neon-fx-sparks"), undefined);
  assert.equal(scene.getObjectByName("neon-fx-streaks"), undefined);
});

check("dispose is idempotent and enter/exit can cycle", () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(65, 1.4, 0.1, 200);
  const fx = neon.createNeonFx({ THREE, scene, camera, renderer: null });
  for (let i = 0; i < 5; i++) {
    fx.enter();
    fx.update(0.016, { x: 0, y: 0, z: i, yaw: 0, speed: 18, speed01: 0.7, time: i, quiet: false });
    fx.exit();
  }
  fx.dispose();
  fx.dispose();
});

check("toboggan wires neon only on the ride and keeps payouts/controls", () => {
  const src = fs.readFileSync(path.join(root, "v82-toboggan.js"), "utf8");
  assert.match(src, /from "\.\/neon-fx\.js"/);
  assert.match(src, /createNeonFx/);
  assert.match(src, /enableNeonLook/);
  assert.match(src, /disableNeonLook/);
  assert.match(src, /neonFx\.burst\([\s\S]*?"boost"/);
  assert.match(src, /neonFx\.burst\([\s\S]*?"coin"/);
  assert.match(src, /neonFx\.burst\([\s\S]*?"near"/);
  assert.match(src, /gain = entryPractice \? 10 : 20/);
  assert.match(src, /lat \+= steer \* dt \* 1\.8;/);
  assert.match(src, /fov0: 65/);
  assert.match(src, /fovKick: quiet \? 0 : 10/);
  assert.doesNotMatch(src, /EffectComposer|UnrealBloomPass/);
});

check("docs explain PE and AB adoption", () => {
  const doc = fs.readFileSync(path.join(root, "docs/NEON-FX.md"), "utf8");
  assert.match(doc, /Princess Explorer/);
  assert.match(doc, /American Beginnings/);
  assert.match(doc, /createNeonFx/);
});

console.log("neon-fx.test.mjs: ALL " + passed + "/" + passed + " CHECKS PASSED");
