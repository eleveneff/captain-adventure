/* Home Run Derby — batter's eye, four pitches, aim, and a timing window. */
(function (root) {
  var S = root.CASports;
  var WINDOWS = {
    easy: { perfect: 5 / 60, good: 12 / 60, foul: 16 / 60 },
    normal: { perfect: 0.07, good: 0.13, foul: 0.20 },
    hard: { perfect: 3 / 60, good: 8 / 60, foul: 10 / 60 }
  };
  var DURS = { fastball: 0.75, changeup: 0.92, curve: 0.90, slider: 0.86 };
  var KINDS = ["fastball", "changeup", "curve", "slider"];
  var WIND = 0.9;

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
      msg: "",
      msgT: 0,
      opp: opts.opp || 6,
      wantShake: false,
      over: false,
      forceKind: opts.forceKind || null,
      seen: {}
    };
    beginWind(st);
    return st;
  }

  function beginWind(st) {
    st.phase = "wind";
    st.windT = 0;
    st.pitchT = 0;
    st.swung = false;
    st.queued = false;
    st.power = false;
    st.result = null;
    st.wasFoul = false;
    st.coyote = 0;
    st.u = 0;
    var roll = st.rand();
    var kind = st.forceKind || (roll < 0.30 ? "fastball" : roll < 0.55 ? "changeup" : roll < 0.78 ? "curve" : "slider");
    st.kind = kind;
    st.seen[kind] = true;
    st.dur = DURS[kind];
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
    var scale = st.power ? 0.7 : 1;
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
    st.resultT = q === "perfect" ? 1.15 : 0.75;
    if (q === "perfect") {
      st.hr++;
      st.score += 4;
      st.msg = "HOME RUN";
      st.freeze = 4 / 60;
      st.wantShake = true;
      S.audio.blip(880, 0.16, "square");
    } else if (q === "good") {
      st.score += 1;
      st.outs++;
      st.msg = "BASE HIT — OUT";
      S.audio.blip(620, 0.1, "triangle");
    } else if (q === "foul") {
      st.outs++;
      st.msg = "FOUL — OUT";
      S.audio.blip(240, 0.1, "square");
    } else {
      st.outs++;
      st.msg = "MISS — OUT";
      S.audio.blip(160, 0.12, "sawtooth");
    }
    st.msgT = 1;
    if (st.outs >= 3) st.over = true;
  }

  function step(st, dt, input) {
    input = input || {};
    var held = input.held || {};
    var hit = input.hit || {};
    if (held.d) { /* D stays unused. */ }
    if (st.over) return;
    if (st.freeze > 0) { st.freeze -= dt; return; }
    S.press(st.buf, { hit: hit }, ["action"]);
    S.decay(st.buf, dt);
    st.msgT = Math.max(0, st.msgT - dt);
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

  function draw(st, ctx) {
    ctx.fillStyle = "#20205c";
    ctx.fillRect(0, 0, 960, 140);
    var crowd = ["#fc9838", "#fcfcfc", "#d82800", "#f8d878", "#3cbcfc"];
    for (var i = 0; i < 160; i++) ctx.fillStyle = crowd[i % 5], ctx.fillRect((i * 29) % 960, 16 + (i % 6) * 16, 10, 10);
    ctx.fillStyle = "#00a844";
    ctx.fillRect(0, 140, 960, 460);
    ctx.fillStyle = "#c87c3c";
    ctx.beginPath();
    ctx.moveTo(480, 520);
    ctx.lineTo(760, 250);
    ctx.lineTo(480, 160);
    ctx.lineTo(200, 250);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#00b84c";
    ctx.beginPath();
    ctx.moveTo(480, 470);
    ctx.lineTo(680, 270);
    ctx.lineTo(480, 190);
    ctx.lineTo(280, 270);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#1e5fa8";
    ctx.fillRect(0, 168, 960, 28);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(0, 168, 960, 4);
    ctx.fillStyle = "#fff";
    ctx.font = "700 16px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("380 FT", 480, 188);
    ctx.fillStyle = "#c87c3c";
    ctx.beginPath();
    ctx.ellipse(480, 250, 34, 12, 0, 0, 6.3);
    ctx.fill();
    /* pitcher */
    var arm = st.phase === "wind" ? -0.4 - Math.min(1, st.windT / WIND) * 2.4 : 0.8;
    ctx.fillStyle = S.OPPONENTS[st.opp % 7].jersey;
    ctx.fillRect(456, 210, 48, 36);
    ctx.fillStyle = "#f0d2b0";
    ctx.beginPath();
    ctx.arc(480, 200, 14, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = "#503000";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(500, 224);
    ctx.lineTo(500 + Math.sin(arm) * 36, 224 + Math.cos(arm) * 28);
    ctx.stroke();
    if (st.showTell && st.phase === "wind") {
      ctx.fillStyle = "#0d2748";
      round(ctx, 700, 40, 220, 90, 12, "#ffd23f");
      ctx.fillStyle = "#0d2748";
      ctx.font = "800 22px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(st.tellV.toUpperCase() + "  " + st.tellH.toUpperCase(), 810, 78);
      ctx.beginPath();
      var ax = st.tellH === "in" ? 760 : 860;
      var ay = st.tellV === "high" ? 52 : 100;
      ctx.moveTo(810, 86);
      ctx.lineTo(ax, ay);
      ctx.strokeStyle = "#0d2748";
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    if (st.phase === "pitch" || (st.phase === "result" && st.result !== "take")) {
      var depth = Math.min(1, st.u);
      var ballX = 480 + st.bx * 70 * depth;
      var ballY = 230 + depth * 250;
      var r = 4 + depth * 10;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(ballX, ballY, r, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "#d82800";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ballX, ballY, r * 0.7, 0.4, 2.2);
      ctx.stroke();
      if (st.phase === "pitch") {
        var ring = 8 + (1 - Math.min(1, st.u)) * 70;
        ctx.strokeStyle = Math.abs(1 - st.u) < 0.08 ? "#7dff9b" : "#fff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(480 + st.aimX * 70, 470, ring, 0, 6.3);
        ctx.stroke();
      }
    }
    /* aim mark */
    ctx.strokeStyle = "#ffd23f";
    ctx.lineWidth = 3;
    var mx = 480 + st.aimX * 70, my = 470 + st.aimY * 40;
    ctx.beginPath();
    ctx.moveTo(mx - 12, my); ctx.lineTo(mx + 12, my);
    ctx.moveTo(mx, my - 12); ctx.lineTo(mx, my + 12);
    ctx.stroke();
    /* batter */
    ctx.fillStyle = "#1e5fa8";
    ctx.fillRect(250, 470, 46, 40);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(250, 486, 46, 6);
    ctx.beginPath();
    ctx.arc(273, 452, 16, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = "#503000";
    ctx.lineWidth = 7;
    var sw = st.swung ? 1.4 : -0.8;
    ctx.beginPath();
    ctx.moveTo(290, 490);
    ctx.lineTo(290 + Math.sin(sw) * 70, 490 - Math.cos(sw) * 50);
    ctx.stroke();
    ctx.fillStyle = "#0d2748";
    ctx.fillRect(0, 0, 960, 36);
    ctx.fillStyle = "#ffd23f";
    ctx.font = "800 20px Trebuchet MS, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("HOME RUN DERBY", 12, 24);
    ctx.textAlign = "right";
    ctx.fillStyle = "#fff";
    ctx.font = "700 16px Trebuchet MS, sans-serif";
    ctx.fillText(st.diffName.toUpperCase() + "   OUTS " + st.outs + "   HR " + st.hr, 948, 24);
    if (st.msg && st.msgT > 0) {
      ctx.font = "800 42px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = st.msg === "HOME RUN" ? "#ffd23f" : "#fff";
      ctx.fillText(st.msg, 480, 120);
    }
    var opp = S.OPPONENTS[st.opp % 7];
    ctx.font = "700 16px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#fff";
    ctx.textAlign = "left";
    ctx.fillText("VS " + opp.short, 16, 210);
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
      resolveSwing(st);
      if (kind === "hr") {
        st.result = "perfect";
        st.msg = "HOME RUN";
        st.msgT = 2;
      } else {
        st.msg = "CONTACT";
        st.msgT = 2;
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
    endTitle: function (n) { return n >= 10 ? "Home Run King!" : "Great swings, Captain!"; },
    init: function (n) {
      var save = null;
      try { save = root.CaptainAdventure && root.CaptainAdventure.state(); } catch (e) {}
      var arc = save ? S.ensureArcade(save) : { diff: {}, open: {}, opp: {} };
      var diff = (arc.diff && arc.diff.baseball) || "easy";
      var open = (arc.open && arc.open.baseball) || {};
      if (diff === "hard" && !open.hard) diff = open.normal ? "normal" : "easy";
      if (diff === "normal" && !open.normal) diff = "easy";
      n.sim = create({ diff: diff, seed: (Math.random() * 1e9) | 0, opp: (arc.opp && arc.opp.baseball) || 6 });
      n.sim.openNormal = !!open.normal;
      n.sim.openHard = !!open.hard;
      S.audio.startMusic();
    },
    update: function (n, dt, input) {
      var st = n.sim;
      if (!st) return;
      var before = st.score;
      var hr = st.hr;
      var prev = st.diffName;
      step(st, dt, input);
      if (st.score !== before) n.add(st.score - before, 480, 150, st.msg, "#ffd23f");
      if (st.wantShake) { n.shake = Math.max(n.shake || 0, 0.11); st.wantShake = false; if (n.burst) n.burst(480, 220, ["#ffd23f", "#fff", "#ff6b6b"], 28); }
      if (st.hr > hr && n.sfx) n.sfx.good();
      if (st.over) {
        n.over = true;
        if (!st._noted) { st._noted = true; S.noteFinish("baseball", st.hr >= 3, st.score >= 10); }
      }
      if (prev !== st.diffName) {
        try { S.ensureArcade(root.CaptainAdventure.state()).diff.baseball = st.diffName; } catch (e) {}
      }
    },
    draw: function (n, ctx) { if (n.sim) draw(n.sim, ctx); },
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
    debugPose: function (n, kind) { if (n && n.sim) pose(n, kind); }
  };

  root.CAHomeRun = { game: game, create: create, step: step, WINDOWS: WINDOWS, KINDS: KINDS, pose: pose, beginWind: beginWind };
})(typeof window !== "undefined" ? window : globalThis);
