/* Mount Rushmore Sculptor's Studio & Liberty Bell Independence Hall interiors (v3). */
(function () {
  const CA = window.CaptainAdventure;
  if (!CA || !CA.scene || !CA.gfxKit) return;
  const K = CA.gfxKit;
  const PAY_PERFECT = 20;
  const PAY_RETRY = 10;

  function state() { return CA.state ? CA.state() : {}; }
  function coins() { return Math.max(0, Math.floor(Number(state().score) || 0)); }
  function award(n) {
    const s = state();
    s.score = coins() + n;
    if (CA.save) CA.save();
    if (CA.renderHUD) CA.renderHUD();
    return coins();
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
  function ell(rx, ry, rz, ws, hs) {
    const g = new K.Sphere(1, ws || 12, hs || 10);
    g.scale(rx, ry, rz);
    return g;
  }

  function latheGeo(profile, seg) {
    const pos = [];
    const idx = [];
    const rows = profile.length;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      for (let j = 0; j < rows; j++) {
        pos.push(profile[j][0] * c, profile[j][1], profile[j][0] * s);
      }
    }
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j < rows - 1; j++) {
        const a = i * rows + j;
        const b = (i + 1) * rows + j;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function mergeColoredParts(parts) {
    const pos = [];
    const col = [];
    const idx = [];
    parts.forEach((p) => {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      const pa = g.attributes.position.array;
      const base = pos.length / 3;
      const rx = p.rx || 0, ry = p.ry || 0, rz = p.rz || 0;
      const cx = Math.cos(rx), sx = Math.sin(rx);
      const cy = Math.cos(ry), sy = Math.sin(ry);
      const cz = Math.cos(rz), sz = Math.sin(rz);
      const x = p.x || 0, y = p.y || 0, z = p.z || 0;
      const rgb = p.rgb;
      for (let i = 0; i < pa.length; i += 3) {
        let px = pa[i], py = pa[i + 1], pz = pa[i + 2];
        if (rx) { const ny = py * cx - pz * sx, nz = py * sx + pz * cx; py = ny; pz = nz; }
        if (ry) { const nx = px * cy + pz * sy, nz = -px * sy + pz * cy; px = nx; pz = nz; }
        if (rz) { const nx = px * cz - py * sz, ny = px * sz + py * cz; px = nx; py = ny; }
        pos.push(px + x, py + y, pz + z);
        col.push(rgb[0], rgb[1], rgb[2]);
      }
      for (let i = 0; i < pa.length / 3; i++) idx.push(base + i);
    });
    const geo = new K.Geo();
    geo.setAttribute("position", new K.Attr(new Float32Array(pos), 3));
    geo.setAttribute("color", new K.Attr(new Float32Array(col), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function buildMergedGuide(opts) {
    const parts = [];
    const addPart = (geo, x, y, z, rgb, rx, ry, rz) => parts.push({ geo, x, y, z, rgb, rx, ry, rz });
    const coat = opts.coat || [0.24, 0.42, 0.26];
    const pants = opts.pants || [0.76, 0.68, 0.50];
    const boot = [0.22, 0.14, 0.09];
    const belt = [0.28, 0.16, 0.09];
    const gold = [0.92, 0.74, 0.22];
    const skin = [0.89, 0.66, 0.50];
    const hair = opts.hair || [0.28, 0.19, 0.12];
    const hat = opts.hat || [0.58, 0.47, 0.32];
    const shirt = [0.94, 0.91, 0.85];
    const white = [0.97, 0.97, 0.96];
    const pupil = [0.10, 0.08, 0.06];
    const smile = [0.74, 0.38, 0.34];

    [-0.14, 0.14].forEach((lx) => {
      addPart(ell(0.10, 0.08, 0.14, 10, 8), lx, 0.08, 0.03, boot);
      addPart(new K.Cyl(0.09, 0.10, 0.48, 10), lx, 0.36, 0, pants);
    });
    addPart(ell(0.28, 0.34, 0.20, 14, 10), 0, 0.86, 0, coat);
    if (opts.apron) {
      addPart(new K.Box(0.36, 0.52, 0.06), 0, 0.72, 0.19, opts.apron);
    }
    addPart(new K.Cyl(0.24, 0.26, 0.08, 14), 0, 0.64, 0, belt);
    addPart(new K.Box(0.08, 0.07, 0.04), 0, 0.64, 0.21, gold);
    addPart(new K.Cyl(0.055, 0.055, 0.02, 8), 0.13, 0.96, 0.18, gold, Math.PI / 2);
    addPart(ell(0.11, 0.08, 0.06, 10, 8), 0, 1.14, 0.04, shirt);
    [-1, 1].forEach((s) => {
      addPart(ell(0.085, 0.24, 0.085, 10, 8), s * 0.31, 0.86, 0.03, coat, -0.15, 0, s * 0.16);
      addPart(ell(0.065, 0.065, 0.065, 8, 6), s * 0.35, 0.64, 0.08, skin);
    });
    addPart(ell(0.20, 0.22, 0.19, 14, 12), 0, 1.38, 0, skin);
    [-1, 1].forEach((s) => {
      addPart(ell(0.035, 0.055, 0.025, 8, 6), s * 0.20, 1.37, 0, skin);
      addPart(ell(0.042, 0.048, 0.022, 8, 6), s * 0.072, 1.41, 0.165, white);
      addPart(ell(0.020, 0.024, 0.015, 6, 6), s * 0.072, 1.405, 0.182, pupil);
      addPart(ell(0.045, 0.012, 0.014, 6, 4), s * 0.072, 1.47, 0.165, hair);
    });
    addPart(ell(0.036, 0.042, 0.048, 8, 6), 0, 1.36, 0.19, skin);
    addPart(ell(0.048, 0.016, 0.016, 8, 4), 0, 1.29, 0.18, smile);
    if (opts.mustache) {
      addPart(ell(0.075, 0.024, 0.025, 8, 6), 0, 1.315, 0.185, hair);
    }
    addPart(ell(0.205, 0.10, 0.195, 12, 8), 0, 1.49, -0.02, hair);
    addPart(new K.Cyl(0.36, 0.38, 0.03, 18), 0, 1.56, 0, hat);
    addPart(new K.Cyl(0.16, 0.19, 0.16, 14), 0, 1.65, 0, hat);
    addPart(new K.Cyl(0.192, 0.195, 0.032, 14), 0, 1.59, 0, belt);
    addPart(new K.Box(0.05, 0.04, 0.02), 0, 1.59, 0.19, gold);

    return new K.Mesh(mergeColoredParts(parts), new K.Lambert({ vertexColors: true }));
  }

  function makePlaque(text, w) {
    const lines = String(text).split("\n");
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = Math.max(128, lines.length * 64 + 36);
    const g = c.getContext("2d");
    g.fillStyle = "#f6efe2";
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = "#6a4a2a";
    g.lineWidth = 12;
    g.strokeRect(10, 10, c.width - 20, c.height - 20);
    g.fillStyle = "#2c2118";
    g.textAlign = "center";
    g.textBaseline = "middle";
    lines.forEach((line, i) => {
      let fs = 34;
      g.font = "bold " + fs + "px Georgia, serif";
      while (fs > 16 && g.measureText(line).width > c.width - 52) {
        fs -= 2;
        g.font = "bold " + fs + "px Georgia, serif";
      }
      g.fillText(line, 256, c.height / 2 + (i - (lines.length - 1) / 2) * 44, c.width - 52);
    });
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    return new K.Mesh(new K.Plane(w || 1.8, (w || 1.8) * (c.height / c.width)), new K.Lambert({ map: tex }));
  }

  function makePhotoCanvas(title, subtitle, bgHex, drawScene) {
    const c = document.createElement("canvas");
    c.width = 384;
    c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#5c3d24";
    g.fillRect(0, 0, 384, 256);
    g.fillStyle = bgHex || "#e6d8c0";
    g.fillRect(16, 16, 352, 224);
    if (drawScene) drawScene(g);
    g.fillStyle = "rgba(40,28,18,0.86)";
    g.fillRect(16, 198, 352, 42);
    g.fillStyle = "#f8efe0";
    g.font = "bold 18px Georgia, serif";
    g.textAlign = "center";
    g.fillText(title, 192, 217);
    if (subtitle) {
      g.font = "13px Georgia, serif";
      g.fillStyle = "#e6cfa4";
      g.fillText(subtitle, 192, 234);
    }
    const tex = new K.CanvasTex(c);
    tex.colorSpace = "srgb";
    tex.needsUpdate = true;
    return new K.Mesh(new K.Plane(2.8, 1.86), new K.Lambert({ map: tex }));
  }

  function makeRoomModule(cfg) {
    const OX = cfg.ox;
    const OZ = cfg.oz;
    const W = cfg.width;
    const D = cfg.depth;
    const H = cfg.height;
    let room = null;
    let vault = null;
    let walkDisk = null;
    let doorWorld = null;
    let inside = false;
    let session = null;
    let card = null;
    let promptEl = null;
    let savedFog = null;
    let savedExposure = null;
    let savedLights = [];
    const spots = [];
    const lights = [];
    let animHook = null;

    function stand(x, y, z, yaw) {
      if (!CA.captain) return;
      CA.captain.position.set(x, y, z);
      CA.captain.rotation.y = yaw;
      if (CA.camera) {
        CA.camera.position.set(x + (cfg.camX != null ? cfg.camX : 1.55), y + (cfg.camY != null ? cfg.camY : 2.65), z + (cfg.camZ != null ? cfg.camZ : 6.4));
        if (CA.camera.lookAt) CA.camera.lookAt(OX + (cfg.lookX != null ? cfg.lookX : 0.15), y + (cfg.lookY != null ? cfg.lookY : 2.05), OZ + (cfg.lookZ != null ? cfg.lookZ : 0.0));
      }
    }

    function clampCam() {
      if (!inside || !CA.camera || !CA.captain) return;
      const cam = CA.camera;
      const p = CA.captain.position;
      const minX = OX - W / 2 + 1.1, maxX = OX + W / 2 - 1.1;
      const minZ = OZ - D / 2 + 1.1, maxZ = OZ + D / 2 - 1.1;
      const minY = 1.4, maxY = Math.min(H - 0.8, 4.8);
      if (cam.position.x < minX || cam.position.x > maxX || cam.position.z < minZ || cam.position.z > maxZ || cam.position.y < minY || cam.position.y > maxY) {
        cam.position.set(
          Math.min(maxX, Math.max(minX, p.x + (cfg.camX != null ? cfg.camX : 2.2))),
          Math.min(maxY, Math.max(minY, p.y + (cfg.camY != null ? cfg.camY : 2.55))),
          Math.min(maxZ, Math.max(minZ, p.z + (cfg.camZ != null ? cfg.camZ : 6.4)))
        );
      }
      if (cam.lookAt && Math.hypot(p.x - (OX - (cfg.spawnX != null ? cfg.spawnX : 2.6)), p.z - (OZ + (cfg.spawnZ != null ? cfg.spawnZ : D / 2 - 4.2))) < 2.2) {
        cam.lookAt(OX + (cfg.lookX != null ? cfg.lookX : 0.15), p.y + (cfg.lookY != null ? cfg.lookY : 2.05), cfg.lookZ != null ? OZ + cfg.lookZ : Math.max(OZ - D / 2 + 2, p.z - 8.5));
      }
    }

    function pin() {
      if (!inside || !window.InteriorRoom) return;
      window.InteriorRoom.hold({
        name: cfg.id,
        minX: OX - W / 2 + 0.8,
        maxX: OX + W / 2 - 0.8,
        minZ: OZ - D / 2 + 0.8,
        maxZ: OZ + D / 2 - 0.8,
        floor: 0,
        ceil: H,
        margin: 1.0,
        onCam: clampCam
      });
      clampCam();
    }

    function sealOutdoor() {
      const kids = CA.scene.children.slice();
      for (let i = 0; i < kids.length; i++) {
        const ch = kids[i];
        if (ch === room || ch === CA.captain || ch.isLight || ch === vault) continue;
        if (!vault) {
          vault = new K.Group();
          vault.name = cfg.id + "-vault";
        }
        vault.add(ch);
      }
    }

    function hideWorld() {
      savedFog = CA.scene.fog;
      CA.scene.fog = null;
      sealOutdoor();
      room.visible = true;
      savedLights = [];
      CA.scene.children.forEach((o) => {
        if (!o.isLight) return;
        savedLights.push({ o, i: o.intensity });
        o.intensity = o.intensity * 0.88;
      });
      if (CA.renderer) {
        savedExposure = CA.renderer.toneMappingExposure;
        CA.renderer.toneMappingExposure = 1.06;
      }
      lights.forEach((l) => { l.light.intensity = l.on; });
    }

    function showWorld() {
      if (vault) {
        const kids = vault.children.slice();
        kids.forEach((ch) => CA.scene.add(ch));
        vault = null;
      }
      CA.scene.fog = savedFog;
      room.visible = false;
      savedLights.forEach((s) => { s.o.intensity = s.i; });
      savedLights = [];
      if (savedExposure != null && CA.renderer) CA.renderer.toneMappingExposure = savedExposure;
      savedExposure = null;
      lights.forEach((l) => { l.light.intensity = 0; });
    }

    function ensureDisk() {
      if (walkDisk || !CA.walkCircles) return;
      walkDisk = { x: OX, z: OZ, r: Math.max(W, D) + 8 };
      CA.walkCircles.push(walkDisk);
    }
    function dropDisk() {
      if (!walkDisk || !CA.walkCircles) return;
      const i = CA.walkCircles.indexOf(walkDisk);
      if (i >= 0) CA.walkCircles.splice(i, 1);
      walkDisk = null;
    }

    function ensureCard() {
      if (card) return;
      card = document.createElement("div");
      card.id = cfg.id + "-card";
      card.style.cssText = "display:none;position:fixed;left:50%;top:6vh;transform:translateX(-50%);width:min(560px,94vw);max-height:86vh;overflow:auto;background:#f7f1e6;color:#2b2118;border:4px solid #8d6e63;border-radius:16px;padding:14px 14px 12px;z-index:40;font:16px/1.4 Georgia,serif;box-shadow:0 12px 28px rgba(0,0,0,.28)";
      const css = document.createElement("style");
      css.textContent = `#${cfg.id}-pass{max-height:46vh;overflow-y:auto;padding-right:8px;margin:8px 0 12px}#${cfg.id}-card button{display:block;width:100%;margin:6px 0;padding:8px 10px;border-radius:10px;border:2px solid #6d4c2f;background:#fff;text-align:left;font:16px/1.35 Georgia,serif}#${cfg.id}-card .rm-next{width:auto;background:#6d4c2f;color:#fff}#${cfg.id}-card .rm-hint{width:auto;background:#2f5d34;color:#fff;border-color:#1e4422}#${cfg.id}-prompt{position:fixed;left:50%;top:18px;transform:translateX(-50%);background:rgba(20,51,107,.94);color:#fff;padding:8px 16px;border-radius:16px;border:3px solid #ffc83d;z-index:16;font:700 17px/1.25 Georgia,serif;display:none;max-width:min(460px,56vw);text-align:center;box-shadow:0 4px 12px rgba(0,0,0,.28)}`;
      document.head.appendChild(css);
      document.body.appendChild(card);
      promptEl = document.createElement("div");
      promptEl.id = cfg.id + "-prompt";
      document.body.appendChild(promptEl);
    }

    function showPrompt(text) {
      ensureCard();
      const actBtn = document.getElementById("act");
      if (!text || session) {
        promptEl.style.display = "none";
        if (actBtn && actBtn.dataset[cfg.id]) {
          actBtn.style.removeProperty("display");
          delete actBtn.dataset[cfg.id];
        }
        return;
      }
      promptEl.style.display = "block";
      promptEl.textContent = text;
      if (actBtn) {
        actBtn.dataset[cfg.id] = "1";
        actBtn.style.setProperty("display", "block", "important");
        actBtn.textContent = "E";
      }
    }

    function closeCard() {
      session = null;
      if (card) card.style.display = "none";
    }

    function openReading() {
      ensureCard();
      session = { phase: "read", i: 0, first: [], second: false, hintUsed: {} };
      card.style.display = "block";
      card.innerHTML = `<div style="font-weight:800">${esc(cfg.guideName)}</div><div id="${cfg.id}-pass">${esc(cfg.passage)}</div><button type="button" class="rm-next" id="${cfg.id}-go">Questions</button><button type="button" id="${cfg.id}-close">Close</button>`;
      document.getElementById(cfg.id + "-go").onclick = () => { session.phase = "ask"; renderQ(); };
      document.getElementById(cfg.id + "-close").onclick = closeCard;
    }

    function renderQ() {
      const item = cfg.questions[session.i];
      const shown = session.phase === "practice" ? item.practice : item;
      const title = session.phase === "practice" ? "Practice · 0 coins" : (session.phase === "teach" ? "Let's learn it" : cfg.title);
      if (session.phase === "teach") {
        card.innerHTML = `<div style="font-weight:800">${title}</div><p>A miss is a lesson. Coins do not change on this step.</p><p><b>Fact.</b> ${esc(item.fact)}</p><p>${esc(item.explanation)}</p><button type="button" class="rm-next" id="${cfg.id}-prac">Practice</button>`;
        document.getElementById(cfg.id + "-prac").onclick = () => { session.phase = "practice"; renderQ(); };
        return;
      }
      const clues = window.InteriorRoom && window.InteriorRoom.clueCount ? window.InteriorRoom.clueCount(cfg.monumentId) : 0;
      const elim = session.hintUsed && session.hintUsed[session.i] != null ? session.hintUsed[session.i] : -1;
      const buttons = shown.choices.map((c, idx) => {
        const off = idx === elim;
        return `<button type="button" data-i="${idx}" ${off ? 'disabled style="opacity:0.42;text-decoration:line-through"' : ""}>${esc(c)}</button>`;
      }).join("");
      const hintBtn = session.phase === "ask" && clues > 0 && elim < 0
        ? `<button type="button" class="rm-hint" id="${cfg.id}-hint">Hint (${clues} clue${clues > 1 ? "s" : ""} unlocked)</button>`
        : "";
      card.innerHTML = `<div style="font-weight:800">${title} (${session.i + 1} / ${cfg.questions.length})</div><p>${esc(shown.q)}</p><div>${buttons}</div>${hintBtn}<div id="${cfg.id}-fb"></div><button type="button" id="${cfg.id}-close">Close</button>`;
      document.getElementById(cfg.id + "-close").onclick = closeCard;
      const hb = document.getElementById(cfg.id + "-hint");
      if (hb) {
        hb.onclick = () => {
          const wrong = shown.choices.map((_, idx) => idx).find((idx) => idx !== shown.answer);
          if (wrong != null) session.hintUsed[session.i] = wrong;
          renderQ();
        };
      }
      card.querySelectorAll("button[data-i]").forEach((b) => {
        b.onclick = () => {
          if (b.disabled) return;
          const picked = Number(b.getAttribute("data-i"));
          if (picked === shown.answer) {
            if (session.phase === "ask") session.first.push(true);
            else session.second = true;
            if (session.i + 1 < cfg.questions.length) {
              session.i += 1;
              session.phase = "ask";
              renderQ();
            } else finishQuiz();
          } else if (session.phase === "ask") {
            session.first.push(false);
            session.phase = "teach";
            renderQ();
          } else {
            document.getElementById(cfg.id + "-fb").textContent = "Read the fact again and try the other choice.";
          }
        };
      });
    }

    function finishQuiz() {
      const s = state();
      if (!s.monuments || typeof s.monuments !== "object") s.monuments = {};
      const perfect = session.first.every(Boolean);
      const firstRound = !s.monuments[cfg.monumentId];
      let gain = 0;
      if (firstRound) {
        gain = perfect ? PAY_PERFECT : PAY_RETRY;
        s.monuments[cfg.monumentId] = { coins: gain, perfect, at: Date.now() };
        award(gain);
      }
      if (cfg.onFinish) cfg.onFinish();
      const paid = firstRound ? ` +${gain} coins. Your passport has a stamp.` : " You already finished this lesson, so this round did not pay again.";
      const body = perfect ? "Three out of three on the first try." : "You worked through the lesson.";
      card.innerHTML = `<div style="font-weight:800">${esc(cfg.title)}</div><p>${body}${paid}</p><button type="button" class="rm-next" id="${cfg.id}-done">Done</button>`;
      document.getElementById(cfg.id + "-done").onclick = closeCard;
    }

    function openNote(title, text, clueId) {
      ensureCard();
      let clueMsg = "";
      if (clueId && window.InteriorRoom && window.InteriorRoom.recordClue) {
        const count = window.InteriorRoom.recordClue(cfg.monumentId, clueId);
        clueMsg = `<p style="font-weight:700;color:#2f5d34">Clue ${count} unlocked! Explorer's Stamp recorded (0 coins). Quiz Hint is now available.</p>`;
      }
      session = { phase: "note" };
      card.style.display = "block";
      card.innerHTML = `<div style="font-weight:800">${esc(title)}</div><p>${esc(text)}</p>${clueMsg}<button type="button" class="rm-next" id="${cfg.id}-done">Close</button>`;
      document.getElementById(cfg.id + "-done").onclick = closeCard;
    }

    function findDoor() {
      if (doorWorld && doorWorld.mesh && doorWorld.mesh.visible) return doorWorld;
      let mesh = null;
      CA.scene.traverse((o) => {
        if (o.userData && o.userData.monumentId === cfg.monumentId && (!mesh || o.visible)) mesh = o;
      });
      if (!mesh) return null;
      const g = new K.Group();
      g.name = cfg.id + "-door";
      const dz = cfg.doorZ || 1.6;
      g.position.set(0, 0.12, dz);
      mesh.add(g);
      const trim = new K.Lambert({ color: cfg.doorColor || 0x6d4c2f });
      const postL = new K.Mesh(new K.Box(0.14, 1.6, 0.14), trim);
      postL.position.set(-0.6, 0.8, 0);
      const postR = new K.Mesh(new K.Box(0.14, 1.6, 0.14), trim);
      postR.position.set(0.6, 0.8, 0);
      const lintel = new K.Mesh(new K.Box(1.4, 0.18, 0.18), trim);
      lintel.position.set(0, 1.62, 0);
      g.add(postL); g.add(postR); g.add(lintel);
      g.userData.packKeep = 1;
      mesh.updateWorldMatrix(true, true);
      const p = new K.Vector3();
      g.getWorldPosition(p);
      doorWorld = { x: p.x, y: p.y, z: p.z, mesh };
      return doorWorld;
    }

    function enter() {
      const d = findDoor();
      if (inside || !d || !d.mesh.visible) return false;
      hideWorld();
      ensureDisk();
      inside = true;
      if (CA.setCam) CA.setCam(cfg.camX != null ? cfg.camX : 1.55, cfg.camY != null ? cfg.camY : 2.65, cfg.camZ != null ? cfg.camZ : 6.4);
      stand(OX - (cfg.spawnX != null ? cfg.spawnX : 2.6), 0, OZ + (cfg.spawnZ != null ? cfg.spawnZ : D / 2 - 4.2), Math.PI - 0.28);
      pin();
      return true;
    }

    function exit() {
      if (!inside || !doorWorld) return false;
      const back = doorWorld;
      inside = false;
      if (window.InteriorRoom) window.InteriorRoom.rest();
      dropDisk();
      showWorld();
      closeCard();
      if (CA.setCam) CA.setCam(0, 7.4, 10);
      stand(back.x, back.y, back.z + 1.4, Math.atan2(-back.x, -back.z));
      return true;
    }

    function nearDoor() {
      if (inside || !doorWorld || !doorWorld.mesh.visible || !CA.captain) return false;
      if (window.Monuments && window.Monuments.inside && window.Monuments.inside()) return false;
      if (window.LibertyInterior && window.LibertyInterior.inside && window.LibertyInterior.inside()) return false;
      if (window.ArchInterior && window.ArchInterior.inside && window.ArchInterior.inside()) return false;
      const p = CA.captain.position;
      return Math.hypot(p.x - doorWorld.x, p.z - doorWorld.z) < 3.4;
    }

    function nearestSpot() {
      if (!inside || !CA.captain) return null;
      const p = CA.captain.position;
      let best = null;
      spots.forEach((st) => {
        const d = Math.hypot(p.x - st.x, p.z - st.z);
        const reach = st.id === "read" ? 1.45 : 2.6;
        if (d < reach && (!best || d < best.d)) best = { st, d };
      });
      return best;
    }

    function act() {
      if (session) return;
      if (nearDoor()) return enter();
      const hit = nearestSpot();
      if (!hit) return;
      if (hit.st.id === "read") return openReading();
      if (hit.st.id === "out") return exit();
      if (hit.st.onAct) return hit.st.onAct(openNote);
    }

    function onKey(e) {
      if (e.code !== "KeyE" && e.key !== "e" && e.key !== "E") return;
      if (session || (!nearDoor() && !nearestSpot())) return;
      e.preventDefault();
      e.stopPropagation();
      act();
    }

    function frame() {
      if (animHook) animHook(performance.now());
      if (inside && window.InteriorRoom) {
        pin();
        window.InteriorRoom.soften(CA.camera, room);
      }
      if (inside) {
        CA.scene.children.forEach((ch) => {
          if (ch === room || ch === CA.captain || ch.isLight) return;
          if (ch.visible) ch.visible = false;
        });
      }
      if (inside && window.InteriorRoom && window.InteriorRoom.pulseMarker) {
        const now = performance.now();
        spots.forEach((st) => {
          if (st.clueId && st.marker) {
            window.InteriorRoom.pulseMarker(st.marker, now, window.InteriorRoom.hasClue(cfg.monumentId, st.clueId));
          }
        });
      }
      if (session) { showPrompt(""); return; }
      if (nearDoor()) { showPrompt("E · Enter " + cfg.title); return; }
      const hit = nearestSpot();
      showPrompt(hit ? hit.st.label : "");
    }

    function boot() {
      room = new K.Group();
      room.name = cfg.id + "-room";
      room.userData.packKeep = 1;
      room.position.set(OX, 0, OZ);
      room.visible = false;
      CA.scene.add(room);
      const solids = [];
      const solid = (mat, w, h, d, x, y, z) => solids.push({ mat, w, h, d, x, y, z });
      const flush = () => {
        const groups = new Map();
        solids.forEach((s) => {
          const list = groups.get(s.mat.uuid) || [];
          list.push(s);
          groups.set(s.mat.uuid, list);
        });
        groups.forEach((list) => {
          const m = new K.Instanced(new K.Box(1, 1, 1), list[0].mat, list.length);
          m.name = cfg.id + "-solid";
          m.frustumCulled = false;
          const mat4 = CA.captain.matrix.clone();
          list.forEach((s, i) => {
            mat4.makeScale(s.w, s.h, s.d);
            mat4.setPosition(s.x, s.y, s.z);
            m.setMatrixAt(i, mat4);
          });
          m.instanceMatrix.needsUpdate = true;
          room.add(m);
        });
      };
      const addLight = (hex, on, dist, x, y, z) => {
        const l = new K.PointLight(hex, 0, dist);
        l.position.set(x, y, z);
        room.add(l);
        lights.push({ light: l, on });
      };
      const addSpot = (id, lx, lz, label, onAct, clueId) => {
        const m = window.InteriorRoom ? window.InteriorRoom.marker(K, room, lx, 0.06, lz, id === "out" ? 0x7dff9b : 0xffd23f) : null;
        const st = { id, x: OX + lx, z: OZ + lz, label, onAct, clueId: clueId || null, marker: m };
        spots.push(st);
      };
      animHook = cfg.build({ room, solid, flush, addLight, addSpot, OX, OZ, W, D, H });
      flush();
      findDoor();
      requestAnimationFrame(function loop() {
        try { frame(); } catch (err) {
          window["__" + cfg.id + "FrameErr"] = String(err && err.stack || err);
          window["__" + cfg.id + "Err"] = String(err && err.message || err);
        }
        requestAnimationFrame(loop);
      });
    }

    const actBtn = document.getElementById("act");
    if (actBtn) {
      actBtn.addEventListener("click", (e) => {
        if (!nearDoor() && !nearestSpot()) return;
        e.preventDefault();
        e.stopPropagation();
        act();
      }, true);
    }
    document.addEventListener("keydown", onKey, true);

    const prevGround = window.__monumentGround;
    window.__monumentGround = function (x, z) {
      if (inside && window.InteriorRoom) {
        return window.InteriorRoom.ground(x, z, {
          name: cfg.id, minX: OX - W / 2 + 0.8, maxX: OX + W / 2 - 0.8, minZ: OZ - D / 2 + 0.8, maxZ: OZ + D / 2 - 0.8, floor: 0, ceil: H, margin: 1.0
        });
      }
      return prevGround ? prevGround(x, z) : null;
    };

    const prevBefore = CA.scene.onBeforeRender;
    CA.scene.onBeforeRender = function (renderer, scene, camera, target) {
      if (inside && scene === CA.scene) sealOutdoor();
      if (typeof prevBefore === "function") prevBefore.call(scene, renderer, scene, camera, target);
    };

    const waitReady = setInterval(() => {
      if (CA.captain && CA.scene && CA.renderer && CA.walkCircles) {
        clearInterval(waitReady);
        boot();
      }
    }, 60);

    return {
      door: findDoor,
      enter,
      exit,
      inside: () => inside,
      ownsPrompt: () => inside || nearDoor(),
      spots,
      openReading,
      goSpot: (id) => {
        const st = spots.find((s) => s.id === id);
        if (!st || !inside) return false;
        stand(st.x, 0, st.z, Math.PI);
        pin();
        return true;
      }
    };
  }

  function buildRushmoreMaquette() {
    const headSpecs = [
      { kind: "washington", x: -10.8, y: 1.7, z: 0.70, sx: 3.85, sy: 5.05, ry:  0.16, tiltBack: 0.00 },
      { kind: "jefferson",  x:  -3.6, y: 2.2, z: 0.95, sx: 3.55, sy: 4.85, ry: -0.05, tiltBack: 0.18 },
      { kind: "roosevelt",  x:   3.5, y: 1.1, z: 0.85, sx: 3.60, sy: 4.70, ry: -0.05, tiltBack: 0.04 },
      { kind: "lincoln",    x:  10.6, y: 1.5, z: 0.65, sx: 3.55, sy: 5.15, ry: -0.18, tiltBack: 0.00 }
    ];
    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };
    function evalFace(spec, wx, wy) {
      const dx = wx - spec.x;
      const u = (dx * Math.cos(spec.ry)) / spec.sx;
      const v = (wy - spec.y) / spec.sy;
      if (Math.abs(u) > 1.38 || Math.abs(v) > 1.42) return null;
      const kind = spec.kind;
      const uLim = kind === "lincoln" ? 0.74 : kind === "washington" ? 0.84 : 0.80;
      const headMask = (1 - smoothstep(uLim * 0.55, uLim * 1.25, Math.abs(u))) *
                       (1 - smoothstep(0.58, 1.15, Math.abs(v + 0.04)));
      const shoulder = smoothstep(-0.38, -0.82, v) * (1 - smoothstep(0.55, 1.18, Math.abs(u))) *
                       (1 - smoothstep(-0.92, -1.35, v));
      let z = spec.z + 0.45 + Math.pow(headMask, 0.58) * 2.25 + shoulder * 1.10;
      if (spec.tiltBack) z -= v * spec.tiltBack * 1.35 * headMask;
      let ao = 1.0;
      if (headMask > 0.02) {
        const forePlane = Math.exp(-Math.pow((v - 0.50) / 0.26, 2)) * (1 - smoothstep(0.36, 0.78, Math.abs(u)));
        z += forePlane * 0.58;
        const brow = Math.exp(-Math.pow((v - 0.26) / 0.072, 2)) * (1 - smoothstep(0.32, 0.74, Math.abs(u)));
        z += brow * 1.50;
        const eyeL = Math.exp(-(Math.pow((u + 0.27) / 0.145, 2) + Math.pow((v - 0.10) / 0.078, 2)));
        const eyeR = Math.exp(-(Math.pow((u - 0.27) / 0.145, 2) + Math.pow((v - 0.10) / 0.078, 2)));
        const pegL = Math.exp(-(Math.pow((u + 0.27) / 0.072, 2) + Math.pow((v - 0.095) / 0.052, 2)));
        const pegR = Math.exp(-(Math.pow((u - 0.27) / 0.072, 2) + Math.pow((v - 0.095) / 0.052, 2)));
        z -= (eyeL + eyeR) * 0.78;
        z += (pegL + pegR) * 0.62;
        ao -= (eyeL + eyeR) * 0.17;
        ao += (pegL + pegR) * 0.15;
        const noseW = kind === "jefferson" ? 0.125 : 0.15;
        const noseRidge = Math.max(0, 1 - Math.abs(u) / noseW);
        const noseV = smoothstep(-0.24, -0.10, v) * (1 - smoothstep(0.14, 0.27, v));
        const noseProj = noseRidge * noseV * (0.95 + Math.max(0, -v + 0.08) * 1.65);
        const nostrilL = Math.exp(-(Math.pow((u + 0.12) / 0.055, 2) + Math.pow((v + 0.17) / 0.045, 2)));
        const nostrilR = Math.exp(-(Math.pow((u - 0.12) / 0.055, 2) + Math.pow((v + 0.17) / 0.045, 2)));
        z += noseProj * (kind === "jefferson" ? 2.15 : 1.95) + (nostrilL + nostrilR) * 0.45;
        const noseShadow = Math.exp(-(Math.pow(u / 0.19, 2) + Math.pow((v + 0.24) / 0.058, 2)));
        z -= noseShadow * 0.68;
        ao -= noseShadow * 0.24;
        const cheekL = Math.exp(-(Math.pow((u + 0.40) / 0.19, 2) + Math.pow((v + 0.08) / 0.15, 2)));
        const cheekR = Math.exp(-(Math.pow((u - 0.40) / 0.19, 2) + Math.pow((v + 0.08) / 0.15, 2)));
        z += (cheekL + cheekR) * 0.62;
        const lipW = Math.exp(-Math.pow(u / 0.24, 2));
        const upperLip = lipW * Math.exp(-Math.pow((v + 0.31) / 0.038, 2));
        const mouth = Math.exp(-(Math.pow(u / 0.25, 2) + Math.pow((v + 0.365) / 0.034, 2)));
        const lowerLip = lipW * Math.exp(-Math.pow((v + 0.415) / 0.042, 2));
        z += upperLip * 0.52 + lowerLip * 0.54;
        z -= mouth * 0.65;
        ao -= mouth * 0.24;
        const chin = Math.exp(-(Math.pow(u / 0.30, 2) + Math.pow((v + 0.57) / 0.16, 2)));
        z += chin * 0.88;
        if (kind === "washington") {
          const hairCrown = smoothstep(0.45, 0.72, v) * (1 - smoothstep(0.75, 1.05, Math.abs(u))) * 0.85;
          const wigCurlL = Math.exp(-(Math.pow((u + 0.66) / 0.20, 2) + Math.pow((v - 0.02) / 0.30, 2)));
          const wigCurlR = Math.exp(-(Math.pow((u - 0.66) / 0.20, 2) + Math.pow((v - 0.02) / 0.30, 2)));
          const jaw = (1 - smoothstep(0.38, 0.68, Math.abs(u))) * Math.exp(-Math.pow((v + 0.52) / 0.16, 2));
          z += hairCrown + (wigCurlL + wigCurlR) * 0.72 + jaw * 0.68;
        } else if (kind === "jefferson") {
          const fore = Math.exp(-Math.pow((v - 0.50) / 0.22, 2)) * (1 - smoothstep(0.35, 0.75, Math.abs(u)));
          const hairWave = Math.sin(u * 11 + v * 7) * 0.12 * smoothstep(0.25, 0.7, v);
          const hairMassL = Math.exp(-(Math.pow((u + 0.58) / 0.20, 2) + Math.pow((v - 0.15) / 0.32, 2)));
          z += fore * 0.75 + hairWave + hairMassL * 0.58;
        } else if (kind === "roosevelt") {
          const stache = Math.exp(-(Math.pow(u / 0.44, 2) + Math.pow((v + 0.27) / 0.095, 2)));
          const rimL = Math.exp(-Math.pow((Math.hypot((u + 0.28) * 1.0, (v - 0.10) * 1.35) - 0.155) / 0.042, 2));
          const rimR = Math.exp(-Math.pow((Math.hypot((u - 0.28) * 1.0, (v - 0.10) * 1.35) - 0.155) / 0.042, 2));
          const bridge = Math.exp(-(Math.pow(u / 0.14, 2) + Math.pow((v - 0.12) / 0.036, 2)));
          const hairTop = smoothstep(0.42, 0.68, v) * (1 - smoothstep(0.45, 0.85, Math.abs(u))) * 0.65;
          z += stache * 1.55 + (rimL + rimR) * 0.82 + bridge * 0.72 + hairTop;
          ao += (rimL + rimR + bridge) * 0.14;
        } else if (kind === "lincoln") {
          z -= (cheekL + cheekR) * 0.65;
          ao -= (cheekL + cheekR) * 0.08;
          const beard = Math.exp(-(Math.pow(u / 0.42, 2) + Math.pow((v + 0.64) / 0.26, 2))) * (1 + Math.sin(u * 26) * 0.11);
          const hairL = Math.exp(-(Math.pow((u + 0.54) / 0.18, 2) + Math.pow((v - 0.22) / 0.30, 2)));
          const hairR = Math.exp(-(Math.pow((u - 0.54) / 0.18, 2) + Math.pow((v - 0.22) / 0.30, 2)));
          z += beard * 1.35 + (hairL + hairR) * 0.62;
          ao -= (eyeL + eyeR) * 0.05;
        }
      }
      const rNorm = Math.hypot(u / 1.05, (v + 0.04) / 1.10);
      const w = 1 - smoothstep(0.55, 1.18, rNorm);
      return { z, ao, w };
    }
    const geo = new K.Plane(36.0, 19.0, 140, 50);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const ridgeH = 6.6 - Math.pow(x / 16.5, 2) * 3.4 + Math.sin(x * 0.36) * 0.55 + Math.cos(x * 0.82) * 0.30;
      const crag = Math.sin(x * 0.44 + y * 0.30) * 0.46 + Math.cos(x * 0.88 - y * 0.52) * 0.26 + Math.sin(x * 1.65 + y * 1.35) * 0.10;
      const talusSlope = Math.max(0, (-3.8 - y) / 4.2) * 1.75;
      const baseZ = 0.75 + crag + talusSlope;
      const ex = Math.max(0, (Math.abs(x) - 12.0) / 4.8);
      const eyTop = Math.max(0, (y - (ridgeH - 2.6)) / 3.2);
      const eyBot = Math.max(0, (-5.2 - y) / 3.4);
      const edge = Math.min(1.15, Math.hypot(ex, Math.max(eyTop, eyBot)));
      const edgeTuck = edge * edge * 8.6;
      let bestZ = baseZ;
      let bestAo = 0.98 + crag * 0.03;
      for (let h = 0; h < headSpecs.length; h++) {
        const res = evalFace(headSpecs[h], x, y);
        if (!res) continue;
        const targetZ = res.z + crag * (1 - 0.85 * res.w);
        bestZ = Math.max(bestZ, baseZ * (1 - res.w) + targetZ * res.w);
        bestAo = Math.min(bestAo, 1.0 * (1 - res.w * 0.80) + res.ao * (res.w * 0.80));
      }
      pos.setZ(i, bestZ - edgeTuck);
      const cVal = Math.max(0.46, Math.min(0.96, 0.88 * bestAo));
      col[i * 3] = cVal;
      col[i * 3 + 1] = cVal * 0.96;
      col[i * 3 + 2] = cVal * 0.89;
    }
    geo.setAttribute("color", new K.Attr(col, 3));
    geo.computeVertexNormals();
    const mesh = new K.Mesh(geo, new K.Lambert({ vertexColors: true, side: 2 }));
    mesh.scale.setScalar(0.24);
    mesh.position.set(0, 2.75, 0.85);
    return mesh;
  }

  function buildBellGeo() {
    // True LatheGeometry bronze Liberty Bell profile (y=0 at top crown, y=-1.92 at flared lip)
    const profile = [
      [0.02, 0.00],
      [0.24, -0.02],
      [0.36, -0.14],
      [0.54, -0.34],
      [0.60, -0.68],
      [0.66, -1.04],
      [0.78, -1.40],
      [1.02, -1.72],
      [1.16, -1.86],
      [1.14, -1.94],
      [0.98, -1.92],
      [0.88, -1.74],
      [0.66, -1.36],
      [0.54, -0.96],
      [0.44, -0.44],
      [0.18, -0.14],
      [0.02, -0.12]
    ];
    return latheGeo(profile, 32);
  }

  function buildWindsorChair() {
    const parts = [];
    const oak = [0.42, 0.25, 0.14];
    const oakLt = [0.54, 0.34, 0.20];
    parts.push({ geo: new K.Cyl(0.28, 0.26, 0.06, 12), x: 0, y: 0.46, z: 0, rgb: oakLt });
    [[-0.18, -0.16], [0.18, -0.16], [-0.18, 0.16], [0.18, 0.16]].forEach((p) => {
      parts.push({ geo: new K.Cyl(0.025, 0.032, 0.46, 6), x: p[0], y: 0.23, z: p[1], rgb: oak });
    });
    for (let i = -2; i <= 2; i++) {
      parts.push({ geo: new K.Cyl(0.014, 0.014, 0.48, 6), x: i * 0.09, y: 0.72, z: -0.20, rgb: oakLt });
    }
    parts.push({ geo: new K.Box(0.50, 0.07, 0.06), x: 0, y: 0.98, z: -0.20, rgb: oak });
    return mergeColoredParts(parts);
  }

  // 1. Mount Rushmore — Sculptor's Studio & Hall of Records
  window.RushmoreInterior = makeRoomModule({
    id: "rush",
    monumentId: "rushmore",
    title: "Mount Rushmore Studio",
    guideName: "Gutzon Borglum, Sculptor",
    doorZ: 2.6,
    doorColor: 0x795548,
    ox: 18500,
    oz: 18500,
    spawnX: 2.5,
    spawnZ: 8.5,
    camX: 1.45,
    camY: 2.55,
    camZ: 6.2,
    lookX: 0.25,
    lookY: 2.35,
    lookZ: 0.2,
    width: 24,
    depth: 34,
    height: 9.2,
    passage: "In 1927, sculptor Gutzon Borglum began carving four U.S. presidents—George Washington, Thomas Jefferson, Theodore Roosevelt, and Abraham Lincoln—into the granite face of Mount Rushmore in South Dakota's Black Hills. Inside his studio, Borglum built a 1:12 scale plaster model and used a pointing machine with a plumb bob to transfer every inch onto the mountain cliff. Behind the heads, workers also blasted a granite Hall of Records vault to preserve America's founding documents.",
    questions: [
      {
        fact: "Mount Rushmore is carved into granite in the Black Hills of South Dakota.",
        q: "In which state does Mount Rushmore stand?",
        choices: ["South Dakota", "Colorado", "New York", "Virginia"],
        answer: 0,
        explanation: "Mount Rushmore is in the Black Hills of South Dakota.",
        practice: { q: "Mount Rushmore is carved into granite in which hills?", choices: ["Black Hills", "Catskill Mountains", "Blue Ridge"], answer: 0 }
      },
      {
        fact: "Borglum used a 1:12 scale model and a pointing machine to measure the cliff.",
        q: "How did Borglum transfer measurements from his studio model to the mountain?",
        choices: ["With a 1:12 scale model and pointing machine", "By painting stripes from a boat", "With a printing press"],
        answer: 0,
        explanation: "A 1:12 scale model and pointing machine let workers measure each point accurately.",
        practice: { q: "What scale was the studio plaster model?", choices: ["1:12", "1:100", "2:1"], answer: 0 }
      },
      {
        fact: "The Hall of Records vault behind the sculpture holds America's founding documents.",
        q: "What was the Hall of Records built to preserve?",
        choices: ["America's founding documents", "Steam locomotives", "Gold coins from 1776"],
        answer: 0,
        explanation: "The granite vault behind the heads was designed to hold America's founding documents.",
        practice: { q: "Where is the Hall of Records located?", choices: ["Behind the carved faces", "Under the Atlantic Ocean", "Inside the Gateway Arch"], answer: 0 }
      }
    ],
    build({ room, solid, addLight, addSpot }) {
      const granite = new K.Lambert({ color: 0x8b867e });
      const graniteDark = new K.Lambert({ color: 0x5c5852 });
      const timber = new K.Lambert({ color: 0x7c5032 });
      const timberDark = new K.Lambert({ color: 0x4e321e });
      const steel = new K.Standard({ color: 0x9aa4ae, roughness: 0.35, metalness: 0.7 });
      const brass = new K.Standard({ color: 0xe6bc5a, roughness: 0.3, metalness: 0.8 });
      const floor = new K.Lambert({ color: 0x6b4b32 });
      const rugMat = new K.Lambert({ color: 0x8b2f24 });
      const rugTrim = new K.Lambert({ color: 0xd9b87a });

      // Shell: timber floor, granite cavern walls, pine rafters
      solid(floor, 24, 0.3, 34, 0, -0.15, 0);
      solid(graniteDark, 24, 0.4, 34, 0, 9.2, 0);
      solid(granite, 24, 9.2, 0.5, 0, 4.6, 17);
      solid(granite, 24, 9.2, 0.5, 0, 4.6, -17);
      solid(granite, 0.5, 9.2, 34, -12, 4.6, 0);
      solid(granite, 0.5, 9.2, 34, 12, 4.6, 0);
      for (let z = -12; z <= 12; z += 6) {
        solid(timber, 23, 0.45, 0.45, 0, 8.6, z);
        solid(timber, 0.45, 8.6, 0.45, -11.4, 4.3, z);
        solid(timber, 0.45, 8.6, 0.45, 11.4, 4.3, z);
      }

      // Woven studio rug filling foreground/midground floor space
      solid(rugTrim, 11.4, 0.02, 11.6, 0, 0.01, 2.8);
      solid(rugMat, 10.6, 0.03, 10.8, 0, 0.02, 2.8);

      // Centerpiece: Sculpted 1:12 4-President Mountain Maquette pulled forward to center of shot
      solid(timber, 8.2, 0.9, 3.0, 0, 0.45, 0.8);
      solid(graniteDark, 9.4, 0.55, 2.6, 0, 1.07, 0.8);
      const maqGroup = new K.Group();
      maqGroup.name = "rush-maquette";
      maqGroup.position.set(0, 1.35, 0.8);
      room.add(maqGroup);
      window.__rushMaqLoaded = false;
      window.__rushMaqErr = null;
      window.__rushMaqTris = 0;
      const makeLoadingPlaque = () => {
        const c = document.createElement("canvas");
        c.width = 1024;
        c.height = 256;
        const g = c.getContext("2d");
        g.fillStyle = "#f6efe2";
        g.fillRect(0, 0, c.width, c.height);
        g.strokeStyle = "#b5892e";
        g.lineWidth = 16;
        g.strokeRect(10, 10, c.width - 20, c.height - 20);
        g.strokeStyle = "#e6bc5a";
        g.lineWidth = 6;
        g.strokeRect(28, 28, c.width - 56, c.height - 56);
        g.fillStyle = "#2c2118";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.font = "bold 64px Georgia, serif";
        g.fillText("Unveiling Mount Rushmore…", c.width / 2, c.height / 2);
        const tex = new K.CanvasTex(c);
        tex.colorSpace = "srgb";
        tex.needsUpdate = true;
        const mat = new K.Basic({ map: tex, transparent: true, opacity: 0.96, depthWrite: false });
        return new K.Mesh(new K.Plane(3.6, 3.6 * (c.height / c.width)), mat);
      };
      const loadingPlaque = makeLoadingPlaque();
      loadingPlaque.name = "rush-maq-loading";
      loadingPlaque.position.set(0, 2.35, 3.45);
      room.add(loadingPlaque);
      let maqSettled = false;
      let maqReady = false;
      let maqSparklePlayed = false;
      let maqSparkleActive = false;
      let wasInRushRoom = false;
      let maqCheckedOnEnter = false;
      const dropLoadingPlaque = () => {
        if (!loadingPlaque.parent) return;
        loadingPlaque.parent.remove(loadingPlaque);
        loadingPlaque.traverse((o) => {
          if (o.geometry && o.geometry.dispose) o.geometry.dispose();
          if (o.material) {
            if (o.material.map && o.material.map.dispose) o.material.map.dispose();
            if (o.material.dispose) o.material.dispose();
          }
        });
      };
      const makeFourPointStarGeo = (outerR, innerR) => {
        const verts = [0, 0, 0];
        const idx = [];
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          const r = i % 2 === 0 ? outerR : innerR;
          verts.push(Math.cos(a) * r, Math.sin(a) * r, 0);
          idx.push(0, i + 1, ((i + 1) % 8) + 1);
        }
        const geo = new K.Geo();
        geo.setAttribute("position", new K.Attr(new Float32Array(verts), 3));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        return geo;
      };
      // Placed in room-local coords strictly outside maqRoomBox (x:[-4.1,4.1], y:[0.99,6.13], z:[-1.32,3.22])
      const playRevealSparkle = () => {
        if (maqSparklePlayed || maqSparkleActive) return;
        maqSparklePlayed = true;
        maqSparkleActive = true;
        const g = new K.Group();
        g.name = "rush-maq-sparkle";
        const spGeo = makeFourPointStarGeo(0.28, 0.09);
        const spMat = new K.Basic({ color: 0xffc947, transparent: true, opacity: 0.98, depthWrite: false, side: 2 });
        const bits = [[-2.95, 4.55, 3.60], [0.0, 5.95, 3.50], [2.95, 4.75, 3.45]].map(([bx, by, bz]) => {
          const m = new K.Mesh(spGeo, spMat);
          m.position.set(bx, by, bz);
          g.add(m);
          return { m, by };
        });
        room.add(g);
        const t0 = performance.now();
        const dur = 650;
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / dur);
          spMat.opacity = (1 - k) * 0.98;
          bits.forEach(({ m, by }, i) => {
            m.position.y = by + k * (0.40 + i * 0.06);
            m.rotation.z = k * 0.65 * (i === 1 ? -1 : 1);
            const sc = 1.0 + Math.sin(k * Math.PI) * 0.40 - k * 0.45;
            m.scale.set(sc, sc, sc);
          });
          if (k < 1) {
            requestAnimationFrame(step);
          } else {
            maqSparkleActive = false;
            if (g.parent) g.parent.remove(g);
            if (spGeo.dispose) spGeo.dispose();
            if (spMat.dispose) spMat.dispose();
          }
        };
        requestAnimationFrame(step);
      };
      const fadeInMaquette = (mats) => {
        if (!mats.length) return;
        const t0 = performance.now();
        const dur = 300;
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / dur);
          const ease = k * (2 - k);
          mats.forEach((m) => { m.opacity = ease; });
          if (k < 1) {
            requestAnimationFrame(step);
          } else {
            mats.forEach((m) => {
              m.opacity = 1;
              m.transparent = false;
              m.needsUpdate = true;
            });
          }
        };
        requestAnimationFrame(step);
      };
      window.__checkRushMaq = () => {
        const tris = window.__rushMaqTris || 0;
        const ok = window.__rushMaqLoaded === true && window.__rushMaqErr === null && tris >= 15000;
        if (!ok) {
          console.error("[landmarks-v2] Rushmore maquette assertion failed:", { loaded: window.__rushMaqLoaded, tris, err: window.__rushMaqErr });
        }
        const res = { ok, loaded: window.__rushMaqLoaded, tris, err: window.__rushMaqErr };
        window.__rushMaqCheck = res;
        return res;
      };
      (async () => {
        try {
          if (typeof document !== "undefined" && document.readyState === "loading") {
            await new Promise((res) => document.addEventListener("DOMContentLoaded", res, { once: true }));
          }
          const loadAddons = window.__caLoadGltfAddons || (() => (window.__caGltfAddonsPromise = window.__caGltfAddonsPromise || Promise.all([
            import("./vendor/three/addons/loaders/GLTFLoader.js"),
            import("./vendor/three/addons/libs/meshopt_decoder.module.js")
          ]).catch((e) => { window.__caGltfAddonsPromise = null; throw e; })));
          const [{ GLTFLoader }, { MeshoptDecoder }] = await loadAddons();
          const loader = new GLTFLoader();
          loader.setMeshoptDecoder(MeshoptDecoder);
          const gltf = await new Promise((res, rej) => loader.load("assets/monuments/rushmore.glb", res, undefined, rej));
          const model = gltf.scene;
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
          model.traverse((o) => {
            if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
            const p = o.geometry.attributes.position;
            for (let i = 0; i < p.count; i++) {
              const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
              if (x < minX) minX = x; if (x > maxX) maxX = x;
              if (y < minY) minY = y; if (y > maxY) maxY = y;
              if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
            }
          });
          const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5, cz = (minZ + maxZ) * 0.5;
          const sx = Math.max(0.01, maxX - minX), sy = Math.max(0.01, maxY - minY);
          const sc = 8.2 / sx;
          let maqTris = 0;
          const maqMats = [];
          model.traverse((o) => {
            if (!o.isMesh || !o.geometry) return;
            const g = o.geometry;
            const pos = g.attributes.position;
            if (!g.attributes.normal) g.computeVertexNormals();
            const norm = g.attributes.normal;
            const n = pos.count;
            const sumX = new Float32Array(n), sumY = new Float32Array(n), sumZ = new Float32Array(n);
            const deg = new Uint16Array(n);
            const idx = g.index;
            const triC = idx ? Math.floor(idx.count / 3) : Math.floor(n / 3);
            maqTris += triC;
            const addE = (a, b) => { sumX[a] += pos.getX(b); sumY[a] += pos.getY(b); sumZ[a] += pos.getZ(b); deg[a]++; };
            for (let t = 0; t < triC; t++) {
              const a = idx ? idx.getX(t * 3) : t * 3;
              const b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
              const cc = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
              addE(a, b); addE(b, a); addE(b, cc); addE(cc, b); addE(cc, a); addE(a, cc);
            }
            const col = new Float32Array(n * 3);
            for (let i = 0; i < n; i++) {
              let ao = 0.92;
              if (deg[i] > 0) {
                const inv = 1 / deg[i];
                const dx = pos.getX(i) - sumX[i] * inv;
                const dy = pos.getY(i) - sumY[i] * inv;
                const dz = pos.getZ(i) - sumZ[i] * inv;
                const curv = dx * norm.getX(i) + dy * norm.getY(i) + dz * norm.getZ(i);
                ao = Math.max(0.56, Math.min(1.04, 0.91 + curv * 2.4));
              }
              col[i * 3] = 0.82 * ao;
              col[i * 3 + 1] = 0.56 * ao;
              col[i * 3 + 2] = 0.34 * ao;
            }
            const posArr = new Float32Array(n * 3);
            const normArr = new Float32Array(n * 3);
            for (let i = 0; i < n; i++) {
              posArr[i * 3] = pos.getX(i); posArr[i * 3 + 1] = pos.getY(i); posArr[i * 3 + 2] = pos.getZ(i);
              normArr[i * 3] = norm.getX(i); normArr[i * 3 + 1] = norm.getY(i); normArr[i * 3 + 2] = norm.getZ(i);
            }
            const kg = new K.Geo();
            kg.setAttribute("position", new K.Attr(posArr, 3));
            kg.setAttribute("normal", new K.Attr(normArr, 3));
            kg.setAttribute("color", new K.Attr(col, 3));
            if (idx) {
              const idxArr = new Uint32Array(idx.count);
              for (let i = 0; i < idx.count; i++) idxArr[i] = idx.getX(i);
              kg.setIndex(new K.Attr(idxArr, 1));
            }
            const kmMat = new K.Lambert({ color: 0xffffff, vertexColors: true, side: 2, transparent: true, opacity: 0 });
            maqMats.push(kmMat);
            const km = new K.Mesh(kg, kmMat);
            km.scale.setScalar(sc);
            km.position.set(-cx * sc, (sy * 0.5 - cy) * sc - 0.36, -cz * sc + 0.15);
            maqGroup.add(km);
          });
          dropLoadingPlaque();
          fadeInMaquette(maqMats);
          window.__rushMaqTris = maqTris;
          window.__rushMaqLoaded = true;
          maqReady = true;
          maqSettled = true;
          window.__checkRushMaq();
          if (room.visible) playRevealSparkle();
        } catch (err) {
          dropLoadingPlaque();
          window.__rushMaqTris = 0;
          window.__rushMaqLoaded = false;
          window.__rushMaqErr = String(err && err.stack || err);
          maqSettled = true;
          console.error("[landmarks-v2] Failed to load Rushmore GLTF maquette (__rushMaqLoaded=false):", err);
          window.__checkRushMaq();
          const fallback = buildRushmoreMaquette();
          fallback.position.set(0, 1.4, 0.05);
          maqGroup.add(fallback);
        }
      })();

      // Pointing-machine scaffolding frame + horizontal ruler + hanging brass plumb bob
      solid(timberDark, 0.18, 5.2, 0.18, -4.15, 2.6, 1.65);
      solid(timberDark, 0.18, 5.2, 0.18, 4.15, 2.6, 1.65);
      solid(timberDark, 8.5, 0.18, 0.18, 0, 5.15, 1.65);
      solid(brass, 7.8, 0.08, 0.08, 0, 4.65, 1.58);
      solid(steel, 0.04, 1.35, 0.04, -0.75, 4.00, 1.50);
      const plumb = new K.Mesh(new K.Cone(0.09, 0.24, 10), brass);
      plumb.position.set(-0.75, 3.28, 1.50);
      plumb.rotation.x = Math.PI;
      room.add(plumb);
      const maqPlaque = makePlaque("1:12 Sculptor's Maquette\nPointing Machine & Plumb Bob", 2.4);
      maqPlaque.position.set(0, 0.92, 2.35);
      room.add(maqPlaque);

      // Sculpted Head-Bust Plaster Casts on Timber Shelves (left & right midground)
      const plasterMat = new K.Lambert({ vertexColors: true });
      const dustSheetMat = new K.Lambert({ color: 0xf7f2e8, side: 2 });
      [-7.8, 7.8].forEach((sx) => {
        solid(timberDark, 0.16, 4.2, 3.6, sx, 2.1, -1.5);
        [1.1, 2.3, 3.5].forEach((sy) => {
          solid(timber, 0.85, 0.10, 3.5, sx + (sx < 0 ? 0.35 : -0.35), sy, -1.5);
        });
      });
      const headPlaster = [0.94, 0.92, 0.87];
      const headShade = [0.82, 0.80, 0.75];
      const bustGeo = mergeColoredParts([
        { geo: new K.Cyl(0.18, 0.22, 0.12, 10), x: 0, y: 0.06, z: 0, rgb: headShade },
        { geo: new K.Cyl(0.10, 0.14, 0.16, 10), x: 0, y: 0.18, z: 0, rgb: headPlaster },
        { geo: ell(0.18, 0.24, 0.20, 10, 8), x: 0, y: 0.38, z: 0, rgb: headPlaster },
        { geo: new K.Box(0.24, 0.07, 0.09), x: 0, y: 0.44, z: 0.14, rgb: headPlaster },
        { geo: new K.Box(0.06, 0.12, 0.10), x: 0, y: 0.37, z: 0.18, rgb: headPlaster },
        { geo: new K.Box(0.15, 0.10, 0.11), x: 0, y: 0.25, z: 0.12, rgb: headShade }
      ]);
      const castMesh = new K.Instanced(bustGeo, plasterMat, 12);
      castMesh.name = "rush-plaster-casts";
      castMesh.frustumCulled = false;
      const cMat = CA.captain.matrix.clone();
      let ci = 0;
      [-7.45, 7.45].forEach((cx) => {
        [1.15, 2.35].forEach((cy) => {
          [-2.6, -1.5, -0.4].forEach((cz) => {
            if (ci < 12) {
              cMat.makeRotationY(cx < 0 ? 0.5 : -0.5);
              cMat.setPosition(cx, cy, cz);
              castMesh.setMatrixAt(ci++, cMat);
            }
          });
        });
      });
      castMesh.instanceMatrix.needsUpdate = true;
      room.add(castMesh);

      // Timber & Steel Scaffolding Tower beside the Maquette (right midground)
      solid(steel, 0.08, 5.2, 0.08, 4.4, 2.6, -2.8);
      solid(steel, 0.08, 5.2, 0.08, 6.2, 2.6, -2.8);
      solid(steel, 0.08, 5.2, 0.08, 4.4, 2.6, -1.4);
      solid(steel, 0.08, 5.2, 0.08, 6.2, 2.6, -1.4);
      solid(timber, 2.1, 0.12, 1.6, 5.3, 2.4, -2.1);
      solid(timber, 2.1, 0.12, 1.6, 5.3, 4.2, -2.1);
      solid(steel, 0.04, 5.4, 0.04, 5.0, 5.9, -2.1);
      solid(steel, 0.04, 5.4, 0.04, 5.7, 5.9, -2.1);
      solid(timberDark, 1.1, 0.10, 0.55, 5.35, 3.2, -2.1);

      // Soft rounded studio stools & draped plaster mounds at outer sides (unobstructed foreground)
      [[-6.4, 5.4], [6.4, 5.2]].forEach(([dx, dz]) => {
        const base = new K.Mesh(new K.Cyl(0.55, 0.62, 0.52, 12), timberDark);
        base.position.set(dx, 0.26, dz);
        room.add(base);
        const drape = new K.Mesh(new K.Sphere(0.58, 12, 8), dustSheetMat);
        drape.scale.set(1.05, 0.72, 0.95);
        drape.position.set(dx, 0.68, dz);
        room.add(drape);
      });

      // Low rounded Sculptor's Plaster Cart (far right)
      solid(timber, 1.9, 0.10, 1.05, 5.6, 0.62, 3.6);
      solid(timberDark, 0.08, 0.52, 0.08, 4.75, 0.34, 3.15);
      solid(timberDark, 0.08, 0.52, 0.08, 6.45, 0.34, 3.15);
      solid(timberDark, 0.08, 0.52, 0.08, 4.75, 0.34, 4.05);
      solid(timberDark, 0.08, 0.52, 0.08, 6.45, 0.34, 4.05);
      const clayMound = new K.Mesh(new K.Cyl(0.28, 0.34, 0.44, 12), dustSheetMat);
      clayMound.position.set(5.3, 0.89, 3.6);
      room.add(clayMound);
      const bucket = new K.Mesh(new K.Cyl(0.24, 0.19, 0.38, 12), steel);
      bucket.position.set(6.0, 0.86, 3.6);
      room.add(bucket);

      // Sculptor's Workbench (left foreground) with mallets, chisels & calipers
      solid(timber, 3.2, 0.12, 1.3, -4.8, 0.92, 4.0);
      [[-6.2, 3.45], [-3.4, 3.45], [-6.2, 4.55], [-3.4, 4.55]].forEach((l) => solid(timberDark, 0.14, 0.9, 0.14, l[0], 0.45, l[1]));
      solid(timberDark, 0.36, 0.18, 0.20, -5.4, 1.08, 4.0);
      solid(timber, 0.07, 0.07, 0.46, -5.4, 1.05, 4.25);
      solid(steel, 0.04, 0.04, 0.48, -4.6, 1.01, 3.95);
      solid(brass, 0.32, 0.03, 0.32, -3.9, 1.01, 4.0);
      const benchPlaque = makePlaque("Sculptor's Workbench\nMallets, Chisels & Calipers", 2.0);
      benchPlaque.position.set(-4.8, 1.45, 3.4);
      benchPlaque.rotation.y = 0.45;
      room.add(benchPlaque);

      // Large Archival Carving Photo on North Wall + Framed Side Wall Photos
      const bigPhoto = makePhotoCanvas("Carving Mount Rushmore · 1927–1941", "400+ Workers in Bosun's Chairs · Black Hills, SD", "#d4cbbd", (g) => {
        g.fillStyle = "#8a96a3"; g.fillRect(16, 16, 352, 95);
        g.fillStyle = "#6c6862";
        g.beginPath(); g.moveTo(16, 198); g.lineTo(75, 72); g.lineTo(155, 58); g.lineTo(240, 64); g.lineTo(315, 78); g.lineTo(368, 198); g.fill();
        [105, 165, 225, 285].forEach((fx) => {
          g.fillStyle = "#b8b2a8"; g.fillRect(fx - 16, 86, 32, 42);
          g.strokeStyle = "#2b2118"; g.lineWidth = 2; g.beginPath(); g.moveTo(fx, 50); g.lineTo(fx, 145); g.stroke();
        });
      });
      bigPhoto.scale.set(2.1, 1.9, 1);
      bigPhoto.position.set(-6.2, 4.4, -16.5);
      room.add(bigPhoto);

      const p1 = makePhotoCanvas("1927 Mountain Survey", "Black Hills, South Dakota", "#d7c9b0", (g) => {
        g.fillStyle = "#8a9ba8"; g.fillRect(16, 16, 352, 110);
        g.fillStyle = "#5c544a";
        g.beginPath(); g.moveTo(16, 198); g.lineTo(110, 90); g.lineTo(205, 128); g.lineTo(295, 72); g.lineTo(368, 198); g.fill();
      });
      p1.position.set(-11.65, 3.8, 1.2);
      p1.rotation.y = Math.PI / 2;
      room.add(p1);

      const p2 = makePhotoCanvas("Pointing Machine", "1 Inch = 1 Foot Scale", "#ded0b8", (g) => {
        g.strokeStyle = "#4a321e"; g.lineWidth = 6;
        g.strokeRect(80, 46, 224, 130);
        g.beginPath(); g.moveTo(192, 46); g.lineTo(192, 160); g.stroke();
        g.fillStyle = "#c89b3c"; g.beginPath(); g.arc(192, 162, 10, 0, Math.PI * 2); g.fill();
      });
      p2.position.set(11.65, 3.8, 1.2);
      p2.rotation.y = -Math.PI / 2;
      room.add(p2);

      // North Wall: Hall of Records Granite Vault & Titanium Chest
      solid(graniteDark, 5.6, 5.2, 0.8, 4.2, 2.6, -15.8);
      solid(brass, 3.4, 3.8, 0.25, 4.2, 2.1, -15.3);
      solid(brass, 1.5, 0.85, 0.9, 4.2, 0.55, -13.6);
      const vaultPlaque = makePlaque("Hall of Records Vault\nFounding Documents Archive", 2.4);
      vaultPlaque.position.set(4.2, 4.4, -15.0);
      room.add(vaultPlaque);

      // Guide NPC: Gutzon Borglum in sculptor apron (right beside entry spawn)
      const guide = buildMergedGuide({
        coat: [0.36, 0.28, 0.22],
        pants: [0.32, 0.30, 0.28],
        apron: [0.76, 0.64, 0.48],
        hat: [0.42, 0.32, 0.22],
        mustache: true
      });
      guide.position.set(3.8, 0, 5.8);
      guide.rotation.y = -0.55;
      guide.scale.setScalar(1.08);
      room.add(guide);

      addLight(0xfff0d6, 1.85, 22, -3.5, 5.6, 2.2);
      addLight(0xffcf88, 1.35, 28, 0, 7.6, 2);
      addLight(0xffe5b8, 1.25, 24, 0, 6.5, -11);

      addSpot("read", -2.2, 7.2, "E · Read the passage");
      addSpot("maquette", 0, 3.0, "E · Inspect the 1:12 maquette", (openNote) => {
        openNote("1:12 Scale Studio Model", "Every 1 inch on this sculpted plaster model equaled 1 foot on the granite mountain. Workers lowered plumb bobs from the wooden frame above to mark exact drill depths.", "maquette");
      }, "maquette");
      addSpot("workbench", -5.2, 2.8, "E · Inspect the Sculptor's Tools", (openNote) => {
        openNote("Carving Tools & Pointing", "Sculptors used mallets, pneumatic drills, steel chisels, and brass calipers to carve 450,000 tons of Black Hills granite without damaging the facial planes.", "workbench");
      }, "workbench");
      addSpot("vault", 4.2, -11.5, "E · Open the Hall of Records", (openNote) => {
        openNote("Hall of Records", "Carved into the canyon wall behind Lincoln's head, the Hall of Records holds porcelain-enamel panels inscribed with the Declaration of Independence and the U.S. Constitution.", "vault");
      }, "vault");
      addSpot("out", 4.8, 12.2, "E · Leave the studio");

      return function animate(now) {
        guide.position.y = Math.sin(now * 0.0022) * 0.03;
        if (loadingPlaque.parent && loadingPlaque.material) {
          loadingPlaque.material.opacity = 0.78 + 0.18 * Math.sin(now * 0.004);
        }
        const inRoom = !!room.visible;
        if (inRoom && !wasInRushRoom) {
          if (maqSettled && !maqCheckedOnEnter) {
            maqCheckedOnEnter = true;
            window.__checkRushMaq();
          }
          if (maqReady && !maqSparklePlayed) {
            playRevealSparkle();
          }
        }
        wasInRushRoom = inRoom;
      };
    }
  });

  // 2. Liberty Bell — Independence Hall Assembly Chamber
  window.BellInterior = makeRoomModule({
    id: "bell",
    monumentId: "bell",
    title: "Independence Hall",
    guideName: "Hall Ranger, Independence Hall",
    doorZ: 1.5,
    doorColor: 0x8d3b2e,
    ox: 23000,
    oz: 23000,
    spawnX: 2.3,
    spawnZ: 8.4,
    camX: 1.15,
    camY: 2.55,
    camZ: 6.1,
    lookX: 0.05,
    lookY: 2.25,
    lookZ: 1.8,
    width: 22,
    depth: 30,
    height: 8.8,
    passage: "In Philadelphia's Independence Hall, delegates debated and adopted the Declaration of Independence in July 1776. Hanging above the chamber's wooden yoke, the bronze Liberty Bell—cast in 1753—bears the famous words: 'Proclaim LIBERTY throughout all the Land unto all the Inhabitants thereof.' After a crack grew wider in 1846, the bell was retired from regular ringing, becoming a lasting symbol of American freedom.",
    questions: [
      {
        fact: "The Liberty Bell was cast in 1753 and stands in Philadelphia.",
        q: "Which city is home to Independence Hall and the Liberty Bell?",
        choices: ["Philadelphia", "St. Louis", "Boston", "San Francisco"],
        answer: 0,
        explanation: "Independence Hall and the Liberty Bell are in Philadelphia, Pennsylvania.",
        practice: { q: "In what year was the Liberty Bell cast?", choices: ["1753", "1884", "1927"], answer: 0 }
      },
      {
        fact: "Its inscription reads 'Proclaim LIBERTY throughout all the Land.'",
        q: "What word does the Liberty Bell's inscription proclaim throughout all the land?",
        choices: ["Liberty", "Victory", "Gold"],
        answer: 0,
        explanation: "The inscription says 'Proclaim LIBERTY throughout all the Land unto all the Inhabitants thereof.'",
        practice: { q: "What was adopted inside Independence Hall in July 1776?", choices: ["The Declaration of Independence", "The Erie Canal", "The Transcontinental Railroad"], answer: 0 }
      },
      {
        fact: "A growing crack stopped the Liberty Bell from regular ringing in 1846.",
        q: "Why was the Liberty Bell retired from regular ringing?",
        choices: ["A crack in the bronze grew wider", "It was moved to South Dakota", "It melted in the sun"],
        answer: 0,
        explanation: "The crack grew wider in 1846, so the bell was retired from regular ringing.",
        practice: { q: "What metal is the Liberty Bell made of?", choices: ["Bronze", "Pine wood", "Granite"], answer: 0 }
      }
    ],
    build({ room, solid, addLight, addSpot }) {
      const brick = new K.Lambert({ color: 0x9c4534 });
      const cream = new K.Lambert({ color: 0xf2ead9 });
      const oak = new K.Lambert({ color: 0x6e472b });
      const oakDark = new K.Lambert({ color: 0x4a2e1b });
      const baize = new K.Lambert({ color: 0x1f6b43 });
      const bronze = new K.Standard({ color: 0xb67b3c, roughness: 0.34, metalness: 0.72 });
      const brass = new K.Standard({ color: 0xe6bc5a, roughness: 0.28, metalness: 0.82 });
      const iron = new K.Standard({ color: 0x26282b, roughness: 0.5, metalness: 0.7 });
      const winGlass = new K.Basic({ color: 0xffeec2 });
      const parchment = new K.Lambert({ color: 0xf4e4c2 });

      // Shell: wide-plank oak floor, Georgian brick walls, cream wainscot & tall multi-pane arched Georgian windows
      solid(oak, 22, 0.3, 30, 0, -0.15, 0);
      solid(cream, 22, 0.35, 30, 0, 8.8, 0);
      solid(brick, 22, 8.8, 0.45, 0, 4.4, 15);
      solid(brick, 22, 8.8, 0.45, 0, 4.4, -15);
      solid(brick, 0.45, 8.8, 30, -11, 4.4, 0);
      solid(brick, 0.45, 8.8, 30, 11, 4.4, 0);
      solid(cream, 21.4, 2.2, 0.14, 0, 1.1, -14.7);
      solid(cream, 0.14, 2.2, 29.4, -10.7, 1.1, 0);
      solid(cream, 0.14, 2.2, 29.4, 10.7, 1.1, 0);

      const rugRed = new K.Lambert({ color: 0x7e2420 });
      const rugGold = new K.Lambert({ color: 0xdab264 });
      solid(rugGold, 9.8, 0.02, 14.2, 0, 0.01, 1.4);
      solid(rugRed, 9.0, 0.03, 13.4, 0, 0.02, 1.4);

      [-5.5, 1.5, 7.5].forEach((wz) => {
        [-1, 1].forEach((side) => {
          const wx = side * 10.62;
          const mx = side * 10.52;
          solid(winGlass, 0.1, 2.8, 2.0, wx, 3.6, wz);
          const arch = new K.Mesh(new K.Circle(1.0, 16, 0, Math.PI), winGlass);
          arch.position.set(wx, 5.0, wz);
          arch.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
          room.add(arch);
          const archFrame = new K.Mesh(new K.Torus(1.02, 0.08, 6, 16, Math.PI), cream);
          archFrame.position.set(mx, 5.0, wz);
          archFrame.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
          room.add(archFrame);
          // Georgian cream muntin grid
          solid(cream, 0.14, 3.0, 0.14, mx, 3.6, wz - 1.02);
          solid(cream, 0.14, 3.0, 0.14, mx, 3.6, wz + 1.02);
          solid(cream, 0.14, 0.16, 2.2, mx, 2.2, wz);
          solid(cream, 0.14, 0.12, 2.2, mx, 5.0, wz);
          solid(cream, 0.1, 2.8, 0.06, mx, 3.6, wz - 0.34);
          solid(cream, 0.1, 2.8, 0.06, mx, 3.6, wz + 0.34);
          for (let wy = 2.9; wy <= 4.4; wy += 0.75) {
            solid(cream, 0.1, 0.06, 2.0, mx, wy, wz);
          }
        });
      });

      // Centerpiece: Large Hero Liberty Bell brought forward, centered at eye height, clear of yoke posts
      solid(brick, 6.2, 0.36, 5.4, 0, 0.18, 1.8);
      solid(brass, 6.35, 0.08, 5.55, 0, 0.38, 1.8);
      const bellGroup = new K.Group();
      bellGroup.position.set(0, 0.42, 1.8);
      bellGroup.scale.setScalar(1.72);
      bellGroup.name = "bell-centerpiece";
      room.add(bellGroup);

      [-1.65, 1.65].forEach((px) => {
        const post = new K.Mesh(new K.Box(0.22, 2.75, 0.22), oakDark);
        post.position.set(px, 1.375, 0);
        bellGroup.add(post);
      });
      const topBeam = new K.Mesh(new K.Box(3.7, 0.28, 0.36), oakDark);
      topBeam.position.set(0, 2.75, 0);
      bellGroup.add(topBeam);

      const bellSwing = new K.Group();
      bellSwing.position.set(0, 2.58, 0);
      bellGroup.add(bellSwing);
      const yokeBlock = new K.Mesh(new K.Box(1.18, 0.32, 0.46), oak);
      yokeBlock.position.set(0, -0.04, 0);
      bellSwing.add(yokeBlock);
      [-0.34, 0.34].forEach((sx) => {
        const strap = new K.Mesh(new K.Box(0.08, 0.40, 0.50), iron);
        strap.position.set(sx, -0.04, 0);
        bellSwing.add(strap);
      });
      const bellMesh = new K.Mesh(buildBellGeo(), bronze);
      bellMesh.position.set(0, -0.14, 0);
      bellMesh.name = "bell-lathe";
      bellSwing.add(bellMesh);

      // Legible inscribed brass band facing +Z toward viewer
      const bandCanvas = document.createElement("canvas");
      bandCanvas.width = 1024; bandCanvas.height = 128;
      const bg = bandCanvas.getContext("2d");
      bg.fillStyle = "#f2ca63"; bg.fillRect(0, 0, 1024, 128);
      bg.fillStyle = "#8a5a1a"; bg.fillRect(0, 0, 1024, 8); bg.fillRect(0, 120, 1024, 8);
      bg.fillStyle = "#221004"; bg.font = "bold 17px Georgia, serif"; bg.textAlign = "center"; bg.textBaseline = "middle";
      bg.fillText("PROCLAIM LIBERTY THROUGHOUT ALL THE LAND", 512, 64);
      const bandTex = new K.CanvasTex(bandCanvas);
      bandTex.colorSpace = "srgb";
      bandTex.needsUpdate = true;
      const band = new K.Mesh(new K.Cyl(0.588, 0.618, 0.24, 32, 1, true), new K.Lambert({ map: bandTex }));
      band.position.set(0, -0.58, 0);
      band.rotation.y = Math.PI;
      bellSwing.add(band);

      const clapper = new K.Mesh(new K.Sphere(0.14, 10, 8), bronze);
      clapper.position.set(0, -1.84, 0);
      bellSwing.add(clapper);

      // Continuous jagged crack widening smoothly from shoulder down to the flared lip
      const crackMat = new K.Basic({ color: 0x160a06 });
      const crackPts = [
        [0.02, -0.84, 0.63, 0.028],
        [0.08, -1.04, 0.67, 0.038],
        [0.02, -1.24, 0.72, 0.050],
        [0.10, -1.44, 0.80, 0.065],
        [0.03, -1.66, 0.94, 0.080],
        [0.09, -1.88, 1.12, 0.098],
        [0.06, -2.06, 1.18, 0.112]
      ];
      for (let ci = 0; ci < crackPts.length - 1; ci++) {
        const [x0, y0, z0, w0] = crackPts[ci];
        const [x1, y1, z1, w1] = crackPts[ci + 1];
        const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
        const len = Math.hypot(dx, dy, dz) + 0.04;
        const seg = new K.Mesh(new K.Box((w0 + w1) * 0.5, len, 0.06), crackMat);
        seg.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
        const dir = new K.Vector3(dx, dy, dz).normalize();
        seg.quaternion.setFromUnitVectors(new K.Vector3(0, 1, 0), dir);
        bellSwing.add(seg);
      }

      const bellPlaque = makePlaque("The Liberty Bell · 1753\nProclaim LIBERTY throughout all the Land", 2.2);
      bellPlaque.position.set(2.25, 1.10, 4.2);
      bellPlaque.rotation.y = -0.22;
      room.add(bellPlaque);

      // Brass Stanchions & Velvet Ropes around Bell Dais
      const stanchions = new K.Instanced(new K.Cyl(0.055, 0.08, 0.92, 8), brass, 8);
      stanchions.name = "bell-stanchions";
      stanchions.frustumCulled = false;
      const sMat = CA.captain.matrix.clone();
      [[-3.3, 4.6], [-1.1, 4.6], [1.1, 4.6], [3.3, 4.6], [-3.3, 2.2], [3.3, 2.2], [-3.3, -1.0], [3.3, -1.0]].forEach((p, idx) => {
        sMat.makeScale(1, 1, 1);
        sMat.setPosition(p[0], 0.46, p[1]);
        stanchions.setMatrixAt(idx, sMat);
      });
      stanchions.instanceMatrix.needsUpdate = true;
      room.add(stanchions);
      solid(rugRed, 6.6, 0.06, 0.06, 0, 0.82, 4.6);

      // Rounded Glass Display Case (right foreground) with 1776 Declaration Parchment
      const caseGlass = new K.Basic({ color: 0xcfeef0, transparent: true, opacity: 0.18, depthWrite: false });
      const dCase = new K.Group();
      dCase.position.set(4.5, 0, 2.8);
      [
        [new K.Cyl(0.88, 0.96, 1.05, 18), oakDark, 0.52],
        [new K.Cyl(0.92, 0.92, 0.08, 18), brass, 1.08],
        [new K.Cyl(0.82, 0.82, 0.92, 18), caseGlass, 1.56],
        [new K.Cyl(0.86, 0.86, 0.07, 18), brass, 2.04],
        [new K.Box(0.74, 0.05, 0.56), parchment, 1.15]
      ].forEach(([g, m, py]) => {
        const part = new K.Mesh(g, m);
        part.position.set(0, py, 0);
        dCase.add(part);
      });
      room.add(dCase);

      // Delegate Assembly Tables (Center + 2 Flanking Tables) with Green Baize, Parchment, Candlesticks & Windsor Chairs
      const chairGeo = buildWindsorChair();
      const chairMesh = new K.Instanced(chairGeo, new K.Lambert({ vertexColors: true }), 12);
      chairMesh.name = "bell-chairs";
      chairMesh.frustumCulled = false;
      let ci = 0;
      const mat4 = CA.captain.matrix.clone();
      const addTable = (tx, tz, tw, td) => {
        solid(oak, tw, 0.14, td, tx, 0.85, tz);
        [[-tw / 2 + 0.25, -td / 2 + 0.2], [tw / 2 - 0.25, -td / 2 + 0.2], [-tw / 2 + 0.25, td / 2 - 0.2], [tw / 2 - 0.25, td / 2 - 0.2]].forEach((l) => {
          solid(oakDark, 0.14, 0.8, 0.14, tx + l[0], 0.4, tz + l[1]);
        });
        solid(baize, tw - 0.25, 0.04, td - 0.25, tx, 0.94, tz);
        solid(parchment, 0.72, 0.02, 0.52, tx - 0.5, 0.97, tz);
        solid(brass, 0.14, 0.22, 0.14, tx + 0.85, 1.06, tz - 0.1);
        [-1.1, 1.1].forEach((cx) => {
          if (ci < 12) {
            mat4.makeRotationY(0);
            mat4.setPosition(tx + cx, 0, tz + td / 2 + 0.55);
            chairMesh.setMatrixAt(ci++, mat4);
          }
          if (ci < 12) {
            mat4.makeRotationY(Math.PI);
            mat4.setPosition(tx + cx, 0, tz - td / 2 - 0.55);
            chairMesh.setMatrixAt(ci++, mat4);
          }
        });
      };
      addTable(0, -7.8, 4.2, 1.7);
      addTable(-5.6, -7.8, 3.2, 1.5);
      addTable(5.6, -7.8, 3.2, 1.5);
      chairMesh.count = ci;
      chairMesh.instanceMatrix.needsUpdate = true;
      room.add(chairMesh);

      // George Washington's Rising-Sun Speaker's Chair on Raised Dais (North Wall)
      solid(oakDark, 4.2, 0.38, 2.8, 0, 0.19, -12.6);
      solid(oak, 1.5, 0.12, 1.0, 0, 1.12, -11.9);
      solid(baize, 1.3, 0.04, 0.82, 0, 1.20, -11.9);
      solid(oak, 0.95, 0.12, 0.75, 0, 0.82, -13.1); // chair seat
      solid(oakDark, 0.95, 1.55, 0.12, 0, 1.62, -13.45); // tall back
      const sunDisc = new K.Mesh(new K.Circle(0.28, 16, 0, Math.PI), brass);
      sunDisc.position.set(0, 2.38, -13.38);
      room.add(sunDisc);
      const sunPlaque = makePlaque("Rising-Sun Speaker's Chair\nGeorge Washington Presided Here · 1787", 2.4);
      sunPlaque.position.set(0, 3.25, -13.4);
      room.add(sunPlaque);

      // Guide NPC (right beside entry spawn)
      const guide = buildMergedGuide({
        coat: [0.16, 0.24, 0.44],
        pants: [0.82, 0.78, 0.68],
        hat: [0.22, 0.20, 0.24]
      });
      guide.position.set(4.8, 0, 4.6);
      guide.rotation.y = -0.62;
      guide.scale.setScalar(1.08);
      room.add(guide);

      addLight(0xffdfb0, 1.55, 28, 0, 7.2, 0);
      addLight(0xffd090, 1.3, 24, 0, 6.2, -10);
      addLight(0xffe8c4, 1.1, 18, 4, 4.5, 4);

      let ringUntil = 0;
      addSpot("read", -2.2, 6.2, "E · Read the passage");
      addSpot("ring", 0, 2.5, "E · Ring the Liberty Bell", (openNote) => {
        ringUntil = performance.now() + 3600;
        if (CA.tone) CA.tone(528, 0, 0.7, "triangle", 0.08);
        openNote("The Liberty Bell (1753)", "You give the bell a gentle ceremonial tap! Cast in 1753 for the Pennsylvania State House, it rang to summon lawmakers and celebrate liberty before its 1846 crack.", "ring");
      }, "ring");
      addSpot("table", 0, -5.6, "E · Inspect the Assembly Table", (openNote) => {
        openNote("1776 Assembly Room", "Around green-baize tables just like this one, delegates from the thirteen colonies debated and signed the Declaration of Independence in the summer of 1776.", "table");
      }, "table");
      addSpot("risingsun", 0, -10.5, "E · Inspect the Rising-Sun Chair", (openNote) => {
        openNote("Washington's Rising-Sun Chair", "Benjamin Franklin remarked at the 1787 Constitutional Convention that the carved half-sun on George Washington's chair was 'a rising and not a setting sun.'", "risingsun");
      }, "risingsun");
      addSpot("out", 4.5, 11.0, "E · Leave Independence Hall");

      return function animate(now) {
        guide.position.y = Math.sin(now * 0.0022) * 0.03;
        if (now < ringUntil) {
          bellSwing.rotation.z = Math.sin(now * 0.012) * 0.16;
        } else {
          bellSwing.rotation.z *= 0.9;
        }
      };
    }
  });
})();
