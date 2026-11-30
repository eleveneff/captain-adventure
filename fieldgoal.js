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

  function draw(st, ctx) {
    ctx.fillStyle = "#8fd0ea";
    ctx.fillRect(0, 0, 960, 360);
    ctx.fillStyle = "#2fa84f";
    ctx.fillRect(0, 360, 960, 240);
    for (var y = 360; y < 600; y += 16) {
      ctx.fillStyle = ((y / 16) | 0) % 2 ? "#36b85a" : "#2fa84f";
      ctx.fillRect(0, y, 960, 16);
    }
    /* Posts: uprights continue above the crossbar. */
    var spread = 70 + (55 - st.dist);
    var cx = 520 + st.aim * 90 + (st.phase === "flight" || st.phase === "result" ? st.fx * 40 : 0);
    var top = 150;
    var bar = 230;
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(cx - spread, top, 8, 250);
    ctx.fillRect(cx + spread, top, 8, 250);
    ctx.fillRect(cx - spread, bar, spread * 2 + 8, 8);
    ctx.fillStyle = "#fff";
    ctx.fillRect(cx - 3, bar + 8, 6, 150);
    /* holder kneels at the spot; the kicker steps in from the left */
    function figure(x, y, jersey, leg) {
      ctx.fillStyle = "rgba(0,0,0,.25)";
      ctx.beginPath();
      ctx.ellipse(x, y + 4, 16, 5, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = jersey;
      ctx.fillRect(x - 14, y - 36, 28, 32);
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(x - 14, y - 22, 28, 5);
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath();
      ctx.arc(x, y - 48, 12, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = jersey;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x + 8, y - 8);
      ctx.lineTo(x + 8 + leg, y - 8 - Math.abs(leg) * 0.3);
      ctx.stroke();
    }
    var spotX = st.phase === "flight" ? 180 : 200;
    figure(spotX + 28, 455, "#1e5fa8", 0);
    figure(spotX - 36, 430, "#1e5fa8", st.phase === "flight" ? 28 : 8);
    /* ball */
    var by = st.phase === "flight" ? 420 - Math.sin(Math.min(1, st.flight) * Math.PI) * 220 : 455;
    var bx = st.phase === "flight" ? 180 + st.flight * (cx - 180) : spotX;
    ctx.fillStyle = "#8b4513";
    ctx.beginPath();
    ctx.ellipse(bx, by, 16, 10, 0, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by);
    ctx.lineTo(bx + 8, by);
    ctx.stroke();
    /* wind flag, shape plus the word */
    var wx = 860;
    ctx.strokeStyle = "#5a4030";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(wx, 300);
    ctx.lineTo(wx, 150);
    ctx.stroke();
    ctx.fillStyle = st.wind >= 0 ? "#d82828" : "#1e5fa8";
    ctx.beginPath();
    ctx.moveTo(wx, 160);
    ctx.lineTo(wx + st.wind * 80, 190);
    ctx.lineTo(wx, 215);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#0d2748";
    ctx.font = "800 16px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("WIND", wx, 240);
    /* aim needle */
    if (st.phase === "aim" || st.phase === "power") {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(180, 500);
      ctx.lineTo(180 + st.aim * 80, 430);
      ctx.stroke();
    }
    if (st.phase === "power" || st.phase === "flight") {
      ctx.fillStyle = "#0d2748";
      ctx.fillRect(40, 250, 28, 200);
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(44, 446 - st.pow * 180, 20, st.pow * 180);
      ctx.fillStyle = "#7dff9b";
      var need = 0.35 + (st.dist - 20) / 35 * 0.5;
      ctx.fillRect(40, 446 - (need + 0.12) * 180, 28, 6);
    }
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
