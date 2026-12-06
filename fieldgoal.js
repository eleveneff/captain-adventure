/* Field Goal Kicker — aim, power, wind, difficulty, and a last-second kick. */
(function (root) {
  var S = root.CASports;
  var DIFF = {
    easy: { aim: 1.7, power: 1.05, window: 0.48, wind: 0.22 },
    normal: { aim: 2.6, power: 1.45, window: 0.36, wind: 0.35 },
    hard: { aim: 3.3, power: 1.85, window: 0.26, wind: 0.5 }
  };

  function create(opts) {
    opts = opts || {};
    var name = DIFF[opts.diff] ? opts.diff : "easy";
    return {
      rand: S.rng(opts.seed == null ? 1 : opts.seed),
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
      openHard: false
    };
  }

  function freshWind(st) {
    st.wind = (st.rand() * 2 - 1) * (st.diff.wind + st.made * 0.04);
  }

  function step(st, dt, input, clock) {
    input = input || {};
    var hit = input.hit || {};
    if ((input.held || {}).d) { /* D stays unused. */ }
    if (st.over) return;
    S.press(st.buf, { hit: hit }, ["action"]);
    S.decay(st.buf, dt);
    st.msgT = Math.max(0, st.msgT - dt);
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
      if (S.take(st.buf, "action")) { st.phase = "power"; st.t = 0; st.msg = "LOCK THE POWER"; S.audio.blip(700, 0.05, "square"); }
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
      if (st.flight > 1.15) {
        st.phase = "result";
        st.t = 0.9;
        st.kick++;
        if (st.good) {
          st.made++;
          var pts = 3 + (st.dist >= 40 ? 1 : 0) + (st.lastSecond ? 1 : 0);
          st.score += pts;
          st.msg = st.lastSecond ? "LAST SECOND! +" + pts : "GOOD! +" + pts;
          st.dist = Math.min(55, st.dist + 5);
          S.audio.blip(840, 0.14, "triangle");
        } else {
          st.msg = "NO GOOD";
          S.audio.blip(180, 0.12, "sawtooth");
        }
        st.msgT = 0.9;
        if (st.kick >= 10) st.over = true;
      }
      return;
    }
    if (st.phase === "result") {
      st.t -= dt;
      if (st.t <= 0 && !st.over) {
        st.phase = "aim";
        st.t = 0;
        st.wind = 0;
        freshWind(st);
        st.msg = st.lastSecond ? "LAST SECOND — LOCK AIM" : "LOCK THE AIM";
      }
    }
  }

  function kick(st) {
    var need = 0.35 + (st.dist - 20) / 35 * 0.5;
    var fx = st.aim + st.wind * 0.55;
    st.good = st.pow >= need && Math.abs(fx) < st.diff.window;
    st.phase = "flight";
    st.flight = 0;
    st.fx = fx;
    S.audio.blip(420, 0.08, "square");
  }

  function circ(ctx, x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 6.2832);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function draw(st, ctx) {
    /* Restored behind-the-kicker camera from the v4 stadium scene. */
    var sky = ctx.createLinearGradient(0, 0, 0, 220);
    sky.addColorStop(0, "#1d3a6b");
    sky.addColorStop(1, "#6fb6ff");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 960, 220);
    ctx.fillStyle = "#29467a";
    ctx.fillRect(0, 150, 960, 70);
    var crowd = ["#ffcc33", "#fff", "#ff6b6b", "#5ad1ff"];
    for (var d = 0; d < 60; d++) circ(ctx, 10 + d * 16, 165 + (d % 3) * 14, 5, crowd[d % 4]);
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
    var scale = 1.4 - (st.dist - 20) / 35 * 0.8;
    var half = 130 * scale * 0.36 / 0.42;
    var aimScale = 1.6 * 0.42 / 0.36;
    var base = 225;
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
    var clock = (st.t || 0) + (st.flight || 0);
    ctx.fillStyle = "#fff";
    ctx.font = "700 24px Trebuchet MS, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText((st.wind < 0 ? "\u2B05 " : "\u27A1 ") + Math.round(Math.abs(st.wind) * 20) + " mph", 24, 188);
    ctx.fillStyle = "#ff4b4b";
    ctx.beginPath();
    ctx.moveTo(130, 196);
    ctx.lineTo(130 + st.wind * 120, 206 + Math.sin(clock * 8) * 4);
    ctx.lineTo(130, 218);
    ctx.fill();
    ctx.fillStyle = "#ddd";
    ctx.fillRect(126, 192, 4, 60);
    var need = 0.35 + (st.dist - 20) / 35 * 0.5;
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
    var bx = 480;
    var by = 520;
    var ballScale = 1;
    if (st.phase === "flight" || st.phase === "result") {
      var along = st.phase === "flight" ? Math.min(1, st.flight / 1.15) : 1;
      var goalX = 480 + (st.fx || 0) * half * aimScale * (st.pow < need ? 0.6 : 1);
      var goalY = st.pow < need ? base + 10 : base - 120 * scale;
      bx = 480 + (goalX - 480) * along;
      by = 520 + (goalY - 520) * along - Math.sin(along * Math.PI) * (st.pow < need ? 120 : 200);
      ballScale = 1 - 0.75 * along;
    }
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(st.phase === "flight" ? clock * 12 : 0);
    ctx.scale(ballScale, ballScale);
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
    /* Captain, seen from behind, in the old camera spot. */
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
    ctx.font = "700 18px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText(st.lastSecond ? "LAST SECOND — LOCK AIM, THEN POWER" : "LOCK AIM, THEN POWER", 16, 56);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffd23f";
    ctx.fillText(st.dist + " YARDS", 944, 30);
    ctx.fillStyle = "#fff";
    ctx.font = "700 16px Trebuchet MS, sans-serif";
    ctx.fillText(st.diffName.toUpperCase() + "   MADE " + st.made, 944, 54);
    if (st.msg && st.msgT > 0) {
      ctx.font = "800 36px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd23f";
      ctx.fillText(st.msg, 480, 120);
    }
  }

  function pose(g, kind) {
    var st = g.sim;
    if (kind === "kick") {
      st.phase = "flight";
      st.flight = 0.55;
      st.good = true;
      st.aim = 0.1;
      st.fx = 0.05;
      st.msg = "GOOD!";
      st.msgT = 2;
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
    keys: "<kbd>Space</kbd> lock aim, then lock power \u00b7 <kbd>5</kbd> level \u00b7 10 kicks",
    pad: [["n5", "Level"], ["action", "Kick", 1]],
    tapAction: true,
    endTitle: function (n) { return n >= 25 ? "All-Pro kicker!" : "Nice kicking, Captain!"; },
    init: function (n) {
      var save = null;
      try { save = root.CaptainAdventure && root.CaptainAdventure.state(); } catch (e) {}
      var arc = save ? S.ensureArcade(save) : { diff: {}, open: {} };
      var diff = (arc.diff && arc.diff.football) || "easy";
      var open = (arc.open && arc.open.football) || {};
      if (diff === "hard" && !open.hard) diff = open.normal ? "normal" : "easy";
      if (diff === "normal" && !open.normal) diff = "easy";
      n.sim = create({ diff: diff, seed: (Math.random() * 1e9) | 0 });
      n.sim.openNormal = !!open.normal;
      n.sim.openHard = !!open.hard;
      freshWind(n.sim);
      S.audio.startMusic();
    },
    update: function (n, dt, input) {
      var st = n.sim;
      if (!st) return;
      if (root.document && root.document.getElementById("mg")) root.document.getElementById("mg").classList.remove("uniform");
      var before = st.score;
      var prev = st.diffName;
      step(st, dt, input, n.left);
      if (st.score !== before) n.add(st.score - before, 480, 140, st.msg, "#ffd23f");
      if (st.msg && st.msg.indexOf("GOOD") === 0 && n.burst) n.burst(520, 220, ["#ffd23f", "#fff"], 16);
      if (st.over) {
        n.over = true;
        if (!st._noted) { st._noted = true; S.noteFinish("football", st.made >= 3, st.score >= 25); }
      }
      if (prev !== st.diffName) {
        try { S.ensureArcade(root.CaptainAdventure.state()).diff.football = st.diffName; } catch (e) {}
      }
    },
    draw: function (n, ctx) { if (n.sim) draw(n.sim, ctx); },
    drawIdle: function (ctx) { var st = create({ seed: 1 }); freshWind(st); draw(st, ctx); },
    attract: function (ctx, dt) { draw(create({ seed: 2 }), ctx); },
    debugPose: function (n, kind) { if (n && n.sim) pose(n, kind); }
  };

  root.CAFieldGoal = { game: game, create: create, step: step, kick: kick, DIFF: DIFF, freshWind: freshWind };
})(typeof window !== "undefined" ? window : globalThis);
