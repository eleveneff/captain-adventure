// game-kit scene/sky-env.js (0.4.0). One procedural sky PMREM for water, metal and glossy trim.
// Generate once and share the texture. Swap disposes the previous scene.environment.
// The fallback walk handles a material array. Intensity starts at 0.30 so cartoon colors stay saturated.
// THREE is passed in (the page's copy). No bare 'three' import, so a game can share the map it renders with.

let shared = null;

export function applySkyEnv(scene, envMap, intensity = 0.30) {
  if (!scene || !envMap) return;
  const prev = scene.environment;
  if (prev && prev !== envMap && typeof prev.dispose === "function") prev.dispose();
  scene.environment = envMap;
  if ("environmentIntensity" in scene) {
    scene.environmentIntensity = intensity;
    return;
  }
  if (typeof scene.traverse !== "function") return;
  scene.traverse((o) => {
    const mats = o && o.material ? [].concat(o.material) : [];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (m && "envMapIntensity" in m) m.envMapIntensity = intensity;
    }
  });
}

function paintSky(THREE, opts) {
  const zenith = opts.zenith || "#3d86e0";
  const horizon = opts.horizon || "#cbe6fc";
  const ground = opts.ground || "#5c8a4a";
  const sun = opts.sun || "#fff6d6";
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, zenith);
  grad.addColorStop(0.45, horizon);
  grad.addColorStop(0.52, "#e8f4ff");
  grad.addColorStop(0.56, ground);
  grad.addColorStop(1.0, "#3b5234");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 128);
  const sunGrad = g.createRadialGradient(184, 34, 2, 184, 34, 24);
  sunGrad.addColorStop(0.0, sun);
  sunGrad.addColorStop(0.35, "rgba(255, 244, 204, 0.65)");
  sunGrad.addColorStop(1.0, "rgba(255, 244, 204, 0.0)");
  g.fillStyle = sunGrad;
  g.fillRect(156, 8, 56, 56);
  const skyTex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.mapping = THREE.EquirectangularReflectionMapping;
  return skyTex;
}

function buildShared(THREE, renderer, opts) {
  const envScene = new THREE.Scene();
  const skyTex = paintSky(THREE, opts);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(10, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
  );
  envScene.add(dome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  if (pmrem.compileEquirectangularShader) pmrem.compileEquirectangularShader();
  const rt = pmrem.fromScene(envScene, 0.035);
  const envMap = rt.texture;
  dome.geometry.dispose();
  dome.material.dispose();
  skyTex.dispose();
  pmrem.dispose();
  return { envMap: envMap, rt: rt };
}

export function makeSkyEnv(THREE, renderer, opts) {
  opts = opts || {};
  const intensity = opts.intensity != null ? opts.intensity : 0.30;
  if (!shared) shared = buildShared(THREE, renderer, opts);
  return {
    envMap: shared.envMap,
    intensity: intensity,
    apply(scene) { applySkyEnv(scene, shared.envMap, intensity); },
    dispose() {}
  };
}

export function resetSkyEnv() {
  if (shared && shared.rt && shared.rt.dispose) shared.rt.dispose();
  shared = null;
}
