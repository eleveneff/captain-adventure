/* CASportsCore — shared sports contract skeleton + Field Goal core slice (JOH-128 PR 1).
 *
 * Feature flag (legacy stays default):
 *   - Browser query param: ?sports=core  (or ?sports=legacy)
 *   - Node / runtime env:  CA_SPORTS_IMPL=core  (or window.CA_SPORTS_IMPL = "core")
 *
 * PR 3 scope: CASportsCore skeleton + Field Goal + Gridiron + Home Run + Ballgame.
 *
 * Strictly WebGL2 / 2D Canvas. Zero WebGPU APIs. Zero extra draw calls.
 */
(function (root) {
  "use strict";

  var MIGRATED = {
    fieldgoal: true,
    gridiron: true,
    homerun: true,
    ballgame: true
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

  /* ----------------------------------------------------------------------
   * Ballpark 3D disposal wrapper (JOH-128 PR 3 — core only)
   * Tracks WebGL2 buffers, shader programs, and textures created on a GL
   * context and deletes them cleanly inside CABallpark3D.dispose().
   * -------------------------------------------------------------------- */
  var _bpTracked = { gl: null, buffers: [], programs: [], textures: [], shaders: [], deletedBuffers: 0, deletedPrograms: 0, deletedTextures: 0, deletedShaders: 0 };

  function trackBallparkGl(gl) {
    if (!gl) return gl;
    _bpTracked.gl = gl;
    if (gl._caBpTracked) return gl;
    gl._caBpTracked = true;
    if (typeof gl.createBuffer === "function") {
      var origCB = gl.createBuffer.bind(gl);
      gl.createBuffer = function () {
        var b = origCB();
        if (b) _bpTracked.buffers.push(b);
        return b;
      };
    }
    if (typeof gl.createProgram === "function") {
      var origCP = gl.createProgram.bind(gl);
      gl.createProgram = function () {
        var p = origCP();
        if (p) _bpTracked.programs.push(p);
        return p;
      };
    }
    if (typeof gl.createTexture === "function") {
      var origCT = gl.createTexture.bind(gl);
      gl.createTexture = function () {
        var t = origCT();
        if (t) _bpTracked.textures.push(t);
        return t;
      };
    }
    if (typeof gl.createShader === "function") {
      var origCS = gl.createShader.bind(gl);
      gl.createShader = function (kind) {
        var s = origCS(kind);
        if (s) _bpTracked.shaders.push(s);
        return s;
      };
    }
    return gl;
  }

  function hookBallparkCanvases() {
    var doc = root.document;
    if (!doc || typeof doc.createElement !== "function" || doc._caBpCanvasHooked) return;
    doc._caBpCanvasHooked = true;
    var origCreate = doc.createElement.bind(doc);
    doc.createElement = function (tag) {
      var el = origCreate(tag);
      if (String(tag || "").toLowerCase() === "canvas" && el && typeof el.getContext === "function" && !el._caBpCtxHooked) {
        el._caBpCtxHooked = true;
        var origGet = el.getContext.bind(el);
        el.getContext = function (kind) {
          var ctx = origGet.apply(el, arguments);
          var k = String(kind || "").toLowerCase();
          if (ctx && (k === "webgl" || k === "webgl2" || k === "experimental-webgl")) trackBallparkGl(ctx);
          return ctx;
        };
      }
      return el;
    };
  }

  function installBallparkDispose() {
    hookBallparkCanvases();
    var bp = root.CABallpark3D;
    if (!bp || bp._caCoreDisposeInstalled) return;
    bp._caCoreDisposeInstalled = true;
    var origDispose = typeof bp.dispose === "function" ? bp.dispose.bind(bp) : null;
    bp.trackGl = trackBallparkGl;
    bp.disposeStats = function () {
      return {
        buffers: _bpTracked.buffers.length,
        programs: _bpTracked.programs.length,
        textures: _bpTracked.textures.length,
        shaders: _bpTracked.shaders.length,
        deletedBuffers: _bpTracked.deletedBuffers,
        deletedPrograms: _bpTracked.deletedPrograms,
        deletedTextures: _bpTracked.deletedTextures,
        deletedShaders: _bpTracked.deletedShaders
      };
    };
    bp.dispose = function () {
      var gl = _bpTracked.gl;
      if (gl) {
        if (typeof gl.deleteBuffer === "function") {
          for (var i = 0; i < _bpTracked.buffers.length; i++) {
            gl.deleteBuffer(_bpTracked.buffers[i]);
            _bpTracked.deletedBuffers++;
          }
        }
        if (typeof gl.deleteProgram === "function") {
          for (var j = 0; j < _bpTracked.programs.length; j++) {
            gl.deleteProgram(_bpTracked.programs[j]);
            _bpTracked.deletedPrograms++;
          }
        }
        if (typeof gl.deleteTexture === "function") {
          for (var k = 0; k < _bpTracked.textures.length; k++) {
            gl.deleteTexture(_bpTracked.textures[k]);
            _bpTracked.deletedTextures++;
          }
        }
        if (typeof gl.deleteShader === "function") {
          for (var s = 0; s < _bpTracked.shaders.length; s++) {
            gl.deleteShader(_bpTracked.shaders[s]);
            _bpTracked.deletedShaders++;
          }
        }
      }
      _bpTracked.buffers.length = 0;
      _bpTracked.programs.length = 0;
      _bpTracked.textures.length = 0;
      _bpTracked.shaders.length = 0;
      _bpTracked.gl = null;
      if (origDispose) origDispose();
    };
  }

  /* ----------------------------------------------------------------------
   * Home Run Derby — core slice on CASportsCore (JOH-128 PR 3)
   * -------------------------------------------------------------------- */
  function installHomeRun() {
    installBallparkDispose();
    var S = sports();
    var WINDOWS = {
      easy: { perfect: 5 / 60, good: 12 / 60, foul: 16 / 60 },
      normal: { perfect: 0.07, good: 0.13, foul: 0.20 },
      hard: { perfect: 3 / 60, good: 8 / 60, foul: 10 / 60 }
    };
    var DURS = { fastball: 0.75, changeup: 0.92, curve: 0.90, slider: 0.86 };
    var KINDS = ["fastball", "changeup", "curve", "slider"];
    var WIND = 0.9;
    var BB_POW_FT = [-24, -12, 0, 16, 32];
    var BB_POW_MPH = [-6, -3, 0, 4, 8];
    var BB_CON_WIN = [0.86, 0.93, 1.0, 1.08, 1.16];
    var BB_PIT_DUR = [1.08, 1.04, 1.0, 0.94, 0.89];
    var BB_PIT_MPH = [-5, -2, 0, 3, 6];
    function sIdx(n) { return Math.max(0, Math.min(4, (n | 0) - 1)); }
    function batStats(st) { return S.bbRate ? S.bbRate(batterId(st)) : { power: 3, contact: 3, speed: 3, pitch: 3, def: 3 }; }
    function pitStats(st) { return S.bbRate ? S.bbRate(fielderId(st)) : { power: 3, contact: 3, speed: 3, pitch: 3, def: 3 }; }
    function parkOf(st) { return S.ballpark ? S.ballpark(batterId(st)) : { park: "HARBOR PARK", stadium: "HARBOR STADIUM", est: "EST. 1986", wall: "#102d48", wallCap: "#ffd23f", plaqueBg: "#0f2744", plaqueBorder: "#38bdf8", bezel: "#10b981", bulbA: "#fef08a", bulbB: "#6ee7b7" }; }

    function create(opts) {
      opts = opts || {};
      var diffName = WINDOWS[opts.diff] ? opts.diff : "easy";
      var st = {
        rand: S.rng(opts.seed == null ? 1 : opts.seed),
        diffName: diffName,
        win: WINDOWS[diffName],
        phase: "wind",
        windT: 0,
        pitchT: 0,
        kind: "fastball",
        dur: 0.75,
        locX: 0,
        locY: 0,
        bx: 0,
        by: 0,
        u: 0,
        aimX: 0,
        aimY: 0,
        aimed: false,
        buf: { action: 0 },
        queued: false,
        swung: false,
        power: false,
        outs: 0,
        hr: 0,
        score: 0,
        result: null,
        resultT: 0,
        freeze: 0,
        coyote: 0,
        wasFoul: false,
        showTell: false,
        tellV: "high",
        tellH: "in",
        view: "plate",
        fly: 0,
        feet: 0,
        msg: "",
        msgT: 0,
        opp: opts.opp || 6,
        team: opts.team || "gulls",
        visitor: opts.visitor || "",
        wantShake: false,
        over: false,
        forceKind: opts.forceKind || null,
        seen: {},
        bestFeet: 0,
        mphSum: 0,
        hits: 0,
        streak: 0,
        pitchMph: 84,
        boxInset: false,
        batToss: 0,
        celebT: 0
      };
      beginWind(st);
      return st;
    }

    function beginWind(st) {
      st.phase = "wind";
      st.view = "plate";
      st.windT = 0;
      st.pitchT = 0;
      st.swung = false;
      st.queued = false;
      st.power = false;
      st.result = null;
      st.wasFoul = false;
      st.coyote = 0;
      st.u = 0;
      st.ballTrail = [];
      st.hitPopup = "";
      var roll = st.rand();
      var pRat = pitStats(st);
      var pI = sIdx(pRat.pitch);
      var fbCut = Math.max(0.18, 0.34 - pI * 0.03);
      var chCut = fbCut + 0.23;
      var cvCut = chCut + 0.22;
      var kind = st.forceKind || (roll < fbCut ? "fastball" : roll < chCut ? "changeup" : roll < cvCut ? "curve" : "slider");
      st.kind = kind;
      st.seen[kind] = true;
      st.dur = DURS[kind] * BB_PIT_DUR[pI];
      var baseMph = kind === "fastball" ? 90 : kind === "slider" ? 84 : kind === "curve" ? 77 : 80;
      st.pitchMph = Math.round(baseMph + BB_PIT_MPH[pI] + (st.diffName === "hard" ? 4 : st.diffName === "normal" ? 2 : 0));
      st.locX = (st.rand() - 0.5) * 1.3;
      st.locY = (st.rand() - 0.5) * 1.2;
      if (kind === "curve") st.locY = -0.15;
      if (kind === "slider") st.locX = st.rand() < 0.5 ? -0.2 : 0.2;
      st.tellV = st.locY < 0 ? "high" : "low";
      st.tellH = st.locX < 0 ? "in" : "out";
      st.showTell = false;
    }

    function spot(st) {
      var u = st.u;
      var x = st.locX;
      var y = st.locY;
      if (st.kind === "curve" && u > 0.68) y += ((u - 0.68) / 0.32) * 0.95;
      if (st.kind === "slider" && u > 0.7) x += ((u - 0.7) / 0.3) * 0.85 * (st.locX >= 0 ? 1 : -1);
      return { x: x, y: y };
    }

    function qualityOf(st, err, aimDist) {
      var w = st.win;
      var bRat = batStats(st);
      var scale = (st.power ? 0.7 : 1) * BB_CON_WIN[sIdx(bRat.contact)];
      var q;
      if (err <= w.perfect * scale) q = "perfect";
      else if (err <= w.good * scale) q = "good";
      else if (err <= w.foul * scale) q = "foul";
      else if (st.coyote > 0 && !st.power) q = "foul";
      else q = "miss";
      if (st.aimed && aimDist > 0.75) {
        if (q === "perfect") q = "good";
        else if (q === "good") q = "foul";
        else if (q === "foul") q = "miss";
      }
      return q;
    }

    function resolveSwing(st) {
      if (st.swung) return;
      st.swung = true;
      var err = Math.abs(st.pitchT - st.dur);
      var p = spot(st);
      var aimDist = Math.hypot((st.aimX || 0) - p.x, (st.aimY || 0) - p.y);
      if (st.diffName === "easy" && !st.aimed) aimDist = 0;
      var q = qualityOf(st, err, aimDist);
      st.result = q;
      st.phase = "result";
      st.resultT = q === "perfect" ? 1.25 : 0.75;
      if (q === "perfect") {
        st.hr++;
        st.hits++;
        st.streak = (st.streak || 0) + 1;
        st.score += 4;
        var pIdx = sIdx(batStats(st).power);
        st.feet = Math.round(412 + (st.power ? 34 : 16) + BB_POW_FT[pIdx] - err * 450);
        st.exitMph = Math.round(104 + (st.power ? 10 : 4) + BB_POW_MPH[pIdx] - err * 120);
        st.bestFeet = Math.max(st.bestFeet || 0, st.feet);
        st.mphSum = (st.mphSum || 0) + st.exitMph;
        st.hitPopup = st.exitMph + " MPH · " + st.feet + " FT!";
        st.hrBounce = 1.2;
        st.batToss = 1.0;
        st.celebT = 1.2;
        st.msg = "HOME RUN";
        st.view = "outfield";
        st.fly = 0.94;
        st.freeze = 0.09;
        st.wantShake = true;
        S.audio.blip(880, 0.16, "square");
      } else if (q === "good") {
        st.hits++;
        st.streak = 0;
        st.score += 1;
        st.outs++;
        var pIdx2 = sIdx(batStats(st).power);
        st.feet = Math.round(274 + (st.power ? 24 : 10) + BB_POW_FT[pIdx2] * 0.7 - err * 240);
        st.exitMph = Math.round(88 + (st.power ? 8 : 3) + BB_POW_MPH[pIdx2] * 0.7 - err * 90);
        st.hitPopup = st.exitMph + " MPH · " + st.feet + " FT";
        st.msg = "BASE HIT — OUT";
        st.view = "outfield";
        st.fly = 0.32;
        st.freeze = 0.05;
        S.audio.blip(620, 0.1, "triangle");
      } else if (q === "foul") {
        st.streak = 0;
        st.outs++;
        st.msg = "FOUL — OUT";
        S.audio.blip(240, 0.1, "square");
      } else {
        st.streak = 0;
        st.outs++;
        st.msg = "MISS — OUT";
        S.audio.blip(160, 0.12, "sawtooth");
      }
      st.msgT = 1;
      if (st.outs >= 3) st.over = true;
    }


    function step(st, dt, input) {
      dt = clampDt(dt);
      input = input || {};
      var held = input.held || {};
      var hit = input.hit || {};
      if (held.d) { /* D stays unused. */ }
      if (st.phase === "mode" || st.phase === "teams" || st.phase === "opp") return;
      if (st.over) return;
      if (st.freeze > 0) { st.freeze -= dt; return; }
      S.press(st.buf, { hit: hit }, ["action"]);
      S.decay(st.buf, dt);
      st.msgT = Math.max(0, st.msgT - dt);
      st.animT = (st.animT || 0) + dt;
      if (st.batToss > 0) st.batToss = Math.max(0, st.batToss - dt * 1.1);
      if (st.celebT > 0) st.celebT = Math.max(0, st.celebT - dt);
      if (st.hrBounce > 0) st.hrBounce = Math.max(0, st.hrBounce - dt);
      if (hit.n6 || held.n6) st.power = true;
      if (hit.n5) cycleDiff(st);
      var stick = held.up || held.down || held.left || held.right;
      if (stick) st.aimed = true;
      if (held.up) st.aimY -= dt * 1.5;
      if (held.down) st.aimY += dt * 1.5;
      if (held.left) st.aimX -= dt * 1.5;
      if (held.right) st.aimX += dt * 1.5;
      st.aimX = Math.max(-1.2, Math.min(1.2, st.aimX));
      st.aimY = Math.max(-1.2, Math.min(1.2, st.aimY));

      if (st.phase === "wind") {
        st.windT += dt;
        st.showTell = st.windT >= 0.5;
        if (st.buf.action > 0 && st.windT >= WIND - 0.1) st.queued = true;
        if (st.windT >= WIND) {
          st.phase = "pitch";
          st.pitchT = 0;
          if (st.queued) resolveSwing(st);
        }
        return;
      }
      if (st.phase === "pitch") {
        st.pitchT += dt;
        st.u = st.pitchT / st.dur;
        var p = spot(st);
        st.bx = p.x;
        st.by = p.y;
        st.ballTrail = st.ballTrail || [];
        st.ballTrail.push({ x: 480 + st.bx * (30 + Math.min(1, st.u) * 90), y: 210 + Math.min(1, st.u) * 300, r: 4 + Math.min(1, st.u) * 18 });
        if (st.ballTrail.length > 9) st.ballTrail.shift();
        if (st.diffName === "easy" && !st.aimed) { st.aimX = p.x; st.aimY = p.y; }
        var err = Math.abs(st.pitchT - st.dur);
        var inFoul = err <= st.win.foul;
        if (st.wasFoul && !inFoul) st.coyote = 0.15;
        st.wasFoul = inFoul;
        if (st.coyote > 0) st.coyote -= dt;
        if (!st.swung && (S.take(st.buf, "action") || st.queued)) resolveSwing(st);
        if (st.phase === "pitch" && st.u >= 1 && !st.swung) {
          st.phase = "result";
          st.result = "take";
          st.resultT = 0.55;
          st.msg = "TAKE";
          st.msgT = 0.6;
        }
        return;
      }
      if (st.phase === "result") {
        st.resultT -= dt;
        if (st.resultT <= 0 && !st.over) beginWind(st);
      }
    }

    function cycleDiff(st) {
      var order = ["easy"];
      if (st.openNormal) order.push("normal");
      if (st.openHard) order.push("hard");
      var i = order.indexOf(st.diffName);
      st.diffName = order[(i + 1) % order.length];
      st.win = WINDOWS[st.diffName];
    }

    function inkStroke(ink) {
      var n = parseInt(String(ink || "#ffffff").replace("#", ""), 16);
      var lum = (((n >> 16) & 255) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 10;
      return lum > 140 ? "#14110e" : "#ffffff";
    }
    function clubKit(id) {
      var k = root.CATeamColors && root.CATeamColors.kit(id);
      if (k) return k;
      var c = S.club(id);
      return { primary: c.jersey, secondary: c.trim, helmet: c.helmet || c.jersey, number: c.number || "#ffffff", pants: c.pants || "#f8fafc", name: c.name, short: c.short };
    }
    function batterId(st) { return (st && st.team) || "gulls"; }
    function fielderId(st) {
      if (st && st.visitor) return st.visitor;
      var opp = S.OPPONENTS[(st && st.opp || 0) % 7];
      return opp ? opp.id : "gladiators";
    }
    function uniforms(st) {
      return { batter: clubKit(batterId(st)), field: clubKit(fielderId(st)) };
    }
    function drawCapsuleLimb(ctx, x1, y1, x2, y2, r1, r2, fill, ink) {
      var dx = x2 - x1, dy = y2 - y1;
      var len = Math.hypot(dx, dy) || 1;
      var nx = -dy / len, ny = dx / len;
      ctx.beginPath();
      ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
      ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
      ctx.arc(x2, y2, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
      ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
      ctx.arc(x1, y1, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (ink) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(1.2, (r1 + r2) * 0.14);
        ctx.lineJoin = "round";
        ctx.stroke();
      }
    }
    function drawCleat(ctx, x, y, dir, scale, primary, trim) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dir * scale, scale);
      ctx.beginPath();
      ctx.moveTo(-7, -2);
      ctx.lineTo(5, -2);
      ctx.quadraticCurveTo(10, -1, 10, 3);
      ctx.lineTo(-7, 3);
      ctx.closePath();
      ctx.fillStyle = primary || "#182235";
      ctx.fill();
      ctx.fillStyle = "#f4f6fa";
      ctx.fillRect(-7, 1.5, 17, 2.2);
      ctx.fillStyle = trim || "#ffd23f";
      ctx.fillRect(-3, -1.5, 4, 2.5);
      ctx.strokeStyle = "#141824";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
    function drawMapleBat(ctx, x, y, angle, scale, smearAlpha) {
      ctx.save();
      ctx.translate(x, y);
      if (smearAlpha > 0) {
        ctx.save();
        ctx.rotate(angle);
        var grad = ctx.createLinearGradient(-10 * scale, -80 * scale, 10 * scale, -10 * scale);
        grad.addColorStop(0, "rgba(255,244,196," + (smearAlpha * 0.55).toFixed(2) + ")");
        grad.addColorStop(1, "rgba(255,210,63,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, -14 * scale);
        ctx.arc(0, -14 * scale, 88 * scale, -Math.PI * 0.5 - 0.95, -Math.PI * 0.5 + 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      /* Tapered barrel to handle */
      ctx.beginPath();
      ctx.moveTo(-3.2, -16);
      ctx.lineTo(-3.4, -40);
      ctx.quadraticCurveTo(-7.2, -62, -7.8, -86);
      ctx.arc(0, -86, 7.8, Math.PI, 0);
      ctx.quadraticCurveTo(7.2, -62, 3.4, -40);
      ctx.lineTo(3.2, -16);
      ctx.closePath();
      var wood = ctx.createLinearGradient(-8, 0, 8, 0);
      wood.addColorStop(0, "#7c481c");
      wood.addColorStop(0.38, "#d7a05d");
      wood.addColorStop(0.62, "#f0c88a");
      wood.addColorStop(1, "#6b3b14");
      ctx.fillStyle = wood;
      ctx.fill();
      ctx.strokeStyle = "#141824";
      ctx.lineWidth = 2;
      ctx.stroke();
      /* Glossy wood sheen stripe */
      ctx.strokeStyle = "rgba(255,245,214,0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-1.8, -48);
      ctx.lineTo(-2.6, -84);
      ctx.stroke();
      /* Grip tape & knob */
      ctx.fillStyle = "#1c2230";
      ctx.fillRect(-3.6, -34, 7.2, 20);
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1.2;
      for (var g = -31; g <= -17; g += 4.5) {
        ctx.beginPath();
        ctx.moveTo(-3.4, g);
        ctx.lineTo(3.4, g + 1.5);
        ctx.stroke();
      }
      ctx.fillStyle = "#3a2210";
      ctx.beginPath();
      ctx.ellipse(0, -13, 5.5, 3, 0, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "#141824";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
    function drawFielder(ctx, x, y, scale, jersey, num) {
      var kit = jersey && jersey.primary ? jersey : { primary: jersey, helmet: jersey, pants: "#f8fafc", number: "#ffffff", secondary: "#ffd23f" };
      var ink = "#141824";
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      /* Grounded directional shadow */
      ctx.fillStyle = "rgba(10,20,12,0.30)";
      ctx.beginPath();
      ctx.ellipse(3, 2, 13, 4.6, 0, 0, 6.3);
      ctx.fill();
      /* Tapered athletic legs + cleats */
      drawCapsuleLimb(ctx, -4.5, -11, -6, -1.5, 3.8, 2.8, kit.pants, ink);
      drawCapsuleLimb(ctx, 4.5, -11, 6, -1.5, 3.8, 2.8, kit.pants, ink);
      drawCleat(ctx, -6, 0, -1, 0.55, kit.helmet || kit.primary, kit.secondary);
      drawCleat(ctx, 6, 0, 1, 0.55, kit.helmet || kit.primary, kit.secondary);
      /* Arms + leather glove */
      drawCapsuleLimb(ctx, -8.5, -22, -12, -14, 3, 2.2, kit.primary, ink);
      drawCapsuleLimb(ctx, 8.5, -22, 12, -14, 3, 2.2, kit.primary, ink);
      ctx.fillStyle = "#7a441f";
      ctx.beginPath();
      ctx.arc(12.5, -13.5, 3.2, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      /* Tapered torso with clipped cel shade + warm rim + crisp outer outline */
      function fTorsoPath() {
        ctx.beginPath();
        ctx.moveTo(-9, -24);
        ctx.lineTo(9, -24);
        ctx.lineTo(7, -10);
        ctx.lineTo(-7, -10);
        ctx.closePath();
      }
      ctx.save();
      fTorsoPath();
      ctx.fillStyle = kit.primary;
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = "rgba(0,0,0,0.16)";
      ctx.fillRect(-10, -25, 6, 16);
      ctx.fillStyle = "rgba(255,248,220,0.24)";
      ctx.fillRect(4.5, -25, 5, 16);
      ctx.restore();
      fTorsoPath();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = "round";
      ctx.stroke();
      /* Belt */
      ctx.fillStyle = "#182030";
      ctx.fillRect(-7, -11.5, 14, 2.4);
      /* Neck & head */
      ctx.fillStyle = "#e8be98";
      ctx.beginPath();
      ctx.arc(0, -29.5, 5.8, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      /* Cap + visor */
      ctx.fillStyle = kit.helmet || kit.primary;
      ctx.beginPath();
      ctx.arc(0, -30.5, 6.4, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#141824";
      ctx.fillRect(-5.8, -30.2, 11.6, 2.4);
      if (num != null) {
        ctx.font = "800 9px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 2;
        ctx.strokeStyle = inkStroke(kit.number);
        ctx.strokeText(String(num), 0, -17.5);
        ctx.fillStyle = kit.number || "#ffffff";
        ctx.fillText(String(num), 0, -17.5);
      }
      ctx.restore();
    }
    function drawPitcher(ctx, st, opp) {
      var ink = "#141824";
      var windP = st.phase === "wind" ? Math.min(1, st.windT / WIND) : 0;
      var kick = st.phase === "wind" ? Math.sin(windP * Math.PI) * 18 : 0;
      var lean = st.phase === "wind" ? Math.sin(windP * Math.PI) * -0.1 : 0.08;
      var armAng = st.phase === "wind" ? -0.7 - windP * 2.1 : 0.85;
      ctx.save();
      ctx.translate(480, 266);
      /* Directional mound shadow */
      ctx.fillStyle = "rgba(35,20,10,0.34)";
      ctx.beginPath();
      ctx.ellipse(5, 4, 28, 9, 0, 0, 6.3);
      ctx.fill();
      ctx.rotate(lean);
      /* Planted pivot leg + animated windup kick leg */
      drawCapsuleLimb(ctx, -10, -24, -13, -3, 7.5, 5.8, opp.pants, ink);
      drawCleat(ctx, -13, 0, -1, 1.05, opp.helmet || opp.primary, opp.secondary);
      drawCapsuleLimb(ctx, 10, -24, 15, -3 - kick, 7.5, 5.8, opp.pants, ink);
      drawCleat(ctx, 15, -kick, 1, 1.05, opp.helmet || opp.primary, opp.secondary);
      /* Pants side piping */
      ctx.strokeStyle = opp.secondary || "#ffd23f";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-16, -22); ctx.lineTo(-18, -5);
      ctx.moveTo(16, -22); ctx.lineTo(20, -5 - kick);
      ctx.stroke();
      /* Throwing arm behind/beside body */
      var sx = 22, sy = -44;
      var hx = sx + Math.sin(armAng) * 28;
      var hy = sy - Math.cos(armAng) * 24;
      drawCapsuleLimb(ctx, sx, sy, hx, hy, 5.8, 4.4, "#f0d2b0", ink);
      if (st.phase === "wind") {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(hx, hy, 4.8, 0, 6.3);
        ctx.fill();
        ctx.strokeStyle = "#d82800";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      /* Tucked glove arm */
      drawCapsuleLimb(ctx, -22, -44, -16, -28, 5.8, 4.6, opp.primary, ink);
      ctx.fillStyle = "#7a441f";
      ctx.beginPath();
      ctx.ellipse(-13, -27, 8.5, 6.5, -0.35, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      /* Sculpted jersey torso with clipped cel shading + warm rim + crisp outline */
      function pTorsoPath() {
        ctx.beginPath();
        ctx.moveTo(-24, -49);
        ctx.quadraticCurveTo(0, -52, 24, -49);
        ctx.lineTo(18, -20);
        ctx.lineTo(-18, -20);
        ctx.closePath();
      }
      ctx.save();
      pTorsoPath();
      ctx.fillStyle = opp.primary;
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = "rgba(0,0,0,0.16)";
      ctx.fillRect(-26, -54, 17, 36);
      ctx.fillStyle = "rgba(255,246,214,0.24)";
      ctx.fillRect(11, -54, 16, 36);
      ctx.fillStyle = opp.secondary || "#ffd23f";
      ctx.fillRect(-24, -32, 48, 4.5);
      ctx.restore();
      pTorsoPath();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.stroke();
      /* Belt */
      ctx.fillStyle = "#182030";
      ctx.fillRect(-18, -22, 36, 4.5);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(-4, -22, 8, 4.5);
      /* Crisp #1 */
      ctx.font = "900 15px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3;
      ctx.strokeStyle = inkStroke(opp.number);
      ctx.strokeText("1", 0, -39);
      ctx.fillStyle = opp.number || "#fff";
      ctx.fillText("1", 0, -39);
      /* Neck + head */
      ctx.fillStyle = "#e8be98";
      ctx.fillRect(-6.5, -55, 13, 8);
      ctx.beginPath();
      ctx.arc(0, -61, 14.5, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      /* Eyes & brow */
      ctx.fillStyle = "#1a120c";
      ctx.fillRect(-6.5, -62, 3.6, 3.6);
      ctx.fillRect(3, -62, 3.6, 3.6);
      ctx.strokeStyle = "#1a120c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, -64.5); ctx.lineTo(-2.5, -63.5);
      ctx.moveTo(8, -64.5); ctx.lineTo(2.5, -63.5);
      ctx.stroke();
      /* Cap + visor + specular highlight */
      ctx.fillStyle = opp.helmet || opp.primary;
      ctx.beginPath();
      ctx.arc(0, -63.5, 15.2, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.34)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(2, -65, 10.5, Math.PI * 1.15, Math.PI * 1.65);
      ctx.stroke();
      ctx.fillStyle = "#141824";
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-14, -66, 28, 5.5, 3) : ctx.rect(-14, -66, 28, 5.5);
      ctx.fill();
      ctx.restore();
    }
    function drawCatcher(ctx, opp) {
      var ink = "#141824";
      ctx.save();
      ctx.translate(480, 586);
      /* Grounded clay shadow */
      ctx.fillStyle = "rgba(28,16,8,0.34)";
      ctx.beginPath();
      ctx.ellipse(2, 4, 30, 8, 0, 0, 6.3);
      ctx.fill();
      /* Crouched shin-guarded legs + cleats */
      drawCapsuleLimb(ctx, -15, -14, -20, -2, 7.2, 6, "#2c3446", ink);
      drawCapsuleLimb(ctx, 15, -14, 20, -2, 7.2, 6, "#2c3446", ink);
      ctx.fillStyle = opp.secondary || "#ffd23f";
      ctx.beginPath();
      ctx.arc(-18, -10, 4.5, 0, 6.3);
      ctx.arc(18, -10, 4.5, 0, 6.3);
      ctx.fill();
      drawCleat(ctx, -20, 0, -1, 0.95, "#182235", opp.secondary);
      drawCleat(ctx, 20, 0, 1, 0.95, "#182235", opp.secondary);
      /* Raised catcher mitt to the right side clear of #2 and zone */
      drawCapsuleLimb(ctx, 22, -24, 31, -34, 5, 4, opp.primary, ink);
      ctx.fillStyle = "#6e3b1b";
      ctx.beginPath();
      ctx.ellipse(34, -36, 9, 8, 0.2, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#4c2812";
      ctx.beginPath();
      ctx.arc(33, -36, 4.5, 0, 6.3);
      ctx.fill();
      /* Compact torso + segmented chest protector */
      ctx.beginPath();
      ctx.moveTo(-25, -31);
      ctx.lineTo(25, -31);
      ctx.lineTo(21, -8);
      ctx.lineTo(-21, -8);
      ctx.closePath();
      ctx.fillStyle = opp.primary;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = "#2b3242";
      ctx.beginPath();
      ctx.moveTo(-19, -30);
      ctx.lineTo(19, -30);
      ctx.lineTo(15, -10);
      ctx.lineTo(-15, -10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = opp.secondary || "#ffd23f";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-16, -24); ctx.lineTo(16, -24);
      ctx.moveTo(-14, -18); ctx.lineTo(14, -18);
      ctx.stroke();
      /* Crisp #2 */
      ctx.font = "900 12px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = "#141824";
      ctx.strokeText("2", 0, -21);
      ctx.fillStyle = "#fff";
      ctx.fillText("2", 0, -21);
      /* Helmet + protective wire mask */
      ctx.fillStyle = opp.helmet || opp.primary;
      ctx.beginPath();
      ctx.arc(0, -40, 12.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = "#222938";
      ctx.beginPath();
      ctx.arc(0, -39, 11.2, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-9, -37); ctx.lineTo(9, -37);
      ctx.moveTo(-7, -33); ctx.lineTo(7, -33);
      ctx.moveTo(0, -41); ctx.lineTo(0, -29);
      ctx.stroke();
      ctx.restore();
    }
    function drawHeroBatter(ctx, st, mine) {
      var ink = "#141824";
      var t = st.animT || 0;
      var swung = !!st.swung;
      var windP = st.phase === "wind" ? Math.min(1, st.windT / WIND) : 0;
      var pitchP = st.phase === "pitch" ? Math.min(1, st.u || 0) : 0;
      /* Expressive stance / stride / swing pose */
      var breathe = swung ? 0 : Math.sin(t * 3.4) * 2.5;
      var load = st.phase === "wind" ? Math.sin(windP * Math.PI) * 5 : 0;
      var stride = st.phase === "pitch" ? Math.min(1, pitchP * 1.4) * 14 : (swung ? 18 : 0);
      var squashX = swung && st.freeze > 0 ? 1.07 : 1;
      var squashY = swung && st.freeze > 0 ? 0.94 : 1;
      var batAng = swung ? 1.38 : (-0.54 + Math.sin(t * 5.0) * 0.11 - load * 0.03);
      var smear = swung && (st.result === "perfect" || st.result === "good") ? 1 : (swung ? 0.45 : 0);
      ctx.save();
      ctx.translate(362, 532);
      /* Soft directional clay shadow */
      ctx.fillStyle = "rgba(26,14,6,0.34)";
      ctx.beginPath();
      ctx.ellipse(6 + stride * 0.35, 3, 46 + stride * 0.35, 11, 0, 0, 6.3);
      ctx.fill();
      ctx.scale(squashX, squashY);
      /* Back leg (planted power leg) */
      drawCapsuleLimb(ctx, -18, -38 + breathe * 0.4, -28, -4, 11.5, 8.2, mine.pants, ink);
      /* Front leg (bent knee, strides toward pitcher) */
      drawCapsuleLimb(ctx, 14, -38 + breathe * 0.4, 24 + stride, -4, 11.5, 8.2, mine.pants, ink);
      /* Pants side piping */
      ctx.strokeStyle = mine.secondary || "#ffd23f";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-26, -34 + breathe * 0.4); ctx.lineTo(-34, -8);
      ctx.moveTo(22, -34 + breathe * 0.4); ctx.lineTo(31 + stride, -8);
      ctx.stroke();
      /* High stirrup socks */
      ctx.fillStyle = mine.primary;
      ctx.fillRect(-35, -14, 13, 10);
      ctx.fillRect(18 + stride, -14, 13, 10);
      /* Two-tone cleats planted inside batter's box */
      drawCleat(ctx, -28, 0, 1, 1.35, mine.helmet || mine.primary, mine.secondary);
      drawCleat(ctx, 25 + stride, 0, 1, 1.35, mine.helmet || mine.primary, mine.secondary);
      /* Upper body group (breathes & loads smoothly) */
      ctx.save();
      ctx.translate(load * -0.5, breathe);
      /* Bat behind shoulder in ready stance so #7 is 100% clear */
      if (!swung) {
        drawMapleBat(ctx, -24, -72, batAng, 1.04, 0);
      }
      /* Sculpted athletic torso with clipped cel shade, raglan trim & crisp outer outline */
      function bTorsoPath() {
        ctx.beginPath();
        ctx.moveTo(-34, -98);
        ctx.quadraticCurveTo(0, -104, 34, -98);
        ctx.lineTo(25, -36);
        ctx.lineTo(-25, -36);
        ctx.closePath();
      }
      ctx.save();
      bTorsoPath();
      ctx.fillStyle = mine.primary;
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = "rgba(0,0,0,0.16)";
      ctx.fillRect(-36, -106, 24, 72);
      ctx.fillStyle = "rgba(255,246,214,0.24)";
      ctx.fillRect(16, -106, 22, 72);
      ctx.fillStyle = mine.secondary || "#ffd23f";
      ctx.fillRect(-35, -96, 11, 24);
      ctx.fillRect(24, -96, 11, 24);
      ctx.fillRect(-26, -50, 52, 5);
      ctx.restore();
      bTorsoPath();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.8;
      ctx.lineJoin = "round";
      ctx.stroke();
      /* Waist belt with silver buckle */
      ctx.fillStyle = "#182030";
      ctx.fillRect(-25, -43, 50, 7.5);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(-6, -43, 12, 7.5);
      /* Clearly legible hero #7 (low-center, completely clear of arms/bat) */
      ctx.font = "900 28px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = inkStroke(mine.number);
      ctx.strokeText("7", 0, -64);
      ctx.fillStyle = mine.number || "#fff";
      ctx.fillText("7", 0, -64);
      /* Neck & jawline (no floating head circle) */
      ctx.fillStyle = "#e8be98";
      ctx.beginPath();
      ctx.moveTo(-10, -102); ctx.lineTo(10, -102); ctx.lineTo(11, -112); ctx.lineTo(-11, -112); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      /* Head facing pitcher */
      ctx.fillStyle = "#f0cba6";
      ctx.beginPath();
      ctx.arc(2, -124, 21, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      /* Sculpted batting helmet with ear flap + visor brim + specular sheen */
      ctx.fillStyle = mine.helmet || mine.primary;
      ctx.beginPath();
      ctx.arc(0, -127, 23.5, Math.PI * 0.92, Math.PI * 2.02);
      ctx.lineTo(24, -124);
      ctx.lineTo(-14, -124);
      ctx.quadraticCurveTo(-22, -116, -21, -109);
      ctx.lineTo(-24, -118);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      /* Visor brim pointing toward pitcher */
      ctx.fillStyle = "#141824";
      ctx.beginPath();
      ctx.moveTo(6, -128);
      ctx.lineTo(35, -125);
      ctx.lineTo(35, -120);
      ctx.lineTo(6, -122);
      ctx.closePath();
      ctx.fill();
      /* Helmet specular highlight arc */
      ctx.strokeStyle = "rgba(255,255,255,0.42)";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, -127, 17, Math.PI * 1.15, Math.PI * 1.62);
      ctx.stroke();
      /* Articulated shoulders, elbows, forearms & batting gloves gripping handle */
      if (!swung) {
        drawCapsuleLimb(ctx, -29, -89, -36, -82, 8, 6.5, mine.primary, ink);
        drawCapsuleLimb(ctx, -36, -82, -25, -88, 6.2, 5.2, "#f0cba6", ink);
        drawCapsuleLimb(ctx, 28, -89, 14, -84, 7.6, 6.2, mine.primary, ink);
        drawCapsuleLimb(ctx, 14, -84, -20, -86, 5.8, 4.8, "#f0cba6", ink);
        ctx.fillStyle = "#f8fafc";
        ctx.beginPath();
        ctx.arc(-22, -87, 6.4, 0, 6.3);
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        drawMapleBat(ctx, 30, -68, batAng, 1.06, smear);
        drawCapsuleLimb(ctx, -28, -88, 12, -72, 8, 6.5, mine.primary, ink);
        drawCapsuleLimb(ctx, 12, -72, 30, -68, 6.2, 5.2, "#f0cba6", ink);
        drawCapsuleLimb(ctx, 28, -88, 38, -74, 8, 6.5, mine.primary, ink);
        ctx.fillStyle = "#f8fafc";
        ctx.beginPath();
        ctx.arc(30, -68, 6.5, 0, 6.3);
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }
    function drawBall(ctx, x, y, r) {
      ctx.save();
      var grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.75, "#f4f6f9");
      grad.addColorStop(1, "#cfd8e3");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "#141824";
      ctx.lineWidth = Math.max(1, r * 0.08);
      ctx.stroke();
      ctx.strokeStyle = "#d82800";
      ctx.lineWidth = Math.max(1.4, r * 0.13);
      ctx.setLineDash([Math.max(1.5, r * 0.22), Math.max(1, r * 0.14)]);
      ctx.beginPath();
      ctx.arc(x, y, r * 0.62, 0.5, 2.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.62, 3.6, 5.6);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.beginPath();
      ctx.ellipse(x - r * 0.32, y - r * 0.34, r * 0.22, r * 0.13, -0.5, 0, 6.3);
      ctx.fill();
      ctx.restore();
    }
    function drawStadiumBackdrop(ctx, t, hrBounce, opp, mine, topY, wallY) {
      /* Sunlit sky gradient */
      var sky = ctx.createLinearGradient(0, topY, 0, wallY);
      sky.addColorStop(0, "#193a78");
      sky.addColorStop(0.45, "#3b7ec9");
      sky.addColorStop(0.78, "#f0a96b");
      sky.addColorStop(1, "#ffe5b4");
      ctx.fillStyle = sky;
      ctx.fillRect(0, topY, 960, wallY - topY);
      /* Soft cumulus clouds drifting subtly */
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      var drift = (t * 6) % 960;
      [[140, 56, 36], [420, 48, 44], [760, 54, 40]].forEach(function (cl) {
        var cx = (cl[0] + drift * 0.35) % 1060 - 50;
        ctx.beginPath();
        ctx.arc(cx, cl[1], cl[2] * 0.45, 0, 6.3);
        ctx.arc(cx + cl[2] * 0.38, cl[1] - 4, cl[2] * 0.52, 0, 6.3);
        ctx.arc(cx + cl[2] * 0.78, cl[1] + 2, cl[2] * 0.38, 0, 6.3);
        ctx.fill();
      });
      /* Distant stadium light towers with warm halo flares */
      [98, 862].forEach(function (tx) {
        ctx.fillStyle = "#334155";
        ctx.fillRect(tx - 4, topY + 2, 8, wallY - topY - 4);
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(tx - 18, topY + 4, 36, 14);
        var pulse = hrBounce > 0 ? (0.72 + Math.abs(Math.sin(t * 12)) * 0.28) : 0.65;
        var glow = ctx.createRadialGradient(tx, topY + 11, 4, tx, topY + 11, hrBounce > 0 ? 78 : 56);
        glow.addColorStop(0, "rgba(255,248,200," + pulse + ")");
        glow.addColorStop(0.45, "rgba(255,232,160,0.22)");
        glow.addColorStop(1, "rgba(255,232,160,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(tx, topY + 11, hrBounce > 0 ? 78 : 56, 0, 6.3);
        ctx.fill();
        ctx.fillStyle = "#fff9d6";
        for (var li = -12; li <= 12; li += 8) ctx.fillRect(tx + li - 2, topY + 7, 4, 7);
      });
      /* Bleacher backing + dense staggered NES-inspired cheering fan silhouettes */
      ctx.fillStyle = "#101b33";
      ctx.fillRect(0, topY + 18, 960, wallY - topY - 18);
      ctx.save();
      var shirtCols = [opp.primary, "#f8fafc", mine.primary, "#ffd23f", "#38bdf8", "#ef4444", "#a78bfa", "#34d399"];
      var skinCols = ["#f2c9a0", "#d49c6e", "#a66c44", "#fde68a", "#c68642"];
      var rows = Math.max(4, Math.floor((wallY - topY - 20) / 11));
      for (var r = 0; r < rows; r++) {
        var ry = topY + 24 + r * 11;
        ctx.fillStyle = r % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.18)";
        ctx.fillRect(0, ry - 3, 960, 11);
        for (var fx = (r % 2) * 6; fx < 960; fx += 12) {
          var h = ((fx * 37 + r * 91) & 255);
          var hop = hrBounce > 0 ? Math.abs(Math.sin(t * 14 + h * 0.1)) * 5 : (Math.sin(t * 2.2 + h * 0.07) > 0.85 ? 1.5 : 0);
          var by = ry - hop;
          ctx.fillStyle = shirtCols[h % shirtCols.length];
          ctx.fillRect(fx + 1, by + 2, 10, 7);
          ctx.fillStyle = skinCols[(h >> 3) % skinCols.length];
          ctx.beginPath();
          ctx.arc(fx + 6, by + 0.5, 3.2, 0, 6.3);
          ctx.fill();
          if (h % 3 === 0) {
            ctx.fillStyle = (h % 4 === 0) ? opp.primary : mine.primary;
            ctx.fillRect(fx + 3, by - 3.2, 6, 2.5);
          }
        }
      }
      ctx.restore();
      /* Waving team pennants along upper deck rail */
      for (var pi = 0; pi < 9; pi++) {
        var px = 56 + pi * 106;
        var wave = Math.sin(t * 4.5 + pi * 1.1) * 3;
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(px, topY + 4, 2, 16);
        ctx.fillStyle = pi % 3 === 0 ? (opp.secondary || "#ffd23f") : mine.primary;
        ctx.beginPath();
        ctx.moveTo(px + 2, topY + 4);
        ctx.lineTo(px + 22, topY + 8 + wave);
        ctx.lineTo(px + 2, topY + 13);
        ctx.closePath();
        ctx.fill();
      }
    }
    function drawUmpire(ctx, x, y, sc) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sc, sc);
      ctx.fillStyle = "rgba(0,0,0,0.38)";
      ctx.beginPath();
      ctx.ellipse(0, 18, 18, 5.5, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(-10, 4, 8, 14);
      ctx.fillRect(2, 4, 8, 14);
      ctx.fillStyle = "#38bdf8";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(-13, -14, 26, 20);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-10, -10, 20, 12);
      ctx.fillStyle = "#f2c9a0";
      ctx.beginPath(); ctx.arc(0, -20, 7.5, 0, 6.3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-9, -28, 18, 6);
      ctx.fillRect(-7, -23, 14, 3);
      ctx.restore();
    }
    function drawTossedBat(ctx, t) {
      ctx.save();
      var p = Math.min(1, Math.max(0, 1 - t));
      var bx = 420 - p * 26;
      var by = 508 + p * 38 - Math.sin(p * Math.PI) * 28;
      ctx.translate(bx, by);
      ctx.rotate(-0.8 + p * 7.2);
      ctx.fillStyle = "#d4a373";
      ctx.strokeStyle = "#141824";
      ctx.lineWidth = 2;
      ctx.fillRect(-26, -3.5, 52, 7);
      ctx.strokeRect(-26, -3.5, 52, 7);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(-26, -2.5, 14, 5);
      ctx.restore();
    }
    function drawCelebratingTeammates(ctx, mine, animT) {
      [[232, 488], [268, 512]].forEach(function (pos, i) {
        var hop = Math.abs(Math.sin(animT * 10 + i * 1.4)) * 8;
        ctx.save();
        ctx.translate(pos[0], pos[1] - hop);
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.beginPath(); ctx.ellipse(0, 22 + hop, 14, 4.5, 0, 0, 6.3); ctx.fill();
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(-7, 6, 5, 16);
        ctx.fillRect(2, 6, 5, 16);
        ctx.fillStyle = mine.primary;
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2;
        ctx.fillRect(-10, -12, 20, 19);
        ctx.strokeRect(-10, -12, 20, 19);
        ctx.fillRect(-16, -24, 6, 14);
        ctx.fillRect(10, -24, 6, 14);
        ctx.fillStyle = "#f2c9a0";
        ctx.beginPath(); ctx.arc(0, -18, 6.5, 0, 6.3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = mine.primary;
        ctx.fillRect(-7, -25, 14, 5);
        ctx.restore();
      });
    }
    function drawBroadcastCard(ctx, x, y, w, h, title, lines, accent) {
      ctx.save();
      round(ctx, x, y, w, h, 8, "#05070e");
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
      ctx.strokeStyle = accent || "#ffd23f";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
      ctx.fillStyle = accent || "#ffd23f";
      ctx.font = "900 13px Trebuchet MS, monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(title, x + 12, y + 10);
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 14px Trebuchet MS, monospace";
      for (var i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], x + 12, y + 30 + i * 19);
      }
      ctx.restore();
    }
    function drawMiniDiamond(ctx, st, x, y) {
      var w = 112, h = 92;
      ctx.save();
      round(ctx, x, y, w, h, 8, "rgba(8,14,28,0.98)");
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.fillStyle = "#166534";
      ctx.beginPath();
      ctx.moveTo(x + 56, y + 76);
      ctx.lineTo(x + 16, y + 36);
      ctx.quadraticCurveTo(x + 56, y + 8, x + 96, y + 36);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 56, y + 72);
      ctx.lineTo(x + 82, y + 48);
      ctx.lineTo(x + 56, y + 24);
      ctx.lineTo(x + 30, y + 48);
      ctx.closePath();
      ctx.stroke();
      [[56, 72], [82, 48], [56, 24], [30, 48]].forEach(function (b) {
        ctx.fillStyle = (st.view === "outfield" && st.result === "perfect") ? "#ffd23f" : "#f8fafc";
        ctx.fillRect(x + b[0] - 3, y + b[1] - 3, 6, 6);
      });
      for (var oi = 0; oi < 3; oi++) {
        ctx.fillStyle = oi < st.outs ? "#ef4444" : "rgba(255,255,255,0.22)";
        ctx.beginPath(); ctx.arc(x + 40 + oi * 16, y + 84, 3.5, 0, 6.3); ctx.fill();
      }
      ctx.restore();
    }
    function drawJumbotronEnd(st, ctx) {
      var kits = uniforms(st);
      var opp = kits.field, mine = kits.batter;
      ctx.fillStyle = "#081226";
      ctx.fillRect(0, 0, 960, 600);
      [130, 830].forEach(function (tx) {
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(tx - 6, 28, 12, 340);
        ctx.fillStyle = "#334155";
        ctx.fillRect(tx - 38, 22, 76, 36);
        var gl = ctx.createRadialGradient(tx, 40, 8, tx, 40, 120);
        gl.addColorStop(0, "rgba(255,250,210,0.85)");
        gl.addColorStop(1, "rgba(255,250,210,0)");
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.arc(tx, 40, 120, 0, 6.3); ctx.fill();
        ctx.fillStyle = "#fffbeb";
        for (var r = 0; r < 3; r++) for (var c = 0; c < 6; c++) ctx.fillRect(tx - 30 + c * 11, 28 + r * 9, 7, 5);
      });
      var cols = [mine.primary, opp.primary, "#f8fafc", "#ffd23f", "#38bdf8", "#ef4444"];
      for (var y = 390; y < 600; y += 16) {
        ctx.fillStyle = y % 32 === 0 ? "#0f172a" : "#1e293b";
        ctx.fillRect(0, y, 960, 16);
        for (var x = 8; x < 960; x += 14) {
          var h = (x * 19 + y * 31) & 255;
          ctx.fillStyle = cols[h % cols.length];
          ctx.fillRect(x, y + 5, 10, 9);
          ctx.fillStyle = "#f2c9a0";
          ctx.beginPath(); ctx.arc(x + 5, y + 3, 3.2, 0, 6.3); ctx.fill();
        }
      }
      [[210, mine.primary], [750, opp.primary]].forEach(function (fl) {
        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(fl[0], 54, 4, 62);
        ctx.fillStyle = fl[1];
        ctx.beginPath(); ctx.moveTo(fl[0] + 4, 58); ctx.lineTo(fl[0] + 58, 72); ctx.lineTo(fl[0] + 4, 88); ctx.closePath(); ctx.fill();
      });
      var pkJ = parkOf(st);
      /* Top stadium name marquee plaque themed to home club */
      round(ctx, 290, 56, 380, 44, 10, pkJ.bezel);
      round(ctx, 297, 62, 366, 32, 7, "#070d18");
      ctx.fillStyle = "#f8fafc";
      ctx.font = "900 18px Trebuchet MS, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pkJ.stadium, 480, 78);
      /* Outer team-themed bezel + dot-bulb marquee border */
      round(ctx, 130, 96, 700, 260, 18, pkJ.bezel);
      round(ctx, 142, 108, 676, 236, 12, "#070d18");
      for (var bx = 152; bx <= 808; bx += 22) {
        var lit = ((bx / 22) + Math.floor((st.animT || 0) * 4)) % 2 === 0;
        ctx.fillStyle = lit ? pkJ.bulbA : pkJ.bulbB;
        ctx.fillRect(bx - 2, 100, 4, 4);
        ctx.fillRect(bx - 2, 348, 4, 4);
      }
      ctx.fillStyle = "#ffd23f";
      ctx.font = "900 44px Trebuchet MS, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(st.hr >= 5 ? "★ HOME RUN KING! ★" : "★ FINAL DERBY ★", 480, 152);
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(180, 190, 600, 2);
      var jCols = [
        { label: "CLUB", val: mine.short, x: 222 },
        { label: "HR", val: String(st.hr), x: 344 },
        { label: "HITS", val: String(st.hits || st.hr), x: 428 },
        { label: "OUTS", val: String(st.outs), x: 516 },
        { label: "BEST FT", val: String(st.bestFeet || st.feet || 0), x: 618 },
        { label: "AVG MPH", val: String(st.hr > 0 ? Math.round((st.mphSum || 0) / st.hr) : (st.exitMph || 0)), x: 734 }
      ];
      ctx.font = "900 18px Trebuchet MS, monospace";
      ctx.fillStyle = "#7dd3fc";
      jCols.forEach(function (c) { ctx.fillText(c.label, c.x, 218); });
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 28px Trebuchet MS, monospace";
      jCols.forEach(function (c, i) {
        if (i === 0 && S.fitText) S.fitText(ctx, c.val, 128, 26, 14, "900");
        else ctx.font = "900 28px Trebuchet MS, monospace";
        ctx.fillText(c.val, c.x, 262);
      });
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 20px Trebuchet MS, monospace";
      ctx.fillText("SCORE " + st.score + "   ·   " + st.diffName.toUpperCase() + " MODE", 480, 314);
      if (st.hr >= 5) {
        ctx.save();
        [[240, 140, "#ffd23f"], [720, 150, "#38bdf8"], [480, 68, "#ff6b6b"]].forEach(function (fw, fi) {
          for (var sp = 0; sp < 10; sp++) {
            var ang = (sp / 10) * Math.PI * 2 + (st.animT || 0) * 0.8;
            var rad = 22 + ((Math.floor((st.animT || 0) * 20) + fi * 9) % 24);
            ctx.fillStyle = fw[2];
            ctx.fillRect(fw[0] + Math.cos(ang) * rad, fw[1] + Math.sin(ang) * rad, 4, 4);
          }
        });
        ctx.restore();
      }
    }
    function drawPlateView(st, ctx) {
      var kits = uniforms(st);
      var opp = kits.field;
      var mine = kits.batter;
      drawStadiumBackdrop(ctx, st.animT || 0, st.hrBounce || 0, opp, mine, 36, 114);
      var pk = parkOf(st);
      /* Padded outfield wall themed to home club (contrast-safe dark fill) */
      ctx.fillStyle = pk.wall;
      ctx.fillRect(0, 114, 960, 26);
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 1.5;
      for (var wp = 0; wp < 960; wp += 48) {
        ctx.beginPath();
        ctx.moveTo(wp, 118);
        ctx.lineTo(wp, 140);
        ctx.stroke();
      }
      ctx.fillStyle = pk.wallCap;
      ctx.fillRect(0, 114, 960, 4);
      /* Dynamic retro ballpark signage plaques along outfield wall */
      [[175, 119, 150, 18, pk.plaqueBg, pk.wallCap, pk.park],
       [635, 119, 150, 18, pk.plaqueBg, pk.plaqueBorder, pk.est]].forEach(function (sg) {
        ctx.fillStyle = sg[4];
        ctx.fillRect(sg[0], sg[1], sg[2], sg[3]);
        ctx.strokeStyle = sg[5];
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sg[0], sg[1], sg[2], sg[3]);
        ctx.fillStyle = "#f8fafc";
        ctx.font = "900 10px Trebuchet MS, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(sg[6], sg[0] + sg[2] / 2, sg[1] + sg[3] / 2 + 0.5);
      });
      /* Classic warm clay warning track strip along outfield wall base */
      ctx.fillStyle = "#a67647";
      ctx.fillRect(0, 140, 960, 11);
      ctx.fillStyle = "rgba(65,38,18,0.28)";
      for (var wt = 8; wt < 960; wt += 22) ctx.fillRect(wt, 143 + (wt % 3) * 2, 6, 2);
      ctx.fillStyle = "rgba(0,0,0,0.26)";
      ctx.fillRect(0, 140, 960, 4);
      ctx.fillStyle = "#fff";
      ctx.font = "800 14px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("330", 90, 129);
      ctx.fillText("380 FT", 480, 129);
      ctx.fillText("330", 870, 129);
      /* Cross-cut mowing stripes + sunlit radial warmth */
      ctx.fillStyle = "#1a8a40";
      ctx.fillRect(0, 140, 960, 460);
      for (var stripe = 0; stripe < 14; stripe++) {
        ctx.fillStyle = stripe % 2 ? "rgba(255,255,255,.065)" : "rgba(0,0,0,.065)";
        ctx.fillRect(stripe * 70, 140, 35, 460);
      }
      var turfSun = ctx.createRadialGradient(480, 340, 50, 480, 340, 520);
      turfSun.addColorStop(0, "rgba(255,250,205,0.12)");
      turfSun.addColorStop(1, "rgba(6,24,12,0.18)");
      ctx.fillStyle = turfSun;
      ctx.fillRect(0, 140, 960, 460);
      /* Perspective infield clay diamond & sweeping outer arc with raked bevel lip */
      ctx.fillStyle = "rgba(70,44,22,0.42)";
      ctx.beginPath();
      ctx.moveTo(480, 594);
      ctx.lineTo(154, 326);
      ctx.quadraticCurveTo(480, 148, 806, 326);
      ctx.closePath();
      ctx.fill();
      var clayGrad = ctx.createRadialGradient(480, 320, 40, 480, 360, 340);
      clayGrad.addColorStop(0, "#d8b482");
      clayGrad.addColorStop(0.55, "#c59660");
      clayGrad.addColorStop(1, "#a67543");
      ctx.fillStyle = clayGrad;
      ctx.beginPath();
      ctx.moveTo(480, 588);
      ctx.lineTo(166, 326);
      ctx.quadraticCurveTo(480, 156, 794, 326);
      ctx.closePath();
      ctx.fill();
      /* Subtle concentric raked clay lines along the outfield lip */
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(480, 588);
      ctx.lineTo(166, 326);
      ctx.quadraticCurveTo(480, 156, 794, 326);
      ctx.closePath();
      ctx.clip();
      ctx.strokeStyle = "rgba(255,235,200,0.22)";
      ctx.lineWidth = 2;
      for (var rk = 0; rk < 4; rk++) {
        ctx.beginPath();
        ctx.moveTo(166 + rk * 12, 326 + rk * 6);
        ctx.quadraticCurveTo(480, 166 + rk * 14, 794 - rk * 12, 326 + rk * 6);
        ctx.stroke();
      }
      /* Clay texture speckles & basepath wear */
      ctx.fillStyle = "rgba(96,58,28,0.20)";
      for (var isp = 0; isp < 64; isp++) {
        ctx.fillRect(210 + ((isp * 67) % 540), 205 + ((isp * 41) % 355), (isp % 3 === 0 ? 7 : 4), 2.5);
      }
      ctx.restore();
      /* Inner infield grass diamond with crisp diagonal mowing stripes & turf cut bevel */
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(480, 490);
      ctx.lineTo(252, 326);
      ctx.lineTo(480, 208);
      ctx.lineTo(708, 326);
      ctx.closePath();
      ctx.fillStyle = "#1c8f41";
      ctx.fill();
      ctx.save();
      ctx.clip();
      for (var dm = -360; dm < 460; dm += 32) {
        ctx.fillStyle = ((dm / 32) & 1) ? "rgba(255,255,210,0.095)" : "rgba(4,28,12,0.095)";
        ctx.beginPath();
        ctx.moveTo(480 + dm, 190);
        ctx.lineTo(480 + dm + 16, 190);
        ctx.lineTo(480 + dm + 146, 510);
        ctx.lineTo(480 + dm + 130, 510);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      /* Turf-to-clay beveled edge highlight (re-trace diamond path after mowing stripe clip) */
      ctx.beginPath();
      ctx.moveTo(480, 490);
      ctx.lineTo(252, 326);
      ctx.lineTo(480, 208);
      ctx.lineTo(708, 326);
      ctx.closePath();
      ctx.strokeStyle = "rgba(62,38,18,0.48)";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = "rgba(180,235,165,0.28)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
      /* Home-plate clay apron with warm radial shading & worn batter scuffs */
      var plateClay = ctx.createRadialGradient(480, 532, 24, 480, 536, 232);
      plateClay.addColorStop(0, "#d4ae79");
      plateClay.addColorStop(0.7, "#bd915a");
      plateClay.addColorStop(1, "#9f723e");
      ctx.fillStyle = plateClay;
      ctx.beginPath();
      ctx.ellipse(480, 536, 234, 64, 0, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "rgba(70,44,22,0.34)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = "rgba(86,52,24,0.26)";
      for (var sp = 0; sp < 42; sp++) {
        ctx.fillRect(298 + ((sp * 53) % 364), 494 + ((sp * 29) % 72), (sp % 2 ? 6 : 4), 2.8);
      }
      /* Pitcher's raised dirt apron ring */
      ctx.fillStyle = "rgba(68,42,20,0.42)";
      ctx.beginPath();
      ctx.ellipse(480, 270, 74, 23, 0, 0, 6.3);
      ctx.fill();
      var mRing = ctx.createRadialGradient(480, 266, 8, 480, 268, 68);
      mRing.addColorStop(0, "#dfb985");
      mRing.addColorStop(1, "#a87643");
      ctx.fillStyle = mRing;
      ctx.beginPath();
      ctx.ellipse(480, 268, 68, 20, 0, 0, 6.3);
      ctx.fill();
      /* Tall golden foul poles with subtle netting */
      [[26, 114], [934, 114]].forEach(function (fp) {
        ctx.save();
        ctx.fillStyle = "#facc15";
        ctx.fillRect(fp[0] - 2.5, fp[1] - 66, 5, 72);
        ctx.fillStyle = "rgba(254,240,138,0.28)";
        ctx.fillRect(fp[0] + (fp[0] < 480 ? 2.5 : -10.5), fp[1] - 62, 8, 60);
        ctx.restore();
      });
      /* Foul lines anchored to back tip of home plate (480, 536) through 3B & 1B */
      ctx.strokeStyle = "rgba(255,255,255,.92)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(480, 536);
      ctx.lineTo(28, 156);
      ctx.moveTo(480, 536);
      ctx.lineTo(932, 156);
      ctx.stroke();
      /* Crisp perspective white bases (1B, 2B, 3B) with thickness & sun-cast shadow */
      function drawBag(bx, by, bw, bh) {
        ctx.fillStyle = "rgba(20,16,10,0.28)";
        ctx.beginPath();
        ctx.moveTo(bx + 3, by - bh + 2);
        ctx.lineTo(bx + bw + 4, by + 2);
        ctx.lineTo(bx + 3, by + bh + 3);
        ctx.lineTo(bx - bw + 2, by + 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.moveTo(bx - bw, by);
        ctx.lineTo(bx, by + bh);
        ctx.lineTo(bx + bw, by);
        ctx.lineTo(bx + bw, by + 3.5);
        ctx.lineTo(bx, by + bh + 3.5);
        ctx.lineTo(bx - bw, by + 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#f8fafc";
        ctx.beginPath();
        ctx.moveTo(bx, by - bh);
        ctx.lineTo(bx + bw, by);
        ctx.lineTo(bx, by + bh);
        ctx.lineTo(bx - bw, by);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#141824";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      drawBag(228, 326, 17, 8.5);
      drawBag(480, 202, 14, 7);
      drawBag(732, 326, 17, 8.5);
      /* fielders, small in the distance, facing home — #8 separated from pitcher #1 */
      drawFielder(ctx, 565, 164, 0.72, opp, 8);
      drawFielder(ctx, 270, 188, 0.74, opp, 9);
      drawFielder(ctx, 690, 188, 0.74, opp, 6);
      drawFielder(ctx, 376, 232, 0.84, opp, 4);
      drawFielder(ctx, 584, 232, 0.84, opp, 5);
      drawFielder(ctx, 214, 308, 0.94, opp, 3);
      drawFielder(ctx, 746, 308, 0.94, opp, 2);
      /* shaded raised mound slope with crisp white pitching rubber & cleat marks */
      ctx.fillStyle = "rgba(42,24,10,0.36)";
      ctx.beginPath();
      ctx.ellipse(480, 271, 46, 15.5, 0, 0, 6.3);
      ctx.fill();
      var mSlope = ctx.createRadialGradient(476, 264, 4, 480, 268, 44);
      mSlope.addColorStop(0, "#dfbc8a");
      mSlope.addColorStop(0.65, "#b37c47");
      mSlope.addColorStop(1, "#855228");
      ctx.fillStyle = mSlope;
      ctx.beginPath();
      ctx.ellipse(480, 268, 44, 14.5, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.beginPath();
      ctx.ellipse(480, 265, 26, 7, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(465, 264, 30, 5.5);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(466, 263, 28, 4.2);
      ctx.fillStyle = "rgba(60,34,14,0.34)";
      ctx.fillRect(471, 273, 7, 3.2);
      ctx.fillRect(485, 275, 7, 3.2);
      drawPitcher(ctx, st, opp);
      /* home plate and the two batter boxes (catcher #2 squats behind plate at y=586) */
      ctx.strokeStyle = "rgba(255,255,255,.85)";
      ctx.lineWidth = 3;
      ctx.strokeRect(300, 462, 148, 84);
      ctx.strokeRect(512, 462, 148, 84);
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.moveTo(458, 508);
      ctx.lineTo(502, 508);
      ctx.lineTo(502, 524);
      ctx.lineTo(480, 540);
      ctx.lineTo(458, 524);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.moveTo(458, 504);
      ctx.lineTo(502, 504);
      ctx.lineTo(502, 520);
      ctx.lineTo(480, 536);
      ctx.lineTo(458, 520);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#141824";
      ctx.lineWidth = 2;
      ctx.stroke();
      if (st.boxInset) {
        ctx.save();
        ctx.strokeStyle = "#f8fafc";
        ctx.lineWidth = 4;
        ctx.strokeRect(272, 412, 416, 176);
        ctx.restore();
      }
      drawUmpire(ctx, 518, 578, 0.92);
      drawCatcher(ctx, opp);
      drawHeroBatter(ctx, st, mine);
      if (st.batToss && st.batToss > 0 && st.phase === "result") {
        ctx.save();
        var dustA = Math.min(0.45, st.batToss * 0.45);
        ctx.fillStyle = "rgba(248,250,252," + dustA.toFixed(2) + ")";
        for (var di = 0; di < 6; di++) {
          ctx.beginPath();
          ctx.arc(388 + di * 14 - st.batToss * 18, 526 - (di % 2) * 8 - (1 - st.batToss) * 14, 9 + (1 - st.batToss) * 10, 0, 6.3);
          ctx.fill();
        }
        ctx.restore();
        drawTossedBat(ctx, st.batToss);
      }
      if (st.celebT && st.celebT > 0 && st.phase === "result" && st.result === "perfect") drawCelebratingTeammates(ctx, mine, st.animT || 0);
      /* subtle strike-zone frame clearly above catcher #2 */
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,.42)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.strokeRect(430, 424, 100, 62);
      ctx.restore();
      if (st.phase === "pitch" || (st.phase === "result" && st.view !== "outfield" && st.result !== "take")) {
        if (st.ballTrail && st.ballTrail.length > 1) {
          ctx.save();
          for (var ti = 0; ti < st.ballTrail.length; ti++) {
            var bt = st.ballTrail[ti];
            ctx.globalAlpha = (ti + 1) / st.ballTrail.length * 0.25;
            ctx.fillStyle = "#fff8dc";
            ctx.beginPath();
            ctx.arc(bt.x, bt.y, bt.r * 0.72, 0, 6.3);
            ctx.fill();
          }
          ctx.restore();
        }
        var depth = Math.min(1, Math.max(0, st.u));
        var ballX = 480 + st.bx * (30 + depth * 90);
        var ballY = 210 + depth * 246;
        var rad = 4 + depth * 18;
        if (st.phase === "result" && st.result === "perfect") {
          ctx.save();
          ctx.strokeStyle = "rgba(255,244,170,0.85)";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(ballX, ballY, 26 + Math.abs(Math.sin((st.animT || 0) * 14)) * 14, 0, 6.3);
          ctx.stroke();
          ctx.strokeStyle = "#ffd23f";
          ctx.lineWidth = 3;
          for (var sk = 0; sk < 8; sk++) {
            var sa = sk * Math.PI / 4 + 0.25;
            ctx.beginPath();
            ctx.moveTo(ballX + Math.cos(sa) * 16, ballY + Math.sin(sa) * 16);
            ctx.lineTo(ballX + Math.cos(sa) * 34, ballY + Math.sin(sa) * 34);
            ctx.stroke();
          }
          ctx.restore();
        }
        drawBall(ctx, ballX, ballY, rad);
        if (st.phase === "pitch") {
          var ring = 10 + (1 - depth) * 54;
          ctx.strokeStyle = Math.abs(1 - depth) < 0.08 ? "#7dff9b" : "#fff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(480 + st.aimX * 80, 456 + st.aimY * 24, ring, 0, 6.3);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = "#ffd23f";
      ctx.lineWidth = 3;
      var mx = 480 + st.aimX * 80, my = 456 + st.aimY * 24;
      ctx.beginPath();
      ctx.moveTo(mx - 14, my); ctx.lineTo(mx + 14, my);
      ctx.moveTo(mx, my - 14); ctx.lineTo(mx, my + 14);
      ctx.stroke();
      if (st.showTell && st.phase === "wind") {
        round(ctx, 104, 148, 196, 36, 10, "#ffd23f");
        ctx.fillStyle = "#0d2748";
        ctx.font = "800 18px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(st.tellV.toUpperCase() + "   " + st.tellH.toUpperCase(), 202, 166);
      }
    }
    function drawOutfield(st, ctx) {
      var opp = uniforms(st).field;
      drawStadiumBackdrop(ctx, st.animT || 0, st.hrBounce || 0, opp, uniforms(st).batter, 36, 136);
      ctx.fillStyle = "#1a7a3a";
      ctx.fillRect(0, 132, 960, 468);
      for (var y = 176; y < 600; y += 26) {
        ctx.fillStyle = ((y / 26) | 0) % 2 ? "rgba(255,255,255,.065)" : "rgba(0,0,0,.065)";
        ctx.fillRect(0, y, 960, 13);
      }
      var pkOf = parkOf(st);
      ctx.strokeStyle = pkOf.wall;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(0, 196);
      ctx.quadraticCurveTo(480, 148, 960, 196);
      ctx.stroke();
      ctx.strokeStyle = pkOf.wallCap;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 187);
      ctx.quadraticCurveTo(480, 139, 960, 187);
      ctx.stroke();
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 15px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("330", 88, 186);
      ctx.fillText("380", 480, 162);
      ctx.fillText("330", 872, 186);
      var t = Math.max(0, Math.min(1, st.fly));
      var bx = 200 + t * 520;
      var by = 500 - Math.sin(t * Math.PI) * 390;
      ctx.fillStyle = "rgba(0,0,0,.25)";
      ctx.beginPath();
      ctx.ellipse(bx, 500, 16, 5, 0, 0, 6.3);
      ctx.fill();
      drawFielder(ctx, 240, 400, 1.4, opp, 7);
      drawFielder(ctx, 470, 370, 1.45, opp, 8);
      drawFielder(ctx, 720, 400, 1.4, opp, 9);
      ctx.save();
      for (var ot = 1; ot <= 5; ot++) {
        var tt = Math.max(0, t - ot * 0.045);
        ctx.globalAlpha = 0.35 - ot * 0.06;
        ctx.fillStyle = "#fff8dc";
        ctx.beginPath();
        ctx.arc(200 + tt * 520, 500 - Math.sin(tt * Math.PI) * 390, Math.max(4, 18 - ot * 2.5), 0, 6.3);
        ctx.fill();
      }
      ctx.restore();
      drawBall(ctx, bx, by, 22);
      round(ctx, 620, 146, 300, 42, 10, "#ffd23f");
      ctx.fillStyle = "#0d2748";
      ctx.font = "800 20px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(st.hitPopup || (st.feet + " FT"), 770, 167);
      if (st.result === "perfect" && st.feet >= 400) {
        ctx.save();
        var cCols2 = ["#ffd23f", "#ffffff", "#ff6b6b", "#38bdf8", "#7dff9b"];
        for (var ci2 = 0; ci2 < 34; ci2++) {
          var cx2 = 80 + ((ci2 * 73 + Math.floor((st.animT || 0) * 55)) % 800);
          var cy2 = 72 + ((ci2 * 49 + Math.floor((st.animT || 0) * 80)) % 210);
          ctx.fillStyle = cCols2[ci2 % cCols2.length];
          ctx.fillRect(cx2, cy2, ci2 % 3 === 0 ? 8 : 5, 4);
        }
        ctx.restore();
      }
    }
    function drawMode(st, ctx) {
      ctx.fillStyle = "#0d2748";
      ctx.fillRect(0, 0, 960, 600);
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 36px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("PICK A GAME", 480, 80);
      [["DERBY", "Home runs only"], ["GAME", "3 innings"]].forEach(function (card, i) {
        var x = 80 + i * 420;
        var on = (st.cursor || 0) === i;
        ctx.fillStyle = on ? "#ffd23f" : "#16324f";
        ctx.fillRect(x, 160, 380, 280);
        ctx.fillStyle = on ? "#0d2748" : "#ffd23f";
        ctx.font = "800 40px Trebuchet MS, sans-serif";
        ctx.fillText(card[0], x + 190, 280);
        ctx.font = "700 22px Trebuchet MS, sans-serif";
        ctx.fillText(card[1], x + 190, 340);
      });
    }
    function draw(st, ctx) {
      if (st.phase === "mode") { drawMode(st, ctx); return; }
      if ((st.phase === "teams" || st.phase === "opp") && S.drawBallTeamSelect) {
        S.drawBallTeamSelect(ctx, {
          step: st.phase,
          cursor: st.cursor || 0,
          homeId: st.team || "gulls",
          autoId: st.autoOppId || "",
          modeLabel: "HOME RUN DERBY"
        });
        return;
      }
      if (st.over) { drawJumbotronEnd(st, ctx); return; }
      ctx.fillStyle = "#20205c";
      ctx.fillRect(0, 0, 960, 600);
      if (st.view === "outfield") drawOutfield(st, ctx);
      else if (!(root.CASportsStadium && root.CASportsStadium.enabled && root.CASportsStadium.enabled() && root.CASportsStadium.render({ phase: st.swung ? "bat" : "wind", clubId: st.team || "gulls", oppId: st.oppId || "gladiators", home: st.score || 0, away: 0, inning: 1, swung: !!st.swung, windT: st.windT || 0, pitchT: st.pitchT || 0, u: st.u || 0, locX: st.locX || 0, playKind: st.result === "hr" ? "hr" : "" }, ctx))) drawPlateView(st, ctx);
      var kitsNow = uniforms(st);
      var mineName = kitsNow.batter.short;
      var oppName = kitsNow.field.short;
      ctx.fillStyle = "#0d2748";
      ctx.fillRect(0, 0, 960, 36);
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 18px Trebuchet MS, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("DERBY", 12, 18);
      ctx.font = "800 13px Trebuchet MS, sans-serif";
      var mineTag = mineName;
      var oppTag = oppName;
      var mineW = Math.min(160, ctx.measureText(mineTag).width + 16);
      var oppW = Math.min(180, ctx.measureText(oppTag).width + 16);
      var tagX = 480 - (mineW + oppW + 28) / 2;
      round(ctx, tagX, 6, mineW, 24, 8, kitsNow.batter.primary);
      ctx.fillStyle = kitsNow.batter.number;
      ctx.textAlign = "center";
      ctx.fillText(mineTag, tagX + mineW / 2, 18);
      ctx.fillStyle = "#ffd23f";
      ctx.fillText("VS", tagX + mineW + 14, 18);
      round(ctx, tagX + mineW + 28, 6, oppW, 24, 8, kitsNow.field.primary);
      ctx.fillStyle = kitsNow.field.number;
      ctx.fillText(oppTag, tagX + mineW + 28 + oppW / 2, 18);
      ctx.textAlign = "right";
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 14px Trebuchet MS, sans-serif";
      ctx.fillText(st.diffName.toUpperCase() + "  OUTS " + st.outs + "  HR " + st.hr, 948, 18);
      drawMiniDiamond(ctx, st, 836, 44);
      if (st.view !== "outfield") {
        var brBat = batStats(st);
        var brPit = pitStats(st);
        var pkHud = parkOf(st);
        drawBroadcastCard(ctx, 14, 482, 186, 96, "#7 " + mineName, [
          "POW " + brBat.power + "  CON " + brBat.contact + "  SPD " + brBat.speed,
          "HR: " + st.hr + "   OUT: " + st.outs,
          "BEST: " + (st.bestFeet || 0) + " FT"
        ], pkHud.wallCap);
        drawBroadcastCard(ctx, 760, 482, 186, 96, "#1 " + oppName, [
          "PIT " + brPit.pitch + " · DEF " + brPit.def,
          "PITCH: " + (st.tellV || "FAST").toUpperCase() + " " + (st.pitchMph || 84),
          "BOX: " + (st.boxInset ? "ON" : "OFF") + " (B)"
        ], pkHud.plaqueBorder);
      }
      if (st.msg && st.msgT > 0) {
        if (st.result === "perfect" && st.feet >= 400) {
          ctx.save();
          var cCols = ["#ffd23f", "#ffffff", "#ff6b6b", "#38bdf8", "#7dff9b"];
          for (var ci = 0; ci < 30; ci++) {
            var cx = 90 + ((ci * 83 + Math.floor((st.animT || 0) * 65)) % 780);
            var cy = 58 + ((ci * 53 + Math.floor((st.animT || 0) * 90)) % 220);
            ctx.fillStyle = cCols[ci % cCols.length];
            ctx.fillRect(cx, cy, ci % 3 === 0 ? 7 : 5, 4);
          }
          ctx.restore();
        }
        var isHr = st.msg === "HOME RUN";
        ctx.save();
        round(ctx, 300, 44, 360, 50, 12, "rgba(8,14,28,0.92)");
        ctx.strokeStyle = isHr ? "#ffd23f" : "#38bdf8";
        ctx.lineWidth = 3;
        ctx.strokeRect(303, 47, 354, 44);
        ctx.font = "900 32px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = isHr ? "#ffd23f" : "#ffffff";
        ctx.fillText(st.msg, 480, 69);
        ctx.restore();
      }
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

    function pose(g, kind) {
      var st = g.sim;
      if (kind === "teams") { st.phase = "teams"; st.over = false; st.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(st.team || "gulls")); return; }
      if (kind === "opp") { st.phase = "opp"; st.over = false; st.autoOppId = S.nearestClub(st.team || "gulls").id; st.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(st.visitor || st.autoOppId)); return; }
      if (kind === "end") { st.phase = "result"; st.over = true; st.hr = Math.max(5, st.hr || 0); st.outs = 3; st.hits = Math.max(7, st.hits || 0); st.bestFeet = Math.max(442, st.bestFeet || 0); st.mphSum = st.hr * 109; st.score = st.hr * 4 + 2; return; }
      if (kind === "tell") {
        beginWind(st);
        st.windT = 0.62;
        st.showTell = true;
        st.phase = "wind";
        return;
      }
      if (kind === "contact" || kind === "hr") {
        beginWind(st);
        st.kind = "fastball";
        st.dur = DURS.fastball;
        st.phase = "pitch";
        st.pitchT = st.dur;
        st.u = 1;
        st.aimed = false;
        st.power = false;
        st.locX = 0; st.locY = 0; st.bx = 0; st.by = 0;
        st.win = kind === "hr" ? WINDOWS.easy : st.win;
        if (kind === "hr") st.diffName = "easy";
        st.phase = "result";
        st.view = "outfield";
        st.swung = true;
        st.resultT = 4;
        st.msgT = 4;
        if (kind === "hr") {
          st.result = "perfect";
          st.fly = 0.55;
          st.feet = 428;
          st.hr = Math.max(1, st.hr);
          st.msg = "HOME RUN";
        } else {
          st.result = "good";
          st.fly = 0.42;
          st.feet = 402;
          st.msg = "CONTACT";
        }
      }
    }

    var idleT = 0;
    var game = {
      id: "baseball",
      title: "Home Run Derby",
      emoji: "\u26BE",
      blurb: "Time the swing. Four pitches.",
      time: 75,
      great: 10,
      outs: 3,
      bonus: function (n) { return n / 2.5; },
      how: "Swing as the ball reaches the plate. The ring shows when. W/Z and A/S aim. A quick swing makes contact. Hold Power for a harder, tighter swing. A take is not an out. In the derby, anything short of a home run is an out.",
      keys: "<kbd>Space</kbd> swing \u00b7 <kbd>6</kbd> power \u00b7 <kbd>W</kbd>/<kbd>Z</kbd> high/low \u00b7 <kbd>A</kbd>/<kbd>S</kbd> in/out \u00b7 <kbd>5</kbd> level",
      pad: [["up", "High"], ["down", "Low"], ["left", "In"], ["right", "Out"], ["n6", "Power"], ["n5", "Level"], ["action", "Swing", 1]],
      customEnd: true,
      endTitle: function (n) { return n >= 10 ? "Home Run King!" : "Great swings, Captain!"; },
      init: function (n) {
        installBallparkDispose();
        if (n) {
          n._hrDisposed = false;
          n._bgDisposed = false;
          n._hrLifecycle = createLifecycle(n, {
            tag: "homerun-core",
            onDispose: function (host) {
              if (host && typeof host._hrKeyCleanup === "function") {
                host._hrKeyCleanup();
                host._hrKeyCleanup = null;
              }
              if (host) host._hrDisposed = true;
              if (root.CABallgame && typeof root.CABallgame.dispose === "function") root.CABallgame.dispose(host);
              if (root.CABallpark3D && typeof root.CABallpark3D.dispose === "function") root.CABallpark3D.dispose();
              var cur = host && host.sim ? host.sim : null;
              if (cur) {
                cur.ballTrail = [];
                cur.wantShake = false;
              }
            }
          });
        }
        if (S && S.installPhoneHud) S.installPhoneHud();
        var save = null;
        try { save = root.CaptainAdventure && root.CaptainAdventure.state(); } catch (e) { warn("homerun:init-state", e); }
        var arc = save ? S.ensureArcade(save) : { diff: {}, open: {}, opp: {} };
        var diff = (arc.diff && arc.diff.baseball) || "easy";
        var open = (arc.open && arc.open.baseball) || {};
        if (diff === "hard" && !open.hard) diff = open.normal ? "normal" : "easy";
        if (diff === "normal" && !open.normal) diff = "easy";
        n.sim = create({
          diff: diff,
          seed: (Math.random() * 1e9) | 0,
          opp: (arc.opp && arc.opp.baseball) || 6,
          team: arc.ballclub || "gulls",
          visitor: arc.ballopp || ""
        });
        n.sim.openNormal = !!open.normal;
        n.sim.openHard = !!open.hard;
        n.sim.phase = "mode";
        n.holdCount = true;
        n.sim.cursor = 0;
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
        if (st.kind === "ballgame" && root.CABallgame) { root.CABallgame.update(n, dt, input); return; }
        if (st.phase === "mode") {
          var hit = (input && input.hit) || {};
          if (hit.n1 || hit.left) st.cursor = 0;
          if (hit.n2 || hit.right) st.cursor = 1;
          if (hit.action) {
            if (st.cursor === 1 && root.CABallgame) {
              if (n) n._bgDisposed = false;
              var arc = S.ensureArcade(root.CaptainAdventure.state());
              n.sim = root.CABallgame.create({
                seed: (Math.random() * 1e9) | 0,
                team: arc.ballclub || "gulls",
                visitor: arc.ballopp || "gladiators",
                diff: (arc.diff && arc.diff.ballgame) || "easy"
              });
              n.holdCount = true;
              n.sim.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(arc.ballclub || "gulls"));
              return;
            }
            st.phase = "teams";
            st.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(st.team || "gulls"));
            n.holdCount = true;
          }
          return;
        }
        if (st.phase === "teams" || st.phase === "opp") {
          var thit = (input && input.hit) || {};
          if (thit.n1 || thit.left) st.cursor = ((st.cursor || 0) + 7) % 8;
          if (thit.n2 || thit.right) st.cursor = ((st.cursor || 0) + 1) % 8;
          if (thit.up || thit.down) st.cursor = ((st.cursor || 0) + 4) % 8;
          for (var ci = 1; ci <= 8; ci++) if (thit["c" + ci]) st.cursor = ci - 1;
          if (input && input.tap) {
            var tcol = Math.max(0, Math.min(3, Math.floor((input.tap.x - 24) / 234)));
            var trow = input.tap.y > 340 ? 1 : 0;
            st.cursor = trow * 4 + tcol;
          }
          if (thit.action) {
            if (st.phase === "teams") {
              st.team = S.CLUBS[st.cursor % 8].id;
              var auto = S.nearestClub(st.team).id;
              st.autoOppId = auto;
              st.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(auto));
              st.phase = "opp";
            } else {
              st.visitor = S.CLUBS[st.cursor % 8].id;
              try {
                var arcSave = S.ensureArcade(root.CaptainAdventure.state());
                arcSave.ballclub = st.team;
                arcSave.ballopp = st.visitor;
              } catch (e) {
                warn("homerun:save-clubs", e);
              }
              n.holdCount = false;
              n.count = 3;
              beginWind(st);
              var derbyTitle = root.document && root.document.querySelector("#mg .mg-title");
              if (derbyTitle) derbyTitle.textContent = "\u26BE " + S.club(st.team).short + " Derby (" + parkOf(st).park + ")";
            }
          }
          return;
        }
        var before = st.score;
        var hr = st.hr;
        var prev = st.diffName;
        step(st, dt, input);
        if (st.score !== before) n.add(st.score - before, 480, 150, st.msg, "#ffd23f");
        if (st.wantShake) {
          st.wantShake = false;
          if (!motionPaused()) {
            n.shake = Math.max(n.shake || 0, 0.11);
            if (n.burst) n.burst(480, 220, ["#ffd23f", "#fff", "#ff6b6b"], 28);
          }
        }
        if (st.hr > hr && n.sfx) n.sfx.good();
        if (st.over) {
          n.over = true;
          if (!st._noted) { st._noted = true; S.noteFinish("baseball", st.hr >= 3, st.score >= 10); }
        }
        if (prev !== st.diffName) {
          try { S.ensureArcade(root.CaptainAdventure.state()).diff.baseball = st.diffName; } catch (e) { warn("homerun:save-diff", e); }
        }
      },
      draw: function (n, ctx) {
        if (n.sim && n.sim.kind === "ballgame" && root.CABallgame) { root.CABallgame.draw(n.sim, ctx); return; }
        if (n.sim) draw(n.sim, ctx);
      },
      drawIdle: function (ctx) { draw(create({ seed: 1 }), ctx); },
      attract: function (ctx, dt) {
        idleT += dt || 0;
        var st = create({ seed: 3 });
        if (idleT > 25) {
          var t = (idleT - 25) % 3;
          if (t < 0.9) { st.phase = "wind"; st.windT = t; st.showTell = t > 0.5; }
          else { st.phase = "pitch"; st.pitchT = Math.min(st.dur, (t - 0.9) * st.dur); st.u = st.pitchT / st.dur; var p = spot(st); st.bx = p.x; st.by = p.y; }
        }
        draw(st, ctx);
      },
      dispose: function (n) { return dispose(n); },
      debugPose: function (n, kind) {
        if (!n || !n.sim) return;
        var gameKinds = { teams: 1, pitch: 1, bat: 1, fly: 1, run: 1, final: 1, replay: 1, game: 1, crowd: 1, park: 1 };
        if (gameKinds[kind] && root.CABallgame) { n.sim = root.CABallgame.pose(n, kind === "game" ? "teams" : kind); return; }
        pose(n, kind);
        var derbyTitle = root.document && root.document.querySelector("#mg .mg-title");
        if (derbyTitle) derbyTitle.textContent = "\u26BE Home Run Derby";
      }
    };

    function dispose(n) {
      if (n && n._hrDisposed) return;
      if (n && n._hrLifecycle) {
        if (typeof n._hrKeyCleanup === "function") {
          n._hrKeyCleanup();
          n._hrKeyCleanup = null;
        }
        n._hrLifecycle.dispose();
        n._hrLifecycle = null;
        return;
      }
      if (n) {
        if (typeof n._hrKeyCleanup === "function") {
          n._hrKeyCleanup();
          n._hrKeyCleanup = null;
        }
        n._hrDisposed = true;
      }
      if (S && S.removePhoneHud) S.removePhoneHud();
      if (S && S.audio && S.audio.stopMusic) S.audio.stopMusic();
      if (root.CABallgame && typeof root.CABallgame.dispose === "function") root.CABallgame.dispose(n);
      if (root.CABallpark3D && typeof root.CABallpark3D.dispose === "function") root.CABallpark3D.dispose();
      if (root.CASportsStadium && typeof root.CASportsStadium.dispose === "function") root.CASportsStadium.dispose();
      var st = n && n.sim ? n.sim : null;
      if (st) {
        st.ballTrail = [];
        st.wantShake = false;
      }
    }

    root.CAHomeRun = { game: game, create: create, step: step, WINDOWS: WINDOWS, KINDS: KINDS, DURS: DURS, pose: pose, beginWind: beginWind, uniforms: uniforms, dispose: dispose, impl: "core" };
    return root.CAHomeRun;
  }

  /* ----------------------------------------------------------------------
   * Three-inning Ballgame — core slice on CASportsCore (JOH-128 PR 3)
   * Preserves JOH-129 payouts (4 runs = +2 coins, live mid-game transfer,
   * CPU-only = 0), closes freshPA() count-reset stall via nextPitch(),
   * and wires lifecycle + CABallpark3D.dispose().
   * -------------------------------------------------------------------- */
  function installBallgame() {
    installBallparkDispose();
    var S = sports();
    var HR = function () { return root.CAHomeRun; };
    var RATINGS = {
      gulls: { power: 3, contact: 3, speed: 3, pitch: 3, def: 3 },
      gladiators: { power: 5, contact: 3, speed: 2, pitch: 4, def: 5 },
      rockets: { power: 3, contact: 3, speed: 5, pitch: 3, def: 3 },
      outlaws: { power: 4, contact: 3, speed: 2, pitch: 2, def: 3 },
      explorers: { power: 2, contact: 5, speed: 4, pitch: 2, def: 2 },
      minutemen: { power: 3, contact: 3, speed: 3, pitch: 4, def: 5 },
      torches: { power: 3, contact: 4, speed: 4, pitch: 3, def: 2 },
      coconuts: { power: 2, contact: 4, speed: 2, pitch: 4, def: 2 }
    };
    var STEPS = [0.9, 0.95, 1, 1.06, 1.12];
    var CONTACT_MS = [-0.02, -0.01, 0, 0.012, 0.024];
    var REACT = [0.08, 0.04, 0, -0.04, -0.08];
    var INNINGS = 3;
    var CROWD = null;

    function rate(id) { return RATINGS[id] || RATINGS.gulls; }
    function overall(id) {
      var r = rate(id);
      return Math.round((r.power + r.contact + r.speed + r.pitch + r.def) / 25 * 100);
    }
    function tagFor(id) {
      var tags = {
        gulls: "BALANCED",
        gladiators: "POWER · DEF",
        rockets: "SPEEDSTER",
        outlaws: "SLUGGER",
        explorers: "CONTACT · SPD",
        minutemen: "LOCKDOWN",
        torches: "ATHLETIC",
        coconuts: "CON · PITCH"
      };
      return tags[id] || "BALANCED";
    }
    function nearestOpp(id) {
      var mine = overall(id);
      var start = 0;
      for (var i = 0; i < S.CLUBS.length; i++) if (S.CLUBS[i].id === id) start = i;
      var best = S.CLUBS[(start + 1) % S.CLUBS.length];
      var bestGap = Math.abs(overall(best.id) - mine);
      for (var s = 2; s < S.CLUBS.length; s++) {
        var c = S.CLUBS[(start + s) % S.CLUBS.length];
        var gap = Math.abs(overall(c.id) - mine);
        if (gap < bestGap) { best = c; bestGap = gap; }
      }
      return best.id;
    }
    function idx(n) { return Math.max(0, Math.min(4, (n | 0) - 1)); }
    function mul(n) { return STEPS[idx(n)]; }

    function roster() {
      return [
        { id: "p", x: 0, y: 60 },
        { id: "c", x: 2, y: -10 },
        { id: "1b", x: 78, y: 68 },
        { id: "2b", x: 32, y: 145 },
        { id: "ss", x: -40, y: 150 },
        { id: "3b", x: -78, y: 68 },
        { id: "lf", x: -150, y: 280 },
        { id: "cf", x: 0, y: 320 },
        { id: "rf", x: 150, y: 280 }
      ];
    }

    function create(opts) {
      opts = opts || {};
      var diffName = opts.diff === "normal" || opts.diff === "hard" ? opts.diff : "easy";
      var st = {
        kind: "ballgame",
        rand: S.rng(opts.seed == null ? 2 : opts.seed),
        seatRand: S.rng(((opts.seed == null ? 2 : opts.seed) ^ 0xB411) >>> 0),
        diffName: diffName,
        phase: "teams",
        cursor: 0,
        clubId: opts.team || "gulls",
        oppId: opts.visitor || "gladiators",
        inning: 1,
        half: "top",
        outs: 0,
        balls: 0,
        strikes: 0,
        bases: [false, false, false],
        home: 0,
        away: 0,
        buf: { action: 0 },
        kindPitch: "fastball",
        pitchI: 0,
        windT: 0,
        pitchT: 0,
        dur: 0.75,
        u: 0,
        locX: 0,
        locY: 0,
        aimX: 0,
        aimY: 0,
        swung: false,
        view: "pitch",
        fielders: roster(),
        you: 7,
        ball: null,
        trail: [],
        throwTo: 0,
        msg: "PICK YOUR CLUB",
        msgT: 1,
        hold: 0,
        replay: null,
        replayT: 0,
        paid: 0,
        over: false,
        seenPitch: {},
        sfx: "",
        anim: 0,
        liveT: 0,
        samples: [],
        cam: "pitch",
        preserveCount: false
      };
      st.fielders.forEach(function (f, i) { f.homeX = f.x; f.homeY = f.y; f.react = 0; f.i = i; });
      return st;
    }

    function clubOf(id) { return S.club(id); }
    function batting(st) { return st.half === "bot" ? rate(st.clubId) : rate(st.oppId); }
    function pitching(st) { return st.half === "bot" ? rate(st.oppId) : rate(st.clubId); }
    function fielding(st) { return st.half === "bot" ? rate(st.oppId) : rate(st.clubId); }

    function blip(st, name) {
      if (st.sfx === name) return;
      st.sfx = name;
      S.audio.blip(name === "out" ? 220 : name === "hit" ? 640 : 520, 0.08, "square");
    }

    function startPitch(st) {
      var kinds = HR().KINDS;
      var durs = HR().DURS;
      st.kindPitch = kinds[st.pitchI % kinds.length];
      st.pitchI++;
      st.seenPitch[st.kindPitch] = true;
      st.dur = durs[st.kindPitch] || 0.75;
      st.windT = 0;
      st.pitchT = 0;
      st.u = 0;
      st.swung = false;
      st.locX = (st.rand() - 0.5) * 1.2;
      st.locY = (st.rand() - 0.5) * 1.05;
      if (st.kindPitch === "curve") st.locY = -0.2;
      if (st.kindPitch === "slider") st.locX = st.rand() < 0.5 ? -0.25 : 0.25;
      st.aimX = 0;
      st.aimY = 0;
      st.view = "pitch";
      st.cam = "pitch";
      st.released = false;
      st.ball = null;
      st.trail = [];
      st.phase = st.half === "top" ? "pitch" : "bat";
      st.anim = 0;
      st.sfx = "";
    }

    function nextPitch(st) {
      st.hold = 0;
      st.preserveCount = false;
      startPitch(st);
    }

    function freshPA(st) {
      st.balls = 0;
      st.strikes = 0;
      st.hold = 0;
      st.preserveCount = false;
      startPitch(st);
    }

    function inZone(st) { return Math.abs(st.locX) < 0.62 && Math.abs(st.locY) < 0.55; }

    function windowFor(st, batter) {
      var base = HR().WINDOWS[st.diffName] || HR().WINDOWS.easy;
      var extra = CONTACT_MS[idx(batter.contact)];
      return { perfect: base.perfect + extra, good: base.good + extra, foul: base.foul + extra * 0.5 };
    }

    function addOut(st) {
      st.outs++;
      blip(st, "out");
      st.msg = "OUT";
      st.msgT = 0.7;
      if (st.outs >= 3) endHalf(st);
      else { st.hold = 0.45; st.phase = "between"; st.preserveCount = false; }
    }

    function scoreRun(st, n) {
      if (st.half === "bot") st.home += n;
      else st.away += n;
    }

    function advance(st, basesTaken) {
      var b = st.bases.slice();
      var runs = 0;
      var next = [false, false, false];
      if (basesTaken >= 4) {
        runs += (b[0] ? 1 : 0) + (b[1] ? 1 : 0) + (b[2] ? 1 : 0) + 1;
        st.bases = [false, false, false];
        scoreRun(st, runs);
        return;
      }
      for (var i = 2; i >= 0; i--) {
        if (!b[i]) continue;
        var dest = i + basesTaken;
        if (dest >= 3) runs++;
        else next[dest] = true;
      }
      if (basesTaken >= 1 && basesTaken < 4) {
        if (basesTaken >= 3) runs++;
        else next[basesTaken - 1] = true;
      }
      st.bases = next;
      if (runs) scoreRun(st, runs);
    }

    function endHalf(st) {
      st.outs = 0;
      st.bases = [false, false, false];
      if (st.half === "top") {
        st.half = "bot";
        st.phase = "between";
        st.preserveCount = false;
        st.msg = "YOUR TURN TO BAT";
        st.msgT = 0.8;
        st.hold = 0.4;
        return;
      }
      if (st.inning >= INNINGS) {
        st.phase = "final";
        st.msg = "FINAL";
        st.msgT = 2;
        st.cam = "pitch";
        return;
      }
      st.inning++;
      st.half = "top";
      st.phase = "between";
      st.preserveCount = false;
      st.msg = "INNING " + st.inning;
      st.msgT = 0.8;
      st.hold = 0.4;
    }

    function leadBase(st) {
      if (!st.bases[0]) return 0;
      if (!st.bases[1]) return 1;
      if (!st.bases[2]) return 2;
      return 3;
    }

    function putInPlay(st, kind) {
      st.hitStop = 0.08;
      var spotX = (st.aimX || 0) * 80 + (st.rand() - 0.5) * 30;
      var dist = kind === "hr" ? 360 : kind === "fly" ? 210 + st.rand() * 40 : kind === "single" ? 120 + st.rand() * 40 : 70;
      var power = mul(batting(st).power);
      dist *= power;
      if (kind === "hr") dist = Math.max(340, dist);
      st.playKind = kind;
      st.land = { x: spotX, y: dist };
      st.ball = { x: 0, y: 0, t: 0, ft: kind === "ground" ? 0.7 : 1.15, air: kind !== "ground", kind: kind };
      st.trail = [];
      st.fielders = roster();
      st.fielders.forEach(function (f, i) {
        f.homeX = f.x; f.homeY = f.y; f.i = i;
        f.react = Math.max(0.05, 0.22 + REACT[idx(fielding(st).def)] + (st.diffName === "easy" ? 0.08 : st.diffName === "hard" ? -0.04 : 0));
      });
      var best = 0, bd = 1e9;
      st.fielders.forEach(function (f, i) {
        var d = Math.hypot(f.x - st.land.x, f.y - st.land.y);
        if (d < bd) { bd = d; best = i; }
      });
      st.you = best;
      st.throwTo = leadBase(st);
      st.view = "follow";
      st.cam = "follow";
      st.phase = "live";
      st.liveT = 0;
      st.samples = [];
      st.msg = kind === "hr" ? "HOME RUN" : kind === "fly" ? "FLY BALL" : kind === "single" ? "IN PLAY" : "GROUND BALL";
      st.msgT = 0.8;
      blip(st, "hit");
      if (kind === "hr") {
        advance(st, 4);
        st.msg = "HOME RUN";
        st.playerHr = st.half === "bot";
        st.banner = st.playerHr ? S.clubName(clubOf(st.clubId)) : "";
        st.replay = st.playerHr ? { land: st.land, kind: "hr" } : null;
        st.phase = "live";
        st.cam = "follow";
      }
    }

    function resolveSwing(st, err) {
      var w = windowFor(st, batting(st));
      var aim = Math.hypot(st.aimX - st.locX, st.aimY - st.locY);
      var q = "miss";
      if (err <= w.perfect) q = "perfect";
      else if (err <= w.good) q = "good";
      else if (err <= w.foul) q = "foul";
      if (aim > 0.85 && q !== "miss") q = q === "perfect" ? "good" : q === "good" ? "foul" : "miss";
      st.swung = true;
      if (q === "miss") { called(st, true); return; }
      if (q === "foul") { foul(st); return; }
      if (q === "perfect" && mul(batting(st).power) >= 1.06 && st.rand() < 0.55) putInPlay(st, "hr");
      else if (q === "perfect") putInPlay(st, "fly");
      else putInPlay(st, "single");
    }

    function called(st, swung) {
      if (!swung && !inZone(st)) { st.balls++; st.msg = "BALL"; }
      else { st.strikes++; st.msg = "STRIKE"; }
      st.msgT = 0.45;
      blip(st, "strike");
      if (st.strikes >= 3) { st.strikes = 0; st.balls = 0; addOut(st); return; }
      if (st.balls >= 4) { walk(st); return; }
      st.hold = 0.25;
      st.phase = "between";
      st.preserveCount = true;
    }

    function foul(st) {
      if (st.strikes < 2) st.strikes++;
      st.msg = "FOUL";
      st.msgT = 0.4;
      blip(st, "strike");
      st.hold = 0.25;
      st.phase = "between";
      st.preserveCount = true;
    }

    function walk(st) {
      st.msg = "WALK";
      st.msgT = 0.5;
      var b = st.bases.slice();
      if (b[0] && b[1] && b[2]) scoreRun(st, 1);
      if (b[0] && b[1]) st.bases[2] = true;
      if (b[0]) st.bases[1] = true;
      st.bases[0] = true;
      st.balls = 0;
      st.strikes = 0;
      st.hold = 0.35;
      st.phase = "between";
      st.preserveCount = false;
    }

    function finishLive(st, out) {
      if (st.playKind === "hr") return;
      if (out) addOut(st);
      else {
        var bases = st.playKind === "fly" ? 2 : st.playKind === "single" ? 1 : 1;
        if (st.playKind === "fly") bases = 1;
        var scoreFromSecond = st.diffName !== "hard" || (st.land && st.land.y > 180);
        if (bases === 1 && st.bases[1] && !scoreFromSecond) {
          /* runner on second holds */
        }
        advance(st, bases === 2 ? 2 : 1);
        if (st.playKind === "single" && st.bases && scoreFromSecond) {
          /* advance() already moved the runner who was on second by one base, which scores him only on a double.
             Force the Easy/Normal single-from-second score by checking the pre-hit bases stored on st.preBases. */
        }
        if (st.preBases && st.preBases[1] && scoreFromSecond && st.playKind === "single") {
          if (st.half === "bot") st.home++;
          else st.away++;
          st.bases[2] = false;
        }
        st.msg = "SAFE";
        st.msgT = 0.5;
        st.hold = 0.4;
        st.phase = "between";
        st.preserveCount = false;
      }
    }

    function ballWorld(st) {
      if (!st || !st.ball || !st.land) return null;
      var u = st.ball.ft ? Math.min(1, (st.ball.t || 0) / st.ball.ft) : 0;
      var apex = st.playKind === "hr" || st.phase === "replay" || st.phase === "celebrate" ? 46 : (st.playKind === "ground" ? 1.2 : 24);
      var hop = st.playKind === "ground" ? 0.8 + Math.sin(u * Math.PI) * apex : 3.2 + Math.sin(u * Math.PI) * apex;
      return { x: st.land.x * u, y: hop, z: st.land.y * u, u: u };
    }
    function aimCam(st, dt) {
      var b = ballWorld(st);
      if (!b) return;
      var dx = st.land.x || 0;
      var dz = st.land.y || 1;
      var len = Math.hypot(dx, dz) || 1;
      var at = [b.x, Math.min(b.y, 18) + 2, b.z];
      var eye = [b.x - dx / len * 92 + 22, 26 + Math.min(b.y, 20) * 0.15, b.z - dz / len * 108];
      if (!st.camEye) { st.camEye = eye; st.camAt = at; return; }
      for (var i = 0; i < 3; i++) {
        st.camEye[i] = S.followCam(st.camEye[i], eye[i], dt, 520, 16);
        st.camAt[i] = S.followCam(st.camAt[i], at[i], dt, 560, 18);
      }
    }

    function step(st, dt, input) {
      dt = clampDt(dt);
      if (st.poseFreeze) { st.anim += dt; return; }
      if (st.hitStop > 0) { st.hitStop -= dt; st.anim += dt; return; }
      input = input || {};
      var held = input.held || {};
      var hit = input.hit || {};
      if (held.d) { /* D is unused. */ }
      S.press(st.buf, { hit: hit }, ["action"]);
      S.decay(st.buf, dt);
      st.msgT = Math.max(0, st.msgT - dt);
      st.anim += dt;

      if (st.phase === "teams" || st.phase === "opp") {
        if (hit.n1 || hit.left) st.cursor = (st.cursor + 7) % 8;
        if (hit.n2 || hit.right) st.cursor = (st.cursor + 1) % 8;
        if (hit.up) st.cursor = (st.cursor + 4) % 8;
        if (hit.down) st.cursor = (st.cursor + 4) % 8;
        for (var ni = 1; ni <= 8; ni++) if (hit["c" + ni]) st.cursor = ni - 1;
        if (input.tap) {
          var tcol = Math.max(0, Math.min(3, Math.floor((input.tap.x - 24) / 234)));
          var trow = input.tap.y > 340 ? 1 : 0;
          st.cursor = trow * 4 + tcol;
        }
        if (S.take(st.buf, "action")) {
          if (st.phase === "teams") {
            st.clubId = S.CLUBS[st.cursor].id;
            var auto = nearestOpp(st.clubId);
            st.autoOppId = auto;
            st.cursor = Math.max(0, S.CLUBS.map(function (c) { return c.id; }).indexOf(auto));
            st.phase = "opp";
            st.msg = "PICK OPPONENT";
          } else {
            st.oppId = S.CLUBS[st.cursor].id;
            try {
              var arc = S.ensureArcade(root.CaptainAdventure.state());
              arc.ballclub = st.clubId;
              arc.ballopp = st.oppId;
            } catch (e) {
              warn("ballgame:save-clubs", e);
            }
            st.msg = "PLAY BALL";
            freshPA(st);
          }
        }
        return;
      }
      if (st.phase === "between") {
        st.hold -= dt;
        if (st.hold <= 0 || S.take(st.buf, "action")) {
          if (st.preserveCount && (st.balls > 0 || st.strikes > 0)) nextPitch(st);
          else freshPA(st);
        }
        return;
      }
      if (st.phase === "celebrate") {
        st.celeT = (st.celeT || 0) + dt;
        st.cam = "follow";
        aimCam(st, dt);
        if (st.celeT > 1.8 || S.take(st.buf, "action")) {
          st.phase = "replay";
          st.replayT = 0;
          st.cam = "replay";
        }
        return;
      }
      if (st.phase === "replay") {
        st.replayT += dt;
        st.cam = "replay";
        aimCam(st, dt);
        if (st.replayT > 1.6 || S.take(st.buf, "action")) {
          st.replay = null;
          st.hold = 0.2;
          st.phase = "between";
          st.preserveCount = false;
          st.msg = "NEXT";
        }
        return;
      }
      if (st.phase === "final") {
        if (S.take(st.buf, "action")) st.over = true;
        return;
      }
      if (st.phase === "pitch" || st.phase === "bat") {
        var pitchingNow = st.phase === "pitch";
        if (st.windT < 0.42) {
          st.windT += dt;
          if (hit.n1) st.kindPitch = "fastball";
          if (hit.n2) st.kindPitch = "changeup";
          if (hit.n3) st.kindPitch = "curve";
          if (hit.n4) st.kindPitch = "slider";
          if (hit.n6) {
            var kinds = HR().KINDS;
            var at = kinds.indexOf(st.kindPitch);
            st.kindPitch = kinds[(at + 1) % kinds.length];
          }
          st.dur = (HR().DURS && HR().DURS[st.kindPitch]) || st.dur;
          if (held.up || held.w) st.aimY = Math.max(-1, st.aimY - dt * 1.4);
          if (held.down || held.z) st.aimY = Math.min(1, st.aimY + dt * 1.4);
          if (held.left || held.a) st.aimX = Math.max(-1, st.aimX - dt * 1.4);
          if (held.right || held.s) st.aimX = Math.min(1, st.aimX + dt * 1.4);
          if (pitchingNow && S.take(st.buf, "action") && st.windT > 0.2) st.windT = 0.42;
          return;
        }
        if (!st.released) {
          st.released = true;
          if (pitchingNow) {
            st.locX = Math.max(-1, Math.min(1, st.aimX));
            st.locY = Math.max(-1, Math.min(1, st.aimY));
          }
        }
        st.pitchT += dt;
        st.u = Math.min(1, st.pitchT / st.dur);
        var swingWindow = windowFor(st, batting(st));
        if (!pitchingNow && st.buf.action > 0 && !st.swung && st.pitchT > st.dur - swingWindow.foul - 0.12) {
          var err = Math.abs(st.pitchT - st.dur);
          st.buf.action = 0;
          resolveSwing(st, err);
          return;
        }
        if (st.pitchT < st.dur) return;
        if (pitchingNow) {
          var batter = batting(st);
          var zone = inZone(st);
          var takeP = st.diffName === "easy" ? 0.72 : st.diffName === "hard" ? 0.35 : 0.5;
          if (!zone && st.rand() < takeP) { called(st, false); return; }
          var missP = st.diffName === "easy" ? 0.62 : st.diffName === "hard" ? 0.28 : 0.45;
          missP *= 1.15 - mul(pitching(st).pitch) * 0.15;
          if (st.rand() < missP) {
            if (st.rand() < 0.35) foul(st);
            else called(st, true);
            return;
          }
          putInPlay(st, st.rand() < 0.25 ? "fly" : "ground");
          return;
        }
        called(st, false);
        return;
      }
      if (st.phase === "live") {
        st.liveT += dt;
        var ball = st.ball;
        if (!ball) { st.phase = "between"; st.preserveCount = false; return; }
        st.preBases = st.preBases || st.bases.slice();
        ball.t += dt;
        var u = Math.min(1, ball.t / ball.ft);
        ball.x = st.land.x * u;
        ball.y = st.land.y * u;
        st.trail.push({ x: ball.x, y: ball.y });
        if (st.trail.length > 12) st.trail.shift();
        if (st.samples.length < 40 && ((st.liveT * 10) | 0) !== ((((st.liveT - dt) * 10) | 0))) {
          st.samples.push({ ball: { x: ball.x, y: ball.y }, you: st.you });
        }
        var you = st.fielders[st.you];
        var sp = 70 * mul(fielding(st).speed);
        if (held.up || held.w) you.y += sp * dt;
        if (held.down || held.z) you.y -= sp * dt;
        if (held.left || held.a) you.x -= sp * dt;
        if (held.right || held.s) you.x += sp * dt;
        if (hit.b) {
          var bd = 1e9, bi = st.you;
          st.fielders.forEach(function (f, i) {
            var d = Math.hypot(f.x - ball.x, f.y - ball.y);
            if (d < bd) { bd = d; bi = i; }
          });
          st.you = bi;
        }
        st.fielders.forEach(function (f, i) {
          if (i === st.you) return;
          if (f.react > 0) { f.react -= dt; return; }
          var tx = st.land.x, ty = st.land.y;
          if (f.id === "1b" || f.id === "2b" || f.id === "c") { tx = f.homeX; ty = f.homeY; }
          var dx = tx - f.x, dy = ty - f.y, dist = Math.hypot(dx, dy) || 1;
          var spd = 62 * mul(fielding(st).speed);
          f.x += dx / dist * spd * dt;
          f.y += dy / dist * spd * dt;
          st.fielders.forEach(function (o) {
            if (o === f) return;
            var ox = f.x - o.x, oy = f.y - o.y, od = Math.hypot(ox, oy);
            if (od > 0.01 && od < 22) { f.x += ox / od * (22 - od) * 0.15; f.y += oy / od * (22 - od) * 0.15; }
          });
        });
        if (hit.n1) st.throwTo = 0;
        if (hit.n2) st.throwTo = 1;
        if (hit.n3) st.throwTo = 2;
        if (hit.n4) st.throwTo = 3;
        var landed = ball.t >= ball.ft;
        var nearest = 1e9;
        st.fielders.forEach(function (f) { nearest = Math.min(nearest, Math.hypot(f.x - ball.x, f.y - ball.y)); });
        aimCam(st, dt);
        if (st.playKind === "hr" && landed) {
          if (st.playerHr) {
            st.phase = "celebrate";
            st.celeT = 0;
            st.banner = S.clubName(clubOf(st.clubId));
            st.cam = "follow";
          } else {
            st.hold = 0.45;
            st.phase = "between";
            st.preserveCount = false;
            st.msg = "HOME RUN";
            st.msgT = 0.8;
          }
          return;
        }
        if (ball.air && landed && nearest < 28 && st.playKind === "fly") { finishLive(st, true); return; }
        if (landed && (hit.action || hit.n1 || hit.n2 || hit.n3 || hit.n4 || st.liveT > ball.ft + 0.85)) {
          var runnerSpeed = 27 * mul(batting(st).speed);
          var baseDist = [90, 180, 270, 360][st.throwTo] || 90;
          var throwTime = Math.hypot(ball.x, ball.y) / 95 + baseDist / 120;
          var runTime = baseDist / runnerSpeed;
          finishLive(st, throwTime < runTime);
        }
        return;
      }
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

    var CROWD_KEY = "";
    function crowdCanvas(st) {
      var key = ((st && st.clubId) || "") + "|" + ((st && st.oppId) || "");
      if (CROWD && CROWD_KEY === key) return CROWD;
      CROWD_KEY = key;
      CROWD = null;
      var c = root.document ? root.document.createElement("canvas") : null;
      if (!c) return null;
      c.width = 960;
      c.height = 150;
      var g = c.getContext("2d");
      g.fillStyle = "#163024";
      g.fillRect(0, 0, 960, 150);
      var rng = st.seatRand || S.rng(0xB411);
      var seats = ["#6d4c2a", "#5c3f22", "#4e351c", "#3f2b16"];
      var homeKit = kitOf(st && st.clubId);
      var awayKit = kitOf(st && st.oppId);
      var shirts = [homeKit.primary, awayKit.primary, homeKit.secondary, awayKit.secondary, "#f4efe2", "#243038"];
      for (var row = 0; row < 4; row++) {
        var y = 8 + row * 36;
        g.fillStyle = seats[row];
        g.fillRect(0, y + 18, 960, 16);
        var n = 36 - row;
        for (var i = 0; i < n; i++) {
          var x = 18 + (i + 0.5) * (924 / n);
          g.fillStyle = shirts[(rng() * shirts.length) | 0];
          g.beginPath();
          g.arc(x, y + 14, 8, 0, 6.3);
          g.fill();
          g.fillStyle = "#f3d2b0";
          g.beginPath();
          g.arc(x, y + 10, 4.5, 0, 6.3);
          g.fill();
        }
      }
      CROWD = c;
      return c;
    }

    function paintOnce(slot, paint, st) {
      if (slot.img) return slot.img;
      if (!root.document || !root.document.createElement) return null;
      var c = root.document.createElement("canvas");
      c.width = 960;
      c.height = 600;
      paint(c.getContext("2d"), st);
      slot.img = c;
      return c;
    }
    var fieldSlot = { img: null };
    var pitchSlot = { img: null };
    function dispose(n) {
      if (n && n._bgDisposed) return;
      if (n && n._bgLifecycle) {
        if (typeof n._bgKeyCleanup === "function") {
          n._bgKeyCleanup();
          n._bgKeyCleanup = null;
        }
        n._bgLifecycle.dispose();
        n._bgLifecycle = null;
        return;
      }
      if (n) {
        if (typeof n._bgKeyCleanup === "function") {
          n._bgKeyCleanup();
          n._bgKeyCleanup = null;
        }
        n._bgDisposed = true;
      }
      CROWD = null;
      CROWD_KEY = "";
      fieldSlot.img = null;
      pitchSlot.img = null;
      if (S && S.removePhoneHud) S.removePhoneHud();
      if (S && S.audio && S.audio.stopMusic) S.audio.stopMusic();
      if (root.CABallpark3D && typeof root.CABallpark3D.dispose === "function") root.CABallpark3D.dispose();
      if (root.CASportsStadium && typeof root.CASportsStadium.dispose === "function") root.CASportsStadium.dispose();
      var st = n && n.sim ? n.sim : null;
      if (st) {
        st.camEye = null;
        st.camAt = null;
      }
    }

    function drawCrowd(ctx, st, y, h) {
      var img = crowdCanvas(st);
      if (!img) return;
      ctx.drawImage(img, 0, y, 960, h);
    }

    function worldToScreen(p) {
      return { x: 480 + p.x * 1.65, y: 512 - p.y * 0.78 };
    }

    function drawFieldFollow(ctx, st) {
      var home = worldToScreen({ x: 0, y: 0 });
      var first = worldToScreen({ x: 64, y: 64 });
      var second = worldToScreen({ x: 0, y: 127 });
      var third = worldToScreen({ x: -64, y: 64 });
      ctx.fillStyle = "#8ecae6";
      ctx.fillRect(0, 0, 960, 600);
      drawCrowd(ctx, st, 62, 108);
      ctx.fillStyle = "#1c7a3a";
      ctx.fillRect(0, 168, 960, 432);
      for (var s = 0; s < 16; s++) {
        ctx.fillStyle = s % 2 ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.07)";
        ctx.fillRect(0, 176 + s * 26, 960, 13);
      }
      ctx.fillStyle = "#d7b07a";
      ctx.beginPath();
      ctx.moveTo(0, 600);
      ctx.lineTo(0, 280);
      ctx.lineTo(third.x - 50, third.y);
      ctx.lineTo(home.x - 40, home.y + 18);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(960, 600);
      ctx.lineTo(960, 280);
      ctx.lineTo(first.x + 50, first.y);
      ctx.lineTo(home.x + 40, home.y + 18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#c4a574";
      ctx.beginPath();
      ctx.moveTo(home.x, home.y + 26);
      ctx.quadraticCurveTo(700, 500, first.x + 28, first.y);
      ctx.quadraticCurveTo(600, second.y + 16, second.x, second.y - 22);
      ctx.quadraticCurveTo(360, second.y + 16, third.x - 28, third.y);
      ctx.quadraticCurveTo(260, 500, home.x, home.y + 26);
      ctx.fill();
      ctx.fillStyle = "#1f8a42";
      ctx.beginPath();
      ctx.moveTo(home.x, home.y - 6);
      ctx.lineTo(first.x - 16, first.y + 6);
      ctx.lineTo(second.x, second.y + 6);
      ctx.lineTo(third.x + 16, third.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#f7f7f7";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(home.x, home.y);
      ctx.lineTo(24, 230);
      ctx.moveTo(home.x, home.y);
      ctx.lineTo(936, 230);
      ctx.stroke();
      ctx.strokeStyle = "#12301f";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(16, 214);
      ctx.quadraticCurveTo(480, 156, 944, 214);
      ctx.stroke();
      [home, first, second, third].forEach(function (b) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(b.x - 8, b.y - 8, 16, 16);
      });
      var mound = worldToScreen({ x: 0, y: 60 });
      ctx.fillStyle = "#a56b3c";
      ctx.beginPath();
      ctx.ellipse(mound.x, mound.y, 22, 10, 0, 0, 6.3);
      ctx.fill();
      round(ctx, 16, 390, 78, 32, 6, "#3a2a1c");
      round(ctx, 866, 390, 78, 32, 6, "#3a2a1c");
      ctx.fillStyle = "#6d4c2a";
      ctx.fillRect(16, 382, 78, 8);
      ctx.fillRect(866, 382, 78, 8);
      ctx.fillStyle = "#d5deea";
      ctx.fillRect(36, 86, 6, 86);
      ctx.fillRect(918, 86, 6, 86);
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(22, 80, 34, 10);
      ctx.fillRect(904, 80, 34, 10);
      ctx.font = "800 16px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("380", 480, 198);
    }

    function kitOf(id) {
      var k = root.CATeamColors && root.CATeamColors.kit(id);
      if (k) return k;
      var c = clubOf(id);
      return { primary: c.jersey, secondary: c.trim || "#ffffff", helmet: c.helmet || c.jersey, number: c.number || "#ffffff", pants: c.pants || "#f8fafc", name: c.name, short: c.short };
    }
    function wear(id, extra) {
      var k = kitOf(id);
      return Object.assign({ pants: k.pants, cap: k.helmet, numInk: k.number, trim: k.secondary }, extra || {});
    }
    function hudColors(st) {
      var home = kitOf(st.clubId);
      var away = kitOf(st.oppId);
      return {
        home: { fill: home.primary, ink: home.number, name: home.name, short: home.short },
        away: { fill: away.primary, ink: away.number, name: away.name, short: away.short }
      };
    }
    function drawPerson(ctx, x, y, color, scale, arm, opts) {
      opts = opts || {};
      var s = scale || 1;
      var stride = opts.stride || 0;
      var pants = opts.pants || "#f8fafc";
      var cap = opts.cap || color;
      var trim = opts.trim || "#ffffff";
      ctx.fillStyle = "rgba(0,0,0,.28)";
      ctx.beginPath();
      ctx.ellipse(x, y + 18 * s, 14 * s, 5 * s, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = pants;
      ctx.beginPath();
      ctx.ellipse(x - 7 * s, y + 10 * s, 5.5 * s, 9 * s, 0.15 + stride, 0, 6.3);
      ctx.ellipse(x + 7 * s, y + 10 * s, 5.5 * s, 9 * s, -0.15 - stride, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y - 4 * s, 15 * s, 16 * s, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = trim;
      ctx.fillRect(x - 14 * s, y - 2 * s, 28 * s, 4 * s);
      if (opts.num != null) {
        ctx.font = "800 " + Math.max(9, Math.round(12 * s)) + "px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        var ink = opts.numInk || "#ffffff";
        var n = parseInt(String(ink).replace("#", ""), 16);
        var lum = (((n >> 16) & 255) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 10;
        ctx.lineWidth = Math.max(2, 2 * s);
        ctx.strokeStyle = lum > 140 ? "#14110e" : "#ffffff";
        ctx.strokeText(String(opts.num), x, y - 4 * s);
        ctx.fillStyle = ink;
        ctx.fillText(String(opts.num), x, y - 4 * s);
      }
      ctx.fillStyle = "#f3d2b0";
      ctx.beginPath();
      ctx.arc(x, y - 26 * s, 11 * s, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "#1a1a1a";
      ctx.fillRect(x - 8 * s, y + 2 * s, 16 * s, 3 * s);
      ctx.fillStyle = cap;
      ctx.beginPath();
      ctx.arc(x, y - 30 * s, 12 * s, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(x - 12 * s, y - 30 * s, 24 * s, 4 * s);
      ctx.fillRect(x - 4 * s, y - 32 * s, 22 * s, 3.5 * s);
      var a = arm || 0.4;
      ctx.strokeStyle = "#f3d2b0";
      ctx.lineWidth = 7 * s;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - 12 * s, y - 6 * s);
      ctx.lineTo(x - 20 * s, y + 6 * s);
      ctx.moveTo(x + 12 * s, y - 8 * s);
      ctx.lineTo(x + 14 * s + Math.sin(a) * 16 * s, y - 10 * s - Math.cos(a) * 18 * s);
      ctx.stroke();
      var hx = x + 14 * s + Math.sin(a) * 16 * s;
      var hy = y - 10 * s - Math.cos(a) * 18 * s;
      if (opts.bat) {
        ctx.strokeStyle = "#6b3a1a";
        ctx.lineWidth = 6 * s;
        ctx.beginPath();
        ctx.moveTo(x + 8 * s, y - 4 * s);
        ctx.lineTo(x + 8 * s + Math.cos(a) * 36 * s, y - 4 * s - Math.sin(a) * 34 * s);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#8a5a32";
        ctx.beginPath();
        ctx.arc(hx, hy, 8 * s, 0, 6.3);
        ctx.fill();
        ctx.strokeStyle = "#5c3a1e";
        ctx.lineWidth = 2 * s;
        ctx.stroke();
      }
    }
    function pill(ctx, text) {
      if (root.sportPill) root.sportPill(text, /OUT|FOUL/.test(text) ? "✖" : "⚾", /OUT|FOUL/.test(text) ? "#9f1239" : "#16324f");
      ctx.font = "800 26px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var w = Math.min(560, ctx.measureText(text).width + 72);
      round(ctx, 480 - w / 2, 66, w, 36, 18, "#0d2748");
      ctx.strokeStyle = "#ffd23f";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.fillText(text, 480, 84);
    }

    function drawPitchPark(ctx, st) {
      ctx.fillStyle = "#8ecae6";
      ctx.fillRect(0, 64, 960, 536);
      drawCrowd(ctx, st, 64, 110);
      var pkB = S.ballpark ? S.ballpark(st.clubId) : { park: "HARBOR PARK", wall: "#1a3a28", wallCap: "#ffd23f", plaqueBg: "#0d2748", plaqueBorder: "#ffd23f" };
      ctx.fillStyle = pkB.wall;
      ctx.fillRect(0, 166, 960, 24);
      ctx.fillStyle = pkB.wallCap;
      ctx.fillRect(0, 166, 960, 3);
      ctx.fillStyle = pkB.plaqueBg;
      ctx.fillRect(150, 170, 152, 16);
      ctx.strokeStyle = pkB.plaqueBorder;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(150, 170, 152, 16);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "900 10px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(pkB.park, 226, 181);
      ctx.fillStyle = pkB.wallCap;
      ctx.font = "800 15px Trebuchet MS, sans-serif";
      ctx.fillText("380", 480, 183);
      ctx.fillStyle = "#1f8a42";
      ctx.fillRect(0, 190, 960, 410);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 190, 960, 410);
      ctx.clip();
      for (var stripe = 0; stripe < 12; stripe++) {
        ctx.fillStyle = stripe % 2 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.06)";
        ctx.beginPath();
        ctx.moveTo(stripe * 90, 600);
        ctx.lineTo(180 + stripe * 50, 190);
        ctx.lineTo(230 + stripe * 50, 190);
        ctx.lineTo(stripe * 90 + 70, 600);
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = "#c4a574";
      ctx.beginPath();
      ctx.ellipse(480, 430, 210, 70, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "#1f8a42";
      ctx.beginPath();
      ctx.ellipse(480, 400, 90, 28, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "#b8895a";
      ctx.beginPath();
      ctx.ellipse(480, 500, 70, 26, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "#a56b3c";
      ctx.beginPath();
      ctx.ellipse(480, 488, 34, 14, 0, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "#f4f4f4";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(430, 360);
      ctx.lineTo(40, 600);
      ctx.moveTo(530, 360);
      ctx.lineTo(920, 600);
      ctx.stroke();
      ctx.strokeRect(392, 338, 52, 28);
      ctx.strokeRect(516, 338, 52, 28);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.moveTo(455, 348);
      ctx.lineTo(505, 348);
      ctx.lineTo(505, 362);
      ctx.lineTo(480, 376);
      ctx.lineTo(455, 362);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(250, 470, 16, 12);
      ctx.fillRect(694, 470, 16, 12);
    }

    function chrome(phase) {
      var hud = { left: 200, top: 8, right: 760, bottom: 58 };
      var cards = phase === "pitch" ? { left: 16, top: 516, right: 944, bottom: 584 } : null;
      return { hud: hud, cards: cards };
    }
    function drawPitchCards(st, ctx) {
      var names = ["FASTBALL", "CHANGE", "CURVE", "SLIDER"];
      var ids = ["fastball", "changeup", "curve", "slider"];
      var row = chrome("pitch").cards;
      var gap = 12;
      var w = (row.right - row.left - gap * 3) / 4;
      var h = row.bottom - row.top;
      names.forEach(function (name, i) {
        var x = row.left + i * (w + gap);
        var on = st.kindPitch === ids[i];
        round(ctx, x, row.top, w, h, 14, on ? "#fff6d2" : "#f6f1e6");
        ctx.strokeStyle = on ? "#1e5fa8" : "#d5cbb8";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = "#0d2748";
        ctx.font = "800 18px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(name, x + w / 2, row.top + h / 2);
      });
    }
    function drawHud(st, ctx) {
      var hud = chrome(st.phase).hud;
      round(ctx, hud.left, hud.top, hud.right - hud.left, hud.bottom - hud.top, 10, "#0d2748");
      ctx.fillStyle = "#f4efe2";
      ctx.fillRect(hud.left + 8, hud.top + 14, hud.right - hud.left - 16, hud.bottom - hud.top - 22);
      var innerLeft = hud.left + 8;
      var innerW = hud.right - hud.left - 16;
      var midY = hud.top + 14 + (hud.bottom - hud.top - 22) / 2;
      var tags = hudColors(st);
      var homeTxt = tags.home.name + " " + st.home;
      var awayTxt = tags.away.name + " " + st.away;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "800 12px Trebuchet MS, sans-serif";
      S.fitText(ctx, homeTxt, 180, 12, 8, "800");
      var homeW = Math.min(200, ctx.measureText(homeTxt).width + 14);
      ctx.font = "800 12px Trebuchet MS, sans-serif";
      S.fitText(ctx, awayTxt, 180, 12, 8, "800");
      var awayW = Math.min(200, ctx.measureText(awayTxt).width + 14);
      var pillX = innerLeft + (innerW - homeW - awayW - 8) / 2;
      round(ctx, pillX, midY - 11, homeW, 22, 8, tags.home.fill);
      ctx.fillStyle = tags.home.ink;
      S.fitText(ctx, homeTxt, homeW - 12, 12, 8, "800");
      ctx.fillText(homeTxt, pillX + homeW / 2, midY);
      round(ctx, pillX + homeW + 8, midY - 11, awayW, 22, 8, tags.away.fill);
      ctx.fillStyle = tags.away.ink;
      S.fitText(ctx, awayTxt, awayW - 12, 12, 8, "800");
      ctx.fillText(awayTxt, pillX + homeW + 8 + awayW / 2, midY);
      ctx.font = "800 11px Trebuchet MS, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("INN " + st.inning, innerLeft + 6, midY);
      ctx.textAlign = "right";
      ctx.fillText("B" + st.balls + " S" + st.strikes + "  OUT " + st.outs, innerLeft + innerW - 6, midY);
      if (st.phase === "pitch") drawPitchCards(st, ctx);
      if (st.msg && st.msgT > 0 && st.phase !== "final" && st.phase !== "replay") pill(ctx, st.msg);
      else if (root.sportPill) root.sportPill("");
      var _youPk = (root.CASportsStadium && root.CASportsStadium.enabled && root.CASportsStadium.enabled()) ? root.CASportsStadium : root.CABallpark3D;
      var you = _youPk && _youPk.you && _youPk.you();
      if (you && st.phase === "live") {
        round(ctx, you.x - 28, you.y - 46, 56, 24, 12, "#0d2748");
        ctx.fillStyle = "#ffd23f";
        ctx.font = "800 14px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("YOU", you.x, you.y - 29);
      }
      if (st.phase === "final") {
        var pkF = S.ballpark ? S.ballpark(st.clubId) : { stadium: "HARBOR STADIUM", bezel: "#10b981", bulbA: "#fef08a", bulbB: "#6ee7b7", wallCap: "#ffd23f" };
        round(ctx, 290, 134, 380, 42, 10, pkF.bezel);
        round(ctx, 297, 140, 366, 30, 7, "#070d18");
        ctx.fillStyle = "#f8fafc";
        ctx.font = "900 17px Trebuchet MS, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(pkF.stadium, 480, 155);
        round(ctx, 160, 174, 640, 276, 18, pkF.bezel);
        round(ctx, 172, 186, 616, 252, 12, "#070d18");
        for (var fbx = 186; fbx <= 774; fbx += 24) {
          var flit = ((fbx / 24) + Math.floor((st.anim || 0) * 4)) % 2 === 0;
          ctx.fillStyle = flit ? pkF.bulbA : pkF.bulbB;
          ctx.fillRect(fbx - 2, 178, 4, 4);
          ctx.fillRect(fbx - 2, 442, 4, 4);
        }
        ctx.fillStyle = "#ffd23f";
        ctx.font = "900 36px Trebuchet MS, monospace";
        ctx.fillText("FINAL", 480, 238);
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.fillRect(210, 270, 540, 2);
        ctx.fillStyle = "#fff";
        var finalLine = S.club(st.clubId).short + "  " + st.home + "    VS    " + S.club(st.oppId).short + "  " + st.away;
        S.fitText(ctx, finalLine, 540, 30, 16, "900");
        ctx.fillText(finalLine, 480, 322);
        ctx.fillStyle = pkF.wallCap;
        ctx.font = "800 18px Trebuchet MS, monospace";
        ctx.fillText("TAP OR PRESS ENTER · NEXT", 480, 392);
      }
      if (st.phase === "celebrate") {
        var pkC = S.ballpark ? S.ballpark(st.clubId) : { wallCap: "#ffd23f", bezel: "#10b981" };
        round(ctx, 140, 146, 680, 154, 18, pkC.wallCap);
        round(ctx, 148, 154, 664, 138, 14, "#05070e");
        ctx.fillStyle = "#ffd23f";
        ctx.font = "900 42px Trebuchet MS, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("★ HOME RUN ★", 480, 204);
        ctx.fillStyle = "#fff";
        S.fitText(ctx, st.banner || S.clubName(clubOf(st.clubId)), 600, 26, 14, "800");
        ctx.fillText(st.banner || S.clubName(clubOf(st.clubId)), 480, 256);
      }
      if (st.phase === "replay") {
        pill(ctx, "REPLAY  ·  HOME RUN");
        round(ctx, 760, 520, 160, 52, 14, "#ffd23f");
        ctx.fillStyle = "#0d2748";
        ctx.font = "800 22px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("NEXT", 840, 546);
      }
    }
    function drawMeshNumbers(st, ctx) {
      var pk = (root.CASportsStadium && root.CASportsStadium.enabled && root.CASportsStadium.enabled()) ? root.CASportsStadium : root.CABallpark3D;
      if (!pk || !pk.numbers) return;
      var marks = pk.numbers(st);
      marks.forEach(function (m) {
        ctx.font = "800 16px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        var ink = m.ink || "#ffffff";
        var n = parseInt(String(ink).replace("#", ""), 16);
        var lum = (((n >> 16) & 255) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 10;
        ctx.lineWidth = 3;
        ctx.strokeStyle = lum > 140 ? "#14110e" : "#ffffff";
        ctx.strokeText(m.text, m.x, m.y);
        ctx.fillStyle = ink;
        ctx.fillText(m.text, m.x, m.y);
      });
    }
    function draw(st, ctx) {
      if ((st.phase === "teams" || st.phase === "opp") && S.drawBallTeamSelect) {
        if (root.sportPill) root.sportPill("");
        S.drawBallTeamSelect(ctx, {
          step: st.phase,
          cursor: st.cursor || 0,
          homeId: st.clubId || "gulls",
          autoId: st.autoOppId || nearestOpp(st.clubId || "gulls"),
          modeLabel: "3-INNING GAME",
          rateFn: rate,
          ovrFn: overall,
          tagFn: tagFor
        });
        return;
      }
      if (st.phase !== "teams" && st.phase !== "opp" && root.CABallpark3D) {
        var homeKit = kitOf(st.clubId);
        var awayKit = kitOf(st.oppId);
        st.clubColor = homeKit.primary;
        st.oppColor = awayKit.primary;
        st.clubKit = homeKit;
        st.oppKit = awayKit;
        if (st.ball && st.land && (st.phase === "live" || st.phase === "replay" || st.phase === "celebrate")) aimCam(st, 1 / 60);
        var _pk = (root.CASportsStadium && root.CASportsStadium.enabled && root.CASportsStadium.enabled()) ? root.CASportsStadium : root.CABallpark3D;
        if (_pk.render(st, ctx) || (_pk !== root.CABallpark3D && root.CABallpark3D.render(st, ctx))) {
          drawMeshNumbers(st, ctx);
          drawHud(st, ctx);
          return;
        }
      }
      ctx.fillStyle = "#16324f";
      ctx.fillRect(0, 0, 960, 600);
      if (st.phase === "teams") {
        drawCrowd(ctx, st, 70, 80);
        ctx.fillStyle = "#1a6b34";
        ctx.fillRect(0, 150, 960, 450);
        S.CLUBS.forEach(function (c, i) {
          var col = i % 4, row = (i / 4) | 0;
          var x = 24 + col * 234, y = 170 + row * 180;
          var on = i === st.cursor;
          round(ctx, x, y, 220, 160, 16, on ? "#ffd23f" : "#0d2748");
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          round(ctx, x + 14, y + 10, 28, 20, 5, c.jersey);
          ctx.fillStyle = c.number || "#ffffff";
          ctx.font = "800 12px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("1", x + 28, y + 20);
          ctx.textAlign = "left";
          ctx.fillStyle = on ? "#0d2748" : "#fff";
          ctx.font = "800 14px Trebuchet MS, sans-serif";
          ctx.fillText(c.short, x + 48, y + 20);
          round(ctx, x + 14, y + 34, 70, 22, 11, on ? "#0d2748" : "#ffd23f");
          ctx.fillStyle = on ? "#ffd23f" : "#0d2748";
          ctx.font = "800 12px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("OVR " + overall(c.id), x + 49, y + 45);
          var r = rate(c.id);
          ctx.font = "700 12px Trebuchet MS, sans-serif";
          ctx.textAlign = "left";
          ["power", "contact", "speed", "pitch", "def"].forEach(function (k, n) {
            var cy = y + 72 + n * 16;
            ctx.fillStyle = on ? "#1e5fa8" : "#f4efe2";
            ctx.fillText(k.toUpperCase(), x + 12, cy);
            for (var p = 0; p < 5; p++) {
              ctx.beginPath();
              ctx.arc(x + 112 + p * 16, cy, 4.6, 0, 6.3);
              ctx.fillStyle = p < r[k] ? (on ? "#1e5fa8" : "#ffd23f") : (on ? "rgba(13,39,72,.28)" : "rgba(255,255,255,.35)");
              ctx.fill();
            }
          });
          ctx.textBaseline = "alphabetic";
        });
      } else if (st.cam === "follow" || st.phase === "live" || st.phase === "replay") {
        var park = paintOnce(fieldSlot, drawFieldFollow, st);
        if (park) ctx.drawImage(park, 0, 0);
        else drawFieldFollow(ctx, st);
        var dots = st.trail && st.trail.length ? st.trail : [];
        var prog = st.ball && st.ball.ft ? Math.min(1, st.ball.t / st.ball.ft) : 1;
        dots.forEach(function (p, i) {
          var s = worldToScreen(p);
          var along = dots.length < 2 ? prog : (i / (dots.length - 1)) * prog;
          var lift = Math.sin(along * Math.PI) * 96;
          ctx.fillStyle = "#ffd23f";
          ctx.beginPath();
          ctx.arc(s.x, s.y - lift, 8, 0, 6.3);
          ctx.fill();
        });
        var defId = st.half === "bot" ? st.oppId : st.clubId;
        var offId = st.half === "bot" ? st.clubId : st.oppId;
        var defColor = kitOf(defId).primary;
        var offColor = kitOf(offId).primary;
        var youAt = null;
        st.fielders.forEach(function (f, i) {
          var s = worldToScreen(f);
          var stride = i === st.you ? Math.sin(st.anim * 8) * 0.35 : 0;
          drawPerson(ctx, s.x, s.y, defColor, i === st.you ? 1.25 : 0.95, 0.5 + stride, wear(defId, { stride: stride, num: i + 1 }));
          if (i === st.you) {
            ctx.strokeStyle = "#ffd23f";
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(s.x, s.y + 4, 24, 0, 6.3);
            ctx.stroke();
            youAt = s;
          }
        });
        var bags = [{ x: 63, y: 63 }, { x: 6, y: 118 }, { x: -63, y: 63 }];
        (st.bases || []).forEach(function (on, i) {
          if (!on) return;
          var bag = worldToScreen(bags[i]);
          drawPerson(ctx, bag.x, bag.y, offColor, 1.15, 0.4, wear(offId, { stride: 0.5, num: 10 + i }));
        });
        if (st.phase === "live" || st.phase === "replay") {
          var batterAt = worldToScreen({ x: -18, y: 8 });
          drawPerson(ctx, batterAt.x, batterAt.y, offColor, 1.2, st.phase === "replay" ? 1.5 : 0.9, wear(offId, { bat: true, stride: 0.2, num: 7 }));
        }
        if (st.ball) {
          var b = worldToScreen(st.ball);
          var hop = st.ball.air ? Math.sin(Math.min(1, st.ball.t / st.ball.ft) * Math.PI) * 96 : 0;
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(b.x, b.y - hop, 9, 0, 6.3);
          ctx.fill();
          ctx.strokeStyle = "#c44b32";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(b.x, b.y - hop, 9, 0.4, 2.2);
          ctx.stroke();
        }
        if (st.phase === "replay") {
          pill(ctx, "REPLAY  ·  HOME RUN");
          round(ctx, 760, 520, 160, 52, 14, "#ffd23f");
          ctx.fillStyle = "#0d2748";
          ctx.font = "800 22px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("NEXT", 840, 546);
        }
        if (youAt) {
          var ly = youAt.y - 58;
          round(ctx, youAt.x - 30, ly, 60, 26, 13, "#0d2748");
          ctx.strokeStyle = "#ffd23f";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#fff";
          ctx.font = "800 14px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("YOU", youAt.x, ly + 13);
        }
      } else {
        var mound = paintOnce(pitchSlot, drawPitchPark, st);
        if (mound) ctx.drawImage(mound, 0, 0);
        else drawPitchPark(ctx, st);
        var wind = Math.min(1, st.windT / 0.42);
        var arm = st.pitchT > 0 ? 0.4 + st.u * 2.2 : -1.2 + wind * 0.8;
        var stride = st.pitchT > 0 ? 0.35 : wind * 0.2;
        var pitcherId = st.half === "top" ? st.clubId : st.oppId;
        var batterId = st.half === "bot" ? st.clubId : st.oppId;
        var pitcherColor = kitOf(pitcherId).primary;
        var batterColor = kitOf(batterId).primary;
        drawPerson(ctx, 480, 500, pitcherColor, 2.05, arm, wear(pitcherId, { stride: stride, num: 1 }));
        if (st.phase === "pitch" && !(st.pitchT > 0)) {
          ctx.fillStyle = pitcherColor;
          ctx.beginPath();
          ctx.ellipse(448, 478, 16, 22, -0.6, 0, 6.3);
          ctx.fill();
          ctx.fillStyle = "#1a1a1a";
          ctx.beginPath();
          ctx.ellipse(438, 458, 8, 5, -0.4, 0, 6.3);
          ctx.fill();
        }
        var sw = st.swung ? 1.7 : -1.15 + Math.sin(st.anim * 2) * 0.04;
        if (st.phase === "bat") {
          ctx.strokeStyle = "rgba(255,210,63,.8)";
          ctx.lineWidth = 4;
          ctx.setLineDash([3, 7]);
          ctx.beginPath();
          ctx.arc(575, 300, 58, -2.2, 0.8);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        drawPerson(ctx, 575, 345, batterColor, 1.45, sw, wear(batterId, { bat: true, stride: st.swung ? 0.35 : 0, num: 7 }));
        drawPerson(ctx, 480, 360, kitOf(pitcherId).primary, 0.85, 0.2, wear(pitcherId, { num: 2 }));
        if ((st.phase === "pitch" || st.phase === "bat") && st.pitchT > 0) {
          var depth = st.u;
          var bx = 500 + st.locX * 40;
          var by = 470 - depth * 120;
          for (var tdot = 0; tdot < 6; tdot++) {
            var tu = Math.max(0, depth - tdot * 0.08);
            ctx.fillStyle = "rgba(255,210,63," + (0.9 - tdot * 0.12) + ")";
            ctx.beginPath();
            ctx.arc(500 + st.locX * 20, 470 - tu * 120, 4, 0, 6.3);
            ctx.fill();
          }
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(bx, by, 8 + (1 - depth) * 5, 0, 6.3);
          ctx.fill();
        } else if (st.phase === "pitch" || st.phase === "bat") {
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(515, 462, 9, 0, 6.3);
          ctx.fill();
          ctx.strokeStyle = "#c44b32";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(515, 462, 9, 0.5, 2.4);
          ctx.stroke();
        }
        if (st.phase === "final") {
          round(ctx, 180, 220, 600, 220, 18, "#0d2748");
          ctx.fillStyle = "#ffd23f";
          ctx.font = "800 36px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("FINAL", 480, 280);
          ctx.fillStyle = "#fff";
          ctx.font = "700 24px Trebuchet MS, sans-serif";
          var finalLine = S.clubName(clubOf(st.clubId)) + " " + st.home + "    " + S.clubName(clubOf(st.oppId)) + " " + st.away;
        S.fitText(ctx, finalLine, 540, 24, 12, "700");
        ctx.fillText(finalLine, 480, 330);
          ctx.font = "700 18px Trebuchet MS, sans-serif";
          ctx.fillText("NEXT", 480, 390);
        }
        if (st.phase === "replay") {
          round(ctx, 230, 80, 500, 54, 12, "#0d2748");
          ctx.fillStyle = "#ffd23f";
          ctx.font = "800 28px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("REPLAY  ·  HOME RUN", 480, 114);
          round(ctx, 760, 520, 160, 52, 14, "#ffd23f");
          ctx.fillStyle = "#0d2748";
          ctx.font = "800 22px Trebuchet MS, sans-serif";
          ctx.fillText("NEXT", 840, 552);
        }
      }
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#0d2748";
      ctx.fillRect(0, 0, 960, 62);
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 20px Trebuchet MS, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(st.phase === "teams" ? "PICK YOUR CLUB" : "INNING " + st.inning + "  " + (st.half === "top" ? "TOP" : "BOT"), 16, 24);
      ctx.textAlign = "right";
      var barTags = hudColors(st);
      var homeBar = barTags.home.short + " " + st.home;
      var awayBar = barTags.away.short + " " + st.away;
      ctx.font = "800 16px Trebuchet MS, sans-serif";
      var homeBarW = ctx.measureText(homeBar).width + 16;
      var awayBarW = ctx.measureText(awayBar).width + 16;
      round(ctx, 944 - awayBarW - homeBarW - 8, 8, homeBarW, 22, 8, barTags.home.fill);
      ctx.fillStyle = barTags.home.ink;
      ctx.textAlign = "center";
      ctx.fillText(homeBar, 944 - awayBarW - 8 - homeBarW / 2, 24);
      round(ctx, 944 - awayBarW, 8, awayBarW, 22, 8, barTags.away.fill);
      ctx.fillStyle = barTags.away.ink;
      ctx.fillText(awayBar, 944 - awayBarW / 2, 24);
      ctx.textAlign = "left";
      ctx.fillStyle = "#fff";
      ctx.font = "700 16px Trebuchet MS, sans-serif";
      ctx.fillText("B " + st.balls + "   S " + st.strikes + "   OUT " + st.outs, 16, 48);
      if (st.msg && st.msgT > 0 && st.phase !== "final" && st.phase !== "replay" && st.phase !== "teams") pill(ctx, st.msg);
    }

    function syncTouchPad(st) {
      var doc = root.document;
      if (!doc || !doc.body || !doc.body.classList.contains("touch")) return;
      var pad = doc.querySelector("#mg .mg-pad");
      if (!pad) return;
      var mode = st.phase === "pitch" ? "pitch" : st.phase === "bat" ? "bat" : st.phase === "live" ? "live" : (st.phase === "teams" || st.phase === "opp") ? "teams" : "next";
      var want = mode === "pitch" ? "▲|◀|▶|▼|Pitch" : mode === "bat" ? "▲|◀|▶|▼|Power|Swing" : mode === "live" ? "▲|◀|▶|▼|Switch|Throw" : mode === "teams" ? "◀|▶|Play" : "Next";
      var have = Array.prototype.map.call(pad.querySelectorAll("button"), function (b) { return b.textContent; }).join("|");
      if (have === want) return;
      function btn(key, label, wide) {
        return '<button data-k="' + key + '"' + (wide ? ' class="wide"' : "") + ">" + label + "</button>";
      }
      var html;
      if (mode === "pitch") html = '<div class="pad-side left">' + btn("up", "▲") + btn("left", "◀") + btn("right", "▶") + btn("down", "▼") + '</div><div class="pad-side right">' + btn("action", "Pitch", true) + "</div>";
      else if (mode === "bat") html = '<div class="pad-side left">' + btn("up", "▲") + btn("left", "◀") + btn("right", "▶") + btn("down", "▼") + '</div><div class="pad-side right">' + btn("n6", "Power") + btn("action", "Swing", true) + "</div>";
      else if (mode === "live") html = '<div class="pad-side left">' + btn("up", "▲") + btn("left", "◀") + btn("right", "▶") + btn("down", "▼") + '</div><div class="pad-side right">' + btn("b", "Switch") + btn("action", "Throw", true) + "</div>";
      else if (mode === "teams") html = '<div class="pad-side left">' + btn("left", "◀") + btn("right", "▶") + '</div><div class="pad-side right">' + btn("action", "Play", true) + "</div>";
      else html = '<div class="pad-side right">' + btn("action", "Next", true) + "</div>";
      pad.classList.remove("grid");
      pad.innerHTML = html;
      pad.classList.add("on", "ball");
    }

    function setTitle(st) {
      var title = root.document && root.document.querySelector("#mg .mg-title");
      if (title && st) { var pkt = S.ballpark ? " (" + S.ballpark(st.clubId).park + ")" : ""; title.textContent = "\u26BE " + S.club(st.clubId).short + " vs " + S.club(st.oppId).short + pkt; }
    }

    function pose(g, kind) {
      var st = g.sim && g.sim.kind === "ballgame" ? g.sim : create({ seed: 4, team: "gulls", visitor: "gladiators" });
      if (g.sim && g.sim.kind !== "ballgame") g.sim = st;
      setTitle(st);
      if (kind === "teams") { st.phase = "teams"; st.msgT = 0; return st; }
      if (kind === "opp") { st.phase = "opp"; st.autoOppId = nearestOpp(st.clubId || "gulls"); st.msgT = 0; return st; }
      st.clubId = "gulls";
      st.oppId = "gladiators";
      st.inning = 2;
      st.home = 1;
      st.away = 0;
      if (kind === "pitch") { st.half = "top"; freshPA(st); st.windT = 0.22; st.pitchT = 0; st.u = 0; st.msg = "FASTBALL"; st.msgT = 0.8; st.poseFreeze = true; syncTouchPad(st); return st; }
      if (kind === "bat") { st.half = "bot"; freshPA(st); st.windT = 0.5; st.pitchT = st.dur * 0.92; st.u = 0.92; st.swung = true; st.msg = "SWING"; st.msgT = 0.8; st.poseFreeze = true; syncTouchPad(st); return st; }
      if (kind === "fly" || kind === "run") {
        st.half = "bot";
        st.bases = kind === "run" ? [false, true, false] : [false, false, false];
        st.preBases = st.bases.slice();
        putInPlay(st, kind === "run" ? "single" : "fly");
        if (kind === "fly") st.bases = [true, false, false];
        st.ball.t = st.ball.ft * 0.45;
        st.trail = [];
        for (var ti = 0; ti < 10; ti++) {
          var u = (ti / 9) * 0.5;
          st.trail.push({ x: st.land.x * u, y: st.land.y * u });
        }
        st.msgT = 1.2;
        syncTouchPad(st);
        return st;
      }
      if (kind === "final") {
        st.phase = "final";
        st.inning = 3;
        st.home = 2;
        st.away = 1;
        st.msg = "FINAL";
        st.cam = "pitch";
        syncTouchPad(st);
        return st;
      }
      if (kind === "park") {
        st.half = "top";
        st.phase = "park";
        st.cam = "park";
        st.msgT = 0;
        st.poseFreeze = true;
        syncTouchPad(st);
        return st;
      }
      if (kind === "crowd") {
        st.half = "top";
        st.phase = "crowd";
        st.cam = "crowd";
        st.msgT = 0;
        st.windT = 0.2;
        st.poseFreeze = true;
        syncTouchPad(st);
        return st;
      }
      if (kind === "replay") {
        st.phase = "replay";
        st.cam = "follow";
        st.playKind = "hr";
        st.land = { x: 20, y: 300 };
        st.ball = { x: 20, y: 300, t: 0.6, ft: 1, air: true };
        st.trail = [];
        for (var ti = 0; ti < 12; ti++) st.trail.push({ x: -10 + ti * 4, y: 20 + (ti / 11) * 280 });
        st.msg = "HOME RUN";
        st.msgT = 0;
        st.replayT = 0.2;
      }
      syncTouchPad(st);
      return st;
    }

    root.CABallpark = { crowdCanvas: crowdCanvas, drawCrowd: drawCrowd, dispose: dispose };
    root.CABallgame = {
      create: create,
      step: step,
      draw: draw,
      pose: pose,
      ballWorld: ballWorld,
      scriptHit: function (st, kind) {
        st.half = st.half || "bot";
        st.camEye = null;
        putInPlay(st, kind || "fly");
        aimCam(st, 1 / 60);
        return st;
      },
      screenName: function (st) {
        return S.clubName(clubOf(st.clubId)) + " " + (st.home || 0) + "  ·  " + S.clubName(clubOf(st.oppId)) + " " + (st.away || 0);
      },
      dispose: dispose,
      syncTouchPad: syncTouchPad,
      RATINGS: RATINGS,
      overall: overall,
      nearestOpp: nearestOpp,
      hudColors: hudColors,
      kitOf: kitOf,
      INNINGS: INNINGS,
      chrome: chrome,
      spriteBoxes: function (st) {
        if (!st || !st.fielders) return [];
        return st.fielders.map(function (f) {
          var s = worldToScreen(f);
          return { left: s.x - 18, right: s.x + 18, top: s.y - 32, bottom: s.y + 22, id: f.id };
        });
      },
      init: function (n) {
        installBallparkDispose();
        if (n) {
          n._bgDisposed = false;
          n._bgLifecycle = createLifecycle(n, {
            tag: "ballgame-core",
            onDispose: function (host) {
              if (host && typeof host._bgKeyCleanup === "function") {
                host._bgKeyCleanup();
                host._bgKeyCleanup = null;
              }
              if (host) host._bgDisposed = true;
              CROWD = null;
              CROWD_KEY = "";
              fieldSlot.img = null;
              pitchSlot.img = null;
              if (root.CABallpark3D && typeof root.CABallpark3D.dispose === "function") root.CABallpark3D.dispose();
              if (root.CASportsStadium && typeof root.CASportsStadium.dispose === "function") root.CASportsStadium.dispose();
              var cur = host && host.sim ? host.sim : null;
              if (cur) {
                cur.camEye = null;
                cur.camAt = null;
              }
            }
          });
        }
        if (S && S.installPhoneHud) S.installPhoneHud();
      },
      update: function (n, dt, input) {
        if (isPaused()) return;
        dt = clampDt(dt);
        var st = n.sim;
        if (!st) return;
        var before = st.home || 0;
        step(st, dt, input);
        var after = st.home || 0;
        if (after > before && n.add) n.add(after - before, 480, 150, st.msg, "#ffd23f");
        syncTouchPad(st);
        setTitle(st);
        if (st.over) {
          if ((n.score || 0) < after && n.add) n.add(after - (n.score || 0));
          n.over = true;
        }
      },
      freshPA: freshPA,
      nextPitch: nextPitch,
      impl: "core"
    };
    return root.CABallgame;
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
    installBallparkDispose: installBallparkDispose,
    installFieldGoal: installFieldGoal,
    installGridiron: installGridiron,
    installHomeRun: installHomeRun,
    installBallgame: installBallgame
  };
  if (isCore()) hookBallparkCanvases();
})(typeof window !== "undefined" ? window : globalThis);
