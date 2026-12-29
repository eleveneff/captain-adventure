/* Shared enterable interior room runtime (pure-move extract from landmarks-v2.js; JOH-36). */
(function () {
  window.makeRoomModule = function makeRoomModule(cfg, deps) {
    const { CA, K, PAY_PERFECT, PAY_RETRY, state, award, esc } = deps;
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
    let cardStyle = null;
    let promptEl = null;
    let toastEl = null;
    let toastTimer = 0;
    let rafId = 0;
    let lastTs = 0;
    let paused = false;
    let pageHiddenPaused = false;
    let booted = false;
    let disposed = false;
    let actListener = null;
    let speaking = false;
    let savedFog = null;
    let savedExposure = null;
    let savedLights = [];
    let dustMotes = null;
    let dustBaseY = null;
    const spots = [];
    const lights = [];
    let animHook = null;

    function getCACore() {
      if (deps && deps.CACore && typeof deps.CACore === "object") return deps.CACore;
      if (window.CACore && typeof window.CACore === "object") return window.CACore;
      return null;
    }
    const core = getCACore();

    function makeFallbackRegistry() {
      const listeners = [];
      const timeouts = new Set();
      const intervals = new Set();
      const rafs = new Set();
      const cleanups = [];
      let dead = false;
      return {
        addEventListener(target, type, handler, options) {
          if (dead || !target || typeof target.addEventListener !== "function") return () => {};
          target.addEventListener(type, handler, options);
          const rec = { target, type, handler, options, active: true };
          listeners.push(rec);
          return () => {
            if (!rec.active) return;
            rec.active = false;
            if (typeof rec.target.removeEventListener === "function") rec.target.removeEventListener(rec.type, rec.handler, rec.options);
          };
        },
        setTimeout(fn, ms) {
          if (dead || typeof fn !== "function") return 0;
          const id = setTimeout(() => { timeouts.delete(id); if (!dead) fn(); }, ms);
          timeouts.add(id);
          return id;
        },
        clearTimeout(id) {
          if (!id) return;
          timeouts.delete(id);
          clearTimeout(id);
        },
        setInterval(fn, ms) {
          if (dead || typeof fn !== "function") return 0;
          const id = setInterval(() => { if (!dead) fn(); }, ms);
          intervals.add(id);
          return id;
        },
        clearInterval(id) {
          if (!id) return;
          intervals.delete(id);
          clearInterval(id);
        },
        requestAnimationFrame(fn) {
          if (dead || typeof fn !== "function" || typeof requestAnimationFrame !== "function") return 0;
          const id = requestAnimationFrame((ts) => { rafs.delete(id); if (!dead) fn(ts); });
          rafs.add(id);
          return id;
        },
        cancelAnimationFrame(id) {
          if (!id) return;
          rafs.delete(id);
          if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(id);
        },
        trackObject(obj) { return obj; },
        track(fn) { if (!dead && typeof fn === "function") cleanups.push(fn); },
        dispose() {
          if (dead) return false;
          dead = true;
          for (let i = listeners.length - 1; i >= 0; i--) {
            const rec = listeners[i];
            if (!rec.active) continue;
            rec.active = false;
            if (typeof rec.target.removeEventListener === "function") rec.target.removeEventListener(rec.type, rec.handler, rec.options);
          }
          listeners.length = 0;
          timeouts.forEach((id) => clearTimeout(id));
          timeouts.clear();
          intervals.forEach((id) => clearInterval(id));
          intervals.clear();
          if (typeof cancelAnimationFrame === "function") rafs.forEach((id) => cancelAnimationFrame(id));
          rafs.clear();
          for (let j = cleanups.length - 1; j >= 0; j--) {
            try { cleanups[j](); } catch (err) {
              if (typeof console !== "undefined" && console.warn) console.warn("room-runtime:cleanup", err);
            }
          }
          cleanups.length = 0;
          return true;
        }
      };
    }

    // disposeSharedChildren: true — this room exclusively owns its child exhibit/prop meshes
    // and procedural textures even when nested inside a group flagged userData.shared = true.
    const reg = (core && typeof core.createRegistry === "function")
      ? core.createRegistry({ window, document, disposeSharedChildren: true })
      : makeFallbackRegistry();

    function clampDt(dt, maxDt) {
      if (core && typeof core.clampDt === "function") return core.clampDt(dt, maxDt);
      const limit = typeof maxDt === "number" && Number.isFinite(maxDt) && maxDt >= 0 ? maxDt : 0.05;
      if (typeof dt !== "number" || !Number.isFinite(dt) || dt <= 0) return 0;
      return dt > limit ? limit : dt;
    }

    function isReducedMotion() {
      if (core && typeof core.reducedMotion === "function") {
        return core.reducedMotion({ window, document });
      }
      if (window.CAReduceMotion) return true;
      if (document.body && document.body.classList && document.body.classList.contains("ca-reduce-motion")) return true;
      try {
        if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) console.warn("room-runtime:matchMedia", err);
      }
      return false;
    }

    function isMotionPaused() {
      if (core && typeof core.motionPaused === "function") {
        return core.motionPaused({ window, document });
      }
      if (document && document.hidden === true) return true;
      if (window.__videoPause) return true;
      return isReducedMotion();
    }

    function isMuted() {
      if (core && typeof core.isMuted === "function") {
        return core.isMuted({ window });
      }
      try {
        if (window.CASfx && typeof window.CASfx.muted === "function" && window.CASfx.muted()) return true;
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) console.warn("room-runtime:isMuted", err);
      }
      return false;
    }

    function stopSpeech() {
      speaking = false;
      try {
        if (window.speechSynthesis && typeof window.speechSynthesis.cancel === "function") {
          window.speechSynthesis.cancel();
        }
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) console.warn("room-runtime:stopSpeech", err);
      }
      const btn = document.getElementById(cfg.id + "-read-aloud");
      if (btn) btn.textContent = isMuted() ? "Read aloud (Muted)" : "Read aloud";
    }

    function showToast(msg) {
      if (disposed) return;
      ensureCard();
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.style.display = "block";
      if (toastTimer) reg.clearTimeout(toastTimer);
      toastTimer = reg.setTimeout(() => {
        toastTimer = 0;
        if (toastEl) toastEl.style.display = "none";
      }, 2600);
    }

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
        o.intensity = o.intensity * 0.35;
      });
      if (room && !room.getObjectByName(cfg.id + "-p4-hemi") && window.THREE && window.THREE.HemisphereLight) {
        const p4Hemi = new window.THREE.HemisphereLight(0xfff3dc, 0xe2c79f, 0);
        p4Hemi.name = cfg.id + "-p4-hemi";
        room.add(p4Hemi);
      }
      if (room && !room.getObjectByName(cfg.id + "-p4-key") && window.THREE && window.THREE.DirectionalLight) {
        const p4Key = new window.THREE.DirectionalLight(0xffebd0, 0);
        const kp = Array.isArray(cfg.p4KeyPos) ? cfg.p4KeyPos : ((cfg.id === "rush" || cfg.monumentId === "rushmore") ? [10, 11, 5] : [7, 13, 8]);
        p4Key.position.set(kp[0], kp[1], kp[2]);
        p4Key.name = cfg.id + "-p4-key";
        p4Key.target.position.set(0, 0, 0); // room-local center = world (OX, 0, OZ)
        room.add(p4Key);
        room.add(p4Key.target);
      }
      if (room) {
        const p4Hemi = room.getObjectByName(cfg.id + "-p4-hemi");
        if (p4Hemi) p4Hemi.intensity = 0.95;
        const p4Key = room.getObjectByName(cfg.id + "-p4-key");
        if (p4Key) p4Key.intensity = 1.05;
      }
      if (CA.renderer) {
        savedExposure = CA.renderer.toneMappingExposure;
        CA.renderer.toneMapping = 4;
        CA.renderer.toneMappingExposure = 1.18;
        if ("outputColorSpace" in CA.renderer) CA.renderer.outputColorSpace = "srgb";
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
      savedFog = null;
      if (window.InteriorRoom && window.InteriorRoom.restoreMeshes) window.InteriorRoom.restoreMeshes(room);
      if (room) {
        const p4Hemi = room.getObjectByName(cfg.id + "-p4-hemi");
        if (p4Hemi) p4Hemi.intensity = 0;
        const p4Key = room.getObjectByName(cfg.id + "-p4-key");
        if (p4Key) p4Key.intensity = 0;
        room.visible = false;
      }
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
      cardStyle = document.createElement("style");
      cardStyle.textContent = `#${cfg.id}-pass{max-height:46vh;overflow-y:auto;padding-right:8px;margin:8px 0 12px}#${cfg.id}-card button{display:block;width:100%;margin:6px 0;padding:12px 12px;min-height:48px;border-radius:10px;border:2px solid #6d4c2f;background:#fff;text-align:left;font:16px/1.35 Georgia,serif}#${cfg.id}-card button:disabled{opacity:.5;cursor:not-allowed}#${cfg.id}-card .rm-next{width:auto;background:#6d4c2f;color:#fff}#${cfg.id}-card .rm-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}#${cfg.id}-card .rm-read{width:auto;background:#efe3cb;color:#3e2723}#${cfg.id}-card .rm-hint{width:auto;background:#2f5d34;color:#fff;border-color:#1e4422}#${cfg.id}-prompt{position:fixed;left:50%;top:18px;transform:translateX(-50%);background:rgba(20,51,107,.94);color:#fff;padding:8px 16px;border-radius:16px;border:3px solid #ffc83d;z-index:16;font:700 17px/1.25 Georgia,serif;display:none;max-width:min(460px,56vw);text-align:center;box-shadow:0 4px 12px rgba(0,0,0,.28)}#${cfg.id}-toast{position:fixed;left:50%;top:12px;transform:translateX(-50%);background:rgba(46,93,52,.94);color:#fff;padding:7px 14px;border-radius:14px;z-index:45;font:600 14px Georgia,serif;display:none;pointer-events:none}`;
      document.head.appendChild(cardStyle);
      document.body.appendChild(card);
      promptEl = document.createElement("div");
      promptEl.id = cfg.id + "-prompt";
      document.body.appendChild(promptEl);
      toastEl = document.createElement("div");
      toastEl.id = cfg.id + "-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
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
      stopSpeech();
      session = null;
      if (card) card.style.display = "none";
    }

    function openReading() {
      if (disposed) return;
      ensureCard();
      stopSpeech();
      session = { phase: "read", i: 0, first: [], second: false, hintUsed: {} };
      const hasSynth = !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
      const mutedNow = isMuted();
      const readDisabled = !hasSynth || mutedNow;
      const readLabel = mutedNow ? "Read aloud (Muted)" : "Read aloud";
      card.style.display = "block";
      card.innerHTML = `<div style="font-weight:800">${esc(cfg.guideName)}</div><div id="${cfg.id}-pass">${esc(cfg.passage)}</div><div class="rm-actions"><button type="button" class="rm-next" id="${cfg.id}-go">Questions</button><button type="button" class="rm-read" id="${cfg.id}-read-aloud"${readDisabled ? " disabled" : ""}>${readLabel}</button><button type="button" id="${cfg.id}-close" style="width:auto">Close</button></div>`;
      document.getElementById(cfg.id + "-go").onclick = () => { stopSpeech(); session.phase = "ask"; renderQ(); };
      const readBtn = document.getElementById(cfg.id + "-read-aloud");
      if (readBtn && !readDisabled) {
        readBtn.onclick = () => {
          if (speaking) { stopSpeech(); return; }
          if (isMuted()) { stopSpeech(); readBtn.disabled = true; readBtn.textContent = "Read aloud (Muted)"; return; }
          try {
            const u = new window.SpeechSynthesisUtterance(cfg.passage);
            u.onend = () => { speaking = false; const b = document.getElementById(cfg.id + "-read-aloud"); if (b) b.textContent = isMuted() ? "Read aloud (Muted)" : "Read aloud"; };
            u.onerror = () => { speaking = false; const b = document.getElementById(cfg.id + "-read-aloud"); if (b) b.textContent = isMuted() ? "Read aloud (Muted)" : "Read aloud"; };
            speaking = true;
            readBtn.textContent = "Stop reading";
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(u);
          } catch (err) {
            stopSpeech();
            if (typeof console !== "undefined" && console.warn) console.warn("room-runtime:readAloud", err);
          }
        };
      }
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
            else {
              session.second = true;
              showToast("Nice practice! Keep going.");
            }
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
      } else {
        gain = 0;
      }
      if (cfg.onFinish) cfg.onFinish();
      const paid = firstRound ? ` +${gain} coins. Your passport has a stamp.` : ` Replay pays 0 coins. You can practice the lesson again.`;
      const body = perfect ? "Three out of three on the first try." : "You worked through the lesson.";
      const stamp = firstRound ? `<div class="ca-passport-stamp" role="img" aria-label="Passport stamped">PASSPORT STAMPED</div>` : "";
      card.innerHTML = `<div style="font-weight:800">${esc(cfg.title)}</div>${stamp}<p>${body}${paid}</p><button type="button" class="rm-next" id="${cfg.id}-done">Done</button>`;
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
      const sx = OX - (cfg.spawnX != null ? cfg.spawnX : 2.6);
      const sz = OZ + (cfg.spawnZ != null ? cfg.spawnZ : D / 2 - 4.2);
      if (CA.setCam) CA.setCam(cfg.camX != null ? cfg.camX : 1.55, cfg.camY != null ? cfg.camY : 2.65, cfg.camZ != null ? cfg.camZ : 6.4);
      stand(sx, 0, sz, Math.PI - 0.28);
      if (CA.snapCamera) CA.snapCamera();
      stand(sx, 0, sz, Math.PI - 0.28);
      pin();
      return true;
    }

    function exit() {
      if (!inside || !doorWorld) return false;
      const back = doorWorld;
      inside = false;
      if (window.InteriorRoom) { window.InteriorRoom.rest(); if (window.InteriorRoom.stopHoldTimer) window.InteriorRoom.stopHoldTimer(); }
      dropDisk();
      showWorld();
      closeCard();
      showPrompt("");
      if (CA.setCam) CA.setCam(0, 7.4, 10);
      stand(back.x, back.y, back.z + 1.4, Math.atan2(-back.x, -back.z));
      if (CA.snapCamera) CA.snapCamera();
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
      if (e.key === "Escape" && (session || speaking)) {
        closeCard();
        return;
      }
      if (e.code !== "KeyE" && e.key !== "e" && e.key !== "E") return;
      if (session || (!nearDoor() && !nearestSpot())) return;
      e.preventDefault();
      e.stopPropagation();
      act();
    }

    function frame(dt) {
      const now = (typeof performance !== "undefined" && typeof performance.now === "function") ? performance.now() : Date.now();
      const stepDt = clampDt(dt != null ? dt : (lastTs ? (now - lastTs) / 1000 : 0.016));
      lastTs = now;
      const quiet = isMotionPaused();
      if (animHook) animHook(now, quiet, stepDt);
      if (inside && !quiet && dustMotes && dustBaseY && dustMotes.geometry && dustMotes.geometry.attributes && dustMotes.geometry.attributes.position) {
        const posAttr = dustMotes.geometry.attributes.position;
        const arr = posAttr.array;
        for (let i = 0; i < dustBaseY.length; i++) {
          arr[i * 3 + 1] = dustBaseY[i] + Math.sin(now * 0.0011 + i * 1.37) * 0.14;
        }
        posAttr.needsUpdate = true;
      }
      if (inside && CA.captain && room && Array.isArray(room.userData.propColliders)) {
        const cp = CA.captain.position;
        const pad = 0.42;
        const cols = room.userData.propColliders;
        for (let i = 0; i < cols.length; i++) {
          const c = cols[i];
          const minX = OX + c.min[0] - pad, maxX = OX + c.max[0] + pad;
          const minZ = OZ + c.min[2] - pad, maxZ = OZ + c.max[2] + pad;
          if (cp.x > minX && cp.x < maxX && cp.z > minZ && cp.z < maxZ) {
            const dl = cp.x - minX, dr = maxX - cp.x, db = cp.z - minZ, df = maxZ - cp.z;
            const m = Math.min(dl, dr, db, df);
            if (m === dl) cp.x = minX;
            else if (m === dr) cp.x = maxX;
            else if (m === db) cp.z = minZ;
            else cp.z = maxZ;
          }
        }
      }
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
        spots.forEach((st) => {
          if (st.clueId && st.marker) {
            window.InteriorRoom.pulseMarker(st.marker, now, window.InteriorRoom.hasClue(cfg.monumentId, st.clueId), { CACore: core });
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
        const m = window.InteriorRoom ? window.InteriorRoom.marker(K, room, lx, 0.06, lz, id === "out" ? 0x7dff9b : 0xffd23f, { kind: id }) : null;
        const st = { id, x: OX + lx, z: OZ + lz, label, onAct, clueId: clueId || null, marker: m };
        spots.push(st);
      };
      animHook = cfg.build({ room, solid, flush, addLight, addSpot, OX, OZ, W, D, H });
      flush();
      // Single optional draw call for warm floating lantern dust motes (reduced-motion-safe).
      if (window.THREE && window.THREE.Points && window.THREE.BufferGeometry && window.THREE.Float32BufferAttribute && window.THREE.PointsMaterial) {
        const moteCount = 16;
        const motePos = new Float32Array(moteCount * 3);
        dustBaseY = new Float32Array(moteCount);
        for (let i = 0; i < moteCount; i++) {
          const u = ((i * 73) % moteCount) / moteCount - 0.5;
          const v = ((i * 37) % moteCount) / moteCount - 0.5;
          motePos[i * 3] = u * (W * 0.72);
          dustBaseY[i] = 1.4 + ((i * 29) % 10) * Math.min(0.28, Math.max(0.12, (H - 2.0) * 0.08));
          motePos[i * 3 + 1] = dustBaseY[i];
          motePos[i * 3 + 2] = v * (D * 0.72);
        }
        const moteGeo = new window.THREE.BufferGeometry();
        moteGeo.setAttribute("position", new window.THREE.Float32BufferAttribute(motePos, 3));
        const moteMat = new window.THREE.PointsMaterial({ color: 0xffe9b5, size: 0.09, transparent: true, opacity: 0.30, depthWrite: false });
        dustMotes = new window.THREE.Points(moteGeo, moteMat);
        dustMotes.name = cfg.id + "-warm-motes";
        dustMotes.userData.packKeep = 1;
        room.add(dustMotes);
      }
      findDoor();
      booted = true;
      if (disposed || paused) return;
      startLoop();
    }

    function startLoop() {
      if (disposed || paused || rafId) return;
      rafId = reg.requestAnimationFrame(function loop() {
        rafId = 0;
        if (disposed || paused) return;
        try { frame(); } catch (err) {
          window["__" + cfg.id + "FrameErr"] = String(err && err.stack || err);
          window["__" + cfg.id + "Err"] = String(err && err.message || err);
        }
        if (!disposed && !paused) startLoop();
      });
    }

    function pause() {
      paused = true;
      if (rafId) {
        reg.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function resume() {
      if (disposed) return false;
      paused = false;
      lastTs = 0;
      if (booted) startLoop();
      return true;
    }

    const actBtn = document.getElementById("act");
    if (actBtn) {
      actListener = (e) => {
        if (!nearDoor() && !nearestSpot()) return;
        e.preventDefault();
        e.stopPropagation();
        act();
      };
      reg.addEventListener(actBtn, "click", actListener, true);
    }
    reg.addEventListener(document, "keydown", onKey, true);
    const onPageHide = () => {
      if (disposed) return;
      if (!paused) {
        pageHiddenPaused = true;
        pause();
      }
    };
    const onPageShow = () => {
      if (disposed) return;
      if (pageHiddenPaused) {
        pageHiddenPaused = false;
        resume();
      }
    };
    if (typeof window !== "undefined") {
      reg.addEventListener(window, "pagehide", onPageHide);
      reg.addEventListener(window, "pageshow", onPageShow);
    }

    const prevGround = window.__monumentGround;
    const ourGround = function (x, z) {
      if (inside && window.InteriorRoom) {
        return window.InteriorRoom.ground(x, z, {
          name: cfg.id, minX: OX - W / 2 + 0.8, maxX: OX + W / 2 - 0.8, minZ: OZ - D / 2 + 0.8, maxZ: OZ + D / 2 - 0.8, floor: 0, ceil: H, margin: 1.0
        });
      }
      return prevGround ? prevGround(x, z) : null;
    };
    window.__monumentGround = ourGround;

    const prevBefore = CA.scene.onBeforeRender;
    const ourBefore = function (renderer, scene, camera, target) {
      if (inside && scene === CA.scene) sealOutdoor();
      if (typeof prevBefore === "function") prevBefore.call(scene, renderer, scene, camera, target);
    };
    CA.scene.onBeforeRender = ourBefore;

    let waitReady = reg.setInterval(() => {
      if (disposed) {
        reg.clearInterval(waitReady);
        waitReady = 0;
        return;
      }
      if (typeof document !== "undefined" && document.hidden) return;
      if (CA.captain && CA.scene && CA.renderer && CA.walkCircles) {
        reg.clearInterval(waitReady);
        waitReady = 0;
        boot();
      }
    }, 60);

    function disposeMaterial(mat, seenTex) {
      if (!mat) return;
      ["map", "alphaMap", "emissiveMap", "bumpMap", "normalMap", "roughnessMap", "metalnessMap"].forEach((slot) => {
        const tex = mat[slot];
        if (tex && !seenTex.has(tex) && typeof tex.dispose === "function") {
          seenTex.add(tex);
          tex.dispose();
        }
      });
      if (typeof mat.dispose === "function") mat.dispose();
    }

    function dispose() {
      if (disposed) return false;
      disposed = true;
      paused = true;
      stopSpeech();
      if (rafId) {
        reg.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (waitReady) {
        reg.clearInterval(waitReady);
        waitReady = 0;
      }
      if (toastTimer) {
        reg.clearTimeout(toastTimer);
        toastTimer = 0;
      }
      if (inside) {
        inside = false;
        if (window.InteriorRoom) {
          window.InteriorRoom.rest();
          if (window.InteriorRoom.stopHoldTimer) window.InteriorRoom.stopHoldTimer();
        }
        dropDisk();
        showWorld();
      }
      session = null;
      actListener = null;
      reg.dispose();
      if (typeof cfg.onDispose === "function") {
        try {
          cfg.onDispose();
        } catch (err) {
          if (typeof console !== "undefined" && console.warn) console.warn("room-runtime:onDispose", err);
        }
      }
      if (room) {
        if (core && typeof core.disposeObjectGpu === "function") {
          // disposeSharedChildren: true — room owns child exhibit/prop meshes even under userData.shared groups.
          core.disposeObjectGpu(room, { disposeSharedChildren: true });
        } else {
          const seenMats = new Set();
          const seenTex = new Set();
          room.traverse((o) => {
            if (o.geometry && typeof o.geometry.dispose === "function") o.geometry.dispose();
            if (Array.isArray(o.material)) {
              o.material.forEach((m) => { if (m && !seenMats.has(m)) { seenMats.add(m); disposeMaterial(m, seenTex); } });
            } else if (o.material && !seenMats.has(o.material)) {
              seenMats.add(o.material);
              disposeMaterial(o.material, seenTex);
            }
          });
        }
        if (room.parent) room.parent.remove(room);
        room = null;
      }
      dustMotes = null;
      dustBaseY = null;
      if (window.__monumentGround === ourGround) window.__monumentGround = prevGround || null;
      if (CA.scene && CA.scene.onBeforeRender === ourBefore) CA.scene.onBeforeRender = prevBefore || null;
      if (card && card.parentNode) card.parentNode.removeChild(card);
      if (cardStyle && cardStyle.parentNode) cardStyle.parentNode.removeChild(cardStyle);
      if (promptEl && promptEl.parentNode) promptEl.parentNode.removeChild(promptEl);
      if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
      card = null; cardStyle = null; promptEl = null; toastEl = null;
      return true;
    }

    return {
      door: findDoor,
      enter,
      exit,
      pause,
      resume,
      update: frame,
      inside: () => inside,
      ownsPrompt: () => inside || nearDoor(),
      spots,
      openReading,
      isReducedMotion,
      isMotionPaused,
      isMuted,
      usesCACore: () => !!core,
      dispose,
      goSpot: (id) => {
        const st = spots.find((s) => s.id === id);
        if (!st || !inside) return false;
        stand(st.x, 0, st.z, Math.PI);
        pin();
        return true;
      }
    };
  };
})();
