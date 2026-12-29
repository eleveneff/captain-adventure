/* CASportsCore — shared sports contract skeleton + Field Goal core slice (JOH-128 PR 1).
 *
 * Feature flag (legacy stays default):
 *   - Browser query param: ?sports=core  (or ?sports=legacy)
 *   - Node / runtime env:  CA_SPORTS_IMPL=core  (or window.CA_SPORTS_IMPL = "core")
 *
 * PR 2 scope: CASportsCore skeleton + Field Goal + Gridiron.
 * Home Run / Ballgame (PR 3) stay on legacy until migrated.
 *
 * Strictly WebGL2 / 2D Canvas. Zero WebGPU APIs. Zero extra draw calls.
 */
(function (root) {
  "use strict";

  var MIGRATED = {
    fieldgoal: true,
    gridiron: true
  };

  function readQueryFlag() {
    try {
      var loc = root.location || (typeof window !== "undefined" ? window.location : null);
      if (!loc || !loc.search) return "";
      if (typeof URLSearchParams === "function") {
        return String(new URLSearchParams(loc.search).get("sports") || "").trim().toLowerCase();
      }
      var m = String(loc.search).match(/[?&]sports=([^&]+)/i);
      return m ? decodeURIComponent(m[1]).trim().toLowerCase() : "";
    } catch (e) {
      if (typeof console !== "undefined" && console.warn) console.warn("sports-core:query-flag", e);
      return "";
    }
  }

  function resolveImpl() {
    var explicit = root.CA_SPORTS_IMPL;
    if (explicit != null && String(explicit).trim() !== "") {
      var norm = String(explicit).trim().toLowerCase();
      return norm === "core" ? "core" : "legacy";
    }
    if (typeof process !== "undefined" && process.env && process.env.CA_SPORTS_IMPL) {
      return String(process.env.CA_SPORTS_IMPL).trim().toLowerCase() === "core" ? "core" : "legacy";
    }
    var q = readQueryFlag();
    if (q === "core") return "core";
    if (q === "legacy") return "legacy";
    return "legacy";
  }

  function isCore() {
    return resolveImpl() === "core";
  }

  function useCore(gameId) {
    return isCore() && !!MIGRATED[gameId];
  }

  function sports() {
    return root.CASports || null;
  }

  function warn(tag, e) {
    var S = sports();
    if (S && S.warnOnce) { S.warnOnce(tag, e); return; }
    if (typeof console !== "undefined" && console.warn) console.warn(tag, e);
  }

  function clampDt(dt) {
    var S = sports();
    return S && S.clampDt ? S.clampDt(dt) : Math.min(Math.max(0, Number(dt) || 0), 0.05);
  }

  function isHostPaused() {
    return !!(root.CaptainAdventure && root.CaptainAdventure.paused)
      || !!(typeof window !== "undefined" && window.CaptainAdventure && window.CaptainAdventure.paused);
  }

  function isVideoPaused() {
    return !!root.__videoPause || !!(typeof window !== "undefined" && window.__videoPause);
  }

  function isPaused() {
    return isHostPaused() || isVideoPaused();
  }

  function motionPaused() {
    var S = sports();
    if (S && S.motionPaused) return !!S.motionPaused();
    return isVideoPaused();
  }

  function reducedMotion() {
    var S = sports();
    if (S && S.reducedMotion) return !!S.reducedMotion();
    return !!(root.CAReduceMotion || (typeof window !== "undefined" && window.CAReduceMotion));
  }

  function isMuted() {
    var S = sports();
    if (S && S.isMuted) return !!S.isMuted();
    return false;
  }

  function bindKeyListeners(target, handlers) {
    var attached = [];
    if (target && typeof target.addEventListener === "function" && handlers) {
      var types = Object.keys(handlers);
      for (var i = 0; i < types.length; i++) {
        var type = types[i];
        var fn = handlers[type];
        if (typeof fn === "function") {
          target.addEventListener(type, fn);
          attached.push([type, fn]);
        }
      }
    }
    var cleaned = false;
    return function cleanup() {
      if (cleaned) return;
      cleaned = true;
      if (!target || typeof target.removeEventListener !== "function") return;
      for (var j = 0; j < attached.length; j++) {
        target.removeEventListener(attached[j][0], attached[j][1]);
      }
      attached.length = 0;
    };
  }

  function createLifecycle(host, opts) {
    opts = opts || {};
    var disposed = false;
    var cleanups = [];
    function onDispose(fn) {
      if (typeof fn === "function") cleanups.push(fn);
    }
    function dispose() {
      if (disposed) return false;
      disposed = true;
      var S = sports();
      for (var i = cleanups.length - 1; i >= 0; i--) {
        try {
          cleanups[i]();
        } catch (err) {
          warn((opts.tag || "sports-core") + ":cleanup", err);
        }
      }
      cleanups.length = 0;
      if (S && S.removePhoneHud) S.removePhoneHud();
      if (S && S.audio && S.audio.stopMusic) S.audio.stopMusic();
      if (typeof opts.onDispose === "function") opts.onDispose(host);
      return true;
    }
    return {
      isDisposed: function () { return disposed; },
      onDispose: onDispose,
      dispose: dispose
    };
  }

  /* ----------------------------------------------------------------------
   * Field Goal Kicker — core slice on CASportsCore
   * Exact parity for DIFF, scoring, tiers, coins (bonus = n / 3), wind,
   * distance progression, replay, hitStop, lastSecond, and input mapping.
   * Respects CaptainAdventure.paused & __videoPause in game.update().
   * -------------------------------------------------------------------- */
  function installFieldGoal() {
    var S = sports();
    var REDUCED_MOTION_MQ = (S && S.REDUCED_MOTION_MQ) || null;
    var DIFF = {
      easy: { aim: 1.7, power: 1.05, window: 0.48, wind: 0.22 },
      normal: { aim: 2.6, power: 1.45, window: 0.36, wind: 0.35 },
      hard: { aim: 3.3, power: 1.85, window: 0.26, wind: 0.5 }
    };
    var CONFETTI_DUR = 0.3;
    var CONFETTI_COLORS = ["#ffd23f", "#ffffff", "#47c46b", "#ff6b6b", "#5ad1ff"];

    function create(opts) {
      opts = opts || {};
      var name = DIFF[opts.diff] ? opts.diff : "easy";
      var rngFn = S && S.rng ? S.rng(opts.seed == null ? 1 : opts.seed) : function () { return 0.5; };
      return {
        rand: rngFn,
        diffName: name,
        diff: DIFF[name],
        phase: "aim",
        t: 0,
        aim: 0,
        pow: 0,
        wind: 0,
        dist: 20,
        kick: 0,
        made: 0,
        score: 0,
        good: false,
        buf: { action: 0 },
        msg: "LOCK THE AIM",
        msgT: 1.2,
        lastSecond: false,
        over: false,
        flight: 0,
        openNormal: false,
        openHard: false,
        arcT: 0,
        cheer: 0,
        groan: 0,
        longBest: 0,
        replayT: 0,
        replayDist: 0,
        kickDist: 0,
        didClear: false,
        confettiT: 0,
        confetti: [],
        hold: false
      };
    }

    function playGoalChime() {
      if (isMuted()) return false;
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return false;
      try {
        var audio = root.__caAudio || (typeof window !== "undefined" ? window.__caAudio : null);
        if (!audio) {
          audio = new AC();
          root.__caAudio = audio;
        }
        if (audio.state === "suspended" && typeof audio.resume === "function") {
          var resumed = audio.resume();
          if (resumed && typeof resumed.catch === "function") resumed.catch(function (err) {
            warn("fieldgoal-core:audio-resume", err);
          });
        }
        var t0 = audio.currentTime;
        var notes = [523.25, 659.25, 783.99];
        for (var i = 0; i < notes.length; i++) {
          var osc = audio.createOscillator();
          var gain = audio.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(notes[i], t0 + i * 0.06);
          osc.connect(gain);
          gain.connect(audio.destination);
          var s = t0 + i * 0.06;
          var e = s + (i === notes.length - 1 ? 0.24 : 0.14);
          gain.gain.setValueAtTime(0.0001, s);
          gain.gain.exponentialRampToValueAtTime(0.065, s + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, e);
          osc.onended = (function (o, g) {
            return function () {
              try { o.disconnect(); g.disconnect(); } catch (err) {
                warn("fieldgoal-core:chime-disconnect", err);
              }
            };
          })(osc, gain);
          osc.start(s);
          osc.stop(e + 0.02);
        }
        return true;
      } catch (e) {
        warn("fieldgoal-core:chime", e);
        return false;
      }
    }

    function rig(st) {
      var dist = st.phase === "replay" && st.replayDist ? st.replayDist : st.dist;
      var scale = 1.4 - (dist - 20) / 35 * 0.8;
      var half = 130 * scale * 0.36 / 0.42;
      var aimScale = 1.6 * 0.42 / 0.36;
      var base = 225;
      var need = 0.35 + (dist - 20) / 35 * 0.5;
      return { dist: dist, scale: scale, half: half, aimScale: aimScale, base: base, need: need };
    }

    function spawnConfetti(st) {
      if (motionPaused()) {
        st.confettiT = 0;
        st.confetti = [];
        return;
      }
      var view = rig(st);
      var ox = 480;
      var oy = view.base - 105 * view.scale;
      var parts = [];
      for (var i = 0; i < 24; i++) {
        var ang = -Math.PI + (Math.random() * Math.PI);
        var spd = 120 + Math.random() * 240;
        parts.push({
          x: ox + (Math.random() - 0.5) * 80,
          y: oy + (Math.random() - 0.5) * 24,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          w: 6 + Math.random() * 5,
          h: 4 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 14,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]
        });
      }
      st.confettiT = CONFETTI_DUR;
      st.confetti = parts;
    }

    function rememberLong(yards) {
      try {
        var save = root.CaptainAdventure && root.CaptainAdventure.state && root.CaptainAdventure.state();
        if (!save) return;
        var a = S.ensureArcade(save);
        if (typeof a.longKick !== "number" || yards > a.longKick) a.longKick = yards;
      } catch (e) {
        warn("fieldgoal-core:remember-long", e);
      }
    }

    function ballPoint(st, along) {
      var r = rig(st);
      var goalX = 480 + (st.fx || 0) * r.half * r.aimScale * (st.pow < r.need ? 0.6 : 1);
      var goalY = st.pow < r.need ? r.base + 18 : r.base - 95 * r.scale;
      var t = along < 0 ? 0 : along > 1 ? 1 : along;
      var past = along > 1 ? along - 1 : 0;
      return {
        x: 480 + (goalX - 480) * (t + past * 0.4),
        y: 520 + (goalY - 520) * t - Math.sin(t * Math.PI) * (st.pow < r.need ? 120 : 200) - past * 28,
        s: Math.max(0.48, 1 - 0.5 * t),
        rig: r
      };
    }

    function alongNow(st) {
      if (st.phase === "replay") return Math.min(1.08, (st.replayT / 2) * 1.15 / 1.05);
      if (st.phase === "result") return 1.08;
      if (st.phase === "flight") return Math.min(1.08, st.flight / 1.05);
      return 0;
    }

    function freshWind(st) {
      st.wind = (st.rand() * 2 - 1) * (st.diff.wind + st.made * 0.04);
    }

    function leaveReplay(st) {
      st.arcT = 1;
      st.didClear = false;
      if (st.over) { st.phase = "result"; st.t = 0; return; }
      st.phase = "aim";
      st.t = 0;
      st.wind = 0;
      freshWind(st);
      st.msg = st.lastSecond ? "LAST SECOND — LOCK AIM" : "LOCK THE AIM";
      st.msgT = 1.2;
    }

    function kick(st) {
      var need = 0.35 + (st.dist - 20) / 35 * 0.5;
      var fx = st.aim + st.wind * 0.55;
      st.good = st.pow >= need && Math.abs(fx) < st.diff.window;
      st.phase = "flight";
      st.hitStop = 0.07;
      st.flight = 0;
      st.fx = fx;
      st.didClear = false;
      st.chimePlayed = false;
      st.arcT = 0;
      S.audio.blip(420, 0.08, "square");
    }

    function step(st, dt, input, clock) {
      input = input || {};
      var hit = input.hit || {};
      if ((input.held || {}).d) { /* D stays unused. */ }
      if (st.hold) return;
      if (st.hitStop > 0) { st.hitStop -= dt; return; }
      if (st.over && st.phase !== "replay") return;
      S.press(st.buf, { hit: hit }, ["action"]);
      S.decay(st.buf, dt);
      st.msgT = Math.max(0, st.msgT - dt);
      st.hintPulse = Math.max(0, (st.hintPulse || 0) - dt);
      if (st.cheer > 0) st.cheer = Math.max(0, st.cheer - dt * 0.7);
      if (st.groan > 0) st.groan = Math.max(0, st.groan - dt * 0.8);
      if (st.arcT > 0 && st.phase !== "flight" && st.phase !== "replay") st.arcT = Math.max(0, st.arcT - dt);
      if (st.confettiT > 0) {
        if (motionPaused()) {
          st.confettiT = 0;
          st.confetti = [];
        } else {
          st.confettiT = Math.max(0, st.confettiT - dt);
          if (st.confetti && st.confetti.length) {
            for (var ci = 0; ci < st.confetti.length; ci++) {
              var p = st.confetti[ci];
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              p.vy += 420 * dt;
              p.rot += p.vr * dt;
            }
            if (st.confettiT <= 0) st.confetti = [];
          }
        }
      }
      if (hit.n5) {
        var order = ["easy"];
        if (st.openNormal) order.push("normal");
        if (st.openHard) order.push("hard");
        var i = order.indexOf(st.diffName);
        st.diffName = order[(i + 1) % order.length];
        st.diff = DIFF[st.diffName];
        st.msg = st.diffName.toUpperCase();
        st.msgT = 0.6;
      }
      st.lastSecond = (clock != null && clock < 8) || st.kick === 9;
      if (st.phase === "aim" || st.phase === "power") {
        if (st.wind === 0 && st.phase === "aim" && st.t === 0) freshWind(st);
      }
      if (st.phase === "aim") {
        st.t += dt;
        st.aim = Math.sin(st.t * st.diff.aim) * 0.95;
        if (S.take(st.buf, "action")) {
          st.phase = "power";
          st.t = 0;
          st.hintPulse = 0.55;
          st.msg = "LOCK THE POWER";
          S.audio.blip(700, 0.05, "square");
        }
        return;
      }
      if (st.phase === "power") {
        st.t += dt;
        var u = (st.t * st.diff.power) % 2;
        st.pow = u < 1 ? u : 2 - u;
        if (S.take(st.buf, "action")) kick(st);
        return;
      }
      if (st.phase === "flight") {
        st.flight += dt;
        if (st.flight >= 1.05 && st.good && !st.didClear) {
          st.didClear = true;
          st.cheerPop = true;
          st.cheer = 1;
          st.chimePlayed = !!playGoalChime();
          spawnConfetti(st);
        }
        if (st.flight > 1.15) {
          st.kickDist = st.dist;
          st.replayDist = st.dist;
          st.kick++;
          if (st.good) {
            if (!st.longBest || st.kickDist > st.longBest) {
              st.longBest = st.kickDist;
              rememberLong(st.kickDist);
            }
            st.made++;
            var pts = 3 + (st.dist >= 40 ? 1 : 0) + (st.lastSecond ? 1 : 0);
            st.score += pts;
            st.msg = st.lastSecond ? "LAST SECOND! +" + pts : "GOOD! +" + pts;
            st.dist = Math.min(55, st.dist + 5);
            if (!st.chimePlayed && !isMuted() && S && S.audio && S.audio.blip) S.audio.blip(840, 0.1, "triangle");
          } else {
            st.msg = "NO GOOD";
            st.groan = 1;
            S.audio.blip(160, 0.09, "sawtooth");
          }
          st.msgT = 1.6;
          st.phase = "replay";
          st.replayT = 0;
          st.arcT = 1;
          if (st.kick >= 10) st.over = true;
        }
        return;
      }
      if (st.phase === "replay") {
        if (S.take(st.buf, "action")) { leaveReplay(st); return; }
        st.replayT += dt;
        if (st.replayT >= 2) leaveReplay(st);
        return;
      }
      if (st.phase === "result") {
        st.t -= dt;
        if (st.t <= 0 && !st.over) leaveReplay(st);
      }
    }

    function circ(ctx, x, y, r, color) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.2832);
      ctx.fillStyle = color;
      ctx.fill();
    }

    function draw(st, ctx) {
      var clock = (st.t || 0) + (st.flight || 0) + (st.replayT || 0);
      var view = rig(st);
      var sky = ctx.createLinearGradient(0, 0, 0, 220);
      sky.addColorStop(0, "#1d3a6b");
      sky.addColorStop(1, "#6fb6ff");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 960, 220);
      ctx.fillStyle = "#29467a";
      ctx.fillRect(0, 150, 960, 70);
      var crowd = ["#ffcc33", "#fff", "#ff6b6b", "#5ad1ff"];
      for (var d = 0; d < 60; d++) {
        var hop = 0;
        if (st.cheer > 0) hop = Math.sin(clock * 8 + d * 0.8) * 8 * st.cheer;
        else if (st.groan > 0) hop = Math.sin(clock * 2.5 + d) * 2.5 * st.groan;
        circ(ctx, 10 + d * 16, 165 + (d % 3) * 14 + hop, 5, crowd[d % 4]);
      }
      ctx.fillStyle = "#3fae4f";
      ctx.fillRect(0, 220, 960, 380);
      ctx.fillStyle = "#36a046";
      for (var stripe = 0; stripe < 8; stripe++) {
        var band = 220 + Math.pow(stripe / 8, 1.6) * 380;
        ctx.fillRect(0, band, 960, 12 + stripe * 4);
      }
      ctx.strokeStyle = "rgba(255,255,255,.7)";
      ctx.lineWidth = 3;
      for (var line = 1; line < 7; line++) {
        var yard = 220 + Math.pow(line / 7, 1.7) * 380;
        ctx.beginPath();
        ctx.moveTo(0, yard);
        ctx.lineTo(960, yard);
        ctx.stroke();
      }
      if (st.longBest > 0) {
        var markT = (st.longBest - 20) / 35;
        if (markT < 0) markT = 0;
        if (markT > 1) markT = 1;
        var markY = 500 - Math.pow(markT, 1.15) * 250;
        ctx.strokeStyle = "#fff3b0";
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(40, markY);
        ctx.lineTo(920, markY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#0d2748";
        ctx.fillRect(360, markY - 22, 240, 26);
        ctx.fillStyle = "#ffd43b";
        ctx.font = "800 16px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("LONGEST " + st.longBest, 480, markY - 4);
      }
      var scale = view.scale;
      var half = view.half;
      var aimScale = view.aimScale;
      var base = view.base;
      ctx.strokeStyle = "#ffd43b";
      ctx.lineWidth = 8 * scale + 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(480, base);
      ctx.lineTo(480, base - 60 * scale);
      ctx.moveTo(480 - half, base - 60 * scale);
      ctx.lineTo(480 + half, base - 60 * scale);
      ctx.moveTo(480 - half, base - 60 * scale);
      ctx.lineTo(480 - half, base - 190 * scale);
      ctx.moveTo(480 + half, base - 60 * scale);
      ctx.lineTo(480 + half, base - 190 * scale);
      ctx.stroke();
      var mph = Math.round(Math.abs(st.wind) * 20);
      var flap = Math.sin(clock * (4 + mph * 0.35)) * (10 + mph * 0.45);
      var poleX = 78;
      ctx.fillStyle = "#ddd";
      ctx.fillRect(poleX, 128, 6, 120);
      ctx.fillStyle = st.wind >= 0 ? "#d82828" : "#1e5fa8";
      ctx.beginPath();
      ctx.moveTo(poleX + 6, 136);
      ctx.lineTo(poleX + 6 + 54 + mph * 2.2, 168 + flap);
      ctx.lineTo(poleX + 6, 198 + flap * 0.35);
      ctx.closePath();
      ctx.fill();
      var dir = st.wind < 0 ? -1 : 1;
      var alen = 36 + mph * 5;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(poleX + 6, 236);
      ctx.lineTo(poleX + 6 + dir * alen, 236);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(poleX + 6 + dir * alen, 236);
      ctx.lineTo(poleX + 6 + dir * alen - dir * 14, 226);
      ctx.lineTo(poleX + 6 + dir * alen - dir * 14, 246);
      ctx.closePath();
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.font = "700 24px Trebuchet MS, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(mph + " mph", poleX + 16, 268);
      var need = view.need;
      var kicking = st.phase === "aim" || st.phase === "power";
      if (kicking) {
        var mark = 480 + st.aim * half * aimScale;
        ctx.strokeStyle = "rgba(255,255,255,.85)";
        ctx.setLineDash([12, 10]);
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(480, 500);
        ctx.lineTo(mark, base - 100 * scale);
        ctx.stroke();
        ctx.setLineDash([]);
        circ(ctx, mark, base - 100 * scale, 10, "#fff");
        ctx.fillStyle = "rgba(0,0,0,.35)";
        ctx.fillRect(860, 250, 40, 260);
        ctx.fillStyle = "#ffd43b";
        ctx.fillRect(852, 510 - (need + 0.02) * 260, 56, 4);
        if (st.phase === "power") {
          ctx.fillStyle = st.pow >= need ? "#47c46b" : "#ff9a3c";
          ctx.fillRect(864, 506 - st.pow * 252, 32, st.pow * 252);
        }
      }
      var flying = st.phase === "flight" || st.phase === "result" || st.phase === "replay" || st.arcT > 0;
      var along = alongNow(st);
      if (flying && along > 0) {
        var dots = 16;
        var tip = st.phase === "aim" ? 1.08 : along;
        for (var dot = 1; dot <= dots; dot++) {
          var spot = ballPoint(st, (dot / dots) * tip);
          circ(ctx, spot.x, spot.y, 4, "rgba(255,255,255,.9)");
        }
      }
      var ball = along > 0 ? ballPoint(st, along) : { x: 480, y: 520, s: 1 };
      ctx.save();
      ctx.translate(ball.x, ball.y);
      ctx.rotate(st.phase === "flight" ? clock * 12 : 0);
      ctx.scale(ball.s, ball.s);
      ctx.fillStyle = "#8b4513";
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 16, 0, 0, 6.2832);
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
      for (var lace = -6; lace <= 6; lace += 4) {
        ctx.beginPath();
        ctx.moveTo(lace, -4);
        ctx.lineTo(lace, 4);
        ctx.stroke();
      }
      ctx.restore();
      var kx = 410;
      var ky = 575;
      var leg = st.phase === "flight" ? 34 : 10;
      ctx.fillStyle = "rgba(0,0,0,.28)";
      ctx.beginPath();
      ctx.ellipse(kx, ky + 6, 28, 8, 0, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = "#1d3a6b";
      ctx.fillRect(kx - 14, ky - 28, 12, 28);
      ctx.fillRect(kx + 2, ky - 28, 12, 28);
      ctx.fillStyle = "#111";
      ctx.fillRect(kx - 16, ky - 6, 16, 6);
      ctx.fillRect(kx, ky - 6, 16, 6);
      ctx.fillStyle = "#fff";
      ctx.fillRect(kx - 16, ky - 62, 32, 36);
      ctx.fillStyle = "#1d3a6b";
      ctx.fillRect(kx - 16, ky - 46, 32, 5);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(kx + 10, ky - 50);
      ctx.lineTo(kx + 10 + leg, ky - 50 - leg * 0.45);
      ctx.stroke();
      circ(ctx, kx, ky - 76, 16, "#ffd9b8");
      ctx.fillStyle = "#fff";
      ctx.fillRect(kx - 18, ky - 96, 36, 12);
      ctx.fillStyle = "#1d3a6b";
      ctx.fillRect(kx - 18, ky - 86, 36, 5);
      circ(ctx, kx, ky - 90, 3, "#ffcc33");
      ctx.fillStyle = "#0d2748";
      ctx.fillRect(0, 0, 960, 72);
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(0, 70, 960, 3);
      ctx.font = "800 26px Trebuchet MS, sans-serif";
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffd23f";
      ctx.fillText("FIELD GOAL KICKER", 16, 30);
      var fgHint = st.phase === "power" ? "Lock POWER!" : "Lock AIM!";
      var fgHintText = st.lastSecond ? "LAST SECOND — " + fgHint : fgHint;
      var fgReduced = reducedMotion() || !!(REDUCED_MOTION_MQ && REDUCED_MOTION_MQ.matches);
      var fgPulse = !fgReduced && st.hintPulse > 0 ? Math.sin((st.hintPulse / 0.55) * Math.PI) : 0;
      ctx.save();
      ctx.font = "700 18px Trebuchet MS, sans-serif";
      ctx.fillStyle = fgPulse > 0.1 ? "#ffd23f" : "#fff";
      ctx.translate(16, 56);
      if (fgPulse > 0) ctx.scale(1 + fgPulse * 0.16, 1 + fgPulse * 0.16);
      ctx.fillText(fgHintText, 0, 0);
      ctx.restore();
      ctx.textAlign = "right";
      ctx.fillStyle = "#ffd23f";
      ctx.fillText(st.dist + " YARDS", 944, 30);
      ctx.fillStyle = "#fff";
      ctx.font = "700 16px Trebuchet MS, sans-serif";
      ctx.fillText(st.diffName.toUpperCase() + "   MADE " + st.made, 944, 54);
      if (st.phase === "replay") {
        ctx.textAlign = "center";
        ctx.font = "700 16px Trebuchet MS, sans-serif";
        ctx.fillStyle = "#fff";
        ctx.fillText("REPLAY  ·  KICK SKIPS", 480, 96);
      }
      var fgPaused = motionPaused();
      if (!fgReduced && !fgPaused && st.confettiT > 0 && st.confetti && st.confetti.length) {
        var alpha = Math.max(0, Math.min(1, st.confettiT / 0.3));
        for (var cf = 0; cf < st.confetti.length; cf++) {
          var cp = st.confetti[cf];
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(cp.x, cp.y);
          ctx.rotate(cp.rot);
          ctx.fillStyle = cp.color;
          ctx.fillRect(-cp.w * 0.5, -cp.h * 0.5, cp.w, cp.h);
          ctx.restore();
        }
      }
      if (!fgReduced && !fgPaused && st.didClear && st.cheer > 0.05 && st.phase !== "replay") {
        var gProg = Math.max(0, Math.min(1, 1 - st.cheer / 0.85));
        var gAlpha = Math.max(0, 1 - gProg);
        var gR = 36 + gProg * 78;
        ctx.save();
        ctx.translate(480, 195);
        ctx.globalAlpha = gAlpha * 0.85;
        ctx.strokeStyle = "#ffd23f";
        ctx.lineWidth = Math.max(1.5, 6 * (1 - gProg));
        ctx.beginPath();
        ctx.arc(0, 0, gR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.scale(1 + gProg * 0.18, 1 + gProg * 0.18);
        ctx.textAlign = "center";
        ctx.font = "900 44px Trebuchet MS, sans-serif";
        ctx.lineWidth = 6;
        ctx.strokeStyle = "#163a6b";
        ctx.strokeText("GOAL!", 0, 14);
        ctx.fillStyle = "#ffd23f";
        ctx.fillText("GOAL!", 0, 14);
        ctx.restore();
      }
      if (st.msg && st.msgT > 0 && st.phase !== "replay") {
        ctx.font = "800 32px Trebuchet MS, sans-serif";
        ctx.textAlign = "left";
        ctx.fillStyle = "#ffd23f";
        ctx.fillText(st.msg, 24, 340);
      }
    }

    function pose(g, kind) {
      var st = g.sim;
      st.hold = true;
      st.confettiT = 0;
      st.confetti = [];
      st.pow = 0.8;
      st.good = true;
      st.aim = 0.08;
      st.fx = 0.04;
      st.wind = st.wind || 0.22;
      if (kind === "wind") {
        st.phase = "aim";
        st.wind = 0.55;
        st.t = 0.4;
        st.msg = "";
        st.msgT = 0;
        return;
      }
      if (kind === "long") {
        st.phase = "aim";
        st.longBest = 40;
        st.dist = 25;
        st.wind = 0.2;
        st.msg = "";
        st.msgT = 0;
        return;
      }
      if (kind === "good") {
        st.phase = "flight";
        st.flight = 1.1;
        st.didClear = true;
        st.chimePlayed = true;
        st.cheer = 0.85;
        st.cheerPop = true;
        st.msg = "GOOD! +3";
        st.msgT = 2;
        st.arcT = 1;
        return;
      }
      if (kind === "replay") {
        st.phase = "replay";
        st.replayT = 0.85;
        st.replayDist = 30;
        st.dist = 35;
        st.arcT = 1;
        st.msg = "GOOD! +3";
        st.msgT = 2;
        st.cheer = 0.4;
        return;
      }
      st.phase = "flight";
      st.flight = 0.55;
      st.msg = "";
      st.msgT = 0;
      st.arcT = 1;
    }

    function dispose(n) {
      if (n && n._fgLifecycle) {
        n._fgLifecycle.dispose();
        n._fgDisposed = true;
        return;
      }
      if (n && n._fgDisposed) return;
      if (n) n._fgDisposed = true;
      if (n && typeof n._fgKeyCleanup === "function") {
        n._fgKeyCleanup();
        n._fgKeyCleanup = null;
      }
      if (S && S.removePhoneHud) S.removePhoneHud();
      if (S && S.audio && S.audio.stopMusic) S.audio.stopMusic();
      var st = n && n.sim ? n.sim : null;
      if (st) {
        st.confetti = [];
        st.confettiT = 0;
        st.cheer = 0;
        st.groan = 0;
        st.hold = true;
      }
    }

    var game = {
      id: "football",
      title: "Field Goal Kicker",
      emoji: "\u{1F3C8}",
      blurb: "Aim, power, beat the wind.",
      time: 60,
      great: 25,
      bonus: function (n) { return n / 3; },
      how: "Press once to lock your aim, then again to lock power. The wind pushes the ball. Every make steps you back 5 yards. The last seconds, and the 10th kick, are last-second kicks.",
      keys: "<kbd>Space</kbd> lock aim, then lock power \u00b7 kick again skips the replay \u00b7 <kbd>5</kbd> level \u00b7 10 kicks",
      pad: [["n5", "Level"], ["action", "Kick", 1]],
      tapAction: true,
      endTitle: function (n) { return n >= 25 ? "All-Pro kicker!" : "Nice kicking, Captain!"; },
      init: function (n) {
        if (n && n._fgLifecycle && !n._fgLifecycle.isDisposed()) n._fgLifecycle.dispose();
        if (n) {
          n._fgDisposed = false;
          n._fgLifecycle = createLifecycle(n, {
            tag: "fieldgoal-core",
            onDispose: function (host) {
              if (host && typeof host._fgKeyCleanup === "function") {
                host._fgKeyCleanup();
                host._fgKeyCleanup = null;
              }
              var cur = host && host.sim ? host.sim : null;
              if (cur) {
                cur.confetti = [];
                cur.confettiT = 0;
                cur.cheer = 0;
                cur.groan = 0;
                cur.hold = true;
              }
            }
          });
        }
        if (S && S.installPhoneHud) S.installPhoneHud();
        var save = null;
        try {
          save = root.CaptainAdventure && root.CaptainAdventure.state && root.CaptainAdventure.state();
        } catch (e) {
          warn("fieldgoal-core:init-state", e);
        }
        var arc = save ? S.ensureArcade(save) : { diff: {}, open: {} };
        var diff = (arc.diff && arc.diff.football) || "easy";
        var open = (arc.open && arc.open.football) || {};
        if (diff === "hard" && !open.hard) diff = open.normal ? "normal" : "easy";
        if (diff === "normal" && !open.normal) diff = "easy";
        n.sim = create({ diff: diff, seed: (Math.random() * 1e9) | 0 });
        n.sim.openNormal = !!open.normal;
        n.sim.openHard = !!open.hard;
        freshWind(n.sim);
        if (typeof arc.longKick === "number" && arc.longKick > 0) n.sim.longBest = arc.longKick;
        S.audio.startMusic();
      },
      update: function (n, dt, input) {
        if (isPaused()) return;
        dt = clampDt(dt);
        var st = n.sim;
        if (!st) return;
        if (root.document) {
          var mgEl = (n._mgEl && n._mgEl.isConnected !== false) ? n._mgEl : (n._mgEl = root.document.getElementById("mg"));
          if (mgEl && mgEl.classList && mgEl.classList.contains("uniform")) mgEl.classList.remove("uniform");
        }
        var before = st.score;
        var prev = st.diffName;
        step(st, dt, input, n.left);
        if (st.score !== before) n.add(st.score - before, 760, 160, st.msg, "#ffd23f");
        if (st.cheerPop && n.burst) {
          st.cheerPop = false;
          if (!motionPaused()) n.burst(180, 150, ["#ffd23f", "#fff"], 12);
        }
        if (st.over) {
          n.over = true;
          if (!st._noted) { st._noted = true; S.noteFinish("football", st.made >= 3, st.score >= 25); }
        }
        if (prev !== st.diffName) {
          try {
            S.ensureArcade(root.CaptainAdventure.state()).diff.football = st.diffName;
          } catch (e) {
            warn("fieldgoal-core:save-diff", e);
          }
        }
      },
      dispose: function (n) { return dispose(n); },
      draw: function (n, ctx) { if (n.sim) draw(n.sim, ctx); },
      drawIdle: function (ctx) { var st = create({ seed: 1 }); freshWind(st); draw(st, ctx); },
      attract: function (ctx) { draw(create({ seed: 2 }), ctx); },
      debugPose: function (n, kind) { if (n && n.sim) pose(n, kind); }
    };

    root.CAFieldGoal = {
      game: game,
      create: create,
      step: step,
      kick: kick,
      DIFF: DIFF,
      freshWind: freshWind,
      dispose: dispose,
      impl: "core"
    };
    return root.CAFieldGoal;
  }


  /* ----------------------------------------------------------------------
   * Gridiron Blitz — core slice on CASportsCore (JOH-128 PR 2)
   * Exact parity for playbooks, schemes, clock, halftime, JOH-129 kick
   * points (XP/FG into host score at tecmo rate n / 3) & FINAL host-over,
   * and CAFieldGoal kicks. Respects CaptainAdventure.paused & __videoPause.
   * -------------------------------------------------------------------- */
  function installGridiron() {
    var S = sports();
    var PAGES = {
      run: [
        { id: "sweep", name: "Sweep", kind: "run", lane: 8, speed: 7.4, delay: 0 },
        { id: "dive", name: "Dive", kind: "run", lane: 0, speed: 6.5, delay: 0 },
        { id: "off", name: "Off-tackle", kind: "run", lane: -4, speed: 6.9, delay: 0 },
        { id: "pitch", name: "Pitch", kind: "run", lane: 10, speed: 7.1, delay: 0.32 }
      ],
      pass: [
        { id: "slant", name: "Slant", kind: "pass", wps: [[5, 5], [12, 0]] },
        { id: "out", name: "Out", kind: "pass", wps: [[8, 8], [10, 12]] },
        { id: "screen", name: "Screen", kind: "pass", wps: [[-1, 4], [-3, 8]], delay: 0.4 },
        { id: "bomb", name: "Bomb", kind: "pass", wps: [[16, 2], [26, 0]] }
      ]
    };
    var DIFF = {
      easy: { reactMin: 0.25, reactMax: 0.4, openAt: 0.85, read: 0, speed: 0.78, intercept: 0, broken: 0.25 },
      normal: { reactMin: 0.2, reactMax: 0.2, openAt: 1.25, read: 0.24, speed: 1, intercept: 0.02, broken: 0.25 },
      hard: { reactMin: 0.1, reactMax: 0.2, openAt: 1.65, read: 0.36, speed: 1.05, intercept: 0.07, broken: 0.12 }
    };
    var YARDS = 22;
    var PX = 960 / YARDS;
    var SCALE = 1.17;
    var SCHEMES = [
      { id: "blitz", name: "Blitz", line: "Extra rushers. A corner and a safety stick tight." },
      { id: "man", name: "Man", line: "Each defender follows one player." },
      { id: "zone", name: "Zone", line: "Deep halves, with helpers underneath." },
      { id: "prevent", name: "Prevent", line: "Stop the long pass.", hint: "Good on 3rd and long." }
    ];
    var CPU_ORDER = ["dive", "slant", "sweep", "out", "pitch", "screen", "off", "bomb"];

    function playList() {
      return PAGES.run.concat(PAGES.pass);
    }
    function currentPlay(st) {
      return PAGES[st.page][st.cursor];
    }
    function select(st, id) {
      ["run", "pass"].forEach(function (page) {
        PAGES[page].forEach(function (p, i) {
          if (p.id === id) { st.page = page; st.cursor = i; }
        });
      });
    }

    function offClub(st) { return st.offense === "cpu" ? st.cpuClub : st.playerClub; }
    function defClub(st) { return st.offense === "cpu" ? st.playerClub : st.cpuClub; }
    function brokenChance(st) {
      return Math.max(0, Math.min(0.45, st.diff.broken + S.skill.power(offClub(st).power)));
    }
    function catchOpen(st) {
      return st.diff.openAt + S.skill.pass(offClub(st).pass);
    }
    function puntYards(pow, kickMul) {
      var center = 1 - Math.abs((pow || 0) - 0.5) * 2;
      return (18 + center * 28) * (kickMul || 1);
    }
    var HALF = [
      { prompt: "One quarter is 90 seconds. How many seconds are two quarters?", choices: ["180", "90", "45", "120"], answer: 0, why: "90 + 90 = 180." },
      { prompt: "The chain is 10 yards away and the play gained 8. How many yards are left?", choices: ["2", "8", "18", "10"], answer: 0, why: "10 − 8 = 2." },
      { prompt: "A touchdown is 6 points and the kick is worth 1. What is 6 + 1?", choices: ["7", "6", "5", "8"], answer: 0, why: "6 + 1 = 7." }
    ];
    function roster(st) {
      var los = st.los;
      var off = offClub(st);
      var def = defClub(st);
      function kit(club) {
        var k = root.CATeamColors && root.CATeamColors.kit(club.id);
        return {
          color: k ? k.primary : club.jersey,
          helmet: k ? k.helmet : (club.helmet || club.jersey),
          pants: k ? k.pants : (club.pants || "#f8fafc"),
          trim: k ? k.secondary : (club.trim || "#ffffff"),
          numInk: k ? k.number : (club.number || "#ffffff")
        };
      }
      var o = Object.assign({ side: "o" }, kit(off));
      var d = Object.assign({ side: "d" }, kit(def));
      /* Tecmo-style 9 on 9. Four linemen, a tight end, two receivers, a back, and a quarterback.
         Defense is three linemen, two linebackers, two corners, and two safeties. */
      var list = [
        Object.assign({ role: "ol", num: 77, x: los - 1.15, y: -5.4 }, o),
        Object.assign({ role: "ol", num: 70, x: los - 1.05, y: -2.6 }, o),
        Object.assign({ role: "ol", num: 61, x: los - 1.15, y: 0.2 }, o),
        Object.assign({ role: "ol", num: 74, x: los - 1.05, y: 3.0 }, o),
        Object.assign({ role: "te", num: 86, x: los - 0.7, y: 5.8 }, o),
        Object.assign({ role: "qb", num: 7, x: los - 4.6, y: -0.8 }, o),
        Object.assign({ role: "rb", num: 22, x: los - 5.8, y: 2.0 }, o),
        Object.assign({ role: "wr", num: 84, x: los + 0.35, y: -9.0, wi: 0 }, o),
        Object.assign({ role: "wr", num: 88, x: los + 0.35, y: 9.0, wi: 1 }, o),
        Object.assign({ role: "dl", num: 90, x: los + 1.4, y: -3.8 }, d),
        Object.assign({ role: "dl", num: 95, x: los + 1.4, y: -0.2 }, d),
        Object.assign({ role: "dl", num: 99, x: los + 1.4, y: 3.6 }, d),
        Object.assign({ role: "lb", num: 55, x: los + 4.5, y: -3.0 }, d),
        Object.assign({ role: "lb", num: 52, x: los + 4.7, y: 2.4 }, d),
        Object.assign({ role: "cb", num: 24, x: los + 2.4, y: -9.0, man: 84 }, d),
        Object.assign({ role: "cb", num: 21, x: los + 2.4, y: 9.0, man: 88 }, d),
        Object.assign({ role: "s", num: 31, x: los + 8.8, y: -4.8 }, d),
        Object.assign({ role: "s", num: 26, x: los + 8.8, y: 5.0 }, d)
      ];
      list.forEach(function (p) {
        p.vx = 0; p.vy = 0; p.route = null; p.wp = 0; p.delay = 0;
        p.reactLeft = 9; p.stun = 0; p.speed = 6.5; p.diving = 0;
      });
      st.players = list;
      st.oppName = def.short;
      st.oppColor = def.jersey;
      st.ownName = off.short;
      var lbs = list.filter(function (p) { return p.role === "lb"; });
      st.you = lbs.length ? list.indexOf(lbs[0]) : 0;
      var qb = null;
      list.forEach(function (p) { if (p.role === "qb") qb = p; });
      st.ball.x = qb.x; st.ball.y = qb.y; st.ball.air = false; st.ball.carrier = qb; st.ball.h = 0; st.ball.fu = 0;
    }

    function defByNum(st, num) {
      var found = null;
      st.players.forEach(function (p) { if (p.side === "d" && p.num === num) found = p; });
      return found;
    }
    function placeDef(st, num, x, y, job, man, zone) {
      var p = defByNum(st, num);
      if (!p) return;
      p.x = x; p.y = y; p.job = job; p.man = man || 0; p.zone = zone || null;
      p.vx = 0; p.vy = 0;
    }
    function applyScheme(st, id) {
      var scheme = SCHEMES[0];
      SCHEMES.forEach(function (s) { if (s.id === id) scheme = s; });
      st.scheme = scheme;
      var los = st.los;
      var z = function (dx, dy) { return { x: los + dx, y: dy }; };
      if (scheme.id === "blitz") {
        placeDef(st, 90, los + 0.8, -3.4, "rush");
        placeDef(st, 95, los + 0.8, 0, "rush");
        placeDef(st, 99, los + 0.8, 3.4, "rush");
        placeDef(st, 55, los + 1.7, -2.4, "rush");
        placeDef(st, 52, los + 1.7, 2.4, "rush");
        placeDef(st, 21, los + 1.3, 7.2, "rush");
        placeDef(st, 26, los + 2.2, -6.0, "rush");
        placeDef(st, 24, los + 1.0, -9.0, "man", 84);
        placeDef(st, 31, los + 1.2, 9.0, "man", 88);
      } else if (scheme.id === "man") {
        placeDef(st, 90, los + 1.2, -3.4, "rush");
        placeDef(st, 95, los + 1.2, 0, "rush");
        placeDef(st, 99, los + 1.2, 3.2, "rush");
        placeDef(st, 55, los + 3.4, 2.0, "man", 22);
        placeDef(st, 52, los + 4.6, -0.8, "man", 7);
        placeDef(st, 24, los + 1.0, -9.0, "man", 84);
        placeDef(st, 21, los + 1.0, 9.0, "man", 88);
        placeDef(st, 31, los + 5.2, -7.6, "man", 84);
        placeDef(st, 26, los + 4.6, 5.8, "man", 86);
      } else if (scheme.id === "zone") {
        placeDef(st, 90, los + 1.1, -3.2, "rush");
        placeDef(st, 95, los + 1.1, 0, "rush");
        placeDef(st, 99, los + 1.1, 3.2, "rush");
        placeDef(st, 55, los + 5, -3.2, "zone", 0, z(5, -3.2));
        placeDef(st, 52, los + 4.6, 2.4, "zone", 0, z(4.6, 2.4));
        placeDef(st, 24, los + 3.4, -8.4, "zone", 0, z(3.4, -8.4));
        placeDef(st, 21, los + 3.4, 8.4, "zone", 0, z(3.4, 8.4));
        placeDef(st, 31, los + 11, -5.2, "zone", 0, z(11, -5.2));
        placeDef(st, 26, los + 11, 5.2, "zone", 0, z(11, 5.2));
      } else {
        placeDef(st, 90, los + 1.0, -2.6, "rush");
        placeDef(st, 95, los + 1.0, 0, "rush");
        placeDef(st, 99, los + 1.0, 2.6, "rush");
        placeDef(st, 55, los + 5.0, -4.0, "zone", 0, z(5.0, -4.0));
        placeDef(st, 52, los + 4.8, 3.4, "zone", 0, z(4.8, 3.4));
        placeDef(st, 24, los + 15.4, -8.0, "zone", 0, z(15.4, -8.0));
        placeDef(st, 21, los + 15.4, 8.0, "zone", 0, z(15.4, 8.0));
        placeDef(st, 31, los + 16.2, -3.2, "zone", 0, z(16.2, -3.2));
        placeDef(st, 26, los + 16.2, 3.2, "zone", 0, z(16.2, 3.2));
      }
      var mike = defByNum(st, 52) || defByNum(st, 55);
      if (mike) st.you = st.players.indexOf(mike);
      return scheme;
    }
    function nextCpuPlay(st) {
      var n = st.cpuN || 0;
      st.cpuN = n + 1;
      return CPU_ORDER[n % CPU_ORDER.length];
    }
    function beginCall(st) {
      st.offense = "cpu";
      st.phase = "pick";
      st.page = "def";
      st.cursor = 0;
      st.autoHike = false;
      st.msg = "CALL A DEFENSE.";
      st.msgT = 1;
      roster(st);
      applyScheme(st, SCHEMES[0].id);
      st.camX = frameCam(st);
    }
    function startCpuSnap(st) {
      var scheme = SCHEMES[Math.max(0, Math.min(SCHEMES.length - 1, st.cursor || 0))];
      applyScheme(st, scheme.id);
      var id = nextCpuPlay(st);
      select(st, id);
      st.forceOpen = scheme.id === "blitz" && st.diffName === "easy" && currentPlay(st).kind === "pass";
      hike(st);
    }

    function create(opts) {
      opts = opts || {};
      var diffName = DIFF[opts.diff] ? opts.diff : "easy";
      var st = {
        rand: S.rng(opts.seed == null ? 1 : opts.seed),
        diffName: diffName,
        diff: DIFF[diffName],
        noTackle: !!opts.noTackle,
        phase: "pick",
        page: "run",
        cursor: 0,
        los: 30,
        down: 1,
        firstAt: 40,
        tds: 0,
        firsts: 0,
        score: 0,
        players: [],
        ball: { x: 30, y: 0, vx: 0, vy: 0, air: false, h: 0, carrier: null, fu: 0 },
        buf: { action: 0, dive: 0 },
        coyote: 0,
        nearLast: false,
        freeze: 0,
        hold: 0,
        msg: "PICK A PLAY, THEN HIKE.",
        msgT: 2,
        liveT: 0,
        target: 0,
        intercepted: false,
        opp: opts.opp || 0,
        playerClub: S.club(opts.team || "gulls"),
        cpuClub: S.club(opts.visitor || "gladiators"),
        offense: "player",
        quarter: 1,
        qclock: 90,
        clockOn: true,
        playerPts: 0,
        cpuPts: 0,
        samples: [],
        replay: null,
        replayI: 0,
        you: 0,
        pending: "",
        kickSim: null,
        kickKind: "",
        halfI: 0,
        halfWrong: false,
        gatePaid: opts.gatePaid !== false,
        halfPaid: false,
        camX: 22,
        wantShake: false,
        recover: 0,
        yac: 0,
        receivers: [],
        play: null,
        deadT: 0,
        why: "",
        over: false
      };
      roster(st);
      return st;
    }

    function assignRoutes(st) {
      var play = st.play;
      var wrs = st.players.filter(function (p) { return p.role === "wr"; });
      var rb = st.players.filter(function (p) { return p.role === "rb"; })[0];
      var te = st.players.filter(function (p) { return p.role === "te"; })[0];
      var los = st.los;
      if (play.kind === "run") {
        rb.route = [[los + 3, play.lane], [los + 22, play.lane]];
        rb.delay = play.delay || 0;
        wrs.forEach(function (w, i) { w.route = [[w.x + 9, w.y + (i ? 1.5 : -1.5)]]; w.delay = 0; });
        if (te) { te.route = [[los + 3, te.y]]; te.delay = 0; }
        st.receivers = [];
      } else if (play.id === "screen") {
        rb.route = play.wps.map(function (w) { return [los + w[0], w[1]]; });
        rb.delay = play.delay || 0.4;
        wrs.forEach(function (w) { w.route = [[w.x + 5, w.y]]; w.delay = 0; });
        if (te) { te.route = [[los + 2, te.y + 1]]; te.delay = 0.15; }
        st.receivers = [st.players.indexOf(rb), st.players.indexOf(wrs[0])];
        st.target = 0;
      } else {
        wrs[0].route = play.wps.map(function (w) { return [los + w[0], w[1] * (wrs[0].y < 0 ? -1 : 1)]; });
        wrs[0].delay = 0;
        wrs[1].route = [[los + 9, wrs[1].y * 0.65]];
        wrs[1].delay = 0;
        rb.route = [[los - 1, 4]];
        rb.delay = 0;
        if (te) { te.route = [[los + 5, te.y + 1.4]]; te.delay = 0.12; }
        st.receivers = [st.players.indexOf(wrs[0]), st.players.indexOf(wrs[1])];
        st.target = 0;
      }
      st.players.forEach(function (p) {
        if (p.side !== "d") return;
        var span = st.diff.reactMax - st.diff.reactMin;
        p.reactLeft = Math.max(0.04, st.diff.reactMin + st.rand() * span + S.skill.react(defClub(st).def));
        var base = p.role === "dl" ? 6.1 : p.role === "lb" ? 6.5 : 7.1;
        p.speed = base * st.diff.speed;
        if (st.offense === "cpu" && st.diffName === "easy") p.speed *= 1.12;
        if (st.rand() < st.diff.read) p.speed *= 1.12;
      });
    }

    function hike(st) {
      st.play = currentPlay(st);
      st.phase = "live";
      st.liveT = 0;
      st.intercepted = false;
      st.yac = 0;
      st.msg = st.play.name.toUpperCase();
      st.msgT = 0.8;
      assignRoutes(st);
      if (st.play.kind === "run") st.ball.carrier = st.players.filter(function (p) { return p.role === "qb"; })[0];
      S.audio.blip(520, 0.08, "square");
    }

    function spotOf(x) { return Math.max(1, Math.min(99, x)); }
    function giveBall(st, los, msg) {
      st.offense = st.offense === "player" ? "cpu" : "player";
      st.down = 1;
      st.los = spotOf(los);
      st.firstAt = Math.min(100, st.los + 10);
      st.ball.x = st.los;
      st.ball.y = 0;
      st.msg = msg;
      st.msgT = 1;
      st.pending = "";
    }
    function addPoints(st, side, n, msg) {
      if (side === "player") { st.playerPts += n; st.score += n; }
      else st.cpuPts += n;
      st.msg = msg;
      st.msgT = 1.1;
      if (side === "player" && st.playerPts >= 7) st._decent = true;
    }
    function scoreFD(st) {
      st.firsts++;
      st.down = 1;
      st.los = spotOf(st.ball.x);
      st.firstAt = Math.min(100, st.los + 10);
      st.msg = "FIRST DOWN";
      st.msgT = 0.9;
      st.chainFlash = 0.85;
      S.audio.blip(740, 0.1, "triangle");
    }
    function scoreTD(st) {
      if (st.why === "td") return;
      st.tds++;
      st.why = "td";
      st.freeze = 0.22;
      st.wantShake = true;
      st.ball.x = 100;
      st.ball.y = 0;
      if (st.ball.carrier) { st.ball.carrier.x = 100; st.ball.carrier.y = 0; }
      st.pending = "xp";
      st.camX = 100 - 22 * 0.4;
      var mine = st.offense === "player";
      st.playerTd = mine;
      addPoints(st, mine ? "player" : "cpu", 6, "TOUCHDOWN");
      st.banner = mine ? S.clubName(st.playerClub) : "";
      if (mine) {
        st.phase = "celebrate";
        st.celeT = 0;
        st.clockOn = false;
        st.deadT = 0;
        var frames = (st.samples && st.samples.length > 4) ? st.samples.slice() : null;
        if (!frames) {
          frames = [];
          for (var i = 0; i < 18; i++) frames.push({ x: 78 + i * 1.2, y: Math.sin(i) * 1.2, h: Math.sin(i / 18 * Math.PI) * 3.2, cam: 68 + i * 0.7 });
        }
        st.replay = frames;
        st.replaySeen = false;
        st.confetti = [];
        for (var c = 0; c < 36; c++) st.confetti.push({ x: 80 + st.rand() * 800, y: 40 + st.rand() * 120, vy: 50 + st.rand() * 90, col: ["#ffd23f", "#fff", "#7dff9b", "#ff6b6b"][c % 4] });
        S.audio.blip(880, 0.12, "triangle");
        S.audio.blip(1040, 0.08, "triangle");
      } else {
        st.phase = "dead";
        st.deadT = 0.8;
        st.replay = null;
        st.playerTd = false;
        S.audio.blip(880, 0.1, "square");
      }
    }
    function endPlay(st, why) {
      if (why === "tackle" && st.forceFumble && st.ball && !st.ball.air) {
        var loose = closestDef(st, st.ball.x, st.ball.y);
        st.forceFumble = false;
        if (loose.p) {
          loose.p.x = st.ball.x;
          loose.p.y = st.ball.y;
          var endX = loose.p.x - 10;
          startReturn(st, loose.p, { yards: 10, dir: -1, speed: 8, spot: 100 - spotOf(endX), msg: "FUMBLE", flip: true });
          return;
        }
      }
      if (st.phase === "dead" || st.phase === "kick" || st.phase === "replay") return;
      if (why === "td" || (st.ball.x >= 100 && why !== "inc" && why !== "int")) { scoreTD(st); return; }
      if (st.ball.x <= 0 && why !== "inc" && why !== "int") {
        st.phase = "dead";
        st.why = "safety";
        st.deadT = 0.8;
        st.pending = "safety";
        addPoints(st, st.offense === "player" ? "cpu" : "player", 2, "SAFETY");
        return;
      }
      st.phase = "dead";
      st.why = why;
      st.deadT = 0.7;
      if (why === "tackle" || why === "sack") {
        st.freeze = 0.055;
        st.puffs = st.puffs || [];
        var tx = sx(st, st.ball.x), ty = sy(st, st.ball.y);
        for (var pi = 0; pi < 8; pi++) st.puffs.push({ x: tx + (Math.random() - 0.5) * 20, y: ty, vx: (Math.random() - 0.5) * 110, vy: -30 - Math.random() * 60, r: 4 + Math.random() * 4, life: 0.45, c: pi % 2 ? "#e8f5e9" : "#d7ccc8" });
        st.wantShake = true;
        st.wantShake = true;
        S.audio.blip(180, 0.12, "sawtooth");
      }
      if (why === "int") {
        st.intercepted = true;
        st.pending = "turnover";
        st.msg = "PICKED";
        return;
      }
      if (why === "inc") {
        st.down++;
        st.msg = "INCOMPLETE";
        if (st.down > 4) st.pending = "turnover";
        return;
      }
      if (st.ball.x >= st.firstAt) {
        scoreFD(st);
        st.phase = "dead";
        st.deadT = 0.6;
        st.pending = "";
        return;
      }
      st.down++;
      st.los = spotOf(st.ball.x);
      st.ball.x = st.los;
      st.msg = why === "sack" ? "SACK" : why === "oob" ? "OUT OF BOUNDS" : "TACKLED";
      if (st.down > 4) st.pending = "turnover";
      else if (st.down === 4 && st.offense === "player") st.pending = "fourth";
    }

    function follow(p, dt) {
      if (!p.route) return;
      if (p.delay > 0) { p.delay -= dt; return; }
      if (p.wp >= p.route.length) return;
      var g = p.route[p.wp];
      var dx = g[0] - p.x, dy = g[1] - p.y;
      var dist = Math.hypot(dx, dy) || 0.0001;
      if (dist < 0.45) { p.wp++; return; }
      var sp = p.speed || 7.2;
      p.vx = dx / dist * sp;
      p.vy = dy / dist * sp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    function closestDef(st, x, y) {
      var best = null, bd = 1e9;
      st.players.forEach(function (p) {
        if (p.side !== "d" || p.reactLeft > 0) return;
        var d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) { bd = d; best = p; }
      });
      return { p: best, d: bd };
    }

    function aimOpen(st) {
      var best = 0, gap = -1;
      (st.receivers || []).forEach(function (idx, n) {
        var recv = st.players[idx];
        if (!recv) return;
        var near = 1e9;
        st.players.forEach(function (p) {
          if (p.side !== "d" || p.job !== "man") return;
          near = Math.min(near, Math.hypot(p.x - recv.x, p.y - recv.y));
        });
        if (near > gap) { gap = near; best = n; }
      });
      st.target = best;
    }
    function pursue(st, dt) {
      if (st.scheme) { pursueScheme(st, dt); return; }
      pursueLegacy(st, dt);
    }
    function pursueScheme(st, dt) {
      var carrier = st.ball.air ? { x: st.ball.x, y: st.ball.y, vx: st.ball.vx || 0, vy: st.ball.vy || 0, role: "" } : st.ball.carrier;
      if (!carrier) return;
      var qb = null;
      st.players.forEach(function (p) { if (p.role === "qb") qb = p; });
      var handed = !st.ball.air && carrier.role && carrier.role !== "qb";
      var defs = st.players.filter(function (p) { return p.side === "d"; });
      defs.forEach(function (p) {
        if (st.offense === "cpu" && p === st.players[st.you]) return;
        if (p.reactLeft > 0) { p.reactLeft -= dt; return; }
        if (p.stun > 0) { p.stun -= dt; return; }
        var tx, ty;
        if (handed || !p.job) {
          tx = carrier.x + (carrier.vx || 0) * 0.35;
          ty = carrier.y + (carrier.vy || 0) * 0.35;
        } else if (st.ball.air && p.job !== "man") {
          tx = st.ball.x;
          ty = st.ball.y;
        } else if (p.job === "rush") {
          tx = qb ? qb.x : carrier.x;
          ty = qb ? qb.y : carrier.y;
        } else if (p.job === "man") {
          var man = null;
          st.players.forEach(function (q) { if (q.num === p.man) man = q; });
          tx = man ? man.x + 0.8 : p.x;
          ty = man ? man.y : p.y;
        } else {
          var zone = p.zone || { x: p.x, y: p.y };
          tx = zone.x;
          ty = zone.y;
          if (qb && !st.ball.air) ty = zone.y * 0.65 + qb.y * 0.35;
        }
        var dx = tx - p.x, dy = ty - p.y;
        var dist = Math.hypot(dx, dy) || 1;
        var ax = dx / dist, ay = dy / dist;
        defs.forEach(function (o) {
          if (o === p) return;
          var ox = p.x - o.x, oy = p.y - o.y;
          var od = Math.hypot(ox, oy);
          if (od > 0.001 && od < 1.45) {
            ax += (ox / od) * (1.45 - od) * 2.1;
            ay += (oy / od) * (1.45 - od) * 2.1;
          }
        });
        var nlen = Math.hypot(ax, ay) || 1;
        var slow = st.diffName === "easy" && st.scheme && st.scheme.id === "blitz" && p.job === "man" ? 0.72 : 1;
        p.vx = ax / nlen * p.speed * slow;
        p.vy = ay / nlen * p.speed * slow;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      });
    }
    function pursueLegacy(st, dt) {
      var carrier = st.ball.air ? { x: st.ball.x, y: st.ball.y, vx: st.ball.vx || 0, vy: st.ball.vy || 0 } : st.ball.carrier;
      if (!carrier) return;
      var defs = st.players.filter(function (p) { return p.side === "d"; });
      var ranked = defs.map(function (p) { return { p: p, d: Math.hypot(p.x - carrier.x, p.y - carrier.y) }; });
      ranked.sort(function (a, b) { return a.d - b.d; });
      var chasers = st.diffName === "hard" ? 2 : defs.length;
      ranked.forEach(function (row, i) {
        var p = row.p;
        if (st.offense === "cpu" && p === st.players[st.you]) return;
        if (p.reactLeft > 0) { p.reactLeft -= dt; return; }
        if (p.stun > 0) { p.stun -= dt; return; }
        var chase = i < chasers;
        var tx, ty;
        if (chase) {
          tx = carrier.x + (carrier.vx || 0) * 0.35;
          ty = carrier.y + (carrier.vy || 0) * 0.35;
        } else if (p.man) {
          var man = st.players.filter(function (q) { return q.num === p.man; })[0];
          tx = man ? man.x + 0.8 : p.x;
          ty = man ? man.y : p.y;
        } else {
          tx = st.los + 6;
          ty = p.y;
        }
        var dx = tx - p.x, dy = ty - p.y;
        var dist = Math.hypot(dx, dy) || 1;
        var ax = dx / dist, ay = dy / dist;
        defs.forEach(function (o) {
          if (o === p) return;
          var ox = p.x - o.x, oy = p.y - o.y;
          var od = Math.hypot(ox, oy);
          if (od > 0.001 && od < 1.45) {
            ax += (ox / od) * (1.45 - od) * 2.1;
            ay += (oy / od) * (1.45 - od) * 2.1;
          }
        });
        var n = Math.hypot(ax, ay) || 1;
        p.vx = ax / n * p.speed;
        p.vy = ay / n * p.speed;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      });
    }

    function writeResume(st) {
      var blob = {
        quarter: st.quarter, next: st.quarter + 1, qclock: 90,
        playerPts: st.playerPts, cpuPts: st.cpuPts, down: st.down, los: st.los,
        firstAt: st.firstAt, offense: st.offense, team: st.playerClub.id, visitor: st.cpuClub.id
      };
      st.resumeBlob = blob;
      try { S.ensureArcade(root.CaptainAdventure.state()).resume = blob; } catch (e) { warn("gridiron:save-resume", e); }
      return blob;
    }
    function beginKick(st, kind) {
      if (kind === "punt") { startPuntFlight(st, {}); return; }
      roster(st);
      st.phase = "kick";
      st.kickKind = kind;
      st.kickDone = false;
      st.punt = null;
      st.kickSim = root.CAFieldGoal.create({ diff: st.diffName, seed: (st.rand() * 1e9) | 0 });
      st.kickSim.dist = kind === "xp" ? 15 : Math.max(18, Math.min(55, 100 - st.los));
      st.kickSim.openNormal = !!st.openNormal;
      st.kickSim.openHard = !!st.openHard;
      root.CAFieldGoal.freshWind(st.kickSim);
      st.msg = kind === "xp" ? "EXTRA POINT" : "FIELD GOAL";
      st._autoKick = 0;
    }
    function startPuntFlight(st, spec) {
      spec = spec || {};
      roster(st);
      var yards = spec.yards != null ? spec.yards : puntYards(0.62, S.skill.kick(offClub(st).kick));
      var toY = spec.oob ? 14 : (spec.y || 0);
      var toX = spec.touchback ? Math.max(100, st.los + yards) : st.los + yards;
      st.phase = "kick";
      st.kickKind = "punt";
      st.kickDone = false;
      st.kickSim = null;
      st.punt = {
        t: 0,
        dur: 1.05,
        fromX: st.los,
        fromY: 0,
        toX: toX,
        toY: toY,
        fair: !!spec.fair,
        oob: !!spec.oob,
        touchback: !!spec.touchback || toX >= 100,
        returnYards: spec.returnYards || 0,
        kickoff: !!spec.kickoff
      };
      st.ball.air = true;
      st.ball.carrier = null;
      st.ball.x = st.los;
      st.ball.y = 0;
      st.ball.h = 0.2;
      st.msg = "PUNT";
      st.msgT = 1.2;
      st.camX = frameCam(st);
    }
    function startKickoff(st) {
      var land = 85;
      st._kicker = st.offense;
      startPuntFlight(st, { yards: land - (st.los || 30), y: 0.4, returnYards: 10, kickoff: true });
      st.msg = "KICKOFF";
      st.msgT = 1.2;
    }
    function startReturn(st, carrier, spec) {
      spec = spec || {};
      carrier.vx = 0;
      carrier.vy = 0;
      st.phase = "live";
      st.play = {
        kind: "return",
        speed: spec.speed || 8,
        dir: spec.dir || -1,
        left: spec.yards || 0,
        spot: spec.spot,
        msg: spec.msg || "RETURN",
        flip: !!spec.flip
      };
      st.ball.air = false;
      st.ball.h = 0;
      st.ball.carrier = carrier;
      st.ball.x = carrier.x;
      st.ball.y = carrier.y;
      st.clockOn = false;
      st.msg = spec.msg || "RETURN";
      st.msgT = 1;
    }
    function finishReturn(st) {
      var play = st.play || {};
      if (play.flip) {
        if (play.kicker) st.offense = play.kicker;
        giveBall(st, play.spot, play.msg || "RETURN");
      }
      st.phase = "dead";
      st.deadT = 0.35;
      st.clockOn = true;
      st.play = { kind: "run", speed: 0, delay: 0 };
    }
    function stepReturn(st, dt) {
      dt = clampDt(dt);
      var play = st.play;
      var carrier = st.ball.carrier;
      if (!play || !carrier || play.left <= 0) { finishReturn(st); return; }
      var stepYd = Math.min(play.left, (play.speed || 8) * dt);
      play.left -= stepYd;
      carrier.x += (play.dir || -1) * stepYd;
      st.ball.x = carrier.x;
      st.ball.y = carrier.y;
      st.ball.air = false;
      if (play.left <= 0) finishReturn(st);
    }
    function finishPunt(st) {
      var p = st.punt || {};
      var land = p.toX || st.los;
      var msg = p.kickoff ? "KICKOFF" : "PUNT";
      var spot;
      if (!p.kickoff && (p.touchback || land >= 100)) {
        spot = 20;
        msg = "TOUCHBACK";
      } else if (!p.kickoff && (p.oob || Math.abs(p.toY || 0) > 12)) {
        spot = 100 - spotOf(land);
        msg = "OUT OF BOUNDS";
      } else if (!p.kickoff && p.fair) {
        spot = 100 - spotOf(land);
        msg = "FAIR CATCH";
      } else {
        var caught = spotOf(land);
        var back = p.returnYards || 0;
        spot = 100 - spotOf(caught - back);
        msg = p.kickoff ? "KICKOFF" : "PUNT RETURN";
        if (back > 0) {
          var ret = st.players.filter(function (pl) { return pl.side === "d" && pl.role === "s"; })[0];
          if (!ret) ret = st.players.filter(function (pl) { return pl.side === "d"; })[0];
          if (ret) {
            ret.x = caught;
            ret.y = p.toY || 0;
            st.punt = null;
            st.kickSim = null;
            startReturn(st, ret, { yards: back, dir: -1, speed: 9, spot: spot, msg: msg, flip: true, kicker: st._kicker || st.offense });
            return;
          }
        }
      }
      var clockOut = st.qclock <= 0;
      if (p.kickoff && st._kicker) st.offense = st._kicker;
      giveBall(st, spot, msg);
      st.punt = null;
      st.ball.air = false;
      st.ball.h = 0;
      st.kickDone = true;
      st.phase = "dead";
      st.deadT = 0.4;
      st.pending = "";
      st.why = clockOut ? "clock" : "";
      if (clockOut) st.qclock = 0;
    }
    function stepPunt(st, dt) {
      dt = clampDt(dt);
      var p = st.punt;
      if (!p) { st.phase = "pick"; return; }
      p.t += dt;
      var u = Math.min(1, p.t / p.dur);
      st.ball.air = u < 1;
      st.ball.carrier = null;
      st.ball.x = p.fromX + (p.toX - p.fromX) * u;
      st.ball.y = p.fromY + (p.toY - p.fromY) * u;
      st.ball.h = Math.sin(Math.min(1, u) * Math.PI) * 4.2;
      if (st.qclock <= 0) { st.qclock = 0; st.clockOn = false; }
      glideCam(st, dt);
      if (u >= 1) finishPunt(st);
    }
    function endQuarter(st) {
      st.clockOn = false;
      if (st.quarter >= 4) {
        st.phase = "final";
        st.over = true;
        st.msg = "FINAL";
        return;
      }
      if (st.quarter === 2) {
        st.phase = "half";
        st.halfI = 0;
        st.halfWrong = false;
        st.msg = "HALFTIME";
        return;
      }
      st.phase = "quarter";
      st.msg = "END OF Q" + st.quarter;
      writeResume(st);
    }
    function openNext(st) {
      if (st.why === "td" && st.playerTd && st.replay && st.replay.length && !st.replaySeen) {
        st.phase = "replay";
        st.replayI = 0;
        st.replaySeen = true;
        st.clockOn = false;
        return;
      }
      if (st.pending === "xp") { st.pending = ""; beginKick(st, "xp"); return; }
      if (st.pending === "safety") { st.pending = ""; giveBall(st, 35, "FREE KICK"); }
      if (st.pending === "turnover") {
        var from = st.los;
        st.pending = "";
        giveBall(st, 100 - from, "CHANGE");
      }
      if (st.qclock <= 0) { endQuarter(st); return; }
      if (st.pending === "fourth" && st.offense === "player") {
        st.phase = "fourth";
        st.cursor = st.diffName === "easy" ? (st.los >= 65 ? 2 : 1) : 0;
        st.msg = "FOURTH DOWN";
        return;
      }
      if (st.why === "clock") { st.why = ""; endQuarter(st); return; }
      if (st.down === 4 && st.offense === "cpu") { beginKick(st, st.los >= 65 ? "fg" : "punt"); return; }
      roster(st);
      st.phase = "pick";
      st.clockOn = true;
      if (st.offense === "cpu") beginCall(st);
      else { st.camX = frameCam(st); st.msg = "PICK A PLAY, THEN HIKE."; }
    }
    function tickClock(st, dt) {
      if (!st.clockOn) return;
      if (st.phase === "half" || st.phase === "replay" || st.phase === "celebrate" || st.phase === "quarter" || st.phase === "teams" || st.phase === "opp" || st.phase === "final") return;
      if (st.qclock < 0) st.qclock = 0;
      st.qclock -= dt;
    }
    function chooseTeam(st, hit, input) {
      if (hit.left) st.cursor = ((st.cursor || 0) + 7) % 8;
      if (hit.right) st.cursor = ((st.cursor || 0) + 1) % 8;
      if (hit.up || hit.down) st.cursor = ((st.cursor || 0) + 4) % 8;
      if (hit.n1) st.cursor = 0;
      if (hit.n2) st.cursor = 1;
      if (hit.n3) st.cursor = 2;
      if (hit.n4) st.cursor = 3;
      if (input.tap) {
        var col = Math.max(0, Math.min(3, Math.floor((input.tap.x - 24) / 234)));
        var row = input.tap.y > 340 ? 1 : 0;
        st.cursor = row * 4 + col;
      }
      if (S.take(st.buf, "action")) {
        if (st.phase === "teams") {
          st.playerClub = S.CLUBS[(st.cursor || 0) % 8];
          var autoClub = S.nearestClub(st.playerClub.id);
          st.autoOppId = autoClub.id;
          st.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(autoClub.id));
          st.phase = "opp";
          st.msg = "PICK OPPONENT";
        } else {
          st.cpuClub = S.CLUBS[(st.cursor || 0) % 8];
          try {
            var a = S.ensureArcade(root.CaptainAdventure.state());
            a.team = st.playerClub.id;
            a.opp.visitor = st.cpuClub.id;
          } catch (e) { warn("gridiron:audio-play", e); }
          st.phase = "pick";
          roster(st);
          st.msg = st.playerClub.short + " VS " + st.cpuClub.short;
        }
      }
    }
    function chooseFourth(st, hit, input) {
      if (hit.n1) st.cursor = 0;
      if (hit.n2) st.cursor = 1;
      if (hit.n3) st.cursor = 2;
      if (input.tap) {
        var i = Math.max(0, Math.min(2, Math.floor(input.tap.x / 320)));
        st.cursor = i;
      }
      if (!S.take(st.buf, "action")) return;
      if (st.cursor === 0) { st.pending = ""; st.phase = "pick"; st.msg = "GO FOR IT"; return; }
      beginKick(st, st.cursor === 1 ? "punt" : "fg");
    }
    function anyHit(hit) {
      if (!hit) return false;
      for (var k in hit) if (hit[k]) return true;
      return false;
    }
    function runCelebrate(st, dt, hit, input) {
      st.clockOn = false;
      st.celeT = (st.celeT || 0) + dt;
      if (st.confetti) {
        st.confetti.forEach(function (c) { c.y += c.vy * dt; if (c.y > 560) c.y = 70; });
      }
      if (anyHit(hit) || (input && input.tap) || st.celeT >= 2.1) {
        st.phase = "replay";
        st.replayI = 0;
        st.replaySeen = true;
        st.clockOn = false;
      }
    }
    function runKick(st, dt, input) {
      if (st.punt) { stepPunt(st, dt); return; }
      if (!st.kickSim) { st.phase = "pick"; return; }
      if (st.offense === "cpu" && st.kickSim.phase !== "flight" && st.kickSim.phase !== "result" && st.kickSim.phase !== "replay") {
        st._autoKick = (st._autoKick || 0) + dt;
        if (st._autoKick > 0.35) input = { held: {}, hit: { action: true } };
      }
      var before = st.kickSim.phase;
      root.CAFieldGoal.step(st.kickSim, dt, input, st.qclock);
      if (st.kickDone) return;
      if (st.kickKind === "punt" && before !== "flight" && st.kickSim.phase === "flight") {
        st.kickDone = true;
        var yards = puntYards(st.kickSim.pow, S.skill.kick(offClub(st).kick));
        var land = st.los + yards;
        if (land >= 100) giveBall(st, 20, "TOUCHBACK");
        else giveBall(st, 100 - Math.min(99, land), "PUNT");
        st.phase = "dead";
        st.deadT = 0.4;
        st.pending = "";
        st.kickSim = null;
        return;
      }
      if ((st.kickKind === "fg" || st.kickKind === "xp") && (st.kickSim.phase === "replay" || st.kickSim.phase === "result")) {
        st.kickDone = true;
        var good = !!st.kickSim.good;
        var side = st.offense === "player" ? "player" : "cpu";
        if (good) {
          var pts = st.kickKind === "xp" ? 1 : 3;
          addPoints(st, side, pts, st.kickKind === "xp" ? "EXTRA POINT" : "FIELD GOAL");
        }
        st.kickSim = null;
        if (st.kickKind === "fg" && !good) {
          giveBall(st, 100 - st.los, "NO GOOD");
          st.phase = "dead";
          st.deadT = 0.45;
          st.pending = "";
          st.why = "";
        } else startKickoff(st);
        return;
      }
    }
    function runReplay(st, dt, hit) {
      st.clockOn = false;
      st.replayI += dt * 8;
      var frame = st.replay && st.replay[Math.min(st.replay.length - 1, st.replayI | 0)];
      if (frame) {
        var nxt = st.replay[Math.min(st.replay.length - 1, (st.replayI | 0) + 1)] || frame;
        var blend = st.replayI - (st.replayI | 0);
        st.ball.air = true;
        st.ball.carrier = null;
        st.ball.x = frame.x + (nxt.x - frame.x) * blend;
        st.ball.y = frame.y + ((nxt.y || 0) - frame.y) * blend;
        st.ball.h = (frame.h || 0) + ((nxt.h || 0) - (frame.h || 0)) * blend;
      }
      glideCam(st, dt);
      if (st.replayI >= (st.replay ? st.replay.length : 0) || anyHit(hit)) {
        st.replay = null;
        st.clockOn = true;
        st.phase = "dead";
        st.deadT = 0.15;
        st.why = "";
      }
    }
    function answerHalf(st, i) {
      var q = HALF[st.halfI];
      if (!q) return st;
      var right = i === q.answer;
      st.msg = right ? "YES" : q.why;
      st.halfWrong = !right;
      if (!right) st._missedHalf = true;
      st.halfI++;
      if (st.halfI >= HALF.length) {
        var pay = !st.gatePaid && !st.halfPaid && !st._missedHalf ? 20 : 0;
        if (pay) {
          st.halfPaid = true;
          st.gatePaid = true;
          st.paidCoins = 20;
          try { root.CaptainAdventure.setScore((root.CaptainAdventure.state().score || 0) + 20); } catch (e) { warn("gridiron:score-update", e); }
        } else st.paidCoins = 0;
        st.quarter = 3;
        st.qclock = 90;
        st.clockOn = true;
        st.phase = "pick";
        st.msg = pay ? "GATE 20" : "SECOND HALF";
      }
      return st;
    }
    function step(st, dt, input) {
      input = input || {};
      var held = input.held || {};
      var hit = input.hit || {};
      if (held.d) { /* D is unused on purpose. */ }
      if (st.hold > 0) { st.hold -= dt; st.msgT = Math.max(0, st.msgT - dt); return; }
      S.press(st.buf, { hit: hit }, ["action", "dive"]);
      S.decay(st.buf, dt);
      st.msgT = Math.max(0, st.msgT - dt);
      if (st.chainFlash > 0) st.chainFlash -= dt;
      if (st.scoreFlash > 0) st.scoreFlash = Math.max(0, st.scoreFlash - dt);
      if (st.puffs && st.puffs.length) {
        if (S && S.motionPaused && S.motionPaused()) {
          st.puffs = [];
        } else {
          st.puffs.forEach(function (pf) { pf.x += pf.vx * dt; pf.y += pf.vy * dt; pf.vy += 40 * dt; pf.life -= dt; pf.r += dt * 10; });
          st.puffs = st.puffs.filter(function (pf) { return pf.life > 0; });
        }
      }
      if (st.players) st.players.forEach(function (p) { if (p.squash > 0) p.squash = Math.max(0, p.squash - dt * 5); });
      if (st.freeze > 0) { st.freeze -= dt; return; }
      if (st.coyote > 0) st.coyote -= dt;
      tickClock(st, dt);

      if (st.phase === "teams" || st.phase === "opp") { chooseTeam(st, hit, input); return; }
      if (st.phase === "fourth") { chooseFourth(st, hit, input); return; }
      if (st.phase === "celebrate") { runCelebrate(st, dt, hit, input); return; }
      if (st.phase === "kick") { runKick(st, dt, input); return; }
      if (st.phase === "replay") { runReplay(st, dt, hit); return; }
      if (st.phase === "half" || st.phase === "quarter" || st.phase === "final") {
        if (st.phase === "half") {
          var choice = -1;
          if (hit.n1) choice = 0;
          if (hit.n2) choice = 1;
          if (hit.n3) choice = 2;
          if (hit.n4) choice = 3;
          if (choice < 0 && input.tap && input.tap.y >= 210 && input.tap.y < 532 && input.tap.x > 160 && input.tap.x < 800) {
            choice = Math.floor((input.tap.y - 220) / 78);
          }
          if (choice >= 0 && choice < 4) answerHalf(st, choice);
          return;
        }
        var quarterTap = input.tap && input.tap.x > 160 && input.tap.x < 800 && input.tap.y > 160 && input.tap.y < 420;
        if (st.phase === "quarter" && (S.take(st.buf, "action") || quarterTap)) {
          st.quarter += 1;
          st.qclock = 90;
          st.clockOn = true;
          st.phase = "pick";
          if (st.offense === "cpu") beginCall(st);
          try { var arc = S.ensureArcade(root.CaptainAdventure.state()); arc.resume = null; } catch (e) { warn("gridiron:clear-resume", e); }
        }
        if (st.phase === "final") st.over = true;
        return;
      }
      if (st.phase === "set") { glideCam(st, dt); return; }
      if (st.phase === "pick") {
        if (st.qclock <= 0) { endQuarter(st); return; }
        if (st.autoHike) { st.autoHike = false; hike(st); return; }
        var calling = st.offense === "cpu";
        if (hit.n1) st.cursor = 0;
        if (hit.n2) st.cursor = 1;
        if (hit.n3) st.cursor = 2;
        if (hit.n4) st.cursor = 3;
        if (!calling && hit.n6) { st.page = st.page === "run" ? "pass" : "run"; st.cursor = 0; S.audio.blip(660, 0.05, "square"); }
        if (hit.n5) cycleDiff(st);
        if (hit.opp) { st.opp = (st.opp + 1) % S.OPPONENTS.length; roster(st); if (calling) applyScheme(st, SCHEMES[st.cursor || 0].id); }
        if (input.tap) pickCard(st, input.tap);
        if (calling && st._callCursor !== st.cursor) {
          st._callCursor = st.cursor;
          applyScheme(st, SCHEMES[st.cursor || 0].id);
        }
        if (S.take(st.buf, "action")) { if (calling) startCpuSnap(st); else hike(st); }
        glideCam(st, dt);
        return;
      }
      if (st.phase === "dead") {
        st.deadT -= dt;
        if (st.deadT <= 0) openNext(st);
        return;
      }

      if (st.play && st.play.kind === "return") {
        st.liveT += dt;
        stepReturn(st, dt);
        glideCam(st, dt);
        return;
      }
      st.liveT += dt;
      if (st.samples && st.samples.length < 48) {
        var mark = (st.liveT * 8) | 0;
        if (mark !== st._sampleMark) {
          st._sampleMark = mark;
          st.samples.push({ x: st.ball.x, y: st.ball.y, h: st.ball.h || 0, cam: (st.ball.x || st.los) - 12 });
        }
      }
      var play = st.play;
      st.players.forEach(function (p) {
        if (p.side === "o" && p !== st.ball.carrier) follow(p, dt);
        if (p.side === "o" && p.role === "rb" && play.kind === "run" && st.liveT < (play.delay || 0)) follow(p, dt);
      });

      if (!st.ball.air && play.kind === "run") {
        var rb = st.players.filter(function (p) { return p.role === "rb"; })[0];
        var qb = st.players.filter(function (p) { return p.role === "qb"; })[0];
        if (st.liveT < (play.delay || 0)) {
          st.ball.carrier = qb;
          st.ball.x = qb.x; st.ball.y = qb.y;
        } else {
          st.ball.carrier = rb;
          var runner = st.yac > 0 && st.ball.carrier ? st.ball.carrier : rb;
          var drive = st.offense === "player" ? held : { right: true };
          var sp = play.speed * S.skill.speed(offClub(st).speed) * (st.recover > 0 ? 0.45 : 1);
          if (drive.right) sp *= 1.12;
          if (drive.left) sp *= 0.55;
          var vy = drive.up ? -7.5 : drive.down ? 7.5 : 0;
          runner.vx = sp; runner.vy = vy;
          runner.x += sp * dt; runner.y += vy * dt;
          st.ball.carrier = runner;
          st.ball.x = runner.x; st.ball.y = runner.y;
        }
      } else if (!st.ball.air && play.kind === "pass") {
        var qb2 = st.players.filter(function (p) { return p.role === "qb"; })[0];
        st.ball.carrier = qb2;
        st.ball.x = qb2.x; st.ball.y = qb2.y;
        if (hit.b && st.offense !== "cpu") { st.target = (st.target + 1) % Math.max(1, st.receivers.length); S.audio.blip(900, 0.04, "square"); }
        if (st.offense === "cpu" && st.liveT > 0.55) {
          if (st.forceOpen) aimOpen(st);
          throwBall(st);
        }
        if (S.take(st.buf, "action")) throwBall(st);
        if (st.liveT > 3.6) endPlay(st, "sack");
      }

      if (st.ball.air) {
        st.ball.fu += dt / st.ball.ft;
        var u = Math.min(1, st.ball.fu);
        st.ball.x = st.ball.sx + (st.ball.tx - st.ball.sx) * u;
        st.ballTrail = st.ballTrail || [];
        st.ballTrail.push({ x: sx(st, st.ball.x), y: sy(st, st.ball.y) - 48 - st.ball.h * 22 });
        if (st.ballTrail.length > 10) st.ballTrail.shift();
        st.ball.y = st.ball.sy + (st.ball.ty - st.ball.sy) * u;
        st.ball.h = Math.sin(u * Math.PI) * 3.2;
        st.ball.vx = (st.ball.tx - st.ball.sx) / st.ball.ft;
        st.ball.vy = (st.ball.ty - st.ball.sy) / st.ball.ft;
        if (u >= 1) resolveCatch(st);
      }

      if (st.phase !== "live") { glideCam(st, dt); return; }
      pursue(st, dt);

      if (!st.ball.air && st.ball.carrier) {
        var near = closestDef(st, st.ball.carrier.x, st.ball.carrier.y);
        var inRange = near.p && near.d < 1.15;
        if (st.nearLast && !inRange) st.coyote = 0.15;
        st.nearLast = !!inRange;
        var youP = st.offense === "cpu" ? st.players[st.you] : null;
        if (youP) {
          var assist = st.diffName === "easy" ? 0.25 : st.diffName === "normal" ? 0.1 : 0;
          var steerX = (held.right ? 8 : 0) - (held.left ? 8 : 0);
          var steerY = (held.down ? 8 : 0) - (held.up ? 8 : 0);
          if (steerX || steerY) {
            youP.x += steerX * dt;
            youP.y += steerY * dt;
          } else if (assist) {
            youP.y += (st.ball.carrier.y - youP.y) * assist * 3 * dt;
            youP.x += Math.max(-6, Math.min(6, st.ball.carrier.x - youP.x)) * dt;
          }
          if (hit.b) {
            var spot = st.ball.air ? st.ball : (st.ball.carrier || st.ball);
            var best = st.you, bd = 1e9, second = st.you, sd = 1e9;
            st.players.forEach(function (p, i) {
              if (p.side !== "d") return;
              var dist = Math.hypot(p.x - spot.x, p.y - spot.y);
              if (dist < bd) { second = best; sd = bd; best = i; bd = dist; }
              else if (dist < sd) { second = i; sd = dist; }
            });
            st.you = best === st.you ? second : best;
            youP = st.players[st.you];
          }
        }
        var wantDive = false;
        if (youP) {
          if (st.buf.dive > 0 && Math.hypot(youP.x - st.ball.carrier.x, youP.y - st.ball.carrier.y) < 1.35) {
            st.buf.dive = 0;
            endPlay(st, "tackle");
            glideCam(st, dt);
            return;
          }
        } else wantDive = S.take(st.buf, "dive") || (st.coyote > 0 && hit.dive);
        if (wantDive && st.ball.carrier.diving <= 0) {
          st.ball.carrier.diving = 0.22;
          st.coyote = 0;
          S.audio.blip(300, 0.06, "square");
        }
        if (st.ball.carrier.diving > 0) {
          st.ball.carrier.diving -= dt;
          st.ball.carrier.x += 7 * dt;
          st.ball.x = st.ball.carrier.x;
          var wrap = closestDef(st, st.ball.carrier.x, st.ball.carrier.y);
          if (wrap.p && wrap.d < 1.7 && !st.noTackle) {
            st.freeze = 0.12;
            st.ball.carrier.diving = 0;
            if (st.rand() < brokenChance(st)) { wrap.p.stun = 0.4; st.msg = "BROKEN"; st.msgT = 0.5; }
            else endPlay(st, "tackle");
          } else if (st.ball.carrier.diving <= 0) {
            st.recover = 0.35;
            st.msg = "MISSED DIVE";
            st.msgT = 0.4;
          }
        } else if (st.recover > 0) st.recover -= dt;
        if (st.phase === "live" && !st.noTackle && inRange && near.p !== youP && st.ball.carrier.diving <= 0) {
          if (st.rand() < brokenChance(st)) { near.p.stun = 0.35; }
          else endPlay(st, "tackle");
        }
        if (st.phase === "live" && Math.abs(st.ball.y) > 12.4) endPlay(st, "oob");
        if (st.phase === "live" && st.ball.x >= 100) scoreTD(st);
      }
      glideCam(st, dt);
    }

    function throwBall(st) {
      var idx = st.receivers[st.target] != null ? st.receivers[st.target] : st.receivers[0];
      var recv = st.players[idx];
      if (!recv) return;
      var lead = 0.3 + st.rand() * 0.3 + S.skill.pass(offClub(st).pass);
      st.ball.air = true;
      st.ball.carrier = null;
      st.ball.sx = st.ball.x;
      st.ball.sy = st.ball.y;
      st.ball.tx = recv.x + (recv.vx || 0) * lead;
      st.ball.ty = recv.y + (recv.vy || 0) * lead;
      var dist = Math.hypot(st.ball.tx - st.ball.sx, st.ball.ty - st.ball.sy);
      st.ball.ft = Math.max(0.32, Math.min(1.05, dist / 16));
      st.ball.fu = 0;
      st.ball.recv = recv;
      st.msg = "PASS";
      st.msgT = 0.4;
      S.audio.blip(640, 0.07, "square");
    }
    function resolveCatch(st) {
      var recv = st.ball.recv;
      var near = closestDef(st, recv.x, recv.y);
      st.ball.air = false;
      st.ball.h = 0;
      st.ball.x = recv.x;
      st.ball.y = recv.y;
      if (st.forceInt || (near.p && near.d < 0.85 && st.rand() < st.diff.intercept)) {
        var picker = near.p || st.players.filter(function (p) { return p.side === "d"; })[0];
        if (picker) {
          picker.x = recv.x;
          picker.y = recv.y;
          var endX = picker.x - 12;
          st.forceInt = false;
          st.intercepted = true;
          startReturn(st, picker, { yards: 12, dir: -1, speed: 8, spot: 100 - spotOf(endX), msg: "PICKED", flip: true });
          return;
        }
        endPlay(st, "int");
        return;
      }
      var openAt = st.diff.openAt + S.skill.pass(offClub(st).pass);
      if (!near.p || near.d > openAt) {
        st.ball.carrier = recv;
        recv.x = st.ball.x; recv.y = st.ball.y;
        st.yac = 8;
        st.msg = "COMPLETE";
        st.msgT = 0.6;
        S.audio.blip(820, 0.09, "triangle");
        st.play = { kind: "run", speed: 6.2, delay: 0, lane: recv.y, name: "After catch" };
        recv.vx = 6.2;
      } else endPlay(st, "inc");
    }

    function edgePad() {
      if (typeof document === "undefined") return 24;
      var canvas = document.querySelector("#mg canvas");
      if (!canvas || !canvas.getBoundingClientRect) return 24;
      var w = canvas.getBoundingClientRect().width;
      if (!w) return 24;
      return 24 * (960 / w);
    }
    function portraitView() {
      if (typeof window !== "undefined" && window.innerWidth && window.innerHeight) return window.innerHeight > window.innerWidth;
      return !!root.__gridironPortrait;
    }
    function viewSpan(st) {
      return st && st.scheme && st.scheme.id === "prevent" ? 30 : YARDS;
    }
    function ballFocus(st) {
      if (!st || !st.ball) return (st && st.los) || 30;
      if (st.phase === "celebrate") return 100;
      if (st.ball.air) return st.ball.x;
      if (st.ball.carrier) return st.ball.carrier.x;
      return st.ball.x;
    }
    function followPlay(st) {
      if (!st || !st.ball) return false;
      if (st.ball.air) return true;
      if (st.play && st.play.kind === "return") return true;
      return st.phase === "live" || st.phase === "kick" || st.phase === "replay" || st.phase === "celebrate";
    }
    function frameCam(st) {
      var span = viewSpan(st);
      if (followPlay(st)) return ballFocus(st) - span * 0.4;
      var anchor = st.los || 30;
      var reach = span > YARDS ? 18 : 12;
      var minX = anchor;
      var maxX = anchor;
      if (st.ball && Math.abs(st.ball.x - anchor) <= reach) { minX = Math.min(minX, st.ball.x); maxX = Math.max(maxX, st.ball.x); }
      (st.players || []).forEach(function (p) {
        if (Math.abs(p.x - anchor) > reach) return;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
      });
      if (st.firstAt) maxX = Math.max(maxX, Math.min(st.firstAt, anchor + reach));
      var spritePad = (edgePad() + 18 * SCALE) / (960 / span);
      if (portraitView()) {
        var camP = minX - spritePad;
        var losAt = (anchor - camP) / span;
        if (losAt < 0.26) camP = anchor - 0.26 * span;
        if (losAt > 0.32) camP = anchor - 0.32 * span;
        if (minX - camP < spritePad) camP = minX - spritePad;
        return camP;
      }
      var margin = 2.8;
      var cam = minX - margin;
      if (cam + span < maxX + margin) cam = minX - spritePad;
      if (minX - cam < spritePad) cam = minX - spritePad;
      return cam;
    }
    function glideCam(st, dt) {
      st.camX = S.followCam(st.camX, frameCam(st), dt, 40);
    }
    function cycleDiff(st) {
      var order = ["easy"];
      if (st.openNormal) order.push("normal");
      if (st.openHard) order.push("hard");
      var i = order.indexOf(st.diffName);
      st.diffName = order[(i + 1) % order.length];
      st.diff = DIFF[st.diffName];
      st.msg = st.diffName.toUpperCase();
      st.msgT = 0.6;
    }
    function cardWrap(ctx, text, x, y, w) {
      var words = String(text || "").split(" ");
      var line = "", lines = [], i;
      for (i = 0; i < words.length; i++) {
        var next = line ? line + " " + words[i] : words[i];
        if (line && ctx.measureText(next).width > w) { lines.push(line); line = words[i]; }
        else line = next;
      }
      if (line) lines.push(line);
      lines.slice(0, 2).forEach(function (ln, n) { ctx.fillText(ln, x, y + n * 16); });
    }
    function pickCard(st, tap) {
      var cards = cardRects();
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i];
        if (tap.x >= c.x && tap.x <= c.x + c.w && tap.y >= c.y && tap.y <= c.y + c.h) st.cursor = i;
      }
    }
    function cardRects() {
      return [0, 1, 2, 3].map(function (i) {
        return { x: 10 + i * 238, y: 438, w: 230, h: 154 };
      });
    }
    function diagramOf(play, defense) {
      if (defense) {
        return {
          marks: [[1.4, -3.8], [1.4, -0.2], [1.4, 3.6], [4.5, -3], [4.7, 2.4], [2.4, -9], [2.4, 9], [8.8, -4.8], [8.8, 5]],
          routes: []
        };
      }
      var marks = [[-1.1, -5.4], [-1.05, -2.6], [-1.15, 0.2], [-1.05, 3], [-0.7, 5.8], [-4.6, -0.8], [-5.8, 2], [0.35, -9], [0.35, 9]];
      var routes = [];
      if (play && play.kind === "run") {
        routes.push({ color: "#ffe14a", pts: [[-5.8, 2], [3, play.lane], [16, play.lane]] });
      } else if (play && play.id === "screen") {
        var screen = [[-5.8, 2]];
        (play.wps || []).forEach(function (w) { screen.push([w[0], w[1]]); });
        routes.push({ color: "#ff7a1a", pts: screen });
      } else if (play && play.wps) {
        var primary = [[0.35, -9]];
        play.wps.forEach(function (w) { primary.push([w[0], w[1] * -1]); });
        routes.push({ color: "#ff7a1a", pts: primary });
        routes.push({ color: "#7ec8ff", pts: [[0.35, 9], [9, 9 * 0.65]] });
      }
      return { marks: marks, routes: routes };
    }
    function drawDiagram(ctx, play, defense, x, y, w, h) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillStyle = "#3dff62";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#14c943";
      for (var stripe = 0; stripe < w; stripe += 12) if ((stripe / 12) % 2) ctx.fillRect(x + stripe, y, 12, h);
      var x0 = -8, x1 = 20, y0 = -12, y1 = 12;
      function mx(v) { return x + ((v - x0) / (x1 - x0)) * w; }
      function my(v) { return y + ((v - y0) / (y1 - y0)) * h; }
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx(0), y + 3);
      ctx.lineTo(mx(0), y + h - 3);
      ctx.stroke();
      var diag = diagramOf(play, defense);
      diag.routes.forEach(function (route) {
        if (!route.pts || route.pts.length < 2) return;
        ctx.strokeStyle = route.color;
        ctx.fillStyle = route.color;
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        route.pts.forEach(function (pt, i) {
          if (i) ctx.lineTo(mx(pt[0]), my(pt[1]));
          else ctx.moveTo(mx(pt[0]), my(pt[1]));
        });
        ctx.stroke();
        var tip = route.pts[route.pts.length - 1];
        var prev = route.pts[route.pts.length - 2];
        var ang = Math.atan2(my(tip[1]) - my(prev[1]), mx(tip[0]) - mx(prev[0]));
        ctx.beginPath();
        ctx.moveTo(mx(tip[0]), my(tip[1]));
        ctx.lineTo(mx(tip[0]) - Math.cos(ang - 0.45) * 8, my(tip[1]) - Math.sin(ang - 0.45) * 8);
        ctx.lineTo(mx(tip[0]) - Math.cos(ang + 0.45) * 8, my(tip[1]) - Math.sin(ang + 0.45) * 8);
        ctx.closePath();
        ctx.fill();
      });
      ctx.lineWidth = 1.6;
      diag.marks.forEach(function (o) {
        ctx.beginPath();
        ctx.arc(mx(o[0]), my(o[1]), 3.3, 0, 6.3);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.strokeStyle = "#14301c";
        ctx.stroke();
      });
      ctx.restore();
    }
    function paintYardNum(ctx, x, y, yard) {
      var num = yard <= 50 ? yard : 100 - yard;
      var dir = yard <= 50 ? 1 : -1;
      ctx.save();
      ctx.translate(x, y);
      ctx.font = "800 48px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#0c4a22";
      ctx.strokeText(String(num), 0, 0);
      ctx.fillStyle = "#fff";
      ctx.fillText(String(num), 0, 0);
      ctx.beginPath();
      ctx.moveTo(dir * 48, 0);
      ctx.lineTo(dir * 34, -8);
      ctx.lineTo(dir * 34, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    var TURF = null;
    function turfPattern(ctx) {
      if (!root.document || !root.document.createElement) return null;
      if (!TURF) {
        var c = root.document.createElement("canvas");
        c.width = 64;
        c.height = 32;
        var g = c.getContext("2d");
        var row;
        for (row = 0; row < 32; row += 4) {
          g.fillStyle = (row / 4) % 2 ? "rgba(255,255,255,0.18)" : "rgba(0,45,14,0.16)";
          g.fillRect(0, row, 64, 4);
        }
        var speck;
        for (speck = 0; speck < 110; speck++) {
          g.fillStyle = speck % 3 ? "rgba(255,255,255,0.28)" : "rgba(0,55,18,0.32)";
          g.fillRect((speck * 19) % 64, (speck * 11) % 32, 1, 2);
        }
        TURF = c;
      }
      return ctx.createPattern(TURF, "repeat");
    }

    function sx(st, x) { return (x - st.camX) * (960 / viewSpan(st)); }
    function sy(st, y) {
      // Feet sit low enough that the helmet and the carrier arrow stay under the top field line.
      if (st.phase === "pick" || st.phase === "teams" || st.phase === "opp" || st.phase === "fourth" || st.phase === "half" || st.phase === "quarter") return 296 + y * 9.5;
      return 348 + y * 13;
    }
    function drawCrowd(st, ctx, fieldTop) {
      var t = (st.liveT || 0) + (st.celeT || 0) + (st.punt && st.punt.t || 0);
      var pkSt = S.ballpark ? S.ballpark(st.playerClub && st.playerClub.id) : { wall: "#1c3c68", wallCap: "#ffd23f" };
      var rim = ctx.createLinearGradient(0, 74, 0, 96);
      rim.addColorStop(0, pkSt.wall);
      rim.addColorStop(1, "#0b1a30");
      ctx.fillStyle = rim;
      ctx.fillRect(0, 78, 960, 18);
      var home = offClub(st).jersey;
      var away = defClub(st).jersey;
      for (var i = 0; i < 42; i++) {
        var hype = st.phase === "celebrate" || (st.msg && /TOUCHDOWN|FIRST DOWN|PUNT/.test(st.msg));
        var bob = Math.sin(t * (hype ? 11 : 6) + i * 0.7) * (hype ? 4.5 : 1.5);
        ctx.fillStyle = (i % 3 === 0) ? away : (st.playerClub ? st.playerClub.jersey : home);
        ctx.beginPath();
        ctx.arc(18 + i * 22, 86 + bob, 5, 0, 6.3);
        ctx.fill();
      }
      [18, 942].forEach(function (x) {
        ctx.fillStyle = "#d7dde6";
        ctx.fillRect(x, fieldTop + 8, 8, 70);
        ctx.fillStyle = "#ffd23f";
        ctx.beginPath();
        ctx.arc(x + 4, fieldTop + 8, 7, 0, 6.3);
        ctx.fill();
      });
    }
    function fitLabel(ctx, text, x0, x1, y) {
      var left = Math.max(10, x0), right = Math.min(950, x1);
      var w = right - left;
      if (w < 36) return;
      var size = Math.min(64, Math.max(18, Math.floor(w / Math.max(6, text.length) * 1.8)));
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 " + size + "px Trebuchet MS, sans-serif";
      while (size > 11 && ctx.measureText(text).width > w - 10) {
        size -= 1;
        ctx.font = "700 " + size + "px Trebuchet MS, sans-serif";
      }
      ctx.lineWidth = Math.max(4, size / 7);
      ctx.strokeStyle = "rgba(8,20,12,.55)";
      ctx.strokeText(text, (left + right) / 2, y);
      ctx.fillStyle = "#fff";
      ctx.fillText(text, (left + right) / 2, y);
    }

    function round(ctx, x, y, w, h, r, fill) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    var INK = "#141824";
    var SKIN = "#f3c7a0";
    var PANTS = "#f7f8fa";
    function limb(ctx, x1, y1, x2, y2, color, width) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = width + 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    function helmetSide(ctx, hx, hy, color) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(hx, hy, 16, 13, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(hx, hy, 13, 10.4, 0, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(hx, hy, 10.5, Math.PI * 1.08, Math.PI * 1.72);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.72)";
      ctx.beginPath();
      ctx.ellipse(hx - 3, hy - 4, 5.5, 2.8, -0.4, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hx + 7, hy - 4);
      ctx.lineTo(hx + 18, hy - 1);
      ctx.lineTo(hx + 18, hy + 7);
      ctx.lineTo(hx + 6, hy + 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx + 12, hy - 2);
      ctx.lineTo(hx + 12, hy + 6);
      ctx.stroke();
    }
    function jerseyNo(ctx, p, x, y) {
      if (p.num == null) return;
      ctx.save();
      ctx.font = "800 15px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var ink = p.numInk || "#ffffff";
      var n = parseInt(String(ink).replace("#", ""), 16);
      var lum = (((n >> 16) & 255) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 10;
      ctx.lineWidth = 2;
      ctx.strokeStyle = lum > 140 ? "#14110e" : "#ffffff";
      ctx.strokeText(String(p.num), x, y);
      ctx.fillStyle = ink;
      ctx.fillText(String(p.num), x, y);
      ctx.restore();
    }
    function pads(ctx, x, y, w, h, fill) {
      round(ctx, x - 2, y - 2, w + 4, h + 4, 8, INK);
      round(ctx, x, y, w, h, 7, fill);
    }
    function stripe(ctx, x1, y1, x2, y2) {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    function ball(ctx, x, y) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(x, y, 7, 4, -0.4, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "#8b4513";
      ctx.beginPath();
      ctx.ellipse(x, y, 5.2, 2.8, -0.4, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - 4, y);
      ctx.lineTo(x + 4, y);
      ctx.stroke();
    }
    function torso(ctx, x, y, w, h, jersey) {
      pads(ctx, x, y, w, h, jersey);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillStyle = "rgba(0,0,0,0.16)";
      ctx.fillRect(x, y, w * 0.32, h);
      ctx.fillStyle = "rgba(255,248,214,0.22)";
      ctx.fillRect(x + w * 0.72, y, w * 0.28, h);
      ctx.restore();
    }
    function sleeve(ctx, x1, y1, x2, y2, jersey) {
      limb(ctx, x1, y1, x2, y2, jersey, 7);
      limb(ctx, x2, y2, x2 + (x2 - x1) * 0.35, y2 + 4, SKIN, 5);
    }
    function drawRunBody(ctx, p, frame, hasBall) {
      var swing = [8, 3, -8, -3][frame % 4];
      var bob = [0, -2, 0, -2][frame % 4];
      var pants = p.pants || PANTS;
      var jersey = p.color;
      limb(ctx, -2, -12 + bob, -6 - swing, -2, pants, 9);
      limb(ctx, 4, -12 + bob, 8 + swing, -2, pants, 9);
      ctx.fillStyle = INK;
      ctx.fillRect(-10 - swing, -4, 8, 4);
      ctx.fillRect(5 + swing, -4, 8, 4);
      torso(ctx, -14, -36 + bob, 32, 24, jersey);
      ctx.fillStyle = p.trim || "#fff";
      ctx.fillRect(-14, -24 + bob, 32, 3);
      sleeve(ctx, -6, -30 + bob, -16, -18 - swing * 0.15, jersey);
      sleeve(ctx, 10, -30 + bob, 18, -18 + swing * 0.1, jersey);
      helmetSide(ctx, 12, -42 + bob, p.helmet || jersey);
      if (hasBall) ball(ctx, 20, -20 + bob);
    }
    function drawReadyBody(ctx, p, hasBall) {
      var pants = p.pants || PANTS;
      var jersey = p.color;
      limb(ctx, -1, -12, -3, -2, pants, 9);
      limb(ctx, 5, -12, 8, -2, pants, 9);
      ctx.fillStyle = INK;
      ctx.fillRect(-6, -4, 8, 4);
      ctx.fillRect(5, -4, 8, 4);
      torso(ctx, -13, -36, 30, 24, jersey);
      ctx.fillStyle = p.trim || "#fff";
      ctx.fillRect(-13, -24, 30, 3);
      sleeve(ctx, -4, -30, -14, -18, jersey);
      sleeve(ctx, 8, -30, 16, -18, jersey);
      helmetSide(ctx, 10, -44, p.helmet || jersey);
      if (hasBall) ball(ctx, 18, -20);
    }
    function drawStanceBody(ctx, p) {
      var pants = p.pants || PANTS;
      var jersey = p.color;
      limb(ctx, -16, -12, -20, -2, pants, 8);
      limb(ctx, -4, -12, 2, -2, pants, 8);
      ctx.fillStyle = INK;
      ctx.fillRect(-22, -4, 8, 4);
      ctx.fillRect(0, -4, 8, 4);
      torso(ctx, -8, -32, 32, 22, jersey);
      ctx.fillStyle = p.trim || "#fff";
      ctx.fillRect(-8, -20, 32, 3);
      sleeve(ctx, -4, -26, -14, -16, jersey);
      limb(ctx, 14, -24, 22, -8, jersey, 7);
      limb(ctx, 20, -8, 24, -2, SKIN, 5);
      ctx.fillStyle = INK;
      ctx.fillRect(18, -4, 8, 4);
      helmetSide(ctx, 16, -38, p.helmet || jersey);
    }
    function paintBody(ctx, p, frame) {
      if (frame < -1) drawReadyBody(ctx, p, false);
      else if (frame < 0) drawStanceBody(ctx, p);
      else drawRunBody(ctx, p, frame, false);
    }
    var SPRITES = {};
    function spriteImage(p, frame, hasBall) {
      if (!root.document || !root.document.createElement) return null;
      var key = (p.helmet || "") + (p.color || "") + (p.pants || "") + (p.trim || "") + frame + (hasBall ? "b" : "");
      if (SPRITES[key]) return SPRITES[key];
      var c = root.document.createElement("canvas");
      c.width = 110;
      c.height = 110;
      var g = c.getContext("2d");
      g.translate(48, 96);
      g.scale(SCALE, SCALE);
      g.lineJoin = "round";
      if (frame < -1) drawReadyBody(g, p, hasBall);
      else if (frame < 0) drawStanceBody(g, p);
      else drawRunBody(g, p, frame, hasBall);
      SPRITES[key] = c;
      return c;
    }
    function drawPlayer(ctx, x, y, p, hasBall, frame, marked, pulseT) {
      var s = SCALE;
      ctx.fillStyle = "rgba(0,0,0,.18)";
      ctx.beginPath();
      ctx.ellipse(x, y + 3, 20 * s, 7 * s, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,.32)";
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 13 * s, 4 * s, 0, 0, 6.3);
      ctx.fill();
      if (marked) {
        var pulse = 1 + 0.08 * Math.sin((pulseT || 0) * 6.5);
        ctx.save();
        ctx.strokeStyle = "rgba(255,210,63,.35)";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.ellipse(x, y + 2, 24 * s * pulse, 9 * s * pulse, 0, 0, 6.3);
        ctx.stroke();
        ctx.strokeStyle = "#ffd23f";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(x, y + 2, 22 * s * pulse, 8 * s * pulse, 0, 0, 6.3);
        ctx.stroke();
        var arrowBob = Math.sin((pulseT || 0) * 6.5) * 3;
        ctx.fillStyle = "#ffd23f";
        ctx.beginPath();
        ctx.moveTo(x, y - 54 * s + arrowBob);
        ctx.lineTo(x - 9, y - 66 * s + arrowBob);
        ctx.lineTo(x + 9, y - 66 * s + arrowBob);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      var face = (p.vx || 0) > 0.4 ? 1 : (p.vx || 0) < -0.4 ? -1 : (p.side === "d" ? -1 : 1);
      var img = spriteImage(p, frame, hasBall);
      var sq = p.squash > 0 ? p.squash : 0;
      var sxp = 1 + sq * 0.22;
      var syp = 1 - sq * 0.16;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(face * sxp, syp);
      if (img) ctx.drawImage(img, -48, -96);
      else {
        ctx.scale(s, s);
        ctx.lineJoin = "round";
        if (frame < -1) drawReadyBody(ctx, p, hasBall);
        else if (frame < 0) drawStanceBody(ctx, p);
        else drawRunBody(ctx, p, frame, hasBall);
      }
      ctx.restore();
      var crouch = frame === -1;
      jerseyNo(ctx, p, x + face * (crouch ? 10 : 2) * s, y - (crouch ? 18 : 24) * s);
    }

    function pipRow(ctx, x, y, ratings, on) {
      var keys = ["speed", "power", "pass", "def", "kick"];
      var labels = ["SPD", "POW", "PAS", "DEF", "KCK"];
      keys.forEach(function (k, i) {
        var n = ratings[k];
        var cx = x + i * 40;
        for (var p = 0; p < 5; p++) {
          ctx.beginPath();
          ctx.arc(cx, y - p * 8, 3.2, 0, 6.3);
          ctx.fillStyle = p < n ? (on ? "#0d2748" : "#ffd23f") : (on ? "#f4e7a4" : "#d7e2ee");
          ctx.fill();
        }
        ctx.fillStyle = on ? "#0d2748" : "#ffd23f";
        ctx.font = "700 10px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(labels[i] + " " + n, cx, y + 16);
      });
    }
    function drawTeams(st, ctx) {
      if (S.drawBallTeamSelect) {
        S.drawBallTeamSelect(ctx, {
          step: st.phase === "opp" ? "opp" : "teams",
          cursor: st.cursor || 0,
          homeId: (st.playerClub && st.playerClub.id) || "gulls",
          autoId: st.autoOppId || S.nearestClub((st.playerClub && st.playerClub.id) || "gulls").id,
          modeLabel: "GRIDIRON BLITZ",
          subWord: "HOME STADIUM",
          badgeLabel: "YOUR STADIUM",
          venueFn: function (id) { return S.club(id).short + " STADIUM"; },
          tagFn: function (id) { return strengthWord(S.club(id)); },
          ovrFn: function (id) { return S.overall(S.club(id)); },
          rateFn: function (id) { return S.club(id); },
          statKeys: [["SPD", "speed"], ["POW", "power"], ["PAS", "pass"], ["DEF", "def"], ["KCK", "kick"]]
        });
        return;
      }
      ctx.fillStyle = "#0d2748";
      ctx.fillRect(0, 0, 960, 600);
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 36px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("TEAM SELECT", 480, 48);
      ctx.fillStyle = "#fff";
      ctx.font = "700 18px Trebuchet MS, sans-serif";
      ctx.fillText("PICK YOUR CLUB", 480, 78);
      S.CLUBS.forEach(function (c, i) {
        var col = i % 4, row = (i / 4) | 0;
        var x = 24 + col * 234, y = 96 + row * 246;
        var on = i === (st.cursor % 8);
        round(ctx, x, y, 220, 210, 16, on ? "#ffd23f" : "#16324f");
        emblem(ctx, c, x + 110, y + 42);
        round(ctx, x + 14, y + 24, 34, 28, 6, c.jersey);
        ctx.fillStyle = c.number || "#ffffff";
        ctx.font = "800 14px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(i + 1), x + 31, y + 38);
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = on ? "#0d2748" : "#fff";
        ctx.font = "800 16px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(c.short, x + 110, y + 86);
        ctx.font = "800 14px Trebuchet MS, sans-serif";
        ctx.fillStyle = on ? "#1e5fa8" : "#ffd23f";
        ctx.fillText(strengthWord(c), x + 110, y + 106);
        var ovr = "OVR " + S.overall(c);
        round(ctx, x + 62, y + 114, 96, 24, 12, on ? "#0d2748" : "#ffd23f");
        ctx.fillStyle = on ? "#ffd23f" : "#0d2748";
        ctx.font = "800 14px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ovr, x + 110, y + 126);
        ctx.textBaseline = "alphabetic";
        pipRow(ctx, x + 20, y + 190, c, on);
      });
    }
    function drawHalf(st, ctx) {
      ctx.fillStyle = "#0d2748";
      ctx.fillRect(0, 0, 960, 600);
      var q = HALF[Math.min(st.halfI || 0, HALF.length - 1)];
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 32px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("HALFTIME", 480, 70);
      ctx.fillStyle = "#fff";
      ctx.font = "700 22px Trebuchet MS, sans-serif";
      wrapText(ctx, q.prompt, 480, 130, 820);
      q.choices.forEach(function (c, i) {
        round(ctx, 180, 220 + i * 78, 600, 64, 14, "#16324f");
        ctx.fillStyle = "#ffd23f";
        ctx.font = "800 22px Trebuchet MS, sans-serif";
        ctx.fillText((i + 1) + "   " + c, 480, 258 + i * 78);
      });
      if (st.msg && !/PICK A PLAY|THEN HIKE/.test(st.msg)) {
        ctx.fillStyle = "#fff";
        ctx.font = "700 18px Trebuchet MS, sans-serif";
        ctx.fillText(st.msg, 480, 560);
      }
    }
    function wrapText(ctx, text, x, y, w) {
      var words = text.split(" "), line = "";
      words.forEach(function (word) {
        var next = line ? line + " " + word : word;
        if (ctx.measureText(next).width > w) { ctx.fillText(line, x, y); y += 28; line = word; }
        else line = next;
      });
      ctx.fillText(line, x, y);
    }
    function strengthWord(c) {
      if (c.id === "gulls") return "Balanced";
      var pairs = [["Speed", c.speed], ["Power", c.power], ["Passing", c.pass], ["Defense", c.def], ["Kicking", c.kick]];
      var best = pairs[0];
      for (var i = 1; i < pairs.length; i++) if (pairs[i][1] > best[1]) best = pairs[i];
      return best[0];
    }
    function emblem(ctx, c, x, y) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = c.trim;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = c.jersey;
      ctx.fillStyle = c.jersey;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      if (c.id === "gulls") {
        ctx.beginPath();
        ctx.moveTo(-16, 6);
        ctx.quadraticCurveTo(-4, -14, 2, 0);
        ctx.quadraticCurveTo(8, -14, 18, 4);
        ctx.stroke();
      } else if (c.id === "gladiators") {
        ctx.beginPath();
        ctx.moveTo(-16, 8);
        ctx.quadraticCurveTo(0, -16, 16, 8);
        ctx.stroke();
        ctx.fillRect(-3, -6, 6, 14);
      } else if (c.id === "rockets") {
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(8, 8);
        ctx.lineTo(-8, 8);
        ctx.closePath();
        ctx.fill();
      } else if (c.id === "outlaws") {
        ctx.strokeRect(-12, -8, 24, 22);
        ctx.beginPath();
        ctx.arc(0, 2, 5, Math.PI, 0);
        ctx.stroke();
      } else if (c.id === "explorers") {
        ctx.beginPath();
        ctx.arc(0, 6, 14, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-14, 6);
        ctx.lineTo(14, 6);
        ctx.stroke();
      } else if (c.id === "minutemen") {
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(8, 10);
        ctx.lineTo(-8, 10);
        ctx.closePath();
        ctx.stroke();
      } else if (c.id === "torches") {
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.quadraticCurveTo(12, -2, 0, 10);
        ctx.quadraticCurveTo(-12, -2, 0, -16);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(-8, 4, 7, 0, 6.3);
        ctx.arc(8, 2, 6, 0, 6.3);
        ctx.fill();
      }
      ctx.restore();
    }
    function drawFinal(st, ctx) {
      ctx.fillStyle = "#0d2748";
      ctx.fillRect(0, 0, 960, 600);
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 48px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("FINAL", 480, 150);
      ctx.fillStyle = "#fff";
      ctx.font = "700 28px Trebuchet MS, sans-serif";
      var finalNames = S.clubName(st.playerClub) + "  " + (st.playerPts || 0) + "   ·   " + S.clubName(st.cpuClub) + "  " + (st.cpuPts || 0);
      S.fitText(ctx, finalNames, 860, 28, 12, "700");
      ctx.fillText(finalNames, 480, 220);
      ctx.font = "800 26px Trebuchet MS, sans-serif";
      ctx.fillStyle = "#ffd23f";
      ctx.fillText("GAME " + (st.cupGame || 3) + " OF 3", 480, 290);
      ctx.fillStyle = "#fff";
      ctx.font = "700 24px Trebuchet MS, sans-serif";
      ctx.fillText("+20 ONCE TODAY", 480, 350);
      ctx.font = "700 20px Trebuchet MS, sans-serif";
      ctx.fillText("One badge. A second cup today pays 0.", 480, 400);
    }
    function chainTag(ctx, text, x, y, fill, ink) {
      ctx.font = "800 18px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var w = Math.max(46, ctx.measureText(text).width + 18);
      round(ctx, x - w / 2, y - 13, w, 26, 8, fill);
      ctx.fillStyle = ink;
      ctx.fillText(text, x, y);
    }
    function hudColors(st) {
      function one(club) {
        var k = root.CATeamColors && club && root.CATeamColors.kit(club.id);
        return {
          fill: k ? k.primary : (club && club.jersey) || "#16324f",
          ink: k ? k.number : (club && club.number) || "#ffffff",
          name: S.clubName(club)
        };
      }
      return { player: one(st.playerClub), cpu: one(st.cpuClub) };
    }
    function draw(st, ctx) {
      var card = st.phase === "half" || st.phase === "quarter" || st.phase === "final" || st.phase === "teams" || st.phase === "opp";
      if (card) {
        if (root.sportPill) root.sportPill("");
        if (st.msg && /PICK A PLAY|THEN HIKE/.test(st.msg)) { st.msg = ""; st.msgT = 0; }
      }
      if (st.phase === "kick" && st.kickSim && !st.punt && root.CAFieldGoal && root.CAFieldGoal.game) {
        root.CAFieldGoal.game.draw({ sim: st.kickSim }, ctx);
        return;
      }
      if (st.phase === "teams" || st.phase === "opp") { drawTeams(st, ctx); return; }
      if (st.phase === "half") { drawHalf(st, ctx); return; }
      if (st.phase === "final") { drawFinal(st, ctx); return; }
      var fieldTop = 96;
      var fieldBot = st.phase === "pick" ? 408 : 588;
      ctx.fillStyle = "#16324f";
      ctx.fillRect(0, 0, 960, 600);
      ctx.fillStyle = "#1c8f3c";
      ctx.fillRect(0, fieldTop, 960, fieldBot - fieldTop);
      var grass = turfPattern(ctx);
      if (grass) {
        ctx.save();
        ctx.globalAlpha = 0.14;
        ctx.fillStyle = grass;
        ctx.fillRect(0, fieldTop, 960, fieldBot - fieldTop);
        ctx.restore();
      }
      var stripe0 = Math.floor(st.camX / 5) * 5 - 5;
      for (var band = stripe0; band < st.camX + YARDS + 10; band += 5) {
        var bandL = sx(st, band);
        var bandR = sx(st, band + 5);
        ctx.fillStyle = (Math.floor(band / 5) % 2) ? "rgba(8,92,28,0.58)" : "rgba(168,236,150,0.5)";
        ctx.fillRect(bandL, fieldTop, bandR - bandL + 1, fieldBot - fieldTop);
      }
      var ownClub = offClub(st);
      var defClubNow = defClub(st);
      var gullL = sx(st, -8), gullR = sx(st, 0);
      if (gullR > 0) {
        var gl = Math.max(0, gullL), gw = Math.min(960, gullR) - gl;
        ctx.fillStyle = ownClub.jersey;
        ctx.fillRect(gl, fieldTop + 3, gw, fieldBot - fieldTop - 6);
        ctx.fillStyle = "rgba(255,255,255,0.10)";
        ctx.fillRect(gl, fieldTop + 3, gw, 16);
        ctx.fillStyle = "rgba(0,0,0,0.16)";
        ctx.fillRect(gl, fieldBot - 19, gw, 16);
        ctx.save();
        ctx.beginPath(); ctx.rect(gl, fieldTop + 3, gw, fieldBot - fieldTop - 6); ctx.clip();
        ctx.strokeStyle = "rgba(255,255,255,0.13)"; ctx.lineWidth = 10;
        for (var ds = -400; ds < 600; ds += 28) {
          ctx.beginPath(); ctx.moveTo(gl + ds, fieldTop + 3); ctx.lineTo(gl + ds + 180, fieldBot - 3); ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = "rgba(255,255,255,.92)";
        fitLabel(ctx, S.clubName(ownClub), gullL, gullR, (fieldTop + fieldBot) / 2);
      }
      var oppL = sx(st, 100), oppR = sx(st, 112);
      if (oppL < 960) {
        var ol = Math.max(0, oppL), ow = Math.min(960, oppR) - ol;
        ctx.fillStyle = defClubNow.jersey || st.oppColor;
        ctx.fillRect(ol, fieldTop + 3, ow, fieldBot - fieldTop - 6);
        ctx.fillStyle = "rgba(255,255,255,0.10)";
        ctx.fillRect(ol, fieldTop + 3, ow, 16);
        ctx.fillStyle = "rgba(0,0,0,0.16)";
        ctx.fillRect(ol, fieldBot - 19, ow, 16);
        ctx.save();
        ctx.beginPath(); ctx.rect(ol, fieldTop + 3, ow, fieldBot - fieldTop - 6); ctx.clip();
        ctx.strokeStyle = "rgba(255,255,255,0.13)"; ctx.lineWidth = 10;
        for (var ds2 = -400; ds2 < 600; ds2 += 28) {
          ctx.beginPath(); ctx.moveTo(ol + ds2, fieldTop + 3); ctx.lineTo(ol + ds2 + 180, fieldBot - 3); ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = "rgba(255,255,255,.95)";
        fitLabel(ctx, S.clubName(defClubNow), oppL, oppR, (fieldTop + fieldBot) / 2);
      }
      drawCrowd(st, ctx, fieldTop);
      if (fieldBot > 450) {
        ctx.fillStyle = "rgba(8,14,28,0.48)";
        ctx.fillRect(0, fieldBot, 960, 600 - fieldBot);
        ctx.fillStyle = (S.ballpark && st.playerClub) ? S.ballpark(st.playerClub.id).wallCap : "rgba(255,210,63,0.22)";
        ctx.globalAlpha = 0.55;
        ctx.fillRect(0, fieldBot + 2, 960, 3);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, fieldTop, 960, 5);
      ctx.fillRect(0, fieldBot - 5, 960, 5);
      // Glowing orange corner pylons at goal lines (x=0, x=100)
      [0, 100].forEach(function (pxYard) {
        var px = sx(st, pxYard);
        if (px < -10 || px > 970) return;
        [fieldTop + 4, fieldBot - 16].forEach(function (py) {
          ctx.fillStyle = "rgba(255,115,0,0.38)";
          ctx.fillRect(px - 6, py - 2, 12, 16);
          ctx.fillStyle = "#ff6d00";
          ctx.fillRect(px - 3.5, py, 7, 12);
          ctx.fillStyle = "#ffd180";
          ctx.fillRect(px - 2, py + 1, 2.5, 10);
        });
      });
      var hashA = fieldTop + (fieldBot - fieldTop) * 0.36;
      var hashB = fieldTop + (fieldBot - fieldTop) * 0.64;
      for (var tick = Math.floor(st.camX); tick < st.camX + YARDS + 2; tick++) {
        if (tick <= 0 || tick >= 100) continue;
        var hx = sx(st, tick);
        var tall = tick % 5 === 0 ? 11 : 6;
        var thick = tick % 5 === 0 ? 3 : 2;
        ctx.fillRect(hx, hashA - tall / 2, thick, tall);
        ctx.fillRect(hx, hashB - tall / 2, thick, tall);
      }
      var sunGrad = ctx.createRadialGradient(480, fieldTop + (fieldBot - fieldTop) * 0.45, 40, 480, fieldTop + (fieldBot - fieldTop) * 0.45, 560);
      sunGrad.addColorStop(0, "rgba(255,250,210,0.14)");
      sunGrad.addColorStop(1, "rgba(5,20,10,0.18)");
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, fieldTop, 960, fieldBot - fieldTop);
      for (var yard = Math.floor(st.camX / 5) * 5; yard < st.camX + YARDS + 5; yard += 5) {
        var x = sx(st, yard);
        if (yard > 0 && yard < 100) {
          ctx.fillStyle = "#fff";
          ctx.fillRect(x, fieldTop + 5, yard % 10 === 0 ? 4 : 2, fieldBot - fieldTop - 10);
          if (yard % 10 === 0) paintYardNum(ctx, x, fieldTop + 58, yard);
          if (yard % 10 === 0) paintYardNum(ctx, x, fieldBot - 36, yard);
        }
      }
      var losX = sx(st, st.los), fdX = sx(st, st.firstAt);
      ctx.fillStyle = "#5ad1ff";
      ctx.fillRect(losX - 3, fieldTop + 3, 6, fieldBot - fieldTop - 6);
      ctx.fillStyle = "#ffd23f";
      var chainW = st.chainFlash > 0 ? 14 : 6;
      ctx.globalAlpha = st.chainFlash > 0 ? 0.55 + 0.45 * Math.min(1, st.chainFlash) : 1;
      ctx.fillRect(fdX - chainW / 2, fieldTop + 3, chainW, fieldBot - fieldTop - 6);
      ctx.globalAlpha = 1;
      var labelY = 124;

      ctx.fillStyle = "#0d2748";
      ctx.fillRect(0, 0, 960, 78);
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(0, 76, 960, 3);
      ctx.font = "800 24px Trebuchet MS, sans-serif";
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffd23f";
      ctx.fillText("GRIDIRON BLITZ", 16, 26);
      ctx.font = "700 15px Trebuchet MS, sans-serif";
      ctx.fillStyle = "#fff";
      var sub = st.offense === "cpu" && st.phase === "pick" ? "CALL A DEFENSE." : st.offense === "cpu" && st.scheme ? st.scheme.name.toUpperCase() : st.offense === "cpu" ? "THEIR BALL" : st.phase === "pick" ? "PICK A PLAY, THEN HIKE." : st.phase === "fourth" ? "TAP HIKE TO CONFIRM" : (st.play ? st.play.name.toUpperCase() : "HIKE");
      ctx.fillText(sub, 16, 54);
      ctx.textAlign = "right";
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 20px Trebuchet MS, sans-serif";
      ctx.fillText(st.diffName.toUpperCase(), 944, 26);
      ctx.fillStyle = "#fff";
      ctx.font = "700 14px Trebuchet MS, sans-serif";
      ctx.fillText("DOWN " + st.down + "  ·  " + Math.max(0, Math.ceil(st.firstAt - st.los)) + " TO GO", 944, 54);
      var tags = hudColors(st);
      var leftTag = tags.player.name + " " + (st.playerPts || 0);
      var rightTag = tags.cpu.name + " " + (st.cpuPts || 0);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      function tagWidth(text) {
        ctx.font = "800 13px Trebuchet MS, sans-serif";
        S.fitText(ctx, text, 210, 13, 10, "800");
        return Math.min(230, ctx.measureText(text).width + 20);
      }
      var leftW = tagWidth(leftTag);
      var rightW = tagWidth(rightTag);
      var tagGap = 8;
      var tagX = 480 - (leftW + tagGap + rightW) / 2;
      round(ctx, tagX, 24, leftW, 28, 8, tags.player.fill);
      ctx.fillStyle = tags.player.ink;
      tagWidth(leftTag);
      ctx.fillText(leftTag, tagX + leftW / 2, 38);
      round(ctx, tagX + leftW + tagGap, 24, rightW, 28, 8, tags.cpu.fill);
      ctx.fillStyle = tags.cpu.ink;
      tagWidth(rightTag);
      ctx.fillText(rightTag, tagX + leftW + tagGap + rightW / 2, 38);
      ctx.textBaseline = "alphabetic";
      if (losX > 28 && losX < 932) chainTag(ctx, "LINE", losX, labelY, "#0d2748", "#fff");
      if (fdX > 28 && fdX < 932) chainTag(ctx, "1ST", Math.abs(fdX - losX) < 54 ? Math.min(932, losX + 62) : fdX, labelY, "#ffd23f", "#0d2748");

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 108, 960, 492);
      ctx.clip();
      var order = st.players.slice().sort(function (a, b) { return a.y - b.y; });
      var moving = st.phase === "live" || st.phase === "kick";
      var stride = moving ? ((st.liveT * 8) | 0) % 4 : -1;
      order.forEach(function (p) {
        var px = sx(st, p.x), py = sy(st, p.y);
        if (st.phase === "celebrate" && p.side === "o") py -= Math.abs(Math.sin((st.celeT || 0) * 9 + p.num)) * 14;
        if (px < -40 || px > 1000) return;
        var isYou = st.offense === "cpu" && p === st.players[st.you];
        var carries = !st.ball.air && st.ball.carrier === p;
        var lined = p.role === "ol" || p.role === "dl";
        drawPlayer(ctx, px, py, p, carries, moving ? stride : (lined ? -1 : -2), carries || isYou, (st.liveT || 0) + (st.msgT || 0));
        if (isYou) {
          ctx.fillStyle = "#ffd23f";
          ctx.font = "800 16px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("YOU", px, py + 28);
        }
        if (st.phase === "live" && st.play && st.play.kind === "pass" && !st.ball.air && st.players[st.receivers[st.target]] === p) {
          ctx.strokeStyle = "#ffd23f";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(px, py + 4, 20, 8, 0, 0, 6.3);
          ctx.stroke();
        }
      });
      if (st.puffs && st.puffs.length) {
        st.puffs.forEach(function (pf) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, pf.life / 0.45) * 0.7;
          ctx.fillStyle = pf.c;
          ctx.beginPath();
          ctx.arc(pf.x, pf.y, pf.r, 0, 6.3);
          ctx.fill();
          ctx.restore();
        });
      }
      if (st.phase === "kick" && st.kickSim) {
        var meter = st.kickSim;
        var amount = meter.phase === "aim" ? (meter.aim + 1) / 2 : (meter.pow || 0);
        ctx.fillStyle = "#0d2748";
        ctx.fillRect(40, 140, 28, 200);
        ctx.fillStyle = "#ffd23f";
        ctx.fillRect(44, 336 - amount * 180, 20, Math.max(4, amount * 180));
        ctx.fillStyle = "#fff";
        ctx.font = "800 16px Trebuchet MS, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(st.kickKind === "punt" ? "PUNT" : "KICK", 40, 128);
      }
      if (st.ball.air) {
        var bx = sx(st, st.ball.x), by = sy(st, st.ball.y) - 48 - st.ball.h * 22;
        if (st.ballTrail && st.ballTrail.length > 1) {
          ctx.save();
          for (var ti = 1; ti < st.ballTrail.length; ti++) {
            ctx.strokeStyle = "rgba(255,245,200," + (ti / st.ballTrail.length * 0.42).toFixed(2) + ")";
            ctx.lineWidth = 2 + (ti / st.ballTrail.length) * 6;
            ctx.beginPath();
            ctx.moveTo(st.ballTrail[ti - 1].x, st.ballTrail[ti - 1].y);
            ctx.lineTo(st.ballTrail[ti].x, st.ballTrail[ti].y);
            ctx.stroke();
          }
          ctx.restore();
        }
        var shScale = Math.max(0.55, 1.0 - (st.ball.h || 0) * 0.14);
        ctx.fillStyle = "rgba(0,0,0," + (0.36 * shScale).toFixed(2) + ")";
        ctx.beginPath();
        ctx.ellipse(sx(st, st.ball.x), sy(st, st.ball.y) + 6, 13 * shScale, 5.2 * shScale, 0, 0, 6.3);
        ctx.fill();
        ctx.fillStyle = "#5c2e12";
        ctx.beginPath();
        ctx.ellipse(bx, by, 30, 16, -0.5, 0, 6.3);
        ctx.fill();
        ctx.fillStyle = "#8b4513";
        ctx.beginPath();
        ctx.ellipse(bx, by, 24, 12, -0.5, 0, 6.3);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx - 10, by);
        ctx.lineTo(bx + 10, by);
        ctx.stroke();
      }
      if (st.phase === "fourth") {
        var labels = ["GO", "PUNT", "FIELD GOAL"];
        labels.forEach(function (name, i) {
          var x = 24 + i * 312;
          var on = i === st.cursor;
          round(ctx, x, 468, 296, 100, 16, on ? "#ffd23f" : "#0d2748");
          ctx.fillStyle = on ? "#0d2748" : "#ffd23f";
          ctx.font = "800 26px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText((i + 1) + "  " + name, x + 148, 512);
          ctx.font = "700 14px Trebuchet MS, sans-serif";
          ctx.fillText(on ? "CONFIRM" : "", x + 148, 544);
        });
      }
      var touch = root.document && root.document.body && root.document.body.classList.contains("touch");
      root.__gridironCanvasButtons = !touch && st.offense === "cpu" && st.phase === "live";
      if (root.__gridironCanvasButtons) {
        ["SWITCH", "SHADE", "TACKLE"].forEach(function (name, i) {
          var x = 24 + i * 312;
          round(ctx, x, 500, 296, 80, 16, "#f4efe6");
          ctx.fillStyle = "#0d2748";
          ctx.font = "800 28px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(name, x + 148, 550);
        });
      }
      ctx.restore();
      if (st.scoreFlash > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.42, st.scoreFlash * 1.1);
        ctx.fillStyle = "#fff8d6";
        ctx.fillRect(0, 0, 960, 600);
        ctx.restore();
      }
      if (st.phase === "quarter") {
        round(ctx, 180, 180, 600, 220, 18, "#0d2748");
        ctx.fillStyle = "#ffd23f";
        ctx.font = "800 36px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("QUARTER BREAK", 480, 250);
        ctx.fillStyle = "#fff";
        ctx.font = "700 22px Trebuchet MS, sans-serif";
        var quarterNames = S.clubName(st.playerClub) + " " + (st.playerPts || 0) + "  ·  " + S.clubName(st.cpuClub) + " " + (st.cpuPts || 0);
        S.fitText(ctx, quarterNames, 520, 22, 12, "700");
        ctx.fillText(quarterNames, 480, 300);
        ctx.fillText("Press hike to continue", 480, 350);
      }
      if (st.phase === "pick") {
        var cards = cardRects();
        var calling = st.offense === "cpu";
        var plays = calling ? SCHEMES : (PAGES[st.page] || []);
        cards.forEach(function (c, i) {
          var on = i === st.cursor;
          var card = plays[i];
          if (!card) return;
          round(ctx, c.x, c.y, c.w, c.h, 16, on ? "#ffd23f" : "#0d2748");
          drawDiagram(ctx, calling ? null : card, calling, c.x + 10, c.y + 8, c.w - 20, 62);
          ctx.fillStyle = on ? "#0d2748" : "#fff";
          ctx.font = "800 16px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(card.name.toUpperCase(), c.x + c.w / 2, c.y + 84);
          round(ctx, c.x + 16, c.y + 100, c.w - 32, 46, 12, on ? "#0d2748" : "#ffd23f");
          ctx.fillStyle = on ? "#ffd23f" : "#0d2748";
          ctx.font = "800 22px Trebuchet MS, sans-serif";
          ctx.fillText(calling ? "CALL" : "PICK", c.x + c.w / 2, c.y + 123);
        });
        ctx.fillStyle = "#fff";
        ctx.font = "700 18px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        var pickNames = S.clubName(st.playerClub) + " vs " + S.clubName(st.cpuClub);
        var pickLine = calling ? "DEFENDING COACH  ·  PICK A SCHEME, THEN CALL" : (st.page === "run" ? "RUN PAGE" : "PASS PAGE") + "   ·   " + pickNames;
        ctx.fillStyle = "#0d2748";
        ctx.fillRect(0, 408, 960, 30);
        ctx.fillStyle = "#ffd23f";
        ctx.fillRect(0, 408, 960, 3);
        ctx.fillStyle = "#fff";
        ctx.font = "700 18px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        S.fitText(ctx, pickLine, 900, 18, 11, "700");
        ctx.fillText(pickLine, 480, 428);
      }
      if (root.sportPill) {
        // Framed bottom canvas ribbon handles all live callouts cleanly with zero scoreboard overlap
        root.sportPill("");
      }
      if (st.phase === "celebrate") {
        if (st.confetti) st.confetti.forEach(function (c) {
          ctx.fillStyle = c.col;
          ctx.beginPath();
          ctx.arc(c.x, c.y, 5, 0, 6.3);
          ctx.fill();
        });
        round(ctx, 170, 112, 620, 92, 16, "#0d2748");
        ctx.fillStyle = "#ffd23f";
        ctx.font = "800 36px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("TOUCHDOWN", 480, 152);
        ctx.fillStyle = "#fff";
        S.fitText(ctx, st.banner || S.clubName(st.playerClub), 560, 22, 12, "800");
        ctx.fillText(st.banner || S.clubName(st.playerClub), 480, 184);
      }
      if (st.phase === "replay") {
        ctx.fillStyle = "#fff";
        ctx.font = "700 16px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("REPLAY  ·  TAP OR ANY KEY SKIPS", 480, 118);
      }
      if (st.msg && st.msgT > 0 && st.phase !== "pick" && st.phase !== "celebrate") {
        var mText = String(st.msg);
        var mLoud = /TOUCHDOWN|FIRST DOWN|INTERCEPT|SACK/.test(mText);
        ctx.save();
        ctx.font = mLoud ? "900 30px Trebuchet MS, monospace" : "800 24px Trebuchet MS, sans-serif";
        var mw = Math.min(640, Math.max(240, ctx.measureText(mText).width + 52));
        var mx = 480 - mw / 2, my = 498, mh = 48;
        round(ctx, mx, my, mw, mh, 8, "rgba(8,14,28,0.92)");
        ctx.strokeStyle = mLoud ? "#ffd23f" : "rgba(255,255,255,0.65)";
        ctx.lineWidth = mLoud ? 3 : 2;
        ctx.strokeRect(mx + 2, my + 2, mw - 4, mh - 4);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = /TOUCHDOWN|FIRST DOWN/.test(mText) ? "#ffd23f" : /INTERCEPT|SACK/.test(mText) ? "#fca5a5" : "#ffffff";
        S.fitText(ctx, mText, mw - 24, mLoud ? 30 : 24, 14, mLoud ? "900" : "800");
        ctx.fillText(mText, 480, my + mh / 2);
        ctx.restore();
      }
    }

    function showScheme(st, id) {
      st.offense = "cpu";
      st.hold = 0;
      st.phase = "set";
      st.down = 2;
      st.firstAt = st.los + 7;
      roster(st);
      applyScheme(st, id);
      st.play = { kind: "run", speed: 0, delay: 0, lane: 0, name: st.scheme.name };
      st.msg = "";
      st.msgT = 0;
      st.camX = frameCam(st);
    }
    function armDefense(st) {
      st.offense = "cpu";
      st.noTackle = false;
      st.phase = "live";
      st.play = { kind: "run", speed: 0, delay: 0, lane: 0, name: "Dive" };
      st.liveT = 1;
      roster(st);
      applyScheme(st, "man");
      var you = st.players[st.you];
      var rb = st.players.filter(function (p) { return p.role === "rb"; })[0];
      rb.x = st.los + 3;
      rb.y = 0;
      you.x = rb.x + 0.4;
      you.y = 0;
      you.reactLeft = 0;
      st.down = 2;
      st.firstAt = st.los + 7;
      st.msg = "THEIR BALL";
      st.msgT = 0;
      st.play = { kind: "run", speed: 0, delay: 0, lane: 0, name: "Their ball" };
      st.ball.carrier = rb;
      st.ball.air = false;
      st.ball.x = rb.x;
      st.ball.y = 0;
      st.players.forEach(function (p) {
        if (p.side === "d" && p !== you) p.reactLeft = 9;
      });
      st.camX = frameCam(st);
    }
    function pose(g, kind) {
      var st = g.sim;
      st.hold = 0;
      if (kind === "pick") { st.phase = "pick"; roster(st); st.msg = "PICK A PLAY, THEN HIKE."; st.msgT = 5; st.hold = 2; return; }
      if (kind === "run") {
        st.noTackle = true;
        select(st, "dive");
        hike(st);
        for (var i = 0; i < 48; i++) step(st, 1 / 60, { held: { right: true }, hit: {} });
        st.hold = 2;
        st.phase = "live";
        return;
      }
      if (kind === "pass") {
        st.noTackle = true;
        select(st, "slant");
        hike(st);
        for (var j = 0; j < 18; j++) step(st, 1 / 60, { held: {}, hit: {} });
        throwBall(st);
        st.ball.fu = 0.45;
        var u = 0.45;
        st.ball.x = st.ball.sx + (st.ball.tx - st.ball.sx) * u;
        st.ball.y = st.ball.sy + (st.ball.ty - st.ball.sy) * u;
        st.ball.h = Math.sin(u * Math.PI) * 3.2;
        st.hold = 2;
        st.phase = "live";
        return;
      }
      if (kind === "teams") { st.phase = "teams"; st.cursor = 0; st.msg = "PICK YOUR CLUB"; return; }
      if (kind === "drive") { st.offense = "player"; st.phase = "pick"; st.down = 1; st.los = 30; st.firstAt = 40; roster(st); st.camX = frameCam(st); st.msg = "1ST AND 10"; return; }
      if (kind === "yac") {
        st.noTackle = true;
        select(st, "slant");
        hike(st);
        st.ball.air = false;
        var recv = st.players.filter(function (p) { return p.role === "wr"; })[0];
        st.ball.carrier = recv;
        st.yac = 8;
        st.play = { kind: "run", speed: 6.2, delay: 0, name: "After catch" };
        st.msg = "";
        st.msgT = 0;
        recv.x = st.los + 8;
        recv.y = -2;
        st.ball.x = recv.x;
        st.ball.y = recv.y;
        st.phase = "live";
        return;
      }
      if (kind === "fourth" || kind === "kick") {
        st.phase = "fourth";
        st.diffName = "easy";
        st.los = kind === "kick" ? 72 : 40;
        st.firstAt = st.los + 10;
        st.down = 4;
        st.cursor = kind === "kick" ? 2 : 1;
        st.msg = kind === "kick" ? "FIELD GOAL" : "FOURTH DOWN";
        roster(st);
        st.camX = st.los - 8;
        st.play = { name: kind === "kick" ? "FIELD GOAL" : "FOURTH DOWN", kind: "run" };
        st.msgT = kind === "kick" ? 0.4 : 0;
        if (kind === "kick") beginKick(st, "fg");
        return;
      }
      if (kind === "defense") { armDefense(st); return; }
      if (kind === "defcall") { beginCall(st); st.msgT = 0; return; }
      if (kind === "blitz" || kind === "man" || kind === "zone" || kind === "prevent") { showScheme(st, kind); return; }
      if (kind === "zonelive") {
        showScheme(st, "zone");
        st.noTackle = true;
        select(st, "slant");
        hike(st);
        st.players.forEach(function (p) { if (p.side === "d") p.reactLeft = 0; });
        for (var zf = 0; zf < 24; zf++) step(st, 1 / 60, { held: {}, hit: {} });
        throwBall(st);
        st.ball.fu = 0.35;
        var zu = 0.35;
        st.ball.x = st.ball.sx + (st.ball.tx - st.ball.sx) * zu;
        st.ball.y = st.ball.sy + (st.ball.ty - st.ball.sy) * zu;
        st.ball.h = Math.sin(zu * Math.PI) * 3.2;
        for (var zb = 0; zb < 8; zb++) step(st, 1 / 60, { held: {}, hit: {} });
        st.hold = 2;
        st.phase = "live";
        st.msgT = 0;
        return;
      }
      if (kind === "half") { st.phase = "half"; st.halfI = 0; st.msg = ""; return; }
      if (kind === "cup") {
        st.phase = "final";
        st.playerPts = 14;
        st.cpuPts = 7;
        st.cupGame = 3;
        st.cupNote = "+20 ONCE TODAY";
        return;
      }
      if (kind === "puntfly") {
        st.offense = "cpu";
        st.down = 4;
        st.los = 42;
        startPuntFlight(st, { yards: 36, y: 1 });
        st.punt.t = 0.45;
        stepPunt(st, 0);
        st.hold = 3;
        return;
      }
      if (kind === "tdbanner") {
        st.playerClub = S.club("torches");
        st.offense = "player";
        st.phase = "live";
        st.play = { kind: "run", speed: 0, delay: 0 };
        st.ball.x = 101;
        st.ball.air = false;
        var sc = st.players.filter(function (p) { return p.role === "rb"; })[0];
        st.ball.carrier = sc;
        scoreTD(st);
        st.hold = 3;
        return;
      }
      if (kind === "tdreplay") {
        st.playerClub = S.club("torches");
        st.offense = "player";
        st.phase = "replay";
        st.replay = [];
        for (var ri = 0; ri < 12; ri++) st.replay.push({ x: 86 + ri, y: 0, h: 2, cam: 74 });
        st.replayI = 4;
        st.banner = S.clubName(st.playerClub);
        st.msg = "TOUCHDOWN";
        st.msgT = 2;
        st.hold = 3;
        st.ball.air = true;
        return;
      }
      if (kind === "td") {
        select(st, "dive");
        hike(st);
        var scorer = st.players.filter(function (p) { return p.role === "rb"; })[0];
        scorer.x = 101.5;
        scorer.y = 0;
        st.ball.carrier = scorer;
        st.ball.x = 101.5;
        st.ball.y = 0;
        st.camX = 90;
        scoreTD(st);
        st.hold = 2;
      }
    }

    function syncTouchPad(st) {
      var doc = root.document;
      if (!doc || !doc.body) return;
      if (st.phase === "half" || st.phase === "quarter" || (st.phase === "kick" && st.kickSim && !st.punt)) {
        var cover = doc.querySelector("#mg .mg-pad");
        if (cover) cover.classList.remove("on");
        return;
      }
      var touch = doc.body.classList.contains("touch");
      root.__gridironCanvasButtons = !touch;
      if (!touch) return;
      var pad = doc.querySelector("#mg .mg-pad");
      if (!pad) return;
      var calling = st.offense === "cpu" && st.phase === "pick";
      var defense = st.offense === "cpu" && !calling;
      var want = calling ? "Blitz|Man|Zone|Prevent|Call" : defense ? "▲|◀|▶|▼|Switch|Tackle" : "▲|◀|▶|▼|Plays|Hike";
      var have = Array.prototype.map.call(pad.querySelectorAll("button"), function (b) { return b.textContent; }).join("|");
      if (have === want && pad.classList.contains("call") === calling) return;
      pad.classList.remove("grid");
      pad.classList.toggle("call", calling);
      pad.style.gridTemplateColumns = "";
      function btn(key, label, wide) {
        return '<button data-k="' + key + '"' + (wide ? ' class="wide"' : "") + ">" + label + "</button>";
      }
      if (calling) {
        pad.innerHTML = '<div class="pad-side">' + btn("n1", "Blitz") + btn("n2", "Man") + btn("n3", "Zone") + btn("n4", "Prevent") + btn("action", "Call", true) + "</div>";
      } else {
        var left = defense
          ? btn("up", "▲") + btn("left", "◀") + btn("right", "▶") + btn("down", "▼")
          : btn("up", "▲") + btn("left", "◀") + btn("right", "▶") + btn("down", "▼");
        var right = defense ? btn("b", "Switch") + btn("dive", "Tackle") : btn("n6", "Plays") + btn("action", "Hike", true);
        pad.innerHTML = '<div class="pad-side left">' + left + '</div><div class="pad-side right">' + right + "</div>";
      }
      pad.classList.toggle("ball", !calling);
      pad.classList.add("on");
    }
    var idleT = 0;
    var game = {
      id: "tecmo",
      title: "Gridiron Blitz",
      emoji: "\u{1F3C8}",
      blurb: "Eight plays. Run, pass, dive.",
      great: 21,
      time: 480,
      bonus: function (n) { return Math.min(10, Math.floor(n / 3)); },
      how: "Pick a club, then a play, and hike. W and Z steer. S dashes. C or F dives. After a catch you keep steering. On defense, call Blitz, Man, Zone, or Prevent, then switch to the nearest defender and tackle. Touchdowns are 6 points, extra points are 1, and field goals are 3. All of your points count toward bonus coins.",
      keys: "<kbd>1</kbd>-<kbd>4</kbd> play \u00b7 <kbd>6</kbd> run/pass \u00b7 <kbd>5</kbd> level \u00b7 <kbd>Space</kbd> hike/throw \u00b7 <kbd>W</kbd>/<kbd>Z</kbd> steer \u00b7 <kbd>S</kbd> dash \u00b7 <kbd>C</kbd> dive \u00b7 <kbd>X</kbd> switch",
      pad: [["n5", "Level"], ["n6", "Plays"], ["up", "\u25B2"], ["down", "\u25BC"], ["right", "Dash"], ["dive", "Dive"], ["b", "Switch"], ["action", "Hike / Throw", 1]],
      endTitle: function (n) { return n >= 21 ? "Gridiron legend!" : n >= 7 ? "Touchdown, Captain!" : "Great hustle, Captain!"; },
      init: function (n) {
        if (n) {
          n._giDisposed = false;
          n._giLifecycle = createLifecycle(n, {
            tag: "gridiron-core",
            onDispose: function (host) {
              if (host && typeof host._giKeyCleanup === "function") {
                host._giKeyCleanup();
                host._giKeyCleanup = null;
              }
              if (host) host._giDisposed = true;
              TURF = null;
              SPRITES = {};
              var cur = host && host.sim ? host.sim : null;
              if (cur) {
                cur.puffs = [];
                cur.ballTrail = [];
                cur.wantShake = false;
              }
            }
          });
        }
        if (S && S.installPhoneHud) S.installPhoneHud();
        var save = null;
        try { save = root.CaptainAdventure && root.CaptainAdventure.state(); } catch (e) { warn("gridiron:read-state", e); }
        var arc = save ? S.ensureArcade(save) : { diff: {}, open: {}, opp: {} };
        var diff = (arc.diff && arc.diff.tecmo) || "easy";
        var open = (arc.open && arc.open.tecmo) || { normal: false, hard: false };
        if (diff === "hard" && !open.hard) diff = open.normal ? "normal" : "easy";
        if (diff === "normal" && !open.normal) diff = "easy";
        n.sim = create({
          diff: diff,
          seed: (Math.random() * 1e9) | 0,
          opp: (arc.opp && arc.opp.tecmo) || 0,
          team: arc.team,
          visitor: arc.opp && arc.opp.visitor
        });
        n.sim.openNormal = !!open.normal;
        n.sim.openHard = !!open.hard;
        n.sim.diffName = diff;
        n.sim.diff = DIFF[diff];
        if (arc.resume && arc.resume.team) {
          var r = arc.resume;
          n.sim.quarter = r.quarter;
          n.sim.playerPts = r.playerPts || 0;
          n.sim.cpuPts = r.cpuPts || 0;
          n.sim.score = n.sim.playerPts;
          n.sim.down = r.down || 1;
          n.sim.los = r.los || 30;
          n.sim.firstAt = r.firstAt || 40;
          n.sim.offense = r.offense || "player";
          n.sim.playerClub = S.club(r.team);
          n.sim.cpuClub = S.club(r.visitor);
          n.sim.phase = "quarter";
          n.sim.msg = "RESUME Q" + (r.next || r.quarter + 1);
          roster(n.sim);
        } else {
          n.sim.phase = "teams";
          n.holdCount = true;
          n.sim.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(n.sim.playerClub.id));
        }
        S.audio.startMusic();
      },
      update: function (n, dt, input) {
        if (isPaused()) return;
        dt = clampDt(dt);
        var st = n.sim;
        if (!st) return;
        if (root.document) {
          var mgEl = (n._mgEl && n._mgEl.isConnected !== false) ? n._mgEl : (n._mgEl = root.document.getElementById("mg"));
          if (mgEl && mgEl.classList && !mgEl.classList.contains("uniform")) mgEl.classList.add("uniform");
        }
        var before = st.score;
        var prevDiff = st.diffName;
        var prevOpp = st.opp;
        var wasTeams = st.phase === "teams" || st.phase === "opp";
        step(st, dt, input);
        if (wasTeams && st.phase !== "teams" && st.phase !== "opp") { n.holdCount = false; n.count = 3; }
        if (st.ball && !st.ball.air) st.ballTrail = [];
        if (st.score > before) st.scoreFlash = 0.35;
        if (st.msg === "CAUGHT" && !st._caughtMark) { st._caughtMark = true; st.freeze = 0.04; if (st.ball && st.ball.carrier) st.ball.carrier.squash = 1; }
        if (st.msg !== "CAUGHT") st._caughtMark = false;
        syncTouchPad(st);
        if (st.score !== before) n.add(st.score - before, 480, 90, st.msg, st.msg === "TOUCHDOWN" ? "#ffd23f" : "#fff");
        if (st.wantShake) {
          st.wantShake = false;
          if (!motionPaused()) {
            n.shake = Math.max(n.shake || 0, 0.1);
            if (n.burst) n.burst(480, 200, ["#ffd23f", "#fff", "#1e5fa8"], 24);
          }
        }
        if (st.msg === "TOUCHDOWN" && n.sfx) n.sfx.win();
        if (prevDiff !== st.diffName || prevOpp !== st.opp) {
          try {
            var s = root.CaptainAdventure.state();
            var a = S.ensureArcade(s);
            a.diff.tecmo = st.diffName;
            a.opp.tecmo = st.opp;
          } catch (e) { warn("gridiron:finish-save", e); }
        }
        if (st.why === "td" && !st._noted) {
          st._noted = true;
          S.noteFinish("tecmo", st.tds >= 1, st.score >= 21);
        }
        if (st.over) {
          n.over = true;
          if (!st._noted) {
            st._noted = true;
            S.noteFinish("tecmo", st.tds >= 1, st.score >= 21);
          }
        }
      },
      draw: function (n, ctx) { if (n.sim) draw(n.sim, ctx); },
      drawIdle: function (ctx) {
        var st = create({ seed: 2 });
        st.msgT = 5;
        draw(st, ctx);
      },
      attract: function (ctx, dt) {
        idleT += dt || 0;
        var st = create({ seed: 4, noTackle: true });
        if (idleT > 25) {
          select(st, "sweep");
          hike(st);
          var frames = Math.floor((idleT - 25) * 60) % 80;
          for (var i = 0; i < frames; i++) step(st, 1 / 60, { held: { right: true }, hit: {} });
          st.msg = "";
        }
        draw(st, ctx);
      },
      dispose: function (n) { return dispose(n); },
      debugPose: function (n, kind) { if (n && n.sim) pose(n, kind); }
    };

    function dispose(n) {
      if (n && n._giDisposed) return;
      if (n && n._giLifecycle) {
        if (typeof n._giKeyCleanup === "function") {
          n._giKeyCleanup();
          n._giKeyCleanup = null;
        }
        n._giLifecycle.dispose();
        n._giLifecycle = null;
        return;
      }
      if (n) {
        if (typeof n._giKeyCleanup === "function") {
          n._giKeyCleanup();
          n._giKeyCleanup = null;
        }
        n._giDisposed = true;
      }
      TURF = null;
      SPRITES = {};
      if (S && S.removePhoneHud) S.removePhoneHud();
      if (S && S.audio && S.audio.stopMusic) S.audio.stopMusic();
      var st = n && n.sim ? n.sim : null;
      if (st) {
        st.puffs = [];
        st.ballTrail = [];
        st.wantShake = false;
      }
    }

    root.CAGridiron = {
      game: game,
      create: create,
      step: step,
      select: select,
      hike: hike,
      pose: pose,
      DIFF: DIFF,
      PAGES: PAGES,
      SCHEMES: SCHEMES,
      applyScheme: applyScheme,
      nextCpuPlay: nextCpuPlay,
      playList: playList,
      screenX: sx,
      screenY: sy,
      markLayout: function (st) {
        var fieldTop = 96;
        var fieldBot = st && st.phase === "pick" ? 452 : 588;
        return { labelY: 124, numTop: fieldTop + 88, numBot: fieldBot - 48, numHalf: 26, labelHalf: 13 };
      },
      SCALE: SCALE,
      QUARTER: 90,
      settle: function (st) {
        if (st.phase !== "dead" && st.phase !== "kick") endPlay(st, "tackle");
        st.deadT = 0;
        openNext(st);
      },
      armDefense: armDefense,
      answerHalf: answerHalf,
      puntYards: puntYards,
      scriptPunt: startPuntFlight,
      scriptReturn: function (st, spec) {
        spec = spec || {};
        roster(st);
        var carrier = st.players.filter(function (p) { return p.role === (spec.role || "s") && p.side === (spec.side || "d"); })[0];
        if (!carrier) carrier = st.players.filter(function (p) { return p.side === "d"; })[0];
        carrier.x = spec.x != null ? spec.x : st.los;
        carrier.y = spec.y || 0;
        startReturn(st, carrier, spec);
        st.camX = frameCam(st);
        return st;
      },
      ballFocus: ballFocus,
      ipadOf: function (st) {
        var focusX = ballFocus(st);
        var focusY = st.ball && st.ball.carrier && !st.ball.air ? st.ball.carrier.y : (st.ball ? st.ball.y : 0);
        var scale = Math.min(1024 / 960, 768 / 600);
        return {
          x: (1024 - 960 * scale) / 2 + sx(st, focusX) * scale,
          y: (768 - 600 * scale) / 2 + sy(st, focusY) * scale
        };
      },
      paintRoster: roster,
      paintBody: paintBody,
      hudColors: hudColors,
      screenNames: function (st) {
        return {
          hud: S.clubName(st.playerClub) + " " + (st.playerPts || 0) + "  ·  " + S.clubName(st.cpuClub) + " " + (st.cpuPts || 0),
          own: S.clubName(offClub(st)),
          def: S.clubName(defClub(st)),
          banner: st.banner || "",
          final: S.clubName(st.playerClub) + "  " + (st.playerPts || 0)
        };
      },
      catchOpen: catchOpen,
      HALF: HALF,
      writeResume: writeResume,
      dispose: dispose,
      impl: "core"
    };
    return root.CAGridiron;
  }

  root.CASportsCore = {
    version: 1,
    migrated: Object.keys(MIGRATED),
    impl: resolveImpl,
    isCore: isCore,
    useCore: useCore,
    clampDt: clampDt,
    isHostPaused: isHostPaused,
    isVideoPaused: isVideoPaused,
    isPaused: isPaused,
    motionPaused: motionPaused,
    reducedMotion: reducedMotion,
    isMuted: isMuted,
    bindKeyListeners: bindKeyListeners,
    createLifecycle: createLifecycle,
    installFieldGoal: installFieldGoal,
    installGridiron: installGridiron
  };
})(typeof window !== "undefined" ? window : globalThis);
