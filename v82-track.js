/**
 * Captain Adventure v8.2 — Cruis'n USA Sky, Fog, Road Surface, v8-posts Fix & Roadside Scenery
 * Drop-in ES module for three.js r186 (no build step, iPad Safari 50+ fps, <= 400 draw calls).
 *
 * Exports:
 *   - fixV8Posts(THREE, CA) -> InstancedMesh
 *   - syncSkyAndFog(THREE, CA, opts)
 *   - buildBlueFlameTrackScenery(THREE, CA) -> { group, setRaceActive(active), dispose() }
 *   - upgradeRallyScenery(THREE, CA, rallyRoot) -> Group
 */

const REDUCED_MOTION_MQ =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

const _v82TexCache = new Map();
const _v82Atlases = new Map();
const _v82WarnTs = {};
const ATLAS_SIZE = 1024;
const ATLAS_PAD = 2;

function _warnTrackOnce(tag, err) {
  const now = Date.now();
  if (_v82WarnTs[tag] && now - _v82WarnTs[tag] < 10000) return;
  _v82WarnTs[tag] = now;
  if (typeof console !== "undefined" && console.warn) console.warn(tag, err);
}

export function getTrackTexRefCount(key) {
  const entry = _v82TexCache.get(key);
  return entry ? entry.refs : 0;
}

export function getTrackAtlasStats() {
  let slotCount = 0;
  let standaloneTexCount = 0;
  for (const entry of _v82TexCache.values()) {
    if (entry.atlasId) slotCount += 1;
    else standaloneTexCount += 1;
  }
  return {
    atlasCount: _v82Atlases.size,
    slotCount,
    standaloneTexCount,
    activeCanvasTextures: _v82Atlases.size + standaloneTexCount,
  };
}

export function playRallySfx(name, CA) {
  if (!name || isTrackMuted(CA)) return false;
  try {
    if (typeof window !== "undefined" && window.CASfx && typeof window.CASfx.play === "function") {
      return !!window.CASfx.play(name);
    }
  } catch (err) {
    _warnTrackOnce("v82-track:sfx", err);
  }
  return false;
}

export function computeDriftExitBoost(driftTier, driftChargeSec = 0, opts = {}) {
  const tier = Math.max(0, Math.floor(Number.isFinite(driftTier) ? driftTier : 0));
  const charge = Math.max(0, Number.isFinite(driftChargeSec) ? driftChargeSec : 0);
  const reduced = opts.reducedMotion !== undefined ? !!opts.reducedMotion : isTrackReducedMotion(opts.CA);
  const muted = opts.muted !== undefined ? !!opts.muted : isTrackMuted(opts.CA);
  if (tier >= 2 && charge >= 1.2) {
    const sfxName = "coin";
    return {
      active: true,
      tier: 2,
      speedBoost: 1.28,
      duration: 0.90,
      visualPulse: reduced ? 0 : 1.0,
      flashDisabled: reduced,
      sfx: sfxName,
      sfxAllowed: !muted,
    };
  }
  if (tier >= 1 && charge >= 0.5) {
    const sfxName = "right";
    return {
      active: true,
      tier: 1,
      speedBoost: 1.16,
      duration: 0.55,
      visualPulse: reduced ? 0 : 0.72,
      flashDisabled: reduced,
      sfx: sfxName,
      sfxAllowed: !muted,
    };
  }
  return {
    active: false,
    tier: 0,
    speedBoost: 1.0,
    duration: 0,
    visualPulse: 0,
    flashDisabled: reduced,
    sfx: null,
    sfxAllowed: false,
  };
}

export function triggerDriftExitFeedback(driftTier, driftChargeSec = 0, opts = {}) {
  const cue = computeDriftExitBoost(driftTier, driftChargeSec, opts);
  let sfxPlayed = false;
  if (cue.active && cue.sfxAllowed && cue.sfx) {
    sfxPlayed = playRallySfx(cue.sfx, opts.CA);
  }
  return { ...cue, sfxPlayed };
}

export function computeSkillRubberBand(gapMeters = 0, opts = {}) {
  const gap = Number.isFinite(gapMeters) ? gapMeters : 0;
  const dead = Number.isFinite(opts.deadZone) ? Math.max(0, opts.deadZone) : 8;
  const cleanDrifts = Math.max(0, Number.isFinite(opts.cleanDriftExits) ? opts.cleanDriftExits : 0);
  const apexHits = Math.max(0, Number.isFinite(opts.apexHits) ? opts.apexHits : 0);
  const skillScore = Math.min(1, cleanDrifts * 0.14 + apexHits * 0.10);

  if (Math.abs(gap) <= dead) {
    return { rivalMult: 1.0, playerAssistMult: 1.0, skillBonus: skillScore, reason: "neutral" };
  }
  if (gap > dead) {
    // Player is leading: protect skillful leaders by attenuating AI catch-up
    const excess = Math.min(1, (gap - dead) / 40);
    const rawCatchUp = 0.06 * excess;
    const dampenedCatchUp = rawCatchUp * (1 - 0.75 * skillScore);
    return {
      rivalMult: Number((1.0 + dampenedCatchUp).toFixed(4)),
      playerAssistMult: 1.0,
      skillBonus: Number(skillScore.toFixed(4)),
      reason: skillScore >= 0.4 ? "leader-protected" : "leader-gentle",
    };
  }
  // Player is trailing: mild capped assist so close racing stays fun
  const deficit = Math.min(1, (-gap - dead) / 45);
  const assist = 0.08 * deficit;
  return {
    rivalMult: Number((1.0 - 0.03 * deficit).toFixed(4)),
    playerAssistMult: Number((1.0 + assist).toFixed(4)),
    skillBonus: Number(skillScore.toFixed(4)),
    reason: "trailing-assist",
  };
}

export function isTrackReducedMotion(CA) {
  if (REDUCED_MOTION_MQ && REDUCED_MOTION_MQ.matches) return true;
  if (typeof window !== "undefined" && (window.CAReduceMotion || window.__videoPause)) return true;
  const src = CA || (typeof window !== "undefined" ? window.CaptainAdventure : null);
  const s = src && typeof src.state === "function" ? src.state() : null;
  return !!(s && s.reduceMotion);
}

export function isTrackMuted(CA) {
  if (typeof window !== "undefined" && window.CASfx && typeof window.CASfx.muted === "function" && window.CASfx.muted()) {
    return true;
  }
  const src = CA || (typeof window !== "undefined" ? window.CaptainAdventure : null);
  const s = src && typeof src.state === "function" ? src.state() : null;
  return !!(s && s.sound === false);
}

export function clampTrackDt(dt) {
  return Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0, 0.05));
}

export function clampAniso(target, CA) {
  const max = CA && CA.renderer && CA.renderer.capabilities && typeof CA.renderer.capabilities.getMaxAnisotropy === "function"
    ? CA.renderer.capabilities.getMaxAnisotropy()
    : 4;
  return Math.max(1, Math.min(target || 4, max));
}

function acquireCanvasTex(THREE, key, w, h, drawFn, opts = {}) {
  const cached = _v82TexCache.get(key);
  if (cached && cached.tex) {
    cached.refs += 1;
    return cached.tex;
  }
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  drawFn(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (opts.srgb !== false && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.wrapS !== undefined) tex.wrapS = opts.wrapS;
  if (opts.wrapT !== undefined) tex.wrapT = opts.wrapT;
  if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  if (opts.anisotropy) tex.anisotropy = clampAniso(opts.anisotropy, opts.CA);
  tex.userData = tex.userData || {};
  tex.userData.__v82CacheKey = key;
  _v82TexCache.set(key, { tex, refs: 1 });
  return tex;
}

function getOrCreateAtlas(THREE, baseId, opts = {}) {
  let page = 0;
  let id = baseId;
  while (_v82Atlases.has(id)) {
    const cand = _v82Atlases.get(id);
    if (!cand.full) return cand;
    page += 1;
    id = baseId + ":" + page;
  }
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext("2d");
  if (ctx && typeof ctx.clearRect === "function") ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  const tex = new THREE.CanvasTexture(canvas);
  if (opts.srgb && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  if (THREE.ClampToEdgeWrapping !== undefined) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  if (opts.anisotropy) tex.anisotropy = clampAniso(opts.anisotropy, opts.CA);
  tex.userData = tex.userData || {};
  tex.userData.__v82AtlasId = id;
  const atlas = {
    id,
    canvas,
    ctx,
    tex,
    width: ATLAS_SIZE,
    height: ATLAS_SIZE,
    freeRects: [
      { x: ATLAS_PAD, y: ATLAS_PAD, w: 510, h: ATLAS_SIZE - ATLAS_PAD, kind: "wide" },
      { x: 512, y: ATLAS_PAD, w: 510, h: 130, kind: "wide" },
      { x: 512, y: 134, w: 254, h: ATLAS_SIZE - 134, kind: "narrow" },
      { x: 768, y: 134, w: 254, h: ATLAS_SIZE - 134, kind: "tall" },
    ],
    refs: 0,
    full: false,
    slots: new Map(),
  };
  _v82Atlases.set(id, atlas);
  return atlas;
}

function packAtlasRect(atlas, w, h) {
  const pw = w + ATLAS_PAD;
  const ph = h + ATLAS_PAD;
  const pref = w >= 400 ? "wide" : (h >= 300 ? "tall" : "narrow");
  let bestIdx = -1;
  let bestScore = Infinity;
  for (let i = 0; i < atlas.freeRects.length; i++) {
    const r = atlas.freeRects[i];
    if (r.w >= pw && r.h >= ph) {
      const kindPenalty = r.kind === pref ? 0 : 1e6;
      const score = kindPenalty + (r.w - pw) + (r.h - ph) * 0.1;
      if (score < bestScore) { bestScore = score; bestIdx = i; }
    }
  }
  if (bestIdx < 0) return null;
  const r = atlas.freeRects.splice(bestIdx, 1)[0];
  const rightW = r.w - pw;
  const bottomH = r.h - ph;
  if (bottomH > 0) atlas.freeRects.push({ x: r.x, y: r.y + ph, w: r.w, h: bottomH, kind: r.kind });
  if (rightW > 0) atlas.freeRects.push({ x: r.x + pw, y: r.y, w: rightW, h: ph, kind: r.kind });
  return { x: r.x, y: r.y };
}

function acquireAtlasSlot(THREE, key, w, h, drawFn, opts = {}) {
  const cached = _v82TexCache.get(key);
  if (cached && cached.tex && cached.atlasId) {
    cached.refs += 1;
    const atlas = _v82Atlases.get(cached.atlasId);
    if (atlas) atlas.refs += 1;
    return { tex: cached.tex, key, rect: cached.rect, atlasId: cached.atlasId };
  }
  // Keep two 512px-wide signs side-by-side inside one 1024px POT atlas with 2px gutters
  const slotW = w >= 512 ? 508 : (w === 256 ? 252 : w);
  const slotH = h >= 512 ? 508 : h;
  const sx = slotW / w;
  const sy = slotH / h;
  // Keep each slot in the colour space its standalone texture used on the baseline:
  // default sRGB, or linear when the maker passes { srgb: false }. One shared atlas
  // cannot satisfy both, so pack sRGB and linear slots into separate atlas pages.
  const wantSrgb = opts.srgb !== false;
  const baseId = opts.atlasId || (wantSrgb ? "rally-atlas" : "rally-atlas-linear");
  let atlas = getOrCreateAtlas(THREE, baseId, { srgb: wantSrgb, anisotropy: opts.anisotropy || 4, CA: opts.CA });
  let pos = packAtlasRect(atlas, slotW, slotH);
  if (!pos) {
    atlas.full = true;
    atlas = getOrCreateAtlas(THREE, baseId, { srgb: wantSrgb, anisotropy: opts.anisotropy || 4, CA: opts.CA });
    pos = packAtlasRect(atlas, slotW, slotH) || { x: ATLAS_PAD, y: ATLAS_PAD };
  }
  const { x, y } = pos;
  if (atlas.ctx) {
    if (typeof atlas.ctx.save === "function") atlas.ctx.save();
    if (typeof atlas.ctx.translate === "function") atlas.ctx.translate(x, y);
    if (typeof atlas.ctx.beginPath === "function" && typeof atlas.ctx.rect === "function" && typeof atlas.ctx.clip === "function") {
      atlas.ctx.beginPath();
      atlas.ctx.rect(0, 0, slotW, slotH);
      atlas.ctx.clip();
    }
    if ((sx !== 1 || sy !== 1) && typeof atlas.ctx.scale === "function") atlas.ctx.scale(sx, sy);
    drawFn(atlas.ctx, w, h);
    if (typeof atlas.ctx.restore === "function") atlas.ctx.restore();
  }
  atlas.tex.needsUpdate = true;
  if (opts.anisotropy) {
    const targetAniso = clampAniso(opts.anisotropy, opts.CA);
    if (!atlas.tex.anisotropy || targetAniso > atlas.tex.anisotropy) atlas.tex.anisotropy = targetAniso;
  }
  const rect = {
    x,
    y,
    w: slotW,
    h: slotH,
    u0: (x + 0.5) / atlas.width,
    u1: (x + slotW - 0.5) / atlas.width,
    v0: 1 - (y + slotH - 0.5) / atlas.height,
    v1: 1 - (y + 0.5) / atlas.height,
  };
  atlas.slots.set(key, rect);
  atlas.refs += 1;
  _v82TexCache.set(key, { tex: atlas.tex, refs: 1, atlasId: atlas.id, rect });
  return { tex: atlas.tex, key, rect, atlasId: atlas.id };
}

function applyAtlasUv(geo, rect) {
  if (!geo || !rect) return geo;
  const uv = geo.attributes && geo.attributes.uv;
  if (!uv || !uv.count) return geo;
  const du = rect.u1 - rect.u0;
  const dv = rect.v1 - rect.v0;
  for (let i = 0; i < uv.count; i++) {
    const u = typeof uv.getX === "function" ? uv.getX(i) : uv.array[i * 2];
    const v = typeof uv.getY === "function" ? uv.getY(i) : uv.array[i * 2 + 1];
    const nu = rect.u0 + u * du;
    const nv = rect.v0 + v * dv;
    if (typeof uv.setXY === "function") uv.setXY(i, nu, nv);
    else { uv.array[i * 2] = nu; uv.array[i * 2 + 1] = nv; }
  }
  uv.needsUpdate = true;
  return geo;
}

function makeAtlasMesh(THREE, geo, matFactory, slot) {
  applyAtlasUv(geo, slot.rect);
  const mat = matFactory(slot.tex);
  if (mat) {
    mat.userData = mat.userData || {};
    mat.userData.__v82TexKey = slot.key;
  }
  return new THREE.Mesh(geo, mat);
}

function makeAtlasInstancedMesh(THREE, geo, matFactory, slot, count) {
  applyAtlasUv(geo, slot.rect);
  const mat = matFactory(slot.tex);
  if (mat) {
    mat.userData = mat.userData || {};
    mat.userData.__v82TexKey = slot.key;
  }
  return new THREE.InstancedMesh(geo, mat, count);
}

export function releaseTrackTexKey(key) {
  if (!key) return;
  const entry = _v82TexCache.get(key);
  if (!entry) return;
  entry.refs -= 1;
  if (entry.atlasId) {
    const atlas = _v82Atlases.get(entry.atlasId);
    if (entry.refs <= 0) {
      _v82TexCache.delete(key);
      if (atlas) atlas.slots.delete(key);
    }
    if (atlas) {
      atlas.refs -= 1;
      if (atlas.refs <= 0) {
        _v82Atlases.delete(atlas.id);
        atlas.tex.userData = atlas.tex.userData || {};
        if (!atlas.tex.userData.__v82Disposed) {
          atlas.tex.userData.__v82Disposed = true;
          if (typeof atlas.tex.dispose === "function") atlas.tex.dispose();
        }
      }
    }
    return;
  }
  if (entry.refs <= 0) {
    _v82TexCache.delete(key);
    const tex = entry.tex;
    if (tex) {
      tex.userData = tex.userData || {};
      if (!tex.userData.__v82Disposed) {
        tex.userData.__v82Disposed = true;
        if (typeof tex.dispose === "function") tex.dispose();
      }
    }
  }
}

export function releaseTrackTex(tex) {
  if (!tex) return;
  const ud = tex.userData || (tex.userData = {});
  if (ud.__v82Disposed) return;
  const key = ud.__v82CacheKey;
  if (key) {
    const entry = _v82TexCache.get(key);
    if (!entry || entry.tex !== tex) return;
    releaseTrackTexKey(key);
    return;
  }
  if (ud.__v82AtlasId) return;
  ud.__v82Disposed = true;
  if (typeof tex.dispose === "function") tex.dispose();
}

function makeAsphaltTex(THREE) {
  return acquireCanvasTex(THREE, "asphalt:bf", 512, 256, (g) => {
  // Asphalt base
  g.fillStyle = "#3b424c";
  g.fillRect(0, 0, 512, 256);

  // Subtle asphalt grain
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 256;
    g.fillStyle = i % 2 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.08)";
    g.fillRect(x, y, 2, 2);
  }

  // Red & white rumble curbing on inner (y=0..18) and outer (y=238..256) edges
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 === 0 ? "#e53935" : "#f8fafc";
    g.fillRect(i * 32, 0, 32, 16);
    g.fillRect(i * 32, 240, 32, 16);
  }

  // Crisp white shoulder lines
  g.fillStyle = "#f1f5f9";
  g.fillRect(0, 20, 512, 6);
  g.fillRect(0, 230, 512, 6);

  // Yellow dashed centerline
  g.fillStyle = "#ffd54a";
  for (let x = 12; x < 512; x += 64) {
    g.fillRect(x, 124, 34, 8);
  }

  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, repeat: [36, 1] });
}

function makeCheckeredTex(THREE, labelText = "BLUEFLAME SPEEDWAY") {
  return acquireAtlasSlot(THREE, "checkered:" + labelText, 512, 128, (g) => {
  // Checkered top/bottom border
  const sq = 16;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      g.fillStyle = ((x / sq + y / sq) % 2 === 0) ? "#111827" : "#f8fafc";
      g.fillRect(x, y, sq, sq);
    }
  }
  // Center racing banner
  g.fillStyle = "#0f2c67";
  g.fillRect(32, 24, 448, 80);
  g.strokeStyle = "#ffd54a";
  g.lineWidth = 4;
  g.strokeRect(34, 26, 444, 76);

  g.fillStyle = "#ffd54a";
  g.font = "900 28px 'Trebuchet MS', system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(labelText, 256, 65);
  });
}

function makeChevronTex(THREE) {
  return acquireAtlasSlot(THREE, "chevron", 128, 128, (g) => {
  g.fillStyle = "#ffd54a";
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = "#111827";
  g.beginPath();
  g.moveTo(28, 18);
  g.lineTo(74, 18);
  g.lineTo(106, 64);
  g.lineTo(74, 110);
  g.lineTo(28, 110);
  g.lineTo(60, 64);
  g.closePath();
  g.fill();
  g.strokeStyle = "#111827";
  g.lineWidth = 8;
  g.strokeRect(4, 4, 120, 120);
  });
}

function makeTrackBox(THREE, w, h, d, bevel) {
  const pk = typeof window !== "undefined" && window.PropKit;
  if (pk && typeof pk.cBox === "function") {
    const b = bevel !== undefined ? bevel : Math.max(0.015, Math.min(0.09, Math.min(w, h, d) * 0.14));
    return pk.cBox(w, h, d, b);
  }
  return new THREE.BoxGeometry(w, h, d);
}

function makePostStripeTex(THREE) {
  return acquireAtlasSlot(THREE, "post-stripe", 32, 128, (g) => {
  g.fillStyle = "#f4efe6";
  g.fillRect(0, 0, 32, 128);
  g.fillStyle = "#ef5350";
  g.fillRect(0, 0, 32, 34);
  g.fillStyle = "#ff8f00";
  g.fillRect(0, 34, 32, 10);
  });
}

/**
 * Fixes the v8-posts bug in v8.js (which borrowed an arbitrary BoxGeometry from scene.traverse,
 * stretching track posts into giant white vertical horizon rectangles).
 */
function disposePostMesh(mesh) {
  if (!mesh) return;
  if (mesh.material) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      if (m && m.userData && m.userData.__v82TexKey) releaseTrackTexKey(m.userData.__v82TexKey);
      else if (m && m.map) releaseTrackTex(m.map);
      if (m && m.dispose) m.dispose();
    });
  }
  if (mesh.geometry && mesh.geometry.dispose) mesh.geometry.dispose();
  if (mesh.parent) mesh.parent.remove(mesh);
}

export function fixV8Posts(THREE, CA, opts = {}) {
  if (!CA || !CA.scene || !CA.TRACK_MID) return null;
  const old = CA.scene.getObjectByName("v8-posts");
  if (old) disposePostMesh(old);
  const existing = CA.scene.getObjectByName("v82-posts");
  if (existing) {
    if (!opts || !opts.rebuild) return existing;
    disposePostMesh(existing);
  }

  // Dedicated 1x1x1 BoxGeometry — never borrow an arbitrary BoxGeometry from the scene!
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const postSlot = makePostStripeTex(THREE);
  const count = 36;
  const mesh = makeAtlasInstancedMesh(
    THREE,
    geo,
    (tex) => new THREE.MeshLambertMaterial({ color: 0xffffff, map: tex }),
    postSlot,
    count
  );
  mesh.name = "v82-posts";
  mesh.castShadow = false;
  mesh.receiveShadow = true;

  const rIn = (CA.TRACK_IN || CA.TRACK_MID - 8) - 0.6;
  const rOut = (CA.TRACK_OUT || CA.TRACK_MID + 8) + 0.6;
  const isWaterGap = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.22;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    if (isWaterGap(a)) {
      dummy.position.set(0, -50, 0);
      dummy.scale.set(0.001, 0.001, 0.001);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      continue;
    }
    const r = i % 2 === 0 ? rOut : rIn;
    dummy.position.set(Math.sin(a) * r, 0.58, Math.cos(a) * r);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(0.24, 1.15, 0.24);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  CA.scene.add(mesh);
  return mesh;
}

/**
 * Aligns sky background, environment intensity, and distance fog with makeSkyEnv
 * so colors stay rich and saturated without grey horizon washout.
 */
export function syncSkyAndFog(THREE, CA, opts = {}) {
  if (!CA || !CA.scene) return;
  const horizonHex = opts.horizon || "#cbe6fc";
  const near = opts.fogNear ?? 220;
  const far = opts.fogFar ?? 680;

  if (CA.scene.fog) {
    CA.scene.fog.color.set(horizonHex);
    CA.scene.fog.near = near;
    CA.scene.fog.far = far;
  } else {
    CA.scene.fog = new THREE.Fog(horizonHex, near, far);
  }

  if ("environmentIntensity" in CA.scene) {
    CA.scene.environmentIntensity = opts.envIntensity ?? 0.30;
  }
}

/**
 * Builds the upgraded BlueFlame Salt-Flat Speedway road surface, checkered start/finish gantry,
 * instanced chevron signs, grandstands + spectators, and outer palm/rock landmarks.
 * Total overhead: ~8 draw calls, ~4,200 triangles.
 */
export function buildBlueFlameTrackScenery(THREE, CA) {
  const existing = CA.scene.getObjectByName("v82-bf-scenery");
  if (existing && existing.userData.v82Handle) return existing.userData.v82Handle;

  fixV8Posts(THREE, CA);

  const group = new THREE.Group();
  group.name = "v82-bf-scenery";
  const disposables = [];
  const trackIn = CA.TRACK_IN || (CA.TRACK_MID - 8);
  const trackOut = CA.TRACK_OUT || (CA.TRACK_MID + 8);
  const trackMid = CA.TRACK_MID || (trackIn + trackOut) * 0.5;

  // 1. Crisp Asphalt Road Ribbon with curbing & dashed yellow centerline (1 draw call)
  const roadGeo = new THREE.RingGeometry(trackIn + 0.5, trackOut - 0.5, 128, 1);
  roadGeo.rotateX(-Math.PI / 2);
  // Remap UVs so U runs around circumference and V runs across road width
  const posAttr = roadGeo.attributes.position;
  const uvAttr = roadGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const ang = (Math.atan2(x, z) + Math.PI * 2) % (Math.PI * 2);
    const rad = Math.hypot(x, z);
    const v = (rad - (trackIn + 0.5)) / Math.max(1, (trackOut - trackIn - 1));
    uvAttr.setXY(i, ang / (Math.PI * 2), v);
  }
  uvAttr.needsUpdate = true;

  const roadTex = makeAsphaltTex(THREE);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.86,
    metalness: 0.05,
    envMapIntensity: 0.22,
    fog: true,
  });
  const saltGeo = new THREE.CircleGeometry(trackOut + 36, 72);
  saltGeo.rotateX(-Math.PI / 2);
  const saltMat = new THREE.MeshLambertMaterial({ color: 0xf7f4ea, fog: true });
  const salt = new THREE.Mesh(saltGeo, saltMat);
  salt.position.y = 0.02;
  salt.name = "v82-salt";
  salt.receiveShadow = true;
  salt.visible = false;
  group.add(salt);
  disposables.push(saltGeo, saltMat);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.position.y = 0.1;
  roadMesh.receiveShadow = true;
  roadMesh.name = "v82-bf-road";
  group.add(roadMesh);
  disposables.push(roadGeo, roadMat, roadTex);

  // 2. Checkered Start/Finish Line Pad at BlueFlame spawn (x=0, z=trackMid) (1 draw call)
  const sfGeo = new THREE.PlaneGeometry(trackOut - trackIn - 1.2, 3.6);
  sfGeo.rotateX(-Math.PI / 2);
  sfGeo.rotateY(Math.PI / 2);
  const sfSlot = makeCheckeredTex(THREE, "START / FINISH");
  const sfMesh = makeAtlasMesh(THREE, sfGeo, (tex) => new THREE.MeshBasicMaterial({ map: tex }), sfSlot);
  const sfAng = 0.24;
  sfMesh.position.set(Math.sin(sfAng) * trackMid, 0.095, Math.cos(sfAng) * trackMid);
  sfMesh.rotation.y = sfAng;
  sfMesh.name = "v82-bf-startline";
  group.add(sfMesh);
  disposables.push(sfGeo, sfMesh.material, { __v82ReleaseKey: sfSlot.key });

  // 3. Overhead Checkered Start/Finish Gantry (2 draw calls)
  const gantrySpan = trackOut - trackIn + 2.4;
  const pillarGeo = new THREE.CylinderGeometry(0.32, 0.38, 8.2, 8);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xdce5ee, roughness: 0.35, metalness: 0.65 });
  const pillarL = new THREE.Mesh(pillarGeo, pillarMat);
  pillarL.position.set(Math.sin(sfAng) * (trackIn - 0.8), 4.1, Math.cos(sfAng) * (trackIn - 0.8));
  const pillarR = new THREE.Mesh(pillarGeo, pillarMat);
  pillarR.position.set(Math.sin(sfAng) * (trackOut + 0.8), 4.1, Math.cos(sfAng) * (trackOut + 0.8));
  group.add(pillarL, pillarR);

  const bannerGeo = new THREE.PlaneGeometry(gantrySpan * 0.92, 2.05);
  const bannerSlot = makeCheckeredTex(THREE, "BLUEFLAME SPEEDWAY");
  const banner = makeAtlasMesh(THREE, bannerGeo, (tex) => new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, fog: true }), bannerSlot);
  banner.position.set(Math.sin(sfAng) * trackMid, 7.55, Math.cos(sfAng) * trackMid);
  banner.lookAt(0, 7.55, 0);
  banner.name = "v82-bf-banner";
  group.add(banner);
  disposables.push(pillarGeo, pillarMat, bannerGeo, banner.material, { __v82ReleaseKey: bannerSlot.key });

  // 4. Instanced Chevron Turn Signs around outer rim (1 draw call)
  const chevCount = 16;
  const chevGeo = new THREE.BoxGeometry(2.2, 1.5, 0.14);
  const chevSlot = makeChevronTex(THREE);
  const chevInst = makeAtlasInstancedMesh(THREE, chevGeo, (tex) => new THREE.MeshLambertMaterial({ map: tex }), chevSlot, chevCount);
  chevInst.name = "v82-bf-chevrons";
  const dummy = new THREE.Object3D();
  const inGap = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.22;
  for (let i = 0; i < chevCount; i++) {
    let a = (i / chevCount) * Math.PI * 2 + 0.26;
    if (inGap(a)) a += 0.45;
    const r = trackOut + 3.2;
    dummy.position.set(Math.sin(a) * r, 2.1, Math.cos(a) * r);
    dummy.rotation.set(0, a + Math.PI, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    chevInst.setMatrixAt(i, dummy.matrix);
  }
  chevInst.instanceMatrix.needsUpdate = true;
  group.add(chevInst);
  disposables.push(chevGeo, chevInst.material, { __v82ReleaseKey: chevSlot.key });

  // 5. Instanced Grandstands + Colorful Crowd Dots (2 draw calls)
  const standCount = 6;
  const standGeo = makeTrackBox(THREE, 10, 2.8, 3.6, 0.14);
  const standMat = new THREE.MeshLambertMaterial({ color: 0xb0bec5 });
  const standInst = new THREE.InstancedMesh(standGeo, standMat, standCount);
  standInst.name = "v82-bf-stands";

  const crowdPerStand = 14;
  const crowdGeo = new THREE.SphereGeometry(0.32, 6, 5);
  const crowdMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const crowdInst = new THREE.InstancedMesh(crowdGeo, crowdMat, standCount * crowdPerStand);
  crowdInst.name = "v82-bf-crowd";
  const palette = [0xff5252, 0xffd740, 0x40c4ff, 0x69f0ae, 0xffab40, 0xe040fb];
  const col = new THREE.Color();

  let cIdx = 0;
  for (let s = 0; s < standCount; s++) {
    const a = (s / standCount) * Math.PI * 2 + 0.35;
    const r = trackOut + 7.5;
    const sx = Math.sin(a) * r;
    const sz = Math.cos(a) * r;
    dummy.position.set(sx, 1.4, sz);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    standInst.setMatrixAt(s, dummy.matrix);

    for (let k = 0; k < crowdPerStand; k++) {
      const lx = ((k % 7) - 3) * 1.25;
      const tier = Math.floor(k / 7);
      const ly = 2.95 + tier * 0.55;
      const lz = (tier - 0.5) * 0.9;
      const wx = sx + Math.cos(a) * lx + Math.sin(a) * lz;
      const wz = sz - Math.sin(a) * lx + Math.cos(a) * lz;
      dummy.position.set(wx, ly, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1.3, 1);
      dummy.updateMatrix();
      crowdInst.setMatrixAt(cIdx, dummy.matrix);
      col.setHex(palette[(s * 7 + k) % palette.length]);
      crowdInst.setColorAt(cIdx, col);
      cIdx++;
    }
  }
  standInst.instanceMatrix.needsUpdate = true;
  crowdInst.instanceMatrix.needsUpdate = true;
  if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
  group.add(standInst, crowdInst);
  disposables.push(standGeo, standMat, crowdGeo, crowdMat);

  // 6. Instanced Outer Salt-Flat Rocks (1 draw call)
  const rockCount = 24;
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
  const rockMat = new THREE.MeshLambertMaterial({ color: 0xc8b59b, flatShading: true });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.name = "v82-bf-rocks";
  for (let i = 0; i < rockCount; i++) {
    let a = (i / rockCount) * Math.PI * 2 + 0.26;
    if (inGap(a)) a += 0.45;
    const r = trackOut + 10 + (i % 3) * 3.5;
    const sc = 0.8 + ((i * 7) % 5) * 0.25;
    dummy.position.set(Math.sin(a) * r, sc * 0.45, Math.cos(a) * r);
    dummy.rotation.set(i * 0.4, a, i * 0.2);
    dummy.scale.set(sc * 1.3, sc * 0.75, sc);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  group.add(rockInst);
  disposables.push(rockGeo, rockMat);

  CA.scene.add(group);
  const saltPalms = [];
  CA.scene.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    let p = o, n = "";
    while (p) {
      if (!p.visible) return;
      if (p.name === "v82-bf-scenery") return;
      n += " " + (p.name || "");
      p = p.parent;
    }
    n = n.toLowerCase();
    if (o.name === "v51-palm" || /wreath|flower|petal|rope|rail|buoy|rock|grass|pack-static/.test(n)) return;
    if (!/palm|frond|leaf|tree/.test(n)) return;
    o.updateWorldMatrix(true, false);
    const e = o.matrixWorld.elements;
    const rad = Math.hypot(e[12], e[14]);
    if (rad > trackIn - 4 && rad < trackOut + 12) {
      saltPalms.push(o);
      o.userData.v82saltPalm = 1;
    }
  });

  // Cull heavy interior rooms while racing BlueFlame (saves ~147k tris on iPad Safari)
  const culledNames = ["lib-hall", "mon-interior"];
  const savedVis = new Map();

  const handle = {
    group,
    setRaceActive(active) {
      group.visible = !!active;
      salt.visible = !!active;
      for (const sp of saltPalms) sp.visible = !active;
      for (const name of culledNames) {
        const obj = CA.scene.getObjectByName(name);
        if (!obj) continue;
        if (active) {
          if (!savedVis.has(name)) savedVis.set(name, obj.visible);
          obj.visible = false;
        } else if (savedVis.has(name)) {
          obj.visible = savedVis.get(name);
          savedVis.delete(name);
        }
      }
    },
    dispose() {
      handle.setRaceActive(false);
      disposables.forEach((d) => {
        if (!d) return;
        if (d.__v82ReleaseKey) {
          releaseTrackTexKey(d.__v82ReleaseKey);
        } else if (d.userData && d.userData.__v82CacheKey) {
          releaseTrackTex(d);
        } else if (d.dispose) {
          d.dispose();
        }
      });
      if (group.parent) group.parent.remove(group);
    },
  };
  group.userData.v82Handle = handle;
  return handle;
}

function makeRallyAsphaltTex(THREE, CA) {
  return acquireCanvasTex(THREE, "asphalt:rally", 512, 512, (g) => {
  // Rich dark charcoal asphalt base
  g.fillStyle = "#1d222b";
  g.fillRect(0, 0, 512, 512);
  // Subtle worn racing line grooves
  const gradL = g.createLinearGradient(0, 0, 512, 0);
  gradL.addColorStop(0.0, "#1c2029");
  gradL.addColorStop(0.18, "#29303c");
  gradL.addColorStop(0.32, "#1f242e");
  gradL.addColorStop(0.5, "#2b3240");
  gradL.addColorStop(0.68, "#1f242e");
  gradL.addColorStop(0.82, "#29303c");
  gradL.addColorStop(1.0, "#1c2029");
  g.fillStyle = gradL;
  g.fillRect(0, 0, 512, 512);
  // Crisp micro asphalt aggregate grain
  for (let i = 0; i < 4200; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 512;
    const y = (Math.sin(i * 78.233) * 43758.5453 % 1 + 1) % 1 * 512;
    const bright = (i % 3 === 0);
    g.fillStyle = bright ? "rgba(255,255,255,0.055)" : "rgba(0,0,0,0.14)";
    g.fillRect(x, y, 2, 2);
  }
  // Crisp white shoulder lines
  g.fillStyle = "#f3f6fa";
  g.fillRect(20, 0, 14, 512);
  g.fillRect(478, 0, 14, 512);
  // Subtle blue inner accent strip inside white edge
  g.fillStyle = "#00b8d4";
  g.fillRect(36, 0, 4, 512);
  g.fillRect(472, 0, 4, 512);
  // Bold golden-yellow dashed centerline
  g.fillStyle = "#ffd54f";
  for (let y = 0; y < 512; y += 128) {
    g.fillRect(249, y + 14, 14, 72);
  }
  }, { srgb: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4, CA });
}

function makeBoostPadTex(THREE, CA) {
  return acquireAtlasSlot(THREE, "boost-pad", 256, 512, (g) => {
  g.fillStyle = "#062538";
  g.fillRect(0, 0, 256, 512);
  g.strokeStyle = "#00e5ff";
  g.lineWidth = 10;
  g.strokeRect(8, 8, 240, 496);
  // Three glowing forward chevrons
  for (let i = 0; i < 3; i++) {
    const cy = 120 + i * 145;
    g.beginPath();
    g.moveTo(36, cy + 46);
    g.lineTo(128, cy - 34);
    g.lineTo(220, cy + 46);
    g.strokeStyle = i === 1 ? "#ffffff" : "#00e5ff";
    g.lineWidth = 28;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.stroke();
  }
  }, { srgb: false, anisotropy: 4, CA });
}

function makeStageSignTex(THREE, title, accent = "#ffc83d", CA) {
  const key = "stage-sign:" + String(title || "CHECKPOINT").toUpperCase().slice(0, 18) + ":" + accent;
  return acquireAtlasSlot(THREE, key, 512, 128, (g) => {
  g.fillStyle = "#0d1b36";
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = accent;
  g.fillRect(0, 0, 512, 12);
  g.fillRect(0, 116, 512, 12);
  g.fillStyle = "#ffffff";
  g.font = "900 44px Trebuchet MS, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(title || "CHECKPOINT").toUpperCase().slice(0, 18), 256, 66);
  }, { srgb: false, anisotropy: 4, CA });
}

function makeCheckerLineTex(THREE, CA) {
  return acquireAtlasSlot(THREE, "checker-line", 512, 128, (g) => {
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const rh = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      g.fillStyle = (r + k) % 2 === 0 ? "#f8fafc" : "#111827";
      g.fillRect(k * cw, r * rh, cw, rh);
    }
  }
  }, { srgb: false, anisotropy: 4, CA });
}

function makeGantryTex(THREE, title, CA) {
  return acquireAtlasSlot(THREE, "gantry:" + String(title || ""), 512, 96, (g) => {
  g.save();
  g.scale(0.5, 0.5);
  const grad = g.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, "#0b1a36");
  grad.addColorStop(0.5, "#17376e");
  grad.addColorStop(1, "#0b1a36");
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 192);
  // Checkered left & right end-caps
  const sq = 24;
  for (let r = 0; r < 8; r++) {
    for (let k = 0; k < 4; k++) {
      g.fillStyle = (r + k) % 2 === 0 ? "#f8fafc" : "#111827";
      g.fillRect(k * sq, r * sq, sq, sq);
      g.fillRect(1024 - (k + 1) * sq, r * sq, sq, sq);
    }
  }
  // Gold & cyan LED trim bars
  g.fillStyle = "#ffc83d";
  g.fillRect(96, 0, 832, 14);
  g.fillRect(96, 178, 832, 14);
  g.fillStyle = "#00e5ff";
  g.fillRect(96, 14, 832, 6);
  g.fillRect(96, 172, 832, 6);
  // Title text
  g.fillStyle = "#ffffff";
  g.font = "900 72px Trebuchet MS, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(title, 512, 98, 816);
  g.restore();
  }, { srgb: false, anisotropy: 4, CA });
}

/**
 * Dramatic modern arcade-racer overhaul for Cruis'n Liberty / Turtle Cove Rally.
 * Everything lives inside v82-rally-scenery (child of v51-race) so stopRace()
 * disposes every geometry, material, and texture cleanly on exit.
 */
export function upgradeRallyScenery(THREE, rallyGroup, rallyPad, CA = null) {
  if (!rallyGroup || !rallyPad || !rallyPad.course || !rallyPad.course.length) return null;
  if (rallyGroup.getObjectByName("v82-rally-scenery")) return null;
  if (rallyGroup.userData && rallyGroup.userData.__v82RallyDisposed) {
    delete rallyGroup.userData.__v82RallyDisposed;
  }

  const extra = new THREE.Group();
  extra.name = "v82-rally-scenery";
  const course = rallyPad.course;
  const N = course.length;
  const halfW = 3.25;
  const curbW = 0.65;
  const yLift = 0.16; // flush with car tires, zero sand bleed-through (legacy terrain hidden)

  // Helper: unit tangent & right vector at index i
  const basisAt = (i) => {
    const pt = course[(i + N) % N];
    const hl = Math.hypot(pt.hx, pt.hz) || 1;
    const fx = pt.hx / hl;
    const fz = pt.hz / hl;
    return { pt, fx, fz, rx: fz, rz: -fx, yaw: Math.atan2(fx, fz) };
  };

  // 0) Dedicated clean coastal circuit island base (far below road minY — ZERO sand bleed-through!)
  let cx = 0, cz = 0, minY = 1e9;
  for (let i = 0; i < N; i++) { cx += course[i].x; cz += course[i].z; if (course[i].y < minY) minY = course[i].y; }
  cx /= N; cz /= N;
  let maxR = 0;
  for (let i = 0; i < N; i++) { const d = Math.hypot(course[i].x - cx, course[i].z - cz); if (d > maxR) maxR = d; }
  const groundY = Math.min(0.42, minY - 0.34);
  const sandDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(maxR + 14.5, maxR + 16.5, 0.7, 48),
    new THREE.MeshLambertMaterial({ color: 0xf1dfb5 })
  );
  sandDisc.position.set(cx, groundY - 0.42, cz);
  sandDisc.receiveShadow = true;
  extra.add(sandDisc);
  const turfDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(maxR + 11.2, maxR + 12.2, 0.35, 48),
    new THREE.MeshLambertMaterial({ color: 0x359656 })
  );
  turfDisc.position.set(cx, groundY - 0.14, cz);
  turfDisc.receiveShadow = true;
  extra.add(turfDisc);
  // Subtle infield turquoise lagoon accent for modern coastal racing vibe
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(Math.max(4, maxR * 0.42), 32),
    new THREE.MeshLambertMaterial({ color: 0x0ea5e9 })
  );
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(cx, groundY + 0.06, cz);
  extra.add(pond);

  // 1) Textured Modern Dark Asphalt Ribbon (closed loop, smooth UVs)
  const pos = [];
  const uv = [];
  const idx = [];
  let accLen = 0;
  for (let i = 0; i <= N; i++) {
    const b = basisAt(i);
    if (i > 0) {
      const prev = course[(i - 1) % N];
      accLen += Math.hypot(b.pt.x - prev.x, b.pt.z - prev.z);
    }
    const lx = b.pt.x - b.rx * halfW;
    const lz = b.pt.z - b.rz * halfW;
    const rx = b.pt.x + b.rx * halfW;
    const rz = b.pt.z + b.rz * halfW;
    const py = b.pt.y + yLift;
    pos.push(lx, py, lz, rx, py, rz);
    const vCoord = accLen * 0.085;
    uv.push(0, vCoord, 1, vCoord);
    if (i < N) {
      const k = i * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  roadGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();
  const roadMesh = new THREE.Mesh(
    roadGeo,
    new THREE.MeshStandardMaterial({
      map: makeRallyAsphaltTex(THREE, CA),
      roughness: 0.68,
      metalness: 0.14,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  roadMesh.receiveShadow = true;
  roadMesh.renderOrder = 2;
  extra.add(roadMesh);

  // 2) Dual-color Red & White Racing Rumble Curbs along BOTH sides (1 draw call!)
  const cPos = [];
  const cCol = [];
  const cIdx = [];
  const pushQuad = (a, b, c, d, colHex) => {
    const base = cPos.length / 3;
    cPos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    const col = new THREE.Color(colHex);
    for (let k = 0; k < 4; k++) cCol.push(col.r, col.g, col.b);
    cIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let i = 0; i < N; i++) {
    const b0 = basisAt(i);
    const b1 = basisAt(i + 1);
    const isRed = Math.floor(i / 2) % 2 === 0;
    const colHex = isRed ? 0xe11d48 : 0xf8fafc;
    const py0 = b0.pt.y + yLift + 0.03;
    const py1 = b1.pt.y + yLift + 0.03;
    // Left curb
    pushQuad(
      [b0.pt.x - b0.rx * (halfW + curbW), py0 + 0.04, b0.pt.z - b0.rz * (halfW + curbW)],
      [b0.pt.x - b0.rx * halfW, py0, b0.pt.z - b0.rz * halfW],
      [b1.pt.x - b1.rx * halfW, py1, b1.pt.z - b1.rz * halfW],
      [b1.pt.x - b1.rx * (halfW + curbW), py1 + 0.04, b1.pt.z - b1.rz * (halfW + curbW)],
      colHex
    );
    // Right curb
    pushQuad(
      [b0.pt.x + b0.rx * halfW, py0, b0.pt.z + b0.rz * halfW],
      [b0.pt.x + b0.rx * (halfW + curbW), py0 + 0.04, b0.pt.z + b0.rz * (halfW + curbW)],
      [b1.pt.x + b1.rx * (halfW + curbW), py1 + 0.04, b1.pt.z + b1.rz * (halfW + curbW)],
      [b1.pt.x + b1.rx * halfW, py1, b1.pt.z + b1.rz * halfW],
      colHex
    );
  }
  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute("position", new THREE.Float32BufferAttribute(cPos, 3));
  curbGeo.setAttribute("color", new THREE.Float32BufferAttribute(cCol, 3));
  curbGeo.setIndex(cIdx);
  curbGeo.computeVertexNormals();
  extra.add(new THREE.Mesh(curbGeo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })));

  // 3) Checkered Start/Finish Strip flush on asphalt at course[0]
  const s0 = basisAt(0);
  const startLine = makeAtlasMesh(
    THREE,
    new THREE.PlaneGeometry(halfW * 2, 1.8),
    (tex) => new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }),
    makeCheckerLineTex(THREE, CA)
  );
  startLine.rotation.x = -Math.PI / 2;
  startLine.rotation.z = -s0.yaw;
  startLine.position.set(s0.pt.x, s0.pt.y + yLift + 0.035, s0.pt.z);
  extra.add(startLine);

  // 4) Grand Architectural Overhead Start/Finish Gantry (well above sightline!)
  const gantry = new THREE.Group();
  gantry.position.set(s0.pt.x, s0.pt.y + yLift, s0.pt.z);
  gantry.rotation.y = s0.yaw;
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.55 });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
  [-4.45, 4.45].forEach((tx) => {
    const tower = new THREE.Mesh(makeTrackBox(THREE, 0.58, 5.4, 0.58, 0.06), towerMat);
    tower.position.set(tx, 2.7, 0);
    gantry.add(tower);
    const led = new THREE.Mesh(makeTrackBox(THREE, 0.14, 4.8, 0.64, 0.02), trimMat);
    led.position.set(tx > 0 ? tx - 0.25 : tx + 0.25, 2.5, 0);
    gantry.add(led);
  });
  const header = makeAtlasMesh(
    THREE,
    new THREE.BoxGeometry(9.6, 1.65, 0.42),
    (tex) => new THREE.MeshBasicMaterial({ map: tex }),
    makeGantryTex(THREE, "TURTLE COVE RALLY", CA)
  );
  header.position.set(0, 5.75, 0);
  gantry.add(header);
  extra.add(gantry);

  // 5) Glowing Cyan Turbo Boost Pads flush on straights (3 pads)
  const boostSlot = makeBoostPadTex(THREE, CA);
  const boostMat = new THREE.MeshBasicMaterial({ map: boostSlot.tex, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  boostMat.userData = boostMat.userData || {};
  boostMat.userData.__v82TexKey = boostSlot.key;
  const boostPadGeo = applyAtlasUv(new THREE.PlaneGeometry(2.1, 4.2), boostSlot.rect);
  [0.20, 0.52, 0.82].forEach((uPad) => {
    const bi = Math.floor(uPad * N) % N;
    const bp = basisAt(bi);
    const pad = new THREE.Mesh(boostPadGeo, boostMat);
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = -bp.yaw;
    pad.position.set(bp.pt.x, bp.pt.y + yLift + 0.04, bp.pt.z);
    extra.add(pad);
  });

  // 6) Illuminated Checkpoint Stage Gates at each of the 4 rallyPad.checks
  const checks = Array.isArray(rallyPad.checks) ? rallyPad.checks : [];
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.3, metalness: 0.5 });
  const glowBarMat = new THREE.MeshBasicMaterial({ color: 0xffc83d });
  checks.forEach((chk, ci) => {
    const idxC = Math.floor(((chk.u || 0) % 1) * N) % N;
    const bc = basisAt(idxC);
    const gate = new THREE.Group();
    gate.position.set(bc.pt.x, bc.pt.y + yLift, bc.pt.z);
    gate.rotation.y = bc.yaw;
    [-4.15, 4.15].forEach((gx) => {
      const p = new THREE.Mesh(makeTrackBox(THREE, 0.38, 4.4, 0.38, 0.045), pylonMat);
      p.position.set(gx, 2.2, 0);
      gate.add(p);
      const glow = new THREE.Mesh(makeTrackBox(THREE, 0.12, 3.8, 0.44, 0.018), glowBarMat);
      glow.position.set(gx > 0 ? gx - 0.18 : gx + 0.18, 2.1, 0);
      gate.add(glow);
    });
    const banner = makeAtlasMesh(
      THREE,
      new THREE.BoxGeometry(8.8, 1.15, 0.28),
      (tex) => new THREE.MeshBasicMaterial({ map: tex }),
      makeStageSignTex(THREE, chk.name || ("STAGE " + (ci + 1)), ci % 2 ? "#00e5ff" : "#ffc83d", CA)
    );
    banner.position.set(0, 4.45, 0);
    gate.add(banner);
    extra.add(gate);
  });

  // 7) Instanced Outer Reflective Guardrail Posts (1 draw call!)
  const postStep = 3;
  const postCount = Math.ceil(N / postStep);
  const postGeo = makeTrackBox(THREE, 0.18, 0.85, 0.18, 0.025);
  const postMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
  const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
  const dummy = new THREE.Object3D();
  let pIdx = 0;
  for (let i = 0; i < N && pIdx < postCount; i += postStep) {
    const b = basisAt(i);
    dummy.position.set(b.pt.x + b.rx * (halfW + curbW + 0.55), b.pt.y + yLift + 0.42, b.pt.z + b.rz * (halfW + curbW + 0.55));
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(pIdx++, dummy.matrix);
  }
  posts.count = pIdx;
  posts.instanceMatrix.needsUpdate = true;
  extra.add(posts);

  // 8) Instanced Chevron Turn Signs around outer edge (12 crisp signs, 1 draw call!)
  const chevN = 12;
  const chevInst = makeAtlasInstancedMesh(
    THREE,
    new THREE.BoxGeometry(1.45, 0.96, 0.12),
    (tex) => new THREE.MeshBasicMaterial({ map: tex }),
    makeChevronTex(THREE),
    chevN
  );
  for (let i = 0; i < chevN; i++) {
    const bi = Math.floor((i / chevN) * N) % N;
    const b = basisAt(bi);
    dummy.position.set(b.pt.x + b.rx * (halfW + curbW + 1.05), b.pt.y + yLift + 1.05, b.pt.z + b.rz * (halfW + curbW + 1.05));
    dummy.rotation.set(0, Math.atan2(-b.fx, -b.fz) + 0.35, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    chevInst.setMatrixAt(i, dummy.matrix);
  }
  chevInst.instanceMatrix.needsUpdate = true;
  extra.add(chevInst);

  // 9) Modern Coastal Grandstand + Colorful Spectator Dots near Start/Finish (outside road!)
  const gSpot = basisAt(Math.floor(N * 0.08));
  const stand = new THREE.Group();
  stand.position.set(gSpot.pt.x + gSpot.rx * 10.6, groundY + 0.05, gSpot.pt.z + gSpot.rz * 10.6);
  stand.rotation.y = Math.atan2(gSpot.rx, gSpot.rz);
  const tierMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.2 });
  const awningMat = new THREE.MeshBasicMaterial({ color: 0xe53935 });
  for (let t = 0; t < 3; t++) {
    const tier = new THREE.Mesh(makeTrackBox(THREE, 12.5, 0.7, 1.3, 0.06), tierMat);
    tier.position.set(0, 0.5 + t * 0.65, -t * 1.15);
    stand.add(tier);
  }
  const roof = new THREE.Mesh(makeTrackBox(THREE, 13.2, 0.22, 4.2, 0.035), roofMat);
  roof.position.set(0, 4.1, -1.4);
  stand.add(roof);
  const trim = new THREE.Mesh(makeTrackBox(THREE, 13.25, 0.26, 0.18, 0.025), awningMat);
  trim.position.set(0, 4.05, 0.7);
  stand.add(trim);
  // Stylized instanced spectators (1 draw call)
  const specCount = 36;
  const specs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.24, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    specCount
  );
  const specColors = [0xff5252, 0xffd740, 0x40c4ff, 0x69f0ae, 0xffffff, 0xffab40];
  for (let si = 0; si < specCount; si++) {
    const row = Math.floor(si / 12);
    const col = si % 12;
    dummy.position.set(-5.2 + col * 0.95, 1.08 + row * 0.65, -row * 1.15);
    dummy.scale.set(0.85, 1.25, 0.85);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    specs.setMatrixAt(si, dummy.matrix);
    specs.setColorAt(si, new THREE.Color(specColors[si % specColors.length]));
  }
  specs.instanceMatrix.needsUpdate = true;
  if (specs.instanceColor) specs.instanceColor.needsUpdate = true;
  stand.add(specs);
  extra.add(stand);

  // 10) Clean Stylized Coastal Cypress / Palm Silhouettes well outside track (zero camera blocking!)
  const treeN = 14;
  const trunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.18, 0.28, 3.8, 6),
    new THREE.MeshLambertMaterial({ color: 0x7c5335 }),
    treeN
  );
  const crownInst = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1.45, 3.2, 7),
    new THREE.MeshLambertMaterial({ color: 0x1b8a5a }),
    treeN
  );
  for (let ti = 0; ti < treeN; ti++) {
    const bi = Math.floor(((ti + 0.5) / treeN) * N) % N;
    const b = basisAt(bi);
    const side = 1;
    const dist = 10.2 + (ti % 3) * 1.4;
    const tx = b.pt.x + b.rx * side * dist;
    const tz = b.pt.z + b.rz * side * dist;
    const sc = 0.85 + (ti % 3) * 0.2;
    dummy.position.set(tx, groundY + 1.9 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.set(0, ti * 0.7, 0);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(ti, dummy.matrix);
    dummy.position.set(tx, groundY + 4.3 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crownInst.setMatrixAt(ti, dummy.matrix);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  extra.add(trunkInst);
  extra.add(crownInst);

  rallyGroup.add(extra);
  return extra;
}


export const RALLY_COURSES = [
  {
    id: "coast",
    name: "Pacific Coast Highway",
    tag: "GOLDEN COAST",
    diff: 1,
    lapSec: "65–80s",
    baseRate: 0.0135,
    startTime: 52,
    checkBonus: 14,
    skyTop: "#1a6fc4",
    skyMid: "#62b5f6",
    skyHor: "#ffd4a3",
    fogCol: 0xffe0be,
    fogNear: 120,
    fogFar: 440,
    sunCol: 0xfff3d1,
    hemiTop: 0xfff2dc,
    hemiBot: 0x3b7a57,
    groundCol: 0x2f8f54,
    waterCol: 0x0b7fab,
    curbA: 0xe11d48,
    curbB: 0xf8fafc,
    accent: "#00e5ff",
    boosts: [0.14, 0.36, 0.58, 0.78, 0.92],
    jumps: [
      { u: 0.09, lat: -0.22, w: 3.4, power: 10.5 },
      { u: 0.52, lat: 0.0, w: 4.0, power: 11.5 },
    ],
    bridges: [{ u0: 0.66, u1: 0.84 }],
    fork: { u0: 0.28, u1: 0.44, side: 1, offset: 8.8, labelL: "CLIFF", labelR: "BOOST" },
    obstacles: [
      { u: 0.19, lat: -0.5, kind: "cone" },
      { u: 0.32, lat: 0.35, kind: "cone" },
      { u: 0.61, lat: -0.42, kind: "cone" },
      { u: 0.86, lat: 0.46, kind: "cone" },
    ],
    stages: [
      { u: 0.22, name: "Malibu Point", where: "CA" },
      { u: 0.48, name: "Big Sur Cliffs", where: "CA" },
      { u: 0.72, name: "Coast Bridge", where: "CA" },
      { u: 0.90, name: "Lighthouse Pier", where: "CA" },
    ],
    sample(a) {
      const x = Math.cos(a) * 165 + Math.sin(a * 2) * 34 + Math.cos(a * 3) * 16;
      const z = Math.sin(a) * 130 + Math.cos(a * 3) * 28;
      // Smooth hill + elevated coastal bridge span (u = 0.66..0.84)
      const u = ((a / (Math.PI * 2)) % 1 + 1) % 1;
      const bLift = (u > 0.64 && u < 0.86) ? Math.sin(((u - 0.64) / 0.22) * Math.PI) * 5.2 : 0;
      const y = 1.2 + Math.sin(a * 2) * 1.4 + bLift;
      return { x, y, z };
    },
  },
  {
    id: "canyon",
    name: "Red Rock Canyon",
    tag: "DESERT MESA",
    diff: 2,
    lapSec: "75–90s",
    baseRate: 0.012,
    startTime: 56,
    checkBonus: 15,
    skyTop: "#1e5aa8",
    skyMid: "#ea9567",
    skyHor: "#ffd59e",
    fogCol: 0xf5be8f,
    fogNear: 115,
    fogFar: 420,
    sunCol: 0xffe4b5,
    hemiTop: 0xffd7b0,
    hemiBot: 0x8f4528,
    groundCol: 0xc97343,
    waterCol: 0xb55d34,
    curbA: 0xf97316,
    curbB: 0xfef3c7,
    accent: "#ffd54f",
    boosts: [0.12, 0.29, 0.44, 0.62, 0.78, 0.91],
    jumps: [
      { u: 0.08, lat: 0.0, w: 4.2, power: 12.0 },
      { u: 0.41, lat: -0.18, w: 3.8, power: 11.5 },
      { u: 0.73, lat: 0.15, w: 4.0, power: 11.0 },
    ],
    bridges: [{ u0: 0.52, u1: 0.68 }],
    fork: { u0: 0.20, u1: 0.36, side: -1, offset: 9.0, labelL: "JUMP", labelR: "MAIN" },
    obstacles: [
      { u: 0.16, lat: 0.48, kind: "boulder" },
      { u: 0.34, lat: -0.35, kind: "boulder" },
      { u: 0.58, lat: 0.45, kind: "barrel" },
      { u: 0.84, lat: -0.42, kind: "boulder" },
    ],
    stages: [
      { u: 0.22, name: "Mesa Arch", where: "UT" },
      { u: 0.46, name: "Rattlesnake Run", where: "AZ" },
      { u: 0.70, name: "Canyon Trestle", where: "AZ" },
      { u: 0.89, name: "Sunset Gorge", where: "UT" },
    ],
    sample(a) {
      const x = Math.cos(a) * 185 + Math.sin(a * 3) * 42;
      const z = Math.sin(a) * 140 + Math.sin(a * 2) * 32 - Math.cos(a * 4) * 14;
      const u = ((a / (Math.PI * 2)) % 1 + 1) % 1;
      const bLift = (u > 0.50 && u < 0.70) ? Math.sin(((u - 0.50) / 0.20) * Math.PI) * 6.0 : 0;
      const y = 1.4 + Math.sin(a * 3) * 2.0 + bLift;
      return { x, y, z };
    },
  },
  {
    id: "bridge",
    name: "Golden Gate Run",
    tag: "BAY SKYLINE",
    diff: 2,
    lapSec: "70–85s",
    baseRate: 0.0128,
    startTime: 54,
    checkBonus: 14,
    skyTop: "#14539a",
    skyMid: "#4fa3e0",
    skyHor: "#d8ecf8",
    fogCol: 0xcfe4f5,
    fogNear: 130,
    fogFar: 480,
    sunCol: 0xfff8e7,
    hemiTop: 0xdbeeff,
    hemiBot: 0x3b556e,
    groundCol: 0x2d6d8c,
    waterCol: 0x165b80,
    curbA: 0xe64a19,
    curbB: 0xf8fafc,
    accent: "#ff7043",
    boosts: [0.11, 0.30, 0.50, 0.70, 0.88],
    jumps: [
      { u: 0.14, lat: 0.0, w: 4.0, power: 10.5 },
      { u: 0.61, lat: 0.0, w: 4.0, power: 11.5 },
    ],
    bridges: [{ u0: 0.02, u1: 0.44 }, { u0: 0.52, u1: 0.90 }],
    fork: null,
    obstacles: [
      { u: 0.24, lat: -0.45, kind: "pylon" },
      { u: 0.46, lat: 0.42, kind: "pylon" },
      { u: 0.75, lat: -0.4, kind: "pylon" },
    ],
    stages: [
      { u: 0.22, name: "South Tower", where: "CA" },
      { u: 0.48, name: "Marin Headlands", where: "CA" },
      { u: 0.72, name: "North Span", where: "CA" },
      { u: 0.90, name: "Embarcadero", where: "CA" },
    ],
    sample(a) {
      const x = Math.cos(a) * 195 + Math.cos(a * 2) * 22;
      const z = Math.sin(a) * 122 + Math.sin(a * 3) * 24;
      const y = 3.2 + Math.sin(a * 2) * 2.8 + Math.max(0, Math.sin(a)) * 2.2;
      return { x, y, z };
    },
  },
  {
    id: "neon",
    name: "Neon Harbor Circuit",
    tag: "TWILIGHT",
    diff: 3,
    lapSec: "80–95s",
    baseRate: 0.0112,
    startTime: 60,
    checkBonus: 16,
    skyTop: "#090f28",
    skyMid: "#1b285c",
    skyHor: "#3c2a6d",
    fogCol: 0x1a1e44,
    fogNear: 110,
    fogFar: 410,
    sunCol: 0xa5f3fc,
    hemiTop: 0x818cf8,
    hemiBot: 0x0f172a,
    groundCol: 0x111827,
    waterCol: 0x0a1326,
    curbA: 0x00e5ff,
    curbB: 0xe879f9,
    accent: "#e879f9",
    boosts: [0.11, 0.25, 0.41, 0.56, 0.73, 0.87],
    jumps: [
      { u: 0.08, lat: 0.0, w: 3.8, power: 11.2 },
      { u: 0.53, lat: -0.2, w: 3.8, power: 11.5 },
    ],
    bridges: [{ u0: 0.62, u1: 0.80 }],
    fork: { u0: 0.30, u1: 0.46, side: 1, offset: 9.2, labelL: "CHICANE", labelR: "EXPRESS" },
    obstacles: [
      { u: 0.18, lat: 0.45, kind: "barrier" },
      { u: 0.39, lat: -0.42, kind: "barrier" },
      { u: 0.66, lat: 0.4, kind: "barrier" },
      { u: 0.82, lat: -0.4, kind: "barrier" },
    ],
    stages: [
      { u: 0.20, name: "Dockside Chicane", where: "NEON" },
      { u: 0.45, name: "Harbor Cranes", where: "NEON" },
      { u: 0.68, name: "Sky Bridge", where: "NEON" },
      { u: 0.88, name: "Final Straight", where: "NEON" },
    ],
    sample(a) {
      const x = Math.cos(a) * 175 + Math.sin(a * 4) * 26 + Math.cos(a * 2) * 20;
      const z = Math.sin(a) * 145 + Math.cos(a * 3) * 30;
      const u = ((a / (Math.PI * 2)) % 1 + 1) % 1;
      const bLift = (u > 0.60 && u < 0.82) ? Math.sin(((u - 0.60) / 0.22) * Math.PI) * 5.0 : 0;
      const y = 1.2 + Math.sin(a * 2) * 0.9 + bLift;
      return { x, y, z };
    },
  },
];

function makeSkyDomeTex(THREE, top, mid, hor, isNeon) {
  const key = `sky:${top}:${mid}:${hor}:${isNeon ? 1 : 0}`;
  return acquireAtlasSlot(THREE, key, 512, 256, (g) => {
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, top);
  grad.addColorStop(0.36, mid);
  grad.addColorStop(0.50, hor);
  grad.addColorStop(0.56, isNeon ? "#2e1065" : hor);
  grad.addColorStop(1.0, isNeon ? "#090d1f" : hor);
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 256);

  // Horizon atmospheric glow band
  const glow = g.createLinearGradient(0, 108, 0, 152);
  glow.addColorStop(0.0, "rgba(255,255,255,0)");
  glow.addColorStop(0.5, isNeon ? "rgba(232,121,249,0.28)" : "rgba(255,244,214,0.34)");
  glow.addColorStop(1.0, "rgba(255,255,255,0)");
  g.fillStyle = glow;
  g.fillRect(0, 108, 512, 44);

  // Stylized drifting cloud puffs (day/sunset) or twinkling skyline stars (neon)
  if (isNeon) {
    for (let i = 0; i < 64; i++) {
      const sx = (i * 89) % 512;
      const sy = 10 + ((i * 53) % 92);
      g.fillStyle = i % 3 === 0 ? "rgba(0,229,255,0.65)" : "rgba(255,255,255,0.55)";
      g.fillRect(sx, sy, i % 4 === 0 ? 2 : 1.4, i % 4 === 0 ? 2 : 1.4);
    }
  } else {
    g.fillStyle = "rgba(255,252,245,0.52)";
    for (let i = 0; i < 12; i++) {
      const cx = (i * 47 + 20) % 512;
      const cy = 46 + (i % 4) * 14;
      const cw = 34 + (i % 3) * 18;
      g.beginPath();
      g.ellipse(cx, cy, cw, 9, 0, 0, Math.PI * 2);
      g.ellipse(cx - cw * 0.45, cy + 3, cw * 0.6, 6, 0, 0, Math.PI * 2);
      g.ellipse(cx + cw * 0.42, cy + 4, cw * 0.55, 6, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  });
}

function makeContainerTex(THREE) {
  return acquireAtlasSlot(THREE, "container", 256, 128, (g) => {
  g.fillStyle = "#1f2937";
  g.fillRect(0, 0, 256, 128);
  // Corrugated vertical steel panels
  for (let x = 8; x < 248; x += 12) {
    g.fillStyle = "rgba(255,255,255,0.16)";
    g.fillRect(x, 12, 4, 104);
    g.fillStyle = "rgba(0,0,0,0.34)";
    g.fillRect(x + 4, 12, 4, 104);
  }
  // Steel frame rails + corner castings
  g.strokeStyle = "#e2e8f0";
  g.lineWidth = 8;
  g.strokeRect(4, 4, 248, 120);
  // High-contrast hazard stripe along lower rail
  g.fillStyle = "rgba(0,229,255,0.85)";
  g.fillRect(10, 106, 236, 7);
  // Subtle stencil mark
  g.fillStyle = "rgba(255,255,255,0.72)";
  g.font = "900 18px Trebuchet MS, Arial, sans-serif";
  g.fillText("LIBERTY CARGO", 22, 34);
  });
}

function makeBarrierTex(THREE, accentHex) {
  return acquireAtlasSlot(THREE, "barrier:" + accentHex, 256, 96, (g) => {
  g.fillStyle = "#0f172a";
  g.fillRect(0, 0, 256, 96);
  // Diagonal chevron hazard stripes
  g.fillStyle = accentHex;
  for (let x = -48; x < 280; x += 44) {
    g.beginPath();
    g.moveTo(x, 96);
    g.lineTo(x + 22, 96);
    g.lineTo(x + 44, 0);
    g.lineTo(x + 22, 0);
    g.closePath();
    g.fill();
  }
  // Sleek glowing top & bottom bevel rim bars
  g.fillStyle = "#00e5ff";
  g.fillRect(0, 0, 256, 10);
  g.fillRect(0, 86, 256, 10);
  g.fillStyle = "rgba(255,255,255,0.82)";
  g.fillRect(0, 2, 256, 3);
  });
}

function makeMesaTex(THREE) {
  return acquireCanvasTex(THREE, "mesa", 128, 256, (g) => {
  const bands = ["#8c2f1b", "#b44726", "#cf6533", "#9d3a20", "#de8a4e", "#b54f2b", "#7a2a18"];
  for (let y = 0; y < 256; y += 16) {
    g.fillStyle = bands[(y / 16) % bands.length];
    g.fillRect(0, y, 128, 16);
    g.fillStyle = "rgba(0,0,0,0.12)";
    g.fillRect(0, y + 13, 128, 3);
  }
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
}

function makeWaterTex(THREE, baseHex, isNeon) {
  return acquireCanvasTex(THREE, `water:${baseHex}:${isNeon ? 1 : 0}`, 256, 256, (g) => {
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 256, 256);
  if (isNeon) {
    // Subtle cyberpunk sheen grid
    g.strokeStyle = "rgba(0,229,255,0.16)";
    g.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
    }
    g.fillStyle = "rgba(232,121,249,0.08)";
    g.fillRect(0, 80, 256, 18);
    g.fillRect(0, 190, 256, 12);
  } else {
    // Sunlit ocean wave ripples & foam glint
    g.fillStyle = "rgba(255,255,255,0.12)";
    for (let i = 0; i < 42; i++) {
      const rx = (i * 59) % 256;
      const ry = (i * 37) % 256;
      g.fillRect(rx, ry, 28 + (i % 3) * 14, 3);
    }
    g.fillStyle = "rgba(0,0,0,0.08)";
    for (let i = 0; i < 28; i++) {
      g.fillRect((i * 73) % 256, (i * 41 + 10) % 256, 36, 4);
    }
  }
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, repeat: [16, 16] });
}

function makeLaneArrowTex(THREE, accent) {
  return acquireAtlasSlot(THREE, "lane-arrow:" + accent, 128, 128, (g) => {
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = accent;
  g.beginPath();
  g.moveTo(64, 14);
  g.lineTo(108, 66);
  g.lineTo(82, 66);
  g.lineTo(82, 114);
  g.lineTo(46, 114);
  g.lineTo(46, 66);
  g.lineTo(20, 66);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.75)";
  g.lineWidth = 4;
  g.stroke();
  }, { srgb: false });
}

function makeWindowBuildingTex(THREE, baseHex, winHex, glowHex) {
  return acquireCanvasTex(THREE, `win-bldg:${baseHex}:${winHex}:${glowHex}`, 128, 256, (g) => {
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 128, 256);
  for (let y = 10; y < 246; y += 16) {
    for (let x = 10; x < 118; x += 20) {
      const lit = ((x * 7 + y * 13) % 11) > 3;
      g.fillStyle = lit ? ((x + y) % 3 === 0 ? glowHex : winHex) : "rgba(0,0,0,0.28)";
      g.fillRect(x, y, 12, 9);
    }
  }
  }, { srgb: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
}

function makeForkSignTex(THREE, leftLbl, rightLbl, accent) {
  return acquireAtlasSlot(THREE, `fork-sign:${leftLbl}:${rightLbl}:${accent}`, 512, 128, (g) => {
  g.fillStyle = "#0b1730";
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = accent;
  g.fillRect(0, 0, 512, 10);
  g.fillRect(0, 118, 512, 10);
  g.fillStyle = "#ffffff";
  g.font = "900 34px Trebuchet MS, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("◀ " + leftLbl + "   |   " + rightLbl + " ▶", 256, 66);
  }, { srgb: false });
}

function makeRampTex(THREE, accent) {
  return acquireAtlasSlot(THREE, "ramp:" + accent, 256, 256, (g) => {
  g.fillStyle = "#1f2937";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3; i++) {
    const cy = 62 + i * 72;
    g.beginPath();
    g.moveTo(28, cy + 32);
    g.lineTo(128, cy - 22);
    g.lineTo(228, cy + 32);
    g.strokeStyle = i === 0 ? "#ffffff" : accent;
    g.lineWidth = 22;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.stroke();
  }
  }, { srgb: false });
}

export function disposeRallyObject(root) {
  if (!root) return;
  const ud = root.userData || (root.userData = {});
  if (ud.__v82RallyDisposed) return;
  ud.__v82RallyDisposed = true;
  const geoms = new Set();
  const mats = new Set();
  const texs = new Set();
  const slotKeys = new Set();
  root.traverse((o) => {
    if (o.geometry) geoms.add(o.geometry);
    if (o.material) {
      const list = Array.isArray(o.material) ? o.material : [o.material];
      list.forEach((m) => {
        if (!m) return;
        mats.add(m);
        if (m.userData && m.userData.__v82TexKey) {
          slotKeys.add(m.userData.__v82TexKey);
        }
        ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "alphaMap"].forEach((k) => {
          if (m[k]) texs.add(m[k]);
        });
      });
    }
  });
  slotKeys.forEach((k) => { releaseTrackTexKey(k); });
  texs.forEach((t) => { releaseTrackTex(t); });
  mats.forEach((m) => { if (m && m.dispose) m.dispose(); });
  geoms.forEach((g) => { if (g && g.dispose) g.dispose(); });
}

export function buildStandaloneRallyWorld(THREE, courseId = "coast", opts = {}) {
  const cfg = RALLY_COURSES.find((c) => c.id === courseId) || RALLY_COURSES[0];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(cfg.fogCol);
  scene.fog = new THREE.Fog(cfg.fogCol, cfg.fogNear, cfg.fogFar);

  scene.add(makeAtlasMesh(
    THREE,
    new THREE.SphereGeometry(540, 24, 16),
    (tex) => new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }),
    makeSkyDomeTex(THREE, cfg.skyTop, cfg.skyMid, cfg.skyHor, cfg.id === "neon")
  ));

  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(30, 20),
    new THREE.MeshBasicMaterial({ color: cfg.id === "neon" ? 0xe0e7ff : 0xfff7d6, fog: false })
  );
  sunDisc.position.set(160, 125, -390);
  sunDisc.lookAt(0, 0, 0);
  scene.add(sunDisc);

  scene.add(new THREE.HemisphereLight(cfg.hemiTop, cfg.hemiBot, cfg.id === "neon" ? 1.15 : 1.0));
  const sun = new THREE.DirectionalLight(cfg.sunCol, cfg.id === "neon" ? 0.95 : 1.4);
  sun.position.set(120, 180, -140);
  scene.add(sun);
  // Warm/cool rim light opposite the sun for crisp silhouette separation on cars & landmarks
  const rimLight = new THREE.DirectionalLight(cfg.id === "neon" ? 0x00e5ff : cfg.id === "canyon" ? 0xfbbf24 : 0xbae6fd, cfg.id === "neon" ? 0.85 : 0.48);
  rimLight.position.set(-140, 90, 160);
  scene.add(rimLight);

  const waterBase = "#" + cfg.waterCol.toString(16).padStart(6, "0");
  const waterTex = (cfg.id === "canyon") ? null : makeWaterTex(THREE, waterBase, cfg.id === "neon");
  const groundMat = waterTex
    ? new THREE.MeshStandardMaterial({ map: waterTex, roughness: cfg.id === "neon" ? 0.22 : 0.35, metalness: cfg.id === "neon" ? 0.55 : 0.22 })
    : new THREE.MeshLambertMaterial({ color: cfg.waterCol });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400),
    groundMat
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.9;
  scene.add(ground);

  const infield = new THREE.Mesh(
    new THREE.CylinderGeometry(290, 305, 0.7, 42),
    new THREE.MeshLambertMaterial({ color: cfg.groundCol })
  );
  infield.position.y = -0.5;
  scene.add(infield);

  const N = 192;
  const course = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const aNext = ((i + 0.5) / N) * Math.PI * 2;
    const p = cfg.sample(a);
    const pn = cfg.sample(aNext);
    course.push({ x: p.x, y: p.y, z: p.z, hx: pn.x - p.x, hz: pn.z - p.z });
  }
  const basisAt = (i) => {
    const pt = course[(i + N) % N];
    const hl = Math.hypot(pt.hx, pt.hz) || 1;
    const fx = pt.hx / hl;
    const fz = pt.hz / hl;
    return { pt, fx, fz, rx: fz, rz: -fx, yaw: Math.atan2(fx, fz) };
  };

  const trackGroup = new THREE.Group();
  trackGroup.name = "v82-standalone-track";
  scene.add(trackGroup);

  const halfW = 4.65;
  const curbW = 0.85;
  const asphaltTex = makeRallyAsphaltTex(THREE, opts.CA);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: cfg.id === "neon" ? (opts.weather ? 0.16 : 0.32) : 0.66,
    metalness: cfg.id === "neon" ? (opts.weather ? 0.52 : 0.35) : 0.14,
    side: THREE.DoubleSide,
  });

  // Main Asphalt Ribbon
  const pos = [], uv = [], idx = [];
  let accLen = 0;
  for (let i = 0; i <= N; i++) {
    const b = basisAt(i);
    if (i > 0) {
      const prev = course[(i - 1) % N];
      accLen += Math.hypot(b.pt.x - prev.x, b.pt.z - prev.z);
    }
    pos.push(b.pt.x - b.rx * halfW, b.pt.y, b.pt.z - b.rz * halfW);
    pos.push(b.pt.x + b.rx * halfW, b.pt.y, b.pt.z + b.rz * halfW);
    const vC = accLen * 0.08;
    uv.push(0, vC, 1, vC);
    if (i < N) {
      const k = i * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  roadGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();
  trackGroup.add(new THREE.Mesh(roadGeo, roadMat));

  // Branching Fork Alternate Lane Ribbon + Overhead Split Sign
  if (cfg.fork) {
    const f = cfg.fork;
    const i0 = Math.floor(f.u0 * N);
    const i1 = Math.floor(f.u1 * N);
    const fp = [], fuv = [], fi = [];
    let fLen = 0;
    const fHalf = 3.2;
    for (let i = i0; i <= i1; i++) {
      const t = (i - i0) / Math.max(1, i1 - i0);
      const ease = Math.sin(t * Math.PI);
      const b = basisAt(i);
      const cx = b.pt.x + b.rx * f.side * f.offset * ease;
      const cz = b.pt.z + b.rz * f.side * f.offset * ease;
      const cy = b.pt.y + 0.08;
      if (i > i0) fLen += 3.0;
      fp.push(cx - b.rx * fHalf, cy, cz - b.rz * fHalf, cx + b.rx * fHalf, cy, cz + b.rz * fHalf);
      fuv.push(0, fLen * 0.08, 1, fLen * 0.08);
      if (i < i1) {
        const k = (i - i0) * 2;
        fi.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const forkGeo = new THREE.BufferGeometry();
    forkGeo.setAttribute("position", new THREE.Float32BufferAttribute(fp, 3));
    forkGeo.setAttribute("uv", new THREE.Float32BufferAttribute(fuv, 2));
    forkGeo.setIndex(fi);
    forkGeo.computeVertexNormals();
    trackGroup.add(new THREE.Mesh(forkGeo, roadMat));

    const sb = basisAt(Math.max(0, i0 - 2));
    const fg = new THREE.Group();
    fg.position.set(sb.pt.x, sb.pt.y, sb.pt.z);
    fg.rotation.y = sb.yaw;
    const postMat = new THREE.MeshBasicMaterial({ color: cfg.accent });
    [-6.0, 6.0].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.2, 0.4), postMat);
      p.position.set(px, 2.6, 0);
      fg.add(p);
    });
    const sign = makeAtlasMesh(
      THREE,
      new THREE.BoxGeometry(12.6, 1.45, 0.35),
      (tex) => new THREE.MeshBasicMaterial({ map: tex }),
      makeForkSignTex(THREE, f.labelL, f.labelR, cfg.accent)
    );
    sign.position.set(0, 5.4, 0);
    fg.add(sign);
    trackGroup.add(fg);
  }

  // Dual-color Racing Rumble Curbs (1 draw call!)
  const cPos = [], cCol = [], cIdx = [];
  const pushQuad = (a, b, c, d, colHex) => {
    const base = cPos.length / 3;
    cPos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    const col = new THREE.Color(colHex);
    for (let k = 0; k < 4; k++) cCol.push(col.r, col.g, col.b);
    cIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let i = 0; i < N; i++) {
    const b0 = basisAt(i), b1 = basisAt(i + 1);
    const colHex = Math.floor(i / 2) % 2 === 0 ? cfg.curbA : cfg.curbB;
    pushQuad(
      [b0.pt.x - b0.rx * (halfW + curbW), b0.pt.y + 0.06, b0.pt.z - b0.rz * (halfW + curbW)],
      [b0.pt.x - b0.rx * halfW, b0.pt.y + 0.01, b0.pt.z - b0.rz * halfW],
      [b1.pt.x - b1.rx * halfW, b1.pt.y + 0.01, b1.pt.z - b1.rz * halfW],
      [b1.pt.x - b1.rx * (halfW + curbW), b1.pt.y + 0.06, b1.pt.z - b1.rz * (halfW + curbW)],
      colHex
    );
    pushQuad(
      [b0.pt.x + b0.rx * halfW, b0.pt.y + 0.01, b0.pt.z + b0.rz * halfW],
      [b0.pt.x + b0.rx * (halfW + curbW), b0.pt.y + 0.06, b0.pt.z + b0.rz * (halfW + curbW)],
      [b1.pt.x + b1.rx * (halfW + curbW), b1.pt.y + 0.06, b1.pt.z + b1.rz * (halfW + curbW)],
      [b1.pt.x + b1.rx * halfW, b1.pt.y + 0.01, b1.pt.z + b1.rz * halfW],
      colHex
    );
  }
  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute("position", new THREE.Float32BufferAttribute(cPos, 3));
  curbGeo.setAttribute("color", new THREE.Float32BufferAttribute(cCol, 3));
  curbGeo.setIndex(cIdx);
  trackGroup.add(new THREE.Mesh(curbGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));

  // Bridge Support Pillars cleanly down to ground/water (zero floating decks!)
  const dummy = new THREE.Object3D();
  if (cfg.bridges && cfg.bridges.length) {
    const pillarList = [];
    cfg.bridges.forEach((br) => {
      const i0 = Math.floor(br.u0 * N), i1 = Math.floor(br.u1 * N);
      for (let i = i0; i <= i1; i += 6) {
        const b = basisAt(i);
        if (b.pt.y > 1.8) {
          pillarList.push({ x: b.pt.x - b.rx * (halfW + 0.3), z: b.pt.z - b.rz * (halfW + 0.3), h: b.pt.y + 1.1 });
          pillarList.push({ x: b.pt.x + b.rx * (halfW + 0.3), z: b.pt.z + b.rz * (halfW + 0.3), h: b.pt.y + 1.1 });
        }
      }
    });
    if (pillarList.length) {
      const pInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.95, 1, 0.95),
        new THREE.MeshLambertMaterial({ color: cfg.id === "bridge" ? 0x64748b : cfg.id === "canyon" ? 0x78350f : 0x475569 }),
        pillarList.length
      );
      pillarList.forEach((pl, k) => {
        dummy.position.set(pl.x, pl.h / 2 - 1.0, pl.z);
        dummy.scale.set(1, pl.h, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        pInst.setMatrixAt(k, dummy.matrix);
      });
      pInst.instanceMatrix.needsUpdate = true;
      trackGroup.add(pInst);
    }
  }

  // Painted Road Lane Arrows before jumps & forks (1 instanced draw call)
  const arrowUs = [];
  (cfg.jumps || []).forEach((jm) => arrowUs.push({ u: (jm.u - 0.032 + 1) % 1, lat: jm.lat }));
  if (cfg.fork) arrowUs.push({ u: (cfg.fork.u0 - 0.03 + 1) % 1, lat: cfg.fork.side * 0.25 });
  if (arrowUs.length) {
    const aInst = makeAtlasInstancedMesh(
      THREE,
      new THREE.PlaneGeometry(2.2, 4.0),
      (tex) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false }),
      makeLaneArrowTex(THREE, cfg.accent),
      arrowUs.length
    );
    arrowUs.forEach((au, k) => {
      const ab = basisAt(Math.floor(au.u * N) % N);
      dummy.position.set(ab.pt.x + ab.rx * au.lat * (halfW - 0.9), ab.pt.y + 0.06, ab.pt.z + ab.rz * au.lat * (halfW - 0.9));
      dummy.rotation.set(-Math.PI / 2, 0, -ab.yaw);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      aInst.setMatrixAt(k, dummy.matrix);
    });
    aInst.instanceMatrix.needsUpdate = true;
    trackGroup.add(aInst);
  }

  // Launch Jump Ramps (angled wedge with glowing chevron texture!)
  const rampSlot = makeRampTex(THREE, cfg.accent);
  const rampMat = new THREE.MeshBasicMaterial({ map: rampSlot.tex, side: THREE.DoubleSide });
  rampMat.userData = rampMat.userData || {};
  rampMat.userData.__v82TexKey = rampSlot.key;
  (cfg.jumps || []).forEach((jm) => {
    const jb = basisAt(Math.floor(jm.u * N) % N);
    const rg = new THREE.Mesh(applyAtlasUv(new THREE.BoxGeometry(jm.w, 0.25, 6.2), rampSlot.rect), rampMat);
    rg.position.set(
      jb.pt.x + jb.rx * jm.lat * (halfW - 0.8),
      jb.pt.y + 0.65,
      jb.pt.z + jb.rz * jm.lat * (halfW - 0.8)
    );
    rg.rotation.set(-0.22, jb.yaw, 0, "YXZ");
    trackGroup.add(rg);
  });

  // Theme-Matched Avoidable Obstacles (1 instanced draw call!)
  const obsList = (cfg.obstacles || []).map((ob) => {
    const obb = basisAt(Math.floor(ob.u * N) % N);
    return {
      u: ob.u,
      lat: ob.lat,
      kind: ob.kind,
      x: obb.pt.x + obb.rx * ob.lat * (halfW - 0.6),
      y: obb.pt.y,
      z: obb.pt.z + obb.rz * ob.lat * (halfW - 0.6),
      yaw: obb.yaw,
    };
  });
  if (obsList.length) {
    const oGeo = cfg.id === "canyon"
      ? new THREE.DodecahedronGeometry(0.9, 0)
      : cfg.id === "neon"
        ? new THREE.BoxGeometry(2.1, 1.0, 0.45)
        : new THREE.ConeGeometry(0.65, 1.55, 8);
    const oCol = cfg.id === "canyon" ? 0x9a3412 : cfg.id === "neon" ? 0xffffff : 0xf97316;
    const barrierSlot = cfg.id === "neon" ? makeBarrierTex(THREE, "#f43f5e") : null;
    if (barrierSlot) applyAtlasUv(oGeo, barrierSlot.rect);
    const oMat = barrierSlot
      ? new THREE.MeshBasicMaterial({ map: barrierSlot.tex })
      : new THREE.MeshBasicMaterial({ color: oCol });
    if (barrierSlot) { oMat.userData = oMat.userData || {}; oMat.userData.__v82TexKey = barrierSlot.key; }
    const oInst = new THREE.InstancedMesh(oGeo, oMat, obsList.length);
    obsList.forEach((ob, k) => {
      dummy.position.set(ob.x, ob.y + (cfg.id === "neon" ? 0.55 : 0.78), ob.z);
      dummy.rotation.set(0, ob.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      oInst.setMatrixAt(k, dummy.matrix);
    });
    oInst.instanceMatrix.needsUpdate = true;
    trackGroup.add(oInst);
  }

  // Checkered Start/Finish Line + Grand Overhead Gantry
  const s0 = basisAt(0);
  const startLine = makeAtlasMesh(
    THREE,
    new THREE.PlaneGeometry(halfW * 2, 2.2),
    (tex) => new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }),
    makeCheckerLineTex(THREE, opts.CA)
  );
  startLine.rotation.x = -Math.PI / 2;
  startLine.rotation.z = -s0.yaw;
  startLine.position.set(s0.pt.x, s0.pt.y + 0.04, s0.pt.z);
  trackGroup.add(startLine);

  const gantry = new THREE.Group();
  gantry.position.set(s0.pt.x, s0.pt.y, s0.pt.z);
  gantry.rotation.y = s0.yaw;
  const towerMat = new THREE.MeshStandardMaterial({ color: cfg.id === "neon" ? 0x1e293b : 0xe2e8f0, roughness: 0.35, metalness: 0.5 });
  const trimMat = new THREE.MeshBasicMaterial({ color: cfg.accent });
  [-5.9, 5.9].forEach((tx) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.7, 6.2, 0.7), towerMat);
    t.position.set(tx, 3.1, 0);
    gantry.add(t);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.6, 0.78), trimMat);
    led.position.set(tx > 0 ? tx - 0.3 : tx + 0.3, 2.9, 0);
    gantry.add(led);
  });
  const header = makeAtlasMesh(
    THREE,
    new THREE.BoxGeometry(12.6, 1.9, 0.5),
    (tex) => new THREE.MeshBasicMaterial({ map: tex }),
    makeGantryTex(THREE, cfg.name.toUpperCase(), opts.CA)
  );
  header.position.set(0, 6.2, 0);
  gantry.add(header);
  trackGroup.add(gantry);

  // Turbo Boost Pads
  const boostSlot = makeBoostPadTex(THREE, opts.CA);
  const boostMat = new THREE.MeshBasicMaterial({ map: boostSlot.tex, transparent: true, opacity: 0.94, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  boostMat.userData = boostMat.userData || {};
  boostMat.userData.__v82TexKey = boostSlot.key;
  const boostGeo = applyAtlasUv(new THREE.PlaneGeometry(2.6, 5.2), boostSlot.rect);
  cfg.boosts.forEach((uPad) => {
    const bp = basisAt(Math.floor(uPad * N) % N);
    const pad = new THREE.Mesh(boostGeo, boostMat);
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = -bp.yaw;
    pad.position.set(bp.pt.x, bp.pt.y + 0.05, bp.pt.z);
    trackGroup.add(pad);
  });

  // 4 Illuminated Checkpoint Stage Gates
  const pylonMat = new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.3, metalness: 0.45 });
  const checks = cfg.stages.map((st, ci) => {
    const bc = basisAt(Math.floor(st.u * N) % N);
    const gate = new THREE.Group();
    gate.position.set(bc.pt.x, bc.pt.y, bc.pt.z);
    gate.rotation.y = bc.yaw;
    [-5.6, 5.6].forEach((gx) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), pylonMat);
      p.position.set(gx, 2.6, 0);
      gate.add(p);
    });
    const banner = makeAtlasMesh(
      THREE,
      new THREE.BoxGeometry(11.6, 1.35, 0.32),
      (tex) => new THREE.MeshBasicMaterial({ map: tex }),
      makeStageSignTex(THREE, st.name, ci % 2 ? cfg.accent : "#ffc83d", opts.CA)
    );
    banner.position.set(0, 5.3, 0);
    gate.add(banner);
    trackGroup.add(gate);
    return { u: st.u, name: st.name, where: st.where, x: bc.pt.x, y: bc.pt.y, z: bc.pt.z, hit: false };
  });

  // Instanced Outer Guardrail Posts & Chevron Turn Signs (2 draw calls total!)
  const postStep = 4;
  const postCount = Math.ceil(N / postStep);
  const posts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.22, 0.95, 0.22),
    new THREE.MeshBasicMaterial({ color: cfg.id === "neon" ? 0x00e5ff : 0xf1f5f9 }),
    postCount
  );
  let pi = 0;
  for (let i = 0; i < N && pi < postCount; i += postStep) {
    const b = basisAt(i);
    dummy.position.set(b.pt.x + b.rx * (halfW + curbW + 0.7), b.pt.y + 0.46, b.pt.z + b.rz * (halfW + curbW + 0.7));
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(pi++, dummy.matrix);
  }
  posts.count = pi;
  posts.instanceMatrix.needsUpdate = true;
  trackGroup.add(posts);

  const chevN = 18;
  const chevs = makeAtlasInstancedMesh(
    THREE,
    new THREE.BoxGeometry(1.7, 1.1, 0.14),
    (tex) => new THREE.MeshBasicMaterial({ map: tex }),
    makeChevronTex(THREE),
    chevN
  );
  for (let i = 0; i < chevN; i++) {
    const b = basisAt(Math.floor((i / chevN) * N) % N);
    dummy.position.set(b.pt.x + b.rx * (halfW + curbW + 1.4), b.pt.y + 1.2, b.pt.z + b.rz * (halfW + curbW + 1.4));
    dummy.rotation.set(0, Math.atan2(-b.fx, -b.fz) + 0.25, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    chevs.setMatrixAt(i, dummy.matrix);
  }
  chevs.instanceMatrix.needsUpdate = true;
  trackGroup.add(chevs);

  // Richer Theme-Matched Instanced Scenery
  let lighthouseBeam = null;
  if (cfg.id === "coast") {
    const treeN = 32;
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.36, 5.2, 6), new THREE.MeshLambertMaterial({ color: 0x7c5335 }), treeN);
    const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(2.2, 4.9, 7), new THREE.MeshLambertMaterial({ color: 0x15803d }), treeN);
    for (let i = 0; i < treeN; i++) {
      const b = basisAt(Math.floor(((i + 0.4) / treeN) * N) % N);
      const side = i % 2 === 0 ? 1 : -1;
      const dist = 14 + (i % 3) * 4.5;
      const tx = b.pt.x + b.rx * side * dist, tz = b.pt.z + b.rz * side * dist;
      const sc = 0.9 + (i % 3) * 0.25;
      dummy.position.set(tx, 2.1 * sc, tz); dummy.scale.set(sc, sc, sc); dummy.rotation.set(0, i, 0); dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(tx, 5.1 * sc, tz); dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true; crowns.instanceMatrix.needsUpdate = true;
    trackGroup.add(trunks, crowns);
    // Coastal lighthouse landmark + glowing lantern
    const lh = new THREE.Group();
    const lb = basisAt(Math.floor(0.86 * N) % N);
    lh.position.set(lb.pt.x + lb.rx * 22, 0, lb.pt.z + lb.rz * 22);
    lh.add(new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.2, 19, 10), new THREE.MeshLambertMaterial({ color: 0xf8fafc })));
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.75, 5.2, 10), new THREE.MeshLambertMaterial({ color: 0xe11d48 }));
    stripe.position.y = 2.0; lh.add(stripe);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(2.0, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff59d }));
    lantern.position.y = 10.6; lh.add(lantern);
    lighthouseBeam = new THREE.Group();
    lighthouseBeam.position.y = 10.6;
    const beamCone = new THREE.Mesh(
      new THREE.ConeGeometry(7.5, 42, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff59d, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    beamCone.rotation.z = Math.PI / 2;
    beamCone.position.x = 21;
    lighthouseBeam.add(beamCone);
    lh.add(lighthouseBeam);
    lh.position.y = 9.0; trackGroup.add(lh);
    // Colorful seaside cottages & beach umbrellas (instanced!)
    const umbN = 12;
    const umbs = new THREE.InstancedMesh(new THREE.ConeGeometry(2.4, 1.3, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), umbN);
    const umbCols = [0xf43f5e, 0x38bdf8, 0xfbbf24, 0x34d399];
    for (let i = 0; i < umbN; i++) {
      const b = basisAt(Math.floor((i / umbN) * N) % N);
      dummy.position.set(b.pt.x - b.rx * 13.5, 2.1, b.pt.z - b.rz * 13.5);
      dummy.scale.set(1, 1, 1); dummy.rotation.set(0, i, 0); dummy.updateMatrix();
      umbs.setMatrixAt(i, dummy.matrix);
      umbs.setColorAt(i, new THREE.Color(umbCols[i % umbCols.length]));
    }
    umbs.instanceMatrix.needsUpdate = true; if (umbs.instanceColor) umbs.instanceColor.needsUpdate = true;
    trackGroup.add(umbs);
    // Distant sailboats on the ocean
    const boatN = 6;
    const sails = new THREE.InstancedMesh(new THREE.ConeGeometry(2.6, 8.5, 3), new THREE.MeshBasicMaterial({ color: 0xf8fafc }), boatN);
    for (let i = 0; i < boatN; i++) {
      const a = (i / boatN) * Math.PI * 2 + 0.4;
      dummy.position.set(Math.cos(a) * 335, 3.6, Math.sin(a) * 285);
      dummy.scale.set(1, 1, 0.35); dummy.rotation.set(0, a, 0); dummy.updateMatrix();
      sails.setMatrixAt(i, dummy.matrix);
    }
    sails.instanceMatrix.needsUpdate = true;
    trackGroup.add(sails);
  } else if (cfg.id === "canyon") {
    const mesaMat = new THREE.MeshLambertMaterial({ map: makeMesaTex(THREE) });
    const mesaN = 22;
    const mesas = new THREE.InstancedMesh(new THREE.CylinderGeometry(8.5, 14, 22, 7), mesaMat, mesaN);
    for (let i = 0; i < mesaN; i++) {
      const a = (i / mesaN) * Math.PI * 2;
      const rad = i % 2 ? 255 : 68;
      dummy.position.set(Math.cos(a) * rad, 9.5, Math.sin(a) * (rad * 0.72));
      dummy.scale.set(1 + (i % 3) * 0.45, 0.8 + (i % 4) * 0.38, 1 + (i % 2) * 0.35);
      dummy.rotation.set(0, i * 0.6, 0); dummy.updateMatrix();
      mesas.setMatrixAt(i, dummy.matrix);
    }
    mesas.instanceMatrix.needsUpdate = true; trackGroup.add(mesas);
    // Saguaro cacti (instanced!)
    const cactN = 26;
    const cacti = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.55, 5.2, 6), new THREE.MeshLambertMaterial({ color: 0x3f6212 }), cactN);
    for (let i = 0; i < cactN; i++) {
      const b = basisAt(Math.floor(((i + 0.3) / cactN) * N) % N);
      const side = i % 2 ? 1 : -1;
      dummy.position.set(b.pt.x + b.rx * side * (12 + (i % 3) * 4), 2.3, b.pt.z + b.rz * side * (12 + (i % 3) * 4));
      dummy.scale.set(1, 0.85 + (i % 3) * 0.2, 1); dummy.rotation.set(0, i, 0); dummy.updateMatrix();
      cacti.setMatrixAt(i, dummy.matrix);
    }
    cacti.instanceMatrix.needsUpdate = true; trackGroup.add(cacti);
    // Two dramatic red-rock canyon arches over the track
    [0.18, 0.76].forEach((uA) => {
      const ab = basisAt(Math.floor(uA * N) % N);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(10.5, 2.2, 8, 18, Math.PI), mesaMat);
      arch.position.set(ab.pt.x, ab.pt.y + 0.2, ab.pt.z);
      arch.rotation.y = ab.yaw;
      trackGroup.add(arch);
    });
  } else if (cfg.id === "bridge") {
    const towerMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.45, metalness: 0.3 });
    const cableMat = new THREE.MeshBasicMaterial({ color: 0xea580c });
    [0.06, 0.56].forEach((uT) => {
      const bt = basisAt(Math.floor(uT * N) % N);
      const tg = new THREE.Group();
      tg.position.set(bt.pt.x, bt.pt.y, bt.pt.z);
      tg.rotation.y = bt.yaw;
      [-7.4, 7.4].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.4, 30, 1.4), towerMat);
        leg.position.set(lx, 14.5, 0); tg.add(leg);
        // Sweeping suspension cables
        const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 34, 6), cableMat);
        c1.position.set(lx, 18.5, 14); c1.rotation.x = 0.78; tg.add(c1);
        const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 34, 6), cableMat);
        c2.position.set(lx, 18.5, -14); c2.rotation.x = -0.78; tg.add(c2);
      });
      [11, 20, 28].forEach((by) => {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(16.2, 1.25, 1.0), towerMat);
        beam.position.set(0, by, 0); tg.add(beam);
      });
      trackGroup.add(tg);
    });
    // Waterfront skyscrapers with lit window texture
    const bTex = makeWindowBuildingTex(THREE, "#2c3e50", "#fde68a", "#93c5fd");
    const cityN = 28;
    const city = new THREE.InstancedMesh(new THREE.BoxGeometry(14, 1, 14), new THREE.MeshBasicMaterial({ map: bTex }), cityN);
    for (let i = 0; i < cityN; i++) {
      const a = (i / cityN) * Math.PI * 2;
      const h = 22 + (i % 5) * 14;
      dummy.position.set(Math.cos(a) * 268, h / 2 - 1, Math.sin(a) * 212);
      dummy.scale.set(0.85 + (i % 3) * 0.4, h, 0.85 + (i % 2) * 0.4);
      dummy.rotation.set(0, a, 0); dummy.updateMatrix();
      city.setMatrixAt(i, dummy.matrix);
    }
    city.instanceMatrix.needsUpdate = true; trackGroup.add(city);
  } else if (cfg.id === "neon") {
    const nTex = makeWindowBuildingTex(THREE, "#0b1120", "#00e5ff", "#e879f9");
    const cityN = 30;
    const city = new THREE.InstancedMesh(new THREE.BoxGeometry(12, 1, 12), new THREE.MeshBasicMaterial({ map: nTex }), cityN);
    for (let i = 0; i < cityN; i++) {
      const a = (i / cityN) * Math.PI * 2;
      const h = 24 + (i % 6) * 14;
      dummy.position.set(Math.cos(a) * 255, h / 2 - 1, Math.sin(a) * 215);
      dummy.scale.set(0.9 + (i % 3) * 0.35, h, 0.9);
      dummy.rotation.set(0, a, 0); dummy.updateMatrix();
      city.setMatrixAt(i, dummy.matrix);
    }
    city.instanceMatrix.needsUpdate = true; trackGroup.add(city);
    // Glowing neon harbor shipping containers (instanced!)
    const contN = 18;
    const conts = makeAtlasInstancedMesh(THREE, new THREE.BoxGeometry(4.2, 2.8, 8.2), (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.35 }), makeContainerTex(THREE), contN);
    const contCols = [0x06b6d4, 0xd946ef, 0x3b82f6, 0xf59e0b];
    for (let i = 0; i < contN; i++) {
      const b = basisAt(Math.floor(((i + 0.5) / contN) * N) % N);
      const side = i % 2 ? 1 : -1;
      dummy.position.set(b.pt.x + b.rx * side * 12.2, 1.0, b.pt.z + b.rz * side * 12.2);
      dummy.scale.set(1, 1 + (i % 2) * 0.85, 1); dummy.rotation.set(0, b.yaw, 0); dummy.updateMatrix();
      conts.setMatrixAt(i, dummy.matrix);
      conts.setColorAt(i, new THREE.Color(contCols[i % contCols.length]));
    }
    conts.instanceMatrix.needsUpdate = true; if (conts.instanceColor) conts.instanceColor.needsUpdate = true;
    trackGroup.add(conts);
    // Neon magenta light pylons along corners
    const glowN = 20;
    const glows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.65, 15, 0.65), new THREE.MeshBasicMaterial({ color: 0xe879f9 }), glowN);
    for (let i = 0; i < glowN; i++) {
      const b = basisAt(Math.floor((i / glowN) * N) % N);
      const side = i % 2 ? 1 : -1;
      dummy.position.set(b.pt.x + b.rx * side * 9.5, b.pt.y + 7.2, b.pt.z + b.rz * side * 9.5);
      dummy.scale.set(1, 1, 1); dummy.rotation.set(0, b.yaw, 0); dummy.updateMatrix();
      glows.setMatrixAt(i, dummy.matrix);
    }
    glows.instanceMatrix.needsUpdate = true; trackGroup.add(glows);
  }

  // Dynamic Weather Variant FX (coast sun shafts, neon rain, canyon dust motes, bridge bay mist)
  const weatherGroup = new THREE.Group();
  weatherGroup.name = "v82-weather";
  let weatherInst = null;
  let weatherMeta = null;
  if (opts.weather) {
    if (cfg.id === "neon") {
      const rn = 140;
      const rGeo = new THREE.BoxGeometry(0.08, 4.2, 0.08);
      const rMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55, depthWrite: false });
      weatherInst = new THREE.InstancedMesh(rGeo, rMat, rn);
      weatherMeta = [];
      for (let i = 0; i < rn; i++) {
        weatherMeta.push({ x: (Math.random() - 0.5) * 420, y: Math.random() * 48, z: (Math.random() - 0.5) * 340, sp: 46 + Math.random() * 24 });
      }
      weatherGroup.add(weatherInst);
    } else if (cfg.id === "coast") {
      const sn = 10;
      const sGeo = new THREE.PlaneGeometry(18, 95);
      const sMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
      weatherInst = new THREE.InstancedMesh(sGeo, sMat, sn);
      weatherMeta = [];
      for (let i = 0; i < sn; i++) {
        const b = basisAt(Math.floor((i / sn) * N) % N);
        weatherMeta.push({ x: b.pt.x, y: 26, z: b.pt.z, yaw: b.yaw + 0.4, phase: i * 0.9 });
      }
      weatherGroup.add(weatherInst);
    } else if (cfg.id === "canyon") {
      const dn = 80;
      const dGeo = new THREE.SphereGeometry(0.45, 5, 4);
      const dMat = new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.38, depthWrite: false });
      weatherInst = new THREE.InstancedMesh(dGeo, dMat, dn);
      weatherMeta = [];
      for (let i = 0; i < dn; i++) {
        weatherMeta.push({ x: (Math.random() - 0.5) * 420, y: 1.5 + Math.random() * 14, z: (Math.random() - 0.5) * 320, sp: 8 + Math.random() * 6 });
      }
      weatherGroup.add(weatherInst);
    } else if (cfg.id === "bridge") {
      const mn = 14;
      const mGeo = new THREE.PlaneGeometry(46, 12);
      const mMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
      weatherInst = new THREE.InstancedMesh(mGeo, mMat, mn);
      weatherMeta = [];
      for (let i = 0; i < mn; i++) {
        const b = basisAt(Math.floor((i / mn) * N) % N);
        weatherMeta.push({ x: b.pt.x, y: b.pt.y + 4.5, z: b.pt.z, yaw: b.yaw, phase: i * 0.7 });
      }
      weatherGroup.add(weatherInst);
    }
    scene.add(weatherGroup);
  }

  let _lastTSec = null;
  let _animT = 0;
  let _paused = false;
  const _onVis = () => {
    const hidden = typeof document !== "undefined" && !!document.hidden;
    _paused = hidden;
    if (!hidden) _lastTSec = null;
  };
  const _onPageHide = () => {
    _paused = true;
    _lastTSec = null;
  };
  const _onPageShow = () => {
    _paused = typeof document !== "undefined" ? !!document.hidden : false;
    _lastTSec = null;
  };
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", _onVis);
  }
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("pagehide", _onPageHide);
    window.addEventListener("pageshow", _onPageShow);
  }
  return {
    id: cfg.id,
    config: cfg,
    scene,
    course,
    checks,
    boosts: cfg.boosts.slice(),
    jumps: cfg.jumps ? cfg.jumps.slice() : [],
    obstacles: obsList,
    fork: cfg.fork || null,
    halfW,
    update(tSec) {
      if (_paused || (typeof document !== "undefined" && document.hidden)) {
        _lastTSec = null;
        return;
      }
      if (isTrackReducedMotion(opts.CA)) {
        _lastTSec = Number.isFinite(tSec) ? tSec : _lastTSec;
        return;
      }
      const rawT = Number.isFinite(tSec) ? tSec : _animT;
      if (_lastTSec === null || rawT < _lastTSec) {
        _lastTSec = rawT;
      } else {
        const dt = clampTrackDt(rawT - _lastTSec);
        _lastTSec = rawT;
        _animT += dt;
      }
      const t = _animT;
      if (lighthouseBeam) lighthouseBeam.rotation.y = t * 0.65;
      if (waterTex) {
        waterTex.offset.x = (t * 0.018) % 1;
        waterTex.offset.y = (t * 0.012) % 1;
      }
      if (weatherInst && weatherMeta) {
        for (let i = 0; i < weatherMeta.length; i++) {
          const m = weatherMeta[i];
          if (cfg.id === "neon") {
            const wy = ((m.y - t * m.sp) % 48 + 48) % 48;
            dummy.position.set(m.x, wy, m.z);
            dummy.rotation.set(0.18, 0, 0.22);
            dummy.scale.set(1, 1, 1);
          } else if (cfg.id === "coast") {
            dummy.position.set(m.x + Math.sin(t * 0.4 + m.phase) * 6, m.y, m.z);
            dummy.rotation.set(0, m.yaw, -0.35);
            dummy.scale.set(1, 1, 1);
          } else if (cfg.id === "canyon") {
            const wx = ((m.x + t * m.sp + 210) % 420) - 210;
            dummy.position.set(wx, m.y + Math.sin(t + i) * 0.8, m.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
          } else if (cfg.id === "bridge") {
            dummy.position.set(m.x + Math.sin(t * 0.35 + m.phase) * 14, m.y, m.z);
            dummy.rotation.set(0, m.yaw, 0);
            dummy.scale.set(1, 1, 1);
          }
          dummy.updateMatrix();
          weatherInst.setMatrixAt(i, dummy.matrix);
        }
        weatherInst.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
        document.removeEventListener("visibilitychange", _onVis);
      }
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("pagehide", _onPageHide);
        window.removeEventListener("pageshow", _onPageShow);
      }
      disposeRallyObject(scene);
    },
  };
}
