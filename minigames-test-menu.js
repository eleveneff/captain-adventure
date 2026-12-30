/* JOH-147: Test-only "Minigames" menu behind ?stadium=1 or ?test=1.
 * Lightweight pure DOM/CSS overlay (zero extra WebGL canvases or drawImage blits).
 * With neither flag active, nothing is injected into the DOM and no listener runs.
 */
(function (root) {
  "use strict";

  function stadiumFlagOn() {
    if (root.CA_STADIUM_FLAG === true || root.CA_STADIUM_FLAG === "1") return true;
    if (root.CA_STADIUM_FLAG === false || root.CA_STADIUM_FLAG === "0") return false;
    try {
      var s = (root.location && typeof root.location.search === "string") ? root.location.search : "";
      return !!s && /(?:^|[?&])stadium=1(?:&|$)/.test(s);
    } catch (e) {
      if (root.console && root.console.warn) root.console.warn("mg-test:stadium-flag", e);
      return false;
    }
  }

  function testFlagOn() {
    try {
      var s = (root.location && typeof root.location.search === "string") ? root.location.search : "";
      return !!s && /(?:^|[?&])test=1(?:&|$)/.test(s);
    } catch (e) {
      if (root.console && root.console.warn) root.console.warn("mg-test:test-flag", e);
      return false;
    }
  }

  function enabled() {
    return stadiumFlagOn() || testFlagOn();
  }

  var state = {
    mounted: false,
    open: false,
    btn: null,
    overlay: null,
    style: null,
    listEl: null,
    closeBtn: null,
    keyHandler: null,
    snapshot: null,
    lastLaunchId: null
  };

  function getCA() {
    return root.CaptainAdventure || null;
  }

  function listGames() {
    var ca = getCA();
    var mg = ca && ca.mg;
    if (!mg || !mg.defs) return [];
    var ids = Array.isArray(mg.ids) && mg.ids.length ? mg.ids : Object.keys(mg.defs);
    var out = [];
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var def = mg.defs[id];
      if (!def) continue;
      out.push({
        id: id,
        launchId: id,
        subMode: null,
        title: def.title || id,
        emoji: def.emoji || "\uD83C\uDFAE"
      });
    }
    if (root.CABallgame && mg.defs.baseball) {
      out.push({
        id: "ballgame",
        launchId: "baseball",
        subMode: "ballgame",
        title: "Full Ballgame (9-inning)",
        emoji: "\u26BE"
      });
    }
    return out;
  }

  function captureSnapshot() {
    var ca = getCA();
    if (!ca) return null;
    var snap = {
      mode: ca.mode || "walk",
      x: null, y: null, z: null,
      rotY: null,
      camPos: null,
      saveJson: null,
      ls: null
    };
    /* Test play must leave saves untouched: keep a copy of the save object and localStorage. */
    try {
      if (typeof ca.state === "function" && ca.state()) snap.saveJson = JSON.stringify(ca.state());
    } catch (e) { snap.saveJson = null; }
    try {
      if (root.localStorage) {
        snap.ls = {};
        for (var li = 0; li < root.localStorage.length; li++) {
          var lk = root.localStorage.key(li);
          snap.ls[lk] = root.localStorage.getItem(lk);
        }
      }
    } catch (e) { snap.ls = null; }
    if (ca.captain && ca.captain.position) {
      snap.x = ca.captain.position.x;
      snap.y = ca.captain.position.y;
      snap.z = ca.captain.position.z;
    }
    if (ca.captain && ca.captain.rotation) {
      snap.rotY = ca.captain.rotation.y;
    }
    if (ca.cameraObj && ca.cameraObj.position) {
      snap.camPos = {
        x: ca.cameraObj.position.x,
        y: ca.cameraObj.position.y,
        z: ca.cameraObj.position.z
      };
    }
    state.snapshot = snap;
    return snap;
  }

  function restoreSnapshot(snap) {
    var target = snap || state.snapshot;
    var ca = getCA();
    state.snapshot = null;
    if (!target || !ca) return;
    if (ca.captain && ca.captain.position && target.x !== null && target.z !== null) {
      if (typeof ca.captain.position.set === "function") {
        ca.captain.position.set(target.x, target.y || 0, target.z);
      } else {
        ca.captain.position.x = target.x;
        ca.captain.position.y = target.y || 0;
        ca.captain.position.z = target.z;
      }
    }
    if (ca.captain && ca.captain.rotation && target.rotY !== null) {
      ca.captain.rotation.y = target.rotY;
    }
    if (ca.cameraObj && ca.cameraObj.position && target.camPos && typeof ca.cameraObj.position.set === "function") {
      ca.cameraObj.position.set(target.camPos.x, target.camPos.y, target.camPos.z);
    }
    if (typeof ca.snapCamera === "function") ca.snapCamera();
    restoreSave(target, ca);
  }

  function restoreSave(target, ca) {
    try {
      if (target.saveJson && typeof ca.state === "function" && ca.state()) {
        var live = ca.state();
        var saved = JSON.parse(target.saveJson);
        if (JSON.stringify(live) !== target.saveJson) {
          for (var k in live) {
            if (Object.prototype.hasOwnProperty.call(live, k)) delete live[k];
          }
          for (var sk in saved) {
            if (Object.prototype.hasOwnProperty.call(saved, sk)) live[sk] = saved[sk];
          }
        }
      }
    } catch (e) {
      if (root.console && root.console.warn) root.console.warn("mg-test:restore-save", e);
    }
    try {
      var ls = root.localStorage;
      if (target.ls && ls) {
        var changed = ls.length !== Object.keys(target.ls).length;
        for (var key in target.ls) {
          if (Object.prototype.hasOwnProperty.call(target.ls, key) && ls.getItem(key) !== target.ls[key]) changed = true;
        }
        if (changed) {
          var extra = [];
          for (var xi = 0; xi < ls.length; xi++) {
            var xk = ls.key(xi);
            if (!Object.prototype.hasOwnProperty.call(target.ls, xk)) extra.push(xk);
          }
          for (var ri = 0; ri < extra.length; ri++) ls.removeItem(extra[ri]);
          for (var wk in target.ls) {
            if (Object.prototype.hasOwnProperty.call(target.ls, wk) && ls.getItem(wk) !== target.ls[wk]) ls.setItem(wk, target.ls[wk]);
          }
        }
      }
    } catch (e) {
      if (root.console && root.console.warn) root.console.warn("mg-test:restore-storage", e);
    }
  }

  function clearInputs(reason) {
    if (root.CAInput && typeof root.CAInput.reset === "function") {
      root.CAInput.reset(reason);
    }
    var ca = getCA();
    if (ca && ca.keys) {
      for (var k in ca.keys) {
        if (Object.prototype.hasOwnProperty.call(ca.keys, k)) ca.keys[k] = false;
      }
    }
  }

  function isOpen() {
    return !!state.open;
  }

  function close() {
    if (!state.open && !root.__MG_TEST_MENU_OPEN) return false;
    state.open = false;
    root.__MG_TEST_MENU_OPEN = false;
    if (state.overlay && state.overlay.classList) state.overlay.classList.add("hidden");
    if (state.overlay && state.overlay.style) state.overlay.style.display = "none";
    if (state.keyHandler && root.removeEventListener) {
      root.removeEventListener("keydown", state.keyHandler, true);
    }
    state.keyHandler = null;
    clearInputs("mg-test-menu-close");
    return true;
  }

  function renderList() {
    var doc = root.document;
    if (!state.listEl || !doc) return;
    var games = listGames();
    state.listEl.innerHTML = "";
    for (var i = 0; i < games.length; i++) {
      (function (item) {
        var btn = doc.createElement("button");
        btn.type = "button";
        btn.className = "ca-mg-test-item";
        btn.setAttribute("data-mg-id", item.id);
        btn.textContent = item.emoji + " " + item.title;
        btn.addEventListener("click", function () {
          launch(item.id);
        });
        state.listEl.appendChild(btn);
      })(games[i]);
    }
  }

  function open() {
    if (!enabled()) return false;
    mount();
    if (!state.overlay) return false;
    clearInputs("mg-test-menu-open");
    renderList();
    state.open = true;
    root.__MG_TEST_MENU_OPEN = true;
    if (state.overlay.classList) state.overlay.classList.remove("hidden");
    if (state.overlay.style) state.overlay.style.display = "flex";
    if (!state.keyHandler && root.addEventListener) {
      state.keyHandler = function (ev) {
        if (!state.open) return;
        if (ev && ev.stopImmediatePropagation) ev.stopImmediatePropagation();
        if (ev && (ev.key === "Escape" || ev.code === "Escape")) {
          if (ev.preventDefault) ev.preventDefault();
          close();
        } else if (ev && ev.preventDefault) {
          ev.preventDefault();
        }
      };
      root.addEventListener("keydown", state.keyHandler, true);
    }
    return true;
  }

  function launch(id) {
    if (!enabled()) return false;
    var ca = getCA();
    var mg = ca && ca.mg;
    if (!mg || typeof mg.open !== "function") return false;
    var games = listGames();
    var entry = null;
    for (var i = 0; i < games.length; i++) {
      if (games[i].id === id) { entry = games[i]; break; }
    }
    if (!entry) return false;

    var snap = captureSnapshot();
    close();
    state.lastLaunchId = entry.id;

    var ok = mg.open(entry.launchId, {
      direct: true,
      freePlay: true,
      subMode: entry.subMode,
      onTestExit: function () { restoreSnapshot(snap); }
    });
    if (!ok) {
      restoreSnapshot(snap);
      return false;
    }

    if (typeof mg.start === "function") {
      mg.start(true);
    }

    if (entry.subMode === "ballgame" && root.CABallgame && mg.game) {
      var arc = (root.CASports && typeof root.CASports.ensureArcade === "function" && typeof ca.state === "function")
        ? root.CASports.ensureArcade(ca.state())
        : {};
      var clubs = (root.CASports && Array.isArray(root.CASports.CLUBS)) ? root.CASports.CLUBS : [];
      var team = arc.ballclub || "gulls";
      var visitor = arc.ballopp || "gladiators";
      mg.game._bgDisposed = false;
      mg.game.sim = root.CABallgame.create({
        seed: (Math.random() * 1e9) | 0,
        team: team,
        visitor: visitor,
        diff: (arc.diff && arc.diff.ballgame) || "easy"
      });
      mg.game.holdCount = true;
      mg.game.sim.cursor = Math.max(0, clubs.map(function (c) { return c.id; }).indexOf(team));
    }
    return true;
  }

  var STYLE_CSS = [
    "#ca-mg-test-btn{position:fixed;left:max(14px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));z-index:45;min-width:48px;min-height:48px;padding:0 16px;border-radius:999px;border:3px solid #ffd23f;background:#0d2748;color:#fff;font:800 15px/1 'Trebuchet MS',system-ui,sans-serif;cursor:pointer;touch-action:manipulation;box-shadow:0 4px 14px rgba(0,0,0,.4)}",
    "#ca-mg-test-menu{position:fixed;inset:0;z-index:75;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(7,13,24,.78);box-sizing:border-box;font-family:'Trebuchet MS',system-ui,sans-serif}",
    "#ca-mg-test-menu.hidden{display:none}",
    ".ca-mg-test-card{width:min(680px,calc(100vw - 32px));max-height:min(82vh,720px);display:flex;flex-direction:column;background:#e8f4ff;color:#0d2748;border:4px solid #1e88e5;border-radius:20px;padding:16px;box-shadow:0 18px 50px rgba(0,0,0,.5);box-sizing:border-box}",
    ".ca-mg-test-hdr{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}",
    ".ca-mg-test-hdr h2{margin:0;font-size:22px;font-weight:900}",
    ".ca-mg-test-note{margin:0 0 10px;font-size:13px;font-weight:700;color:#1e4a7a}",
    "#ca-mg-test-close{min-width:48px;min-height:48px;border:0;border-radius:999px;background:#0d2748;color:#fff;font:900 18px/1 inherit;cursor:pointer;touch-action:manipulation}",
    ".ca-mg-test-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;overflow-y:auto;-webkit-overflow-scrolling:touch;padding-right:4px}",
    "@media (max-width:560px){.ca-mg-test-list{grid-template-columns:1fr}}",
    ".ca-mg-test-item{min-width:48px;min-height:52px;width:100%;padding:10px 14px;border:2px solid #1e88e5;border-radius:14px;background:#fff;color:#0d2748;font:800 16px/1.2 inherit;text-align:left;cursor:pointer;touch-action:manipulation}",
    ".ca-mg-test-item:active{background:#d7ecff}"
  ].join("\n");

  function mount() {
    if (!enabled() || state.mounted) return false;
    var doc = root.document;
    if (!doc || !doc.body || !doc.head) return false;

    var style = doc.createElement("style");
    style.id = "ca-mg-test-style";
    style.textContent = STYLE_CSS;
    doc.head.appendChild(style);

    var btn = doc.createElement("button");
    btn.type = "button";
    btn.id = "ca-mg-test-btn";
    btn.textContent = "\uD83C\uDFAE Minigames";
    btn.setAttribute("aria-label", "Open test minigames menu");
    btn.addEventListener("click", function () {
      if (state.open) close(); else open();
    });
    doc.body.appendChild(btn);

    var overlay = doc.createElement("div");
    overlay.id = "ca-mg-test-menu";
    overlay.className = "hidden";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Test minigames menu");

    var card = doc.createElement("div");
    card.className = "ca-mg-test-card";

    var hdr = doc.createElement("div");
    hdr.className = "ca-mg-test-hdr";

    var title = doc.createElement("h2");
    title.textContent = "\uD83C\uDFAE Minigames (Test Menu)";

    var closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.id = "ca-mg-test-close";
    closeBtn.textContent = "\u2715";
    closeBtn.setAttribute("aria-label", "Close minigames menu");
    closeBtn.addEventListener("click", function () { close(); });

    var note = doc.createElement("p");
    note.className = "ca-mg-test-note";
    note.textContent = "Free direct play: 0 coin entry, 0 coin payout, saves untouched.";

    var listEl = doc.createElement("div");
    listEl.className = "ca-mg-test-list";

    hdr.appendChild(title);
    hdr.appendChild(closeBtn);
    card.appendChild(hdr);
    card.appendChild(note);
    card.appendChild(listEl);
    overlay.appendChild(card);
    overlay.addEventListener("click", function (ev) {
      if (ev && ev.target === overlay) close();
    });
    doc.body.appendChild(overlay);

    state.mounted = true;
    state.style = style;
    state.btn = btn;
    state.overlay = overlay;
    state.listEl = listEl;
    state.closeBtn = closeBtn;
    return true;
  }

  function dispose() {
    close();
    if (state.overlay && state.overlay.parentNode) state.overlay.parentNode.removeChild(state.overlay);
    if (state.btn && state.btn.parentNode) state.btn.parentNode.removeChild(state.btn);
    if (state.style && state.style.parentNode) state.style.parentNode.removeChild(state.style);
    state.mounted = false;
    state.overlay = null;
    state.btn = null;
    state.style = null;
    state.listEl = null;
    state.closeBtn = null;
    state.snapshot = null;
  }

  root.CATestMinigamesMenu = {
    enabled: enabled,
    isOpen: isOpen,
    open: open,
    close: close,
    launch: launch,
    listGames: listGames,
    mount: mount,
    dispose: dispose,
    getSnapshot: function () { return state.snapshot; }
  };

  // Strict flag gate: with neither ?stadium=1 nor ?test=1, return immediately with zero DOM/listener work.
  if (!enabled()) return;

  function boot() {
    if (!enabled()) return;
    if (getCA() && getCA().mg && root.document && root.document.body) {
      mount();
      return;
    }
    if (typeof root.setTimeout === "function") root.setTimeout(boot, 120);
  }

  if (root.document && root.document.readyState === "loading" && root.document.addEventListener) {
    root.document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})(typeof window !== "undefined" ? window : globalThis);
