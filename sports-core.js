/* CASportsCore — shared sports contract skeleton + Field Goal core slice (JOH-128 PR 1).
 *
 * Feature flag (legacy stays default):
 *   - Browser query param: ?sports=core  (or ?sports=legacy)
 *   - Node / runtime env:  CA_SPORTS_IMPL=core  (or window.CA_SPORTS_IMPL = "core")
 *
 * PR 1 scope: CASportsCore skeleton + Field Goal only.
 * Gridiron (PR 2) and Home Run / Ballgame (PR 3) stay on legacy until migrated.
 *
 * Strictly WebGL2 / 2D Canvas. Zero WebGPU APIs. Zero extra draw calls.
 */
(function (root) {
  "use strict";

  var MIGRATED = {
    fieldgoal: true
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
    installFieldGoal: installFieldGoal
  };
})(typeof window !== "undefined" ? window : globalThis);
