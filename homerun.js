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
      seen: {}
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
      st.view = "outfield";
      st.fly = 0.94;
      st.feet = 428;
      st.freeze = 4 / 60;
      st.wantShake = true;
      S.audio.blip(880, 0.16, "square");
    } else if (q === "good") {
      st.score += 1;
      st.outs++;
      st.msg = "BASE HIT — OUT";
      st.view = "outfield";
      st.fly = 0.32;
      st.feet = 286;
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
    if (st.phase === "mode") return;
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
  function drawFielder(ctx, x, y, scale, jersey, num) {
    var kit = jersey && jersey.primary ? jersey : { primary: jersey, helmet: jersey, pants: "#f8fafc", number: "#ffffff" };
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 10 * scale, 4 * scale, 0, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = kit.pants;
    ctx.beginPath();
    ctx.ellipse(x - 4 * scale, y - 4 * scale, 4 * scale, 7 * scale, 0.1, 0, 6.3);
    ctx.ellipse(x + 4 * scale, y - 4 * scale, 4 * scale, 7 * scale, -0.1, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = kit.primary;
    round(ctx, x - 8 * scale, y - 22 * scale, 16 * scale, 18 * scale, 4, kit.primary);
    ctx.fillStyle = kit.helmet || kit.primary;
    ctx.beginPath();
    ctx.arc(x, y - 28 * scale, 7 * scale, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(x - 7 * scale, y - 28 * scale, 14 * scale, 3 * scale);
    ctx.fillStyle = "#f0d2b0";
    ctx.beginPath();
    ctx.arc(x, y - 26 * scale, 5 * scale, 0, 6.3);
    ctx.fill();
    if (num != null) {
      ctx.font = "800 " + Math.max(8, 10 * scale) + "px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 2;
      ctx.strokeStyle = inkStroke(kit.number);
      ctx.strokeText(String(num), x, y - 14 * scale);
      ctx.fillStyle = kit.number || "#ffffff";
      ctx.fillText(String(num), x, y - 14 * scale);
    }
  }
  function drawBall(ctx, x, y, r) {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = "#d82800";
    ctx.lineWidth = Math.max(2, r * 0.18);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0.5, 2.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 3.6, 5.6);
    ctx.stroke();
  }
  function drawPlateView(st, ctx) {
    var kits = uniforms(st);
    var opp = kits.field;
    var mine = kits.batter;
    ctx.fillStyle = "#7ec8ea";
    ctx.fillRect(0, 36, 960, 90);
    ctx.fillStyle = "#20205c";
    ctx.fillRect(0, 36, 960, 78);
    if (root.CABallpark) root.CABallpark.drawCrowd(ctx, { seatRand: S.rng(0xB411) }, 36, 78);
    else {
      var crowd = ["#fc9838", "#fcfcfc", "#d82800", "#f8d878", "#3cbcfc"];
      for (var i = 0; i < 180; i++) {
        ctx.fillStyle = crowd[i % 5];
        ctx.fillRect((i * 23) % 960, 44 + (i % 5) * 12, 8, 8);
      }
    }
    ctx.fillStyle = "#16324f";
    ctx.fillRect(0, 114, 960, 26);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(0, 114, 960, 4);
    ctx.fillStyle = "#fff";
    ctx.font = "700 16px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("380 FT", 480, 128);
    ctx.fillStyle = "#1a8a40";
    ctx.fillRect(0, 140, 960, 460);
    for (var stripe = 0; stripe < 14; stripe++) {
      ctx.fillStyle = stripe % 2 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.06)";
      ctx.fillRect(stripe * 70, 140, 35, 460);
    }
    ctx.fillStyle = "#c4a574";
    ctx.beginPath();
    ctx.ellipse(480, 530, 230, 64, 0, 0, 6.3);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(480, 248, 90, 26, 0, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(430, 500);
    ctx.lineTo(40, 150);
    ctx.moveTo(530, 500);
    ctx.lineTo(920, 150);
    ctx.stroke();
    /* fielders, small in the distance, facing home */
    drawFielder(ctx, 480, 168, 0.7, opp, 8);
    drawFielder(ctx, 300, 200, 0.75, opp, 9);
    drawFielder(ctx, 660, 200, 0.75, opp, 6);
    drawFielder(ctx, 390, 250, 0.85, opp, 4);
    drawFielder(ctx, 570, 250, 0.85, opp, 5);
    drawFielder(ctx, 250, 310, 0.95, opp, 3);
    drawFielder(ctx, 710, 310, 0.95, opp, 2);
    /* mound and pitcher facing the camera */
    ctx.fillStyle = "#a56b3c";
    ctx.beginPath();
    ctx.ellipse(480, 248, 46, 16, 0, 0, 6.3);
    ctx.fill();
    var arm = st.phase === "wind" ? -0.6 - Math.min(1, st.windT / WIND) * 2.2 : 0.9;
    ctx.fillStyle = opp.pants;
    ctx.beginPath();
    ctx.ellipse(468, 236, 8, 12, 0.15, 0, 6.3);
    ctx.ellipse(492, 236, 8, 12, -0.15, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = opp.primary;
    round(ctx, 456, 200, 48, 40, 8, opp.primary);
    ctx.fillStyle = opp.secondary;
    ctx.fillRect(456, 214, 48, 6);
    ctx.font = "800 14px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3;
    ctx.strokeStyle = inkStroke(opp.number);
    ctx.strokeText("1", 480, 222);
    ctx.fillStyle = opp.number;
    ctx.fillText("1", 480, 222);
    ctx.fillStyle = "#f0d2b0";
    ctx.beginPath();
    ctx.arc(480, 188, 16, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = opp.helmet;
    ctx.beginPath();
    ctx.arc(480, 188, 16, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(464, 186, 32, 5);
    ctx.fillStyle = "#1a120c";
    ctx.fillRect(472, 184, 4, 4);
    ctx.fillRect(486, 184, 4, 4);
    ctx.strokeStyle = "#f0d2b0";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(498, 214);
    ctx.lineTo(498 + Math.sin(arm) * 28, 214 - Math.abs(Math.cos(arm)) * 26);
    ctx.stroke();
    ctx.fillStyle = "#6b3a1f";
    ctx.beginPath();
    ctx.arc(498 + Math.sin(arm) * 28, 214 - Math.abs(Math.cos(arm)) * 26, 7, 0, 6.3);
    ctx.fill();
    /* home plate and the two boxes */
    ctx.strokeStyle = "rgba(255,255,255,.85)";
    ctx.lineWidth = 3;
    ctx.strokeRect(300, 470, 150, 90);
    ctx.strokeRect(510, 470, 150, 90);
    ctx.fillStyle = "#f4f4f4";
    ctx.beginPath();
    ctx.moveTo(460, 530);
    ctx.lineTo(500, 530);
    ctx.lineTo(500, 548);
    ctx.lineTo(480, 566);
    ctx.lineTo(460, 548);
    ctx.closePath();
    ctx.fill();
    /* catcher wears the fielding club, low, between us and the plate */
    ctx.fillStyle = opp.pants;
    ctx.beginPath();
    ctx.ellipse(468, 524, 8, 10, 0.2, 0, 6.3);
    ctx.ellipse(492, 524, 8, 10, -0.2, 0, 6.3);
    ctx.fill();
    round(ctx, 452, 500, 56, 28, 8, opp.primary);
    ctx.fillStyle = opp.number;
    ctx.font = "800 12px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("2", 480, 514);
    ctx.fillStyle = "#f0d2b0";
    ctx.beginPath();
    ctx.arc(480, 492, 12, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = opp.helmet;
    ctx.beginPath();
    ctx.arc(480, 490, 13, Math.PI, 0);
    ctx.fill();
    /* batter large, in the left-hand box, beside the plate */
    var sw = st.swung ? 1.2 : -0.7;
    ctx.fillStyle = mine.pants;
    ctx.beginPath();
    ctx.ellipse(348, 500, 12, 18, 0.12, 0, 6.3);
    ctx.ellipse(384, 500, 12, 18, -0.12, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = mine.primary;
    round(ctx, 330, 430, 70, 78, 12, mine.primary);
    ctx.fillStyle = mine.secondary;
    ctx.fillRect(330, 458, 70, 8);
    ctx.font = "800 16px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3;
    ctx.strokeStyle = inkStroke(mine.number);
    ctx.strokeText("7", 365, 448);
    ctx.fillStyle = mine.number;
    ctx.fillText("7", 365, 448);
    ctx.fillStyle = "#f0d2b0";
    ctx.beginPath();
    ctx.arc(365, 404, 22, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = mine.helmet;
    ctx.beginPath();
    ctx.arc(365, 400, 26, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(339, 398, 52, 8);
    ctx.strokeStyle = "#503000";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(390, 470);
    ctx.lineTo(390 + Math.sin(sw) * 90, 470 - Math.cos(sw) * 70);
    ctx.stroke();
    if (st.phase === "pitch" || (st.phase === "result" && st.view !== "outfield" && st.result !== "take")) {
      var depth = Math.min(1, Math.max(0, st.u));
      var ballX = 480 + st.bx * (30 + depth * 90);
      var ballY = 210 + depth * 300;
      var rad = 4 + depth * 18;
      drawBall(ctx, ballX, ballY, rad);
      if (st.phase === "pitch") {
        var ring = 10 + (1 - depth) * 54;
        ctx.strokeStyle = Math.abs(1 - depth) < 0.08 ? "#7dff9b" : "#fff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(480 + st.aimX * 80, 500 + st.aimY * 20, ring, 0, 6.3);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = "#ffd23f";
    ctx.lineWidth = 3;
    var mx = 480 + st.aimX * 80, my = 500 + st.aimY * 24;
    ctx.beginPath();
    ctx.moveTo(mx - 14, my); ctx.lineTo(mx + 14, my);
    ctx.moveTo(mx, my - 14); ctx.lineTo(mx, my + 14);
    ctx.stroke();
    if (st.showTell && st.phase === "wind") {
      round(ctx, 16, 158, 250, 48, 12, "#ffd23f");
      ctx.fillStyle = "#0d2748";
      ctx.font = "800 22px Trebuchet MS, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(st.tellV.toUpperCase() + "   " + st.tellH.toUpperCase(), 32, 182);
    }
  }
  function drawOutfield(st, ctx) {
    var opp = uniforms(st).field;
    ctx.fillStyle = "#8ecae6";
    ctx.fillRect(0, 36, 960, 200);
    if (root.CABallpark) root.CABallpark.drawCrowd(ctx, { seatRand: S.rng(0xB411) }, 36, 100);
    ctx.fillStyle = "#1a6b34";
    ctx.fillRect(0, 132, 960, 468);
    for (var y = 176; y < 600; y += 26) {
      ctx.fillStyle = ((y / 26) | 0) % 2 ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.07)";
      ctx.fillRect(0, y, 960, 13);
    }
    ctx.strokeStyle = "#12301f";
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(16, 196);
    ctx.quadraticCurveTo(480, 150, 944, 196);
    ctx.stroke();
    ctx.fillStyle = "#ffd23f";
    ctx.font = "800 16px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("380", 480, 178);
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
    drawBall(ctx, bx, by, 22);
    round(ctx, 700, 150, 160, 40, 10, "#ffd23f");
    ctx.fillStyle = "#0d2748";
    ctx.font = "800 22px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(st.feet + " FT", 780, 170);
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
    ctx.fillStyle = "#20205c";
    ctx.fillRect(0, 0, 960, 600);
    if (st.view === "outfield") drawOutfield(st, ctx);
    else drawPlateView(st, ctx);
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
    if (st.msg && st.msgT > 0) {
      ctx.font = "800 40px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = st.msg === "HOME RUN" ? "#ffd23f" : "#fff";
      ctx.fillText(st.msg, 480, 64);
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
    endTitle: function (n) { return n >= 10 ? "Home Run King!" : "Great swings, Captain!"; },
    init: function (n) {
      var save = null;
      try { save = root.CaptainAdventure && root.CaptainAdventure.state(); } catch (e) {}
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
      n.sim.cursor = 0;
      S.audio.startMusic();
    },
    update: function (n, dt, input) {
      var st = n.sim;
      if (!st) return;
      if (root.document && root.document.getElementById("mg")) root.document.getElementById("mg").classList.remove("uniform");
      if (st.kind === "ballgame" && root.CABallgame) { root.CABallgame.update(n, dt, input); return; }
      if (st.phase === "mode") {
        var hit = (input && input.hit) || {};
        if (hit.n1 || hit.left) st.cursor = 0;
        if (hit.n2 || hit.right) st.cursor = 1;
        if (hit.action) {
          if (st.cursor === 1 && root.CABallgame) {
            var arc = S.ensureArcade(root.CaptainAdventure.state());
            n.sim = root.CABallgame.create({
              seed: (Math.random() * 1e9) | 0,
              team: arc.ballclub || "gulls",
              visitor: arc.ballopp || "gladiators",
              diff: (arc.diff && arc.diff.ballgame) || "easy"
            });
            return;
          }
          beginWind(st);
          var derbyTitle = root.document && root.document.querySelector("#mg .mg-title");
          if (derbyTitle) derbyTitle.textContent = "\u26BE Home Run Derby";
        }
        return;
      }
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
    debugPose: function (n, kind) {
      if (!n || !n.sim) return;
      var gameKinds = { teams: 1, pitch: 1, bat: 1, fly: 1, run: 1, final: 1, replay: 1, game: 1, crowd: 1, park: 1 };
      if (gameKinds[kind] && root.CABallgame) { n.sim = root.CABallgame.pose(n, kind === "game" ? "teams" : kind); return; }
      pose(n, kind);
      var derbyTitle = root.document && root.document.querySelector("#mg .mg-title");
      if (derbyTitle) derbyTitle.textContent = "\u26BE Home Run Derby";
    }
  };

  root.CAHomeRun = { game: game, create: create, step: step, WINDOWS: WINDOWS, KINDS: KINDS, DURS: DURS, pose: pose, beginWind: beginWind, uniforms: uniforms };
})(typeof window !== "undefined" ? window : globalThis);
