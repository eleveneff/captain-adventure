/* Captain Adventure Phase 1A.1 — Standalone SceneManager Lifecycle Core (hardened).
   Greenfield, zero-visual-change lifecycle core for WebGL2 subsystems.
   - UMD/global window.CACore + CommonJS module.exports (classic <script> safe)
   - SceneManager: register, mount, pause, resume, update(clampedDt), dispose, disposeAll
   - Centralized per-scene lifecycle registry: listeners, timers, intervals, rAF, cleanup hooks
   - bfcache recovery hooks: pagehide / pageshow (only resumes scenes paused by pagehide)
   - Shared guards: REDUCED_MOTION_MQ, reducedMotion, motionPaused, isMuted, clampDt, disposeObjectGpu
   Strictly WebGL2 / Three.js compatible (NO WebGPU). */
(function (root) {
  "use strict";

  var MAX_DT = 0.05;
  var TEXTURE_SLOTS = [
    "map",
    "alphaMap",
    "emissiveMap",
    "bumpMap",
    "normalMap",
    "roughnessMap",
    "metalnessMap",
    "aoMap",
    "envMap",
    "lightMap",
    "specularMap",
    "displacementMap",
    "gradientMap",
    "matcap",
    "clearcoatMap",
    "clearcoatRoughnessMap",
    "clearcoatNormalMap",
    "sheenColorMap",
    "sheenRoughnessMap",
    "transmissionMap",
    "thicknessMap"
  ];

  var _warnTs = {};
  function _warnOnce(tag, err) {
    var now = Date.now();
    if (_warnTs[tag] && now - _warnTs[tag] < 10000) return;
    _warnTs[tag] = now;
    if (typeof console !== "undefined" && typeof console.warn === "function") {
      console.warn(tag, err);
    }
  }

  function getWin(opts) {
    if (opts && opts.window) return opts.window;
    if (root && typeof root === "object") return root;
    if (typeof window !== "undefined") return window;
    if (typeof globalThis !== "undefined") return globalThis;
    return null;
  }

  function getDoc(opts) {
    if (opts && opts.document) return opts.document;
    var w = getWin(opts);
    if (w && w.document) return w.document;
    if (typeof document !== "undefined") return document;
    return null;
  }

  function getCAState(w) {
    try {
      var CA = w && w.CaptainAdventure;
      if (CA && typeof CA.state === "function") return CA.state() || null;
    } catch (err) {
      _warnOnce("ca-core:state", err);
    }
    return null;
  }

  var _initWin = getWin();
  var REDUCED_MOTION_MQ = null;
  if (_initWin && typeof _initWin.matchMedia === "function") {
    try {
      REDUCED_MOTION_MQ = _initWin.matchMedia("(prefers-reduced-motion: reduce)");
    } catch (err) {
      _warnOnce("ca-core:initMQ", err);
      REDUCED_MOTION_MQ = null;
    }
  }

  function clampDt(dt, maxDt) {
    var limit = typeof maxDt === "number" && Number.isFinite(maxDt) && maxDt >= 0 ? maxDt : MAX_DT;
    if (typeof dt !== "number" || !Number.isFinite(dt) || dt <= 0) return 0;
    return dt > limit ? limit : dt;
  }

  function expDrag(value, rate, dt, maxDt) {
    var v = typeof value === "number" && Number.isFinite(value) ? value : 0;
    var r = typeof rate === "number" && Number.isFinite(rate) && rate > 0 ? rate : 0;
    var d = clampDt(dt, maxDt);
    return v * Math.exp(-r * d);
  }

  function steerRamp(current, target, dt, attack, release, maxDt) {
    var c = typeof current === "number" && Number.isFinite(current) ? current : 0;
    var t = typeof target === "number" && Number.isFinite(target) ? target : 0;
    var atk = typeof attack === "number" && Number.isFinite(attack) && attack > 0 ? attack : 14;
    var rel = typeof release === "number" && Number.isFinite(release) && release > 0 ? release : 20;
    var d = clampDt(dt, maxDt);
    var k = Math.abs(t) > Math.abs(c) ? atk : rel;
    return c + (t - c) * (1 - Math.exp(-k * d));
  }

  var _burstTimer = null;
  function rewardBurst(label, opts) {
    var text = typeof label === "string" ? label.trim() : "";
    if (!text) return false;
    var o = opts || {};
    var d = getDoc(o);
    if (!d || !d.body || typeof d.createElement !== "function") return false;
    var rm = reducedMotion(o);
    var tone = o.tone === "check" ? "check" : o.tone === "quiz" ? "quiz" : "boost";
    var bg = tone === "check" ? "rgba(12,74,110,0.92)" : tone === "quiz" ? "rgba(20,83,45,0.92)" : "rgba(14,34,70,0.92)";
    var border = tone === "check" ? "#38bdf8" : tone === "quiz" ? "#4ade80" : "#ffcb42";
    var color = tone === "check" ? "#e0f2fe" : tone === "quiz" ? "#dcfce7" : "#fff8e8";
    var el = typeof d.getElementById === "function" ? d.getElementById("ca-reward-burst") : null;
    if (!el) {
      el = d.createElement("div");
      el.id = "ca-reward-burst";
      if (el.setAttribute) {
        el.setAttribute("role", "status");
        el.setAttribute("aria-live", "polite");
      }
      el.style.cssText = [
        "position:fixed",
        "top:286px",
        "left:50%",
        "z-index:60",
        "pointer-events:none",
        "font:900 18px/1.2 'Trebuchet MS',system-ui,sans-serif",
        "letter-spacing:0.04em",
        "padding:8px 18px",
        "border-radius:999px",
        "border:3px solid #ffcb42",
        "box-shadow:0 8px 22px rgba(6,16,36,0.38)",
        "white-space:nowrap",
        "opacity:0",
        "transform:translateX(-50%)"
      ].join(";");
      d.body.appendChild(el);
    }
    el.textContent = text;
    el.style.background = bg;
    el.style.borderColor = border;
    el.style.color = color;
    el.style.transition = rm ? "none" : "opacity 160ms ease, transform 160ms ease";
    el.style.opacity = "1";
    el.style.transform = rm ? "translateX(-50%)" : "translateX(-50%) scale(1.06)";
    var w = getWin(o);
    var ct = w && typeof w.clearTimeout === "function" ? w.clearTimeout.bind(w) : clearTimeout;
    var st = w && typeof w.setTimeout === "function" ? w.setTimeout.bind(w) : setTimeout;
    if (_burstTimer != null) {
      try { ct(_burstTimer); } catch (err) { _warnOnce("ca-core:burstClear", err); }
      _burstTimer = null;
    }
    var ms = typeof o.duration === "number" && Number.isFinite(o.duration) && o.duration > 0 ? o.duration : 780;
    _burstTimer = st(function () {
      _burstTimer = null;
      if (el && el.style) {
        el.style.opacity = "0";
        el.style.transform = "translateX(-50%)";
      }
    }, ms);
    return true;
  }

  function reducedMotion(opts) {
    var o = opts || {};
    if (o.reduceMotion === true) return true;
    var w = getWin(o);
    var d = getDoc(o);
    if (w && w.CAReduceMotion === true) return true;
    var st = getCAState(w);
    if (st && st.reduceMotion === true) return true;
    if (d && d.body && d.body.classList && typeof d.body.classList.contains === "function") {
      if (d.body.classList.contains("ca-reduce-motion")) return true;
    }
    if (w && typeof w.matchMedia === "function") {
      try {
        var mq = w.matchMedia("(prefers-reduced-motion: reduce)");
        if (mq && mq.matches === true) return true;
      } catch (err) {
        _warnOnce("ca-core:matchMedia", err);
      }
    } else if (REDUCED_MOTION_MQ && REDUCED_MOTION_MQ.matches === true) {
      return true;
    }
    return false;
  }

  function motionPaused(opts) {
    var o = opts || {};
    var w = getWin(o);
    var d = getDoc(o);
    if (d && d.hidden === true) return true;
    if (w && w.__videoPause) return true;
    return reducedMotion(o);
  }

  function isMuted(opts) {
    var o = opts || {};
    if (typeof o.muted === "boolean") return o.muted;
    var w = getWin(o);
    if (w && w.CASfx && typeof w.CASfx.muted === "function") {
      try {
        if (w.CASfx.muted() === true) return true;
        return false;
      } catch (err) {
        _warnOnce("ca-core:sfxMuted", err);
      }
    }
    var st = getCAState(w);
    if (st && st.sound === false) return true;
    return false;
  }

  function _isShared(obj) {
    return !!(obj && obj.userData && obj.userData.shared === true);
  }

  function _isDisposed(obj) {
    return !!(obj && obj.userData && obj.userData.__caDisposed === true);
  }

  function _markDisposed(obj) {
    if (!obj || typeof obj !== "object") return;
    if (!obj.userData || typeof obj.userData !== "object") {
      obj.userData = {};
    }
    obj.userData.__caDisposed = true;
  }

  function _disposeTexture(tex, stats, seenRes, opts) {
    if (!tex || typeof tex !== "object" || seenRes.has(tex)) return;
    seenRes.add(tex);
    if (_isShared(tex)) {
      stats.skippedShared++;
      return;
    }
    if (_isDisposed(tex)) {
      stats.skippedDisposed++;
      return;
    }
    var ud = tex.userData;
    if (ud && typeof ud.__caRelease === "function") {
      try {
        ud.__caRelease(tex);
        stats.released++;
      } catch (err) {
        _warnOnce("ca-core:releaseTex", err);
      }
      return;
    }
    var cacheKey = ud && ud.__v82CacheKey ? ud.__v82CacheKey : null;
    if (cacheKey) {
      if (opts && typeof opts.onReleaseTexture === "function") {
        try {
          opts.onReleaseTexture(tex, cacheKey);
          stats.released++;
        } catch (err) {
          _warnOnce("ca-core:onReleaseTex", err);
        }
      } else {
        stats.skippedShared++;
      }
      return;
    }
    if (opts && typeof opts.onReleaseTexture === "function") {
      try {
        if (opts.onReleaseTexture(tex, null) === true) {
          stats.released++;
          return;
        }
      } catch (err) {
        _warnOnce("ca-core:onReleaseTex", err);
      }
    }
    if (typeof tex.dispose === "function") {
      try {
        tex.dispose();
        _markDisposed(tex);
        stats.textures++;
      } catch (err) {
        _warnOnce("ca-core:disposeTex", err);
      }
    }
  }

  function _disposeUniformValue(val, stats, seenRes, opts) {
    if (!val || typeof val !== "object") return;
    if (Array.isArray(val)) {
      for (var k = 0; k < val.length; k++) {
        _disposeUniformValue(val[k], stats, seenRes, opts);
      }
      return;
    }
    if (val.isTexture === true) {
      _disposeTexture(val, stats, seenRes, opts);
      return;
    }
    if (typeof val.dispose === "function") {
      if (seenRes.has(val)) return;
      seenRes.add(val);
      if (_isShared(val)) {
        stats.skippedShared++;
        return;
      }
      if (_isDisposed(val)) {
        stats.skippedDisposed++;
        return;
      }
      try {
        val.dispose();
        _markDisposed(val);
        stats.other++;
      } catch (err) {
        _warnOnce("ca-core:disposeUniform", err);
      }
    }
  }

  function _disposeMaterial(mat, stats, seenRes, opts) {
    if (!mat || typeof mat !== "object" || seenRes.has(mat)) return;
    seenRes.add(mat);
    if (_isShared(mat)) {
      stats.skippedShared++;
      return;
    }
    if (_isDisposed(mat)) {
      stats.skippedDisposed++;
      return;
    }
    for (var i = 0; i < TEXTURE_SLOTS.length; i++) {
      var slot = TEXTURE_SLOTS[i];
      if (mat[slot]) _disposeTexture(mat[slot], stats, seenRes, opts);
    }
    if (mat.uniforms && typeof mat.uniforms === "object") {
      var uKeys = Object.keys(mat.uniforms);
      for (var j = 0; j < uKeys.length; j++) {
        var u = mat.uniforms[uKeys[j]];
        if (u && u.value !== undefined) {
          _disposeUniformValue(u.value, stats, seenRes, opts);
        }
      }
    }
    if (typeof mat.dispose === "function") {
      try {
        mat.dispose();
        _markDisposed(mat);
        stats.materials++;
      } catch (err) {
        _warnOnce("ca-core:disposeMat", err);
      }
    }
  }

  function disposeObjectGpu(obj, opts) {
    var o = opts || {};
    var disposeSharedChildren = o.disposeSharedChildren === true;
    var stats = {
      geometries: 0,
      materials: 0,
      textures: 0,
      other: 0,
      released: 0,
      skippedShared: 0,
      skippedDisposed: 0
    };
    if (!obj || typeof obj !== "object") return stats;

    var seenNodes = typeof WeakSet === "function" ? new WeakSet() : new Set();
    var seenRes = typeof WeakSet === "function" ? new WeakSet() : new Set();
    var stack = [obj];

    while (stack.length > 0) {
      var node = stack.pop();
      if (!node || typeof node !== "object" || seenNodes.has(node)) continue;
      seenNodes.add(node);

      if (_isShared(node)) {
        stats.skippedShared++;
        if (!disposeSharedChildren) continue;
      } else if (_isDisposed(node)) {
        stats.skippedDisposed++;
      } else {
        var touched = false;
        var geo = node.geometry;
        if (geo && typeof geo === "object" && !seenRes.has(geo)) {
          seenRes.add(geo);
          if (_isShared(geo)) {
            stats.skippedShared++;
          } else if (_isDisposed(geo)) {
            stats.skippedDisposed++;
          } else if (typeof geo.dispose === "function") {
            try {
              geo.dispose();
              _markDisposed(geo);
              stats.geometries++;
              touched = true;
            } catch (err) {
              _warnOnce("ca-core:disposeGeo", err);
            }
          }
        }

        var mat = node.material;
        if (Array.isArray(mat)) {
          for (var i = 0; i < mat.length; i++) {
            _disposeMaterial(mat[i], stats, seenRes, o);
          }
          touched = true;
        } else if (mat) {
          _disposeMaterial(mat, stats, seenRes, o);
          touched = true;
        }

        if (node.isInstancedMesh && typeof node.dispose === "function") {
          try {
            node.dispose();
            stats.other++;
            touched = true;
          } catch (err) {
            _warnOnce("ca-core:disposeInstanced", err);
          }
        }

        if (touched || node.isMesh || node.isPoints || node.isLine || node.isInstancedMesh) {
          _markDisposed(node);
        }
      }

      if (Array.isArray(node.children)) {
        for (var c = node.children.length - 1; c >= 0; c--) {
          var child = node.children[c];
          if (child && typeof child === "object" && !seenNodes.has(child)) {
            stack.push(child);
          }
        }
      }
    }

    return stats;
  }

  function createRegistry(opts) {
    var o = opts || {};
    var w = getWin(o);
    var listeners = [];
    var timeouts = new Set();
    var intervals = new Set();
    var rafs = new Set();
    var objects = [];
    var cleanups = [];
    var disposed = false;

    function _setTimeoutFn() {
      if (w && typeof w.setTimeout === "function") return w.setTimeout.bind(w);
      return setTimeout;
    }
    function _clearTimeoutFn() {
      if (w && typeof w.clearTimeout === "function") return w.clearTimeout.bind(w);
      return clearTimeout;
    }
    function _setIntervalFn() {
      if (w && typeof w.setInterval === "function") return w.setInterval.bind(w);
      return setInterval;
    }
    function _clearIntervalFn() {
      if (w && typeof w.clearInterval === "function") return w.clearInterval.bind(w);
      return clearInterval;
    }
    function _rafFn() {
      if (w && typeof w.requestAnimationFrame === "function") return w.requestAnimationFrame.bind(w);
      if (typeof requestAnimationFrame === "function") return requestAnimationFrame;
      return null;
    }
    function _cafFn() {
      if (w && typeof w.cancelAnimationFrame === "function") return w.cancelAnimationFrame.bind(w);
      if (typeof cancelAnimationFrame === "function") return cancelAnimationFrame;
      return null;
    }

    function addEventListener(target, type, handler, options) {
      if (disposed || !target || typeof target.addEventListener !== "function" || !type || typeof handler !== "function") {
        return function noop() {};
      }
      target.addEventListener(type, handler, options);
      var rec = { target: target, type: type, handler: handler, options: options, active: true };
      listeners.push(rec);
      return function unlisten() {
        if (!rec.active) return;
        rec.active = false;
        if (typeof rec.target.removeEventListener === "function") {
          try {
            rec.target.removeEventListener(rec.type, rec.handler, rec.options);
          } catch (err) {
            _warnOnce("ca-core:removeListener", err);
          }
        }
      };
    }

    function trackTimeout(fn, ms) {
      if (disposed || typeof fn !== "function") return null;
      var id;
      var st = _setTimeoutFn();
      id = st(function () {
        timeouts.delete(id);
        if (!disposed) fn();
      }, ms);
      timeouts.add(id);
      return id;
    }

    function clearTrackedTimeout(id) {
      if (id == null) return;
      timeouts.delete(id);
      var ct = _clearTimeoutFn();
      try {
        ct(id);
      } catch (err) {
        _warnOnce("ca-core:clearTimeout", err);
      }
    }

    function trackInterval(fn, ms) {
      if (disposed || typeof fn !== "function") return null;
      var si = _setIntervalFn();
      var id = si(function () {
        if (!disposed) fn();
      }, ms);
      intervals.add(id);
      return id;
    }

    function clearTrackedInterval(id) {
      if (id == null) return;
      intervals.delete(id);
      var ci = _clearIntervalFn();
      try {
        ci(id);
      } catch (err) {
        _warnOnce("ca-core:clearInterval", err);
      }
    }

    function trackRaf(fn) {
      if (disposed || typeof fn !== "function") return null;
      var raf = _rafFn();
      if (!raf) return null;
      var id;
      id = raf(function (ts) {
        rafs.delete(id);
        if (!disposed) fn(ts);
      });
      rafs.add(id);
      return id;
    }

    function cancelTrackedRaf(id) {
      if (id == null) return;
      rafs.delete(id);
      var caf = _cafFn();
      if (!caf) return;
      try {
        caf(id);
      } catch (err) {
        _warnOnce("ca-core:cancelRaf", err);
      }
    }

    function trackObject(obj) {
      if (disposed || !obj) return obj;
      objects.push(obj);
      return obj;
    }

    function track(fn) {
      if (disposed || typeof fn !== "function") return;
      cleanups.push(fn);
    }

    function stats() {
      var activeListeners = 0;
      for (var i = 0; i < listeners.length; i++) {
        if (listeners[i].active) activeListeners++;
      }
      return {
        listeners: activeListeners,
        timeouts: timeouts.size,
        intervals: intervals.size,
        rafs: rafs.size,
        objects: objects.length,
        cleanups: cleanups.length,
        disposed: disposed
      };
    }

    function dispose() {
      if (disposed) return false;
      disposed = true;

      for (var i = listeners.length - 1; i >= 0; i--) {
        var rec = listeners[i];
        if (!rec.active) continue;
        rec.active = false;
        if (typeof rec.target.removeEventListener === "function") {
          try {
            rec.target.removeEventListener(rec.type, rec.handler, rec.options);
          } catch (err) {
            _warnOnce("ca-core:disposeListener", err);
          }
        }
      }
      listeners.length = 0;

      var ct = _clearTimeoutFn();
      timeouts.forEach(function (id) {
        try {
          ct(id);
        } catch (err) {
          _warnOnce("ca-core:disposeTimeout", err);
        }
      });
      timeouts.clear();

      var ci = _clearIntervalFn();
      intervals.forEach(function (id) {
        try {
          ci(id);
        } catch (err) {
          _warnOnce("ca-core:disposeInterval", err);
        }
      });
      intervals.clear();

      var caf = _cafFn();
      if (caf) {
        rafs.forEach(function (id) {
          try {
            caf(id);
          } catch (err) {
            _warnOnce("ca-core:disposeRaf", err);
          }
        });
      }
      rafs.clear();

      for (var k = objects.length - 1; k >= 0; k--) {
        disposeObjectGpu(objects[k], o);
      }
      objects.length = 0;

      for (var c = cleanups.length - 1; c >= 0; c--) {
        try {
          cleanups[c]();
        } catch (err) {
          _warnOnce("ca-core:disposeCleanup", err);
        }
      }
      cleanups.length = 0;
      return true;
    }

    return {
      addEventListener: addEventListener,
      on: addEventListener,
      setTimeout: trackTimeout,
      clearTimeout: clearTrackedTimeout,
      setInterval: trackInterval,
      clearInterval: clearTrackedInterval,
      requestAnimationFrame: trackRaf,
      cancelAnimationFrame: cancelTrackedRaf,
      trackObject: trackObject,
      track: track,
      stats: stats,
      dispose: dispose,
      isDisposed: function () { return disposed; }
    };
  }

  function SceneManager(opts) {
    var o = opts || {};
    var w = getWin(o);
    var d = getDoc(o);
    var maxDt = typeof o.maxDt === "number" && Number.isFinite(o.maxDt) && o.maxDt >= 0 ? o.maxDt : MAX_DT;
    var scenes = new Map();
    var activeId = null;
    var bfcacheAttached = false;

    function _onPageHide() {
      scenes.forEach(function (entry, id) {
        if (entry.mounted && !entry.disposed && !entry.paused) {
          entry.bfcachePaused = true;
          pause(id);
        }
      });
    }

    function _onPageShow(evt) {
      if (evt && evt.persisted === false) return;
      scenes.forEach(function (entry, id) {
        if (entry.mounted && !entry.disposed && entry.bfcachePaused) {
          entry.bfcachePaused = false;
          resume(id);
        }
      });
    }

    function _hasMountedScenes() {
      var found = false;
      scenes.forEach(function (entry) {
        if (entry.mounted && !entry.disposed) found = true;
      });
      return found;
    }

    function _attachBfcache() {
      if (bfcacheAttached || !w || typeof w.addEventListener !== "function") return;
      w.addEventListener("pagehide", _onPageHide);
      w.addEventListener("pageshow", _onPageShow);
      bfcacheAttached = true;
    }

    function _detachBfcache() {
      if (!bfcacheAttached || !w || typeof w.removeEventListener !== "function") return;
      try {
        w.removeEventListener("pagehide", _onPageHide);
        w.removeEventListener("pageshow", _onPageShow);
      } catch (err) {
        _warnOnce("ca-core:detachBfcache", err);
      }
      bfcacheAttached = false;
    }

    function _resolveId(id) {
      return id !== undefined && id !== null ? String(id) : activeId;
    }

    function register(id, scene) {
      if (typeof id !== "string" || !id.trim()) {
        throw new Error("SceneManager.register: scene id must be a non-empty string");
      }
      if (!scene || typeof scene !== "object") {
        throw new Error("SceneManager.register: scene '" + id + "' must be an object");
      }
      var existing = scenes.get(id);
      if (existing && existing.mounted && !existing.disposed) {
        dispose(id);
      }
      var entry = {
        id: id,
        scene: scene,
        registry: null,
        ctx: null,
        mounted: false,
        paused: false,
        disposed: false,
        bfcachePaused: false
      };
      scenes.set(id, entry);
      return entry;
    }

    function mount(id, ctx) {
      var entry = scenes.get(id);
      if (!entry) {
        throw new Error("SceneManager.mount: unknown scene '" + id + "'");
      }
      if (entry.mounted && !entry.disposed && !(ctx && ctx.force === true)) {
        activeId = id;
        return entry.ctx;
      }
      if (entry.mounted && !entry.disposed) {
        dispose(id);
      }

      var prevActiveId = activeId;
      _attachBfcache();
      var registryOpts = { window: w, document: d };
      if (typeof o.onReleaseTexture === "function") {
        registryOpts.onReleaseTexture = o.onReleaseTexture;
      }
      if (o.disposeSharedChildren === true) {
        registryOpts.disposeSharedChildren = true;
      }
      var registry = createRegistry(registryOpts);
      var mountCtx = Object.assign({}, ctx || {}, {
        id: id,
        manager: api,
        registry: registry,
        lifecycle: registry
      });

      entry.registry = registry;
      entry.ctx = mountCtx;
      entry.mounted = true;
      entry.paused = false;
      entry.disposed = false;
      entry.bfcachePaused = false;
      activeId = id;

      if (typeof entry.scene.mount === "function") {
        try {
          entry.scene.mount(mountCtx);
        } catch (err) {
          entry.mounted = false;
          entry.paused = false;
          entry.bfcachePaused = false;
          entry.ctx = null;
          if (entry.registry) {
            entry.registry.dispose();
            entry.registry = null;
          }
          if (activeId === id) {
            var prevEntry = prevActiveId && prevActiveId !== id ? scenes.get(prevActiveId) : null;
            activeId = (prevEntry && prevEntry.mounted && !prevEntry.disposed) ? prevActiveId : null;
          }
          if (!_hasMountedScenes()) {
            _detachBfcache();
          }
          throw err;
        }
      }
      return mountCtx;
    }

    function pause(id) {
      var targetId = _resolveId(id);
      if (!targetId) return false;
      var entry = scenes.get(targetId);
      if (!entry || !entry.mounted || entry.disposed || entry.paused) return false;
      entry.paused = true;
      var fn = typeof entry.scene.onPause === "function"
        ? entry.scene.onPause
        : (typeof entry.scene.pause === "function" ? entry.scene.pause : null);
      if (fn) {
        try {
          fn.call(entry.scene, entry.ctx);
        } catch (err) {
          _warnOnce("ca-core:onPause:" + targetId, err);
        }
      }
      return true;
    }

    function resume(id) {
      var targetId = _resolveId(id);
      if (!targetId) return false;
      var entry = scenes.get(targetId);
      if (!entry || !entry.mounted || entry.disposed || !entry.paused) return false;
      entry.paused = false;
      entry.bfcachePaused = false;
      var fn = typeof entry.scene.onResume === "function"
        ? entry.scene.onResume
        : (typeof entry.scene.resume === "function" ? entry.scene.resume : null);
      if (fn) {
        try {
          fn.call(entry.scene, entry.ctx);
        } catch (err) {
          _warnOnce("ca-core:onResume:" + targetId, err);
        }
      }
      return true;
    }

    function update(rawDt, id) {
      var targetId = _resolveId(id);
      if (!targetId) return 0;
      var entry = scenes.get(targetId);
      if (!entry || !entry.mounted || entry.disposed || entry.paused) return 0;
      var dt = clampDt(rawDt, maxDt);
      if (typeof entry.scene.update === "function") {
        entry.scene.update(dt, entry.ctx);
      }
      return dt;
    }

    function dispose(id) {
      var targetId = _resolveId(id);
      if (!targetId) return false;
      var entry = scenes.get(targetId);
      if (!entry || !entry.mounted || entry.disposed) return false;

      entry.disposed = true;
      entry.mounted = false;
      entry.paused = false;
      entry.bfcachePaused = false;

      var fn = typeof entry.scene.dispose === "function"
        ? entry.scene.dispose
        : (typeof entry.scene.onDispose === "function" ? entry.scene.onDispose : null);
      if (fn) {
        try {
          fn.call(entry.scene, entry.ctx);
        } catch (err) {
          _warnOnce("ca-core:dispose:" + targetId, err);
        }
      }
      if (entry.registry) {
        entry.registry.dispose();
        entry.registry = null;
      }
      if (activeId === targetId) {
        activeId = null;
      }
      if (!_hasMountedScenes()) {
        _detachBfcache();
      }
      return true;
    }

    function disposeAll() {
      var count = 0;
      scenes.forEach(function (entry, id) {
        if (entry.mounted && !entry.disposed) {
          if (dispose(id)) count++;
        }
      });
      activeId = null;
      _detachBfcache();
      return count;
    }

    var api = {
      register: register,
      mount: mount,
      pause: pause,
      resume: resume,
      update: update,
      dispose: dispose,
      disposeAll: disposeAll,
      getActiveId: function () { return activeId; },
      isMounted: function (id) {
        var e = scenes.get(id);
        return !!(e && e.mounted && !e.disposed);
      },
      isPaused: function (id) {
        var e = scenes.get(id);
        return !!(e && e.mounted && !e.disposed && e.paused);
      },
      isDisposed: function (id) {
        var e = scenes.get(id);
        return !!(e && e.disposed);
      },
      hasBfcacheHooks: function () { return bfcacheAttached; },
      getStats: function (id) {
        var targetId = _resolveId(id);
        var e = targetId ? scenes.get(targetId) : null;
        return e && e.registry ? e.registry.stats() : null;
      },
      list: function () { return Array.from(scenes.keys()); }
    };

    return api;
  }

  function createSceneManager(opts) {
    return SceneManager(opts);
  }

  var API = {
    VERSION: "1.1.0-phase1a1",
    MAX_DT: MAX_DT,
    REDUCED_MOTION_MQ: REDUCED_MOTION_MQ,
    SceneManager: SceneManager,
    createSceneManager: createSceneManager,
    createRegistry: createRegistry,
    clampDt: clampDt,
    expDrag: expDrag,
    steerRamp: steerRamp,
    rewardBurst: rewardBurst,
    reducedMotion: reducedMotion,
    motionPaused: motionPaused,
    isMuted: isMuted,
    disposeObjectGpu: disposeObjectGpu
  };

  if (root && typeof root === "object") {
    root.CACore = API;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  }
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
