/* Three-inning baseball. Derby stays in homerun.js. Runs are not coins. */
(function (root) {
  var S = root.CASports;
  var HR = function () { return root.CAHomeRun; };
  var RATINGS = {
    gulls: { power: 3, contact: 3, speed: 3, pitch: 3, def: 3 },
    gladiators: { power: 5, contact: 2, speed: 2, pitch: 2, def: 4 },
    rockets: { power: 2, contact: 3, speed: 5, pitch: 3, def: 2 },
    outlaws: { power: 4, contact: 3, speed: 3, pitch: 2, def: 3 },
    explorers: { power: 2, contact: 5, speed: 3, pitch: 3, def: 2 },
    minutemen: { power: 3, contact: 2, speed: 2, pitch: 3, def: 5 },
    torches: { power: 2, contact: 4, speed: 4, pitch: 3, def: 2 },
    coconuts: { power: 3, contact: 2, speed: 2, pitch: 5, def: 3 }
  };
  var STEPS = [0.9, 0.95, 1, 1.06, 1.12];
  var CONTACT_MS = [-0.02, -0.01, 0, 0.012, 0.024];
  var REACT = [0.08, 0.04, 0, -0.04, -0.08];
  var INNINGS = 3;
  var CROWD = null;

  function rate(id) { return RATINGS[id] || RATINGS.gulls; }
  function idx(n) { return Math.max(0, Math.min(4, (n | 0) - 1)); }
  function mul(n) { return STEPS[idx(n)]; }

  function roster() {
    return [
      { id: "p", x: 0, y: 60 },
      { id: "c", x: 0, y: -8 },
      { id: "1b", x: 68, y: 68 },
      { id: "2b", x: 18, y: 130 },
      { id: "ss", x: -28, y: 120 },
      { id: "3b", x: -68, y: 68 },
      { id: "lf", x: -90, y: 210 },
      { id: "cf", x: 0, y: 250 },
      { id: "rf", x: 90, y: 210 }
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
      cam: "pitch"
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

  function freshPA(st) {
    st.balls = 0;
    st.strikes = 0;
    st.hold = 0;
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
    else { st.hold = 0.45; st.phase = "between"; }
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
      st.replay = { land: st.land, kind: "hr" };
      st.phase = "replay";
      st.replayT = 0;
      st.cam = "replay";
      st.msg = "HOME RUN";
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
  }

  function foul(st) {
    if (st.strikes < 2) st.strikes++;
    st.msg = "FOUL";
    st.msgT = 0.4;
    blip(st, "strike");
    st.hold = 0.25;
    st.phase = "between";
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
    }
  }

  function step(st, dt, input) {
    input = input || {};
    var held = input.held || {};
    var hit = input.hit || {};
    if (held.d) { /* D is unused. */ }
    S.press(st.buf, { hit: hit }, ["action"]);
    S.decay(st.buf, dt);
    st.msgT = Math.max(0, st.msgT - dt);
    st.anim += dt;

    if (st.phase === "teams") {
      if (hit.n1 || hit.left) st.cursor = (st.cursor + 7) % 8;
      if (hit.n2 || hit.right) st.cursor = (st.cursor + 1) % 8;
      if (hit.up) st.cursor = (st.cursor + 4) % 8;
      if (hit.down) st.cursor = (st.cursor + 4) % 8;
      for (var ni = 1; ni <= 8; ni++) if (hit["c" + ni]) st.cursor = ni - 1;
      if (S.take(st.buf, "action")) {
        st.clubId = S.CLUBS[st.cursor].id;
        st.oppId = S.CLUBS[(st.cursor + 1) % 8].id;
        try {
          var arc = S.ensureArcade(root.CaptainAdventure.state());
          arc.ballclub = st.clubId;
          arc.ballopp = st.oppId;
        } catch (e) {}
        st.msg = "PLAY BALL";
        freshPA(st);
      }
      return;
    }
    if (st.phase === "between") {
      st.hold -= dt;
      if (st.hold <= 0 || S.take(st.buf, "action")) freshPA(st);
      return;
    }
    if (st.phase === "replay") {
      st.replayT += dt;
      st.cam = "replay";
      if (st.replayT > 1.6 || S.take(st.buf, "action")) {
        st.replay = null;
        st.hold = 0.2;
        st.phase = "between";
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
      if (!ball) { st.phase = "between"; return; }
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
          if (od > 0.01 && od < 16) { f.x += ox / od * (16 - od) * 0.15; f.y += oy / od * (16 - od) * 0.15; }
        });
      });
      if (hit.n1) st.throwTo = 0;
      if (hit.n2) st.throwTo = 1;
      if (hit.n3) st.throwTo = 2;
      if (hit.n4) st.throwTo = 3;
      var landed = ball.t >= ball.ft;
      var nearest = 1e9;
      st.fielders.forEach(function (f) { nearest = Math.min(nearest, Math.hypot(f.x - ball.x, f.y - ball.y)); });
      if (ball.air && landed && nearest < 22 && st.playKind === "fly") { finishLive(st, true); return; }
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

  function crowdCanvas(st) {
    if (CROWD) return CROWD;
    var c = root.document ? root.document.createElement("canvas") : null;
    if (!c) return null;
    c.width = 480;
    c.height = 96;
    var g = c.getContext("2d");
    var colors = ["#fc9838", "#f4efe6", "#d82800", "#ffd23f", "#3cbcfc", "#1e5fa8", "#7dff9b"];
    var rng = st.seatRand || S.rng(0xB411);
    for (var i = 0; i < 220; i++) {
      var x = rng() * 480, y = 8 + rng() * 80;
      g.fillStyle = colors[(rng() * colors.length) | 0];
      g.beginPath();
      g.arc(x, y, 3 + rng() * 2.2, 0, 6.3);
      g.fill();
    }
    CROWD = c;
    return c;
  }

  function dispose() { CROWD = null; }

  function drawCrowd(ctx, st, y, h) {
    var img = crowdCanvas(st);
    if (!img) return;
    ctx.drawImage(img, 0, y, 960, h);
  }

  function drawFieldFollow(ctx, st) {
    ctx.fillStyle = "#7ec8ea";
    ctx.fillRect(0, 0, 960, 600);
    drawCrowd(ctx, st, 64, 70);
    ctx.fillStyle = "#1a6b34";
    ctx.fillRect(0, 130, 960, 470);
    for (var s = 0; s < 18; s++) {
      ctx.fillStyle = s % 2 ? "rgba(0,0,0,.08)" : "rgba(255,255,255,.05)";
      ctx.fillRect(40, 140 + s * 24, 880, 12);
    }
    ctx.fillStyle = "#c4a574";
    ctx.beginPath();
    ctx.moveTo(480, 520);
    ctx.lineTo(760, 300);
    ctx.lineTo(480, 160);
    ctx.lineTo(200, 300);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#f4f4f4";
    ctx.lineWidth = 3;
    ctx.stroke();
    [[480, 500], [680, 320], [480, 190], [280, 320]].forEach(function (b) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(b[0] - 7, b[1] - 7, 14, 14);
    });
    ctx.fillStyle = "#b8895a";
    ctx.beginPath();
    ctx.ellipse(480, 430, 28, 12, 0, 0, 6.3);
    ctx.fill();
  }

  function worldToScreen(p) {
    var x = 480 + p.x * 1.55;
    var y = 520 - p.y * 1.15;
    return { x: x, y: y };
  }

  function drawPerson(ctx, x, y, color, scale, arm) {
    var s = scale || 1;
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.ellipse(x, y + 16 * s, 12 * s, 5 * s, 0, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x - 6 * s, y + 8 * s, 5 * s, 8 * s, 0.2, 0, 6.3);
    ctx.ellipse(x + 6 * s, y + 8 * s, 5 * s, 8 * s, -0.2, 0, 6.3);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y - 2 * s, 16 * s, 18 * s, 0, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = "#f3d2b0";
    ctx.beginPath();
    ctx.arc(x, y - 24 * s, 11 * s, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y - 28 * s, 12 * s, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = "#f3d2b0";
    ctx.lineWidth = 6 * s;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x + 10 * s, y - 6 * s);
    ctx.lineTo(x + 10 * s + Math.sin(arm || 0.4) * 22 * s, y - 6 * s - Math.cos(arm || 0.4) * 20 * s);
    ctx.stroke();
  }

  function draw(st, ctx) {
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
        ctx.fillStyle = on ? "#0d2748" : "#ffd23f";
        ctx.font = "800 18px Trebuchet MS, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(c.short, x + 14, y + 36);
        var r = rate(c.id);
        ctx.font = "700 13px Trebuchet MS, sans-serif";
        ["power", "contact", "speed", "pitch", "def"].forEach(function (k, n) {
          ctx.fillText(k.toUpperCase(), x + 14, y + 62 + n * 18);
          for (var p = 0; p < 5; p++) {
            ctx.beginPath();
            ctx.arc(x + 110 + p * 16, y + 58 + n * 18, 5, 0, 6.3);
            ctx.fillStyle = p < r[k] ? (on ? "#1e5fa8" : "#ffd23f") : "rgba(255,255,255,.25)";
            ctx.fill();
          }
        });
      });
    } else if (st.cam === "follow" || st.phase === "live") {
      drawFieldFollow(ctx, st);
      if (st.trail && st.trail.length) {
        ctx.strokeStyle = "#ffd23f";
        ctx.lineWidth = 3;
        ctx.beginPath();
        st.trail.forEach(function (p, i) {
          var s = worldToScreen(p);
          if (i === 0) ctx.moveTo(s.x, s.y);
          else ctx.lineTo(s.x, s.y);
        });
        ctx.stroke();
      }
      var defColor = clubOf(st.half === "bot" ? st.oppId : st.clubId).jersey;
      st.fielders.forEach(function (f, i) {
        var s = worldToScreen(f);
        drawPerson(ctx, s.x, s.y, defColor, i === st.you ? 1.15 : 0.85, st.anim * 3);
        if (i === st.you) {
          ctx.strokeStyle = "#ffd23f";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(s.x, s.y + 8, 18, 0, 6.3);
          ctx.stroke();
          ctx.fillStyle = "#ffd23f";
          ctx.font = "800 14px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("YOU", s.x, s.y + 36);
        }
      });
      if (st.ball) {
        var b = worldToScreen(st.ball);
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(b.x, b.y - (st.ball.air ? Math.sin(Math.min(1, st.ball.t / st.ball.ft) * Math.PI) * 80 : 0), 8, 0, 6.3);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = "#8fd0f2";
      ctx.fillRect(0, 64, 960, 536);
      drawCrowd(ctx, st, 64, 92);
      ctx.fillStyle = "#0d2748";
      ctx.fillRect(0, 150, 960, 28);
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 16px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("380", 480, 168);
      ctx.fillStyle = "#1f8a45";
      ctx.beginPath();
      ctx.moveTo(70, 560);
      ctx.lineTo(890, 560);
      ctx.lineTo(700, 190);
      ctx.lineTo(260, 190);
      ctx.closePath();
      ctx.fill();
      for (var stripe = 0; stripe < 8; stripe++) {
        ctx.fillStyle = stripe % 2 ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.06)";
        ctx.beginPath();
        ctx.moveTo(120 + stripe * 90, 540);
        ctx.lineTo(200 + stripe * 70, 200);
        ctx.lineTo(250 + stripe * 70, 200);
        ctx.lineTo(180 + stripe * 90, 540);
        ctx.fill();
      }
      ctx.fillStyle = "#c4a574";
      ctx.beginPath();
      ctx.moveTo(300, 545);
      ctx.lineTo(660, 545);
      ctx.lineTo(560, 230);
      ctx.lineTo(400, 230);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.9)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(250, 520);
      ctx.lineTo(480, 250);
      ctx.lineTo(710, 520);
      ctx.stroke();
      ctx.fillStyle = "#b8895a";
      ctx.beginPath();
      ctx.ellipse(480, 250, 36, 14, 0, 0, 6.3);
      ctx.fill();
      var arm = st.phase === "pitch" || st.phase === "bat" ? -0.8 + Math.min(1, st.windT / 0.42) * (st.pitchT > 0 ? 2.4 : 0.4) : 0.6;
      var pitcherColor = clubOf(st.half === "top" ? st.clubId : st.oppId).jersey;
      var batterColor = clubOf(st.half === "bot" ? st.clubId : st.oppId).jersey;
      drawPerson(ctx, 480, 230, pitcherColor, 1.3, arm);
      var sw = st.swung ? 1.4 : -0.6 + Math.sin(st.anim * 2) * 0.05;
      drawPerson(ctx, 390, 470, batterColor, 1.6, sw);
      ctx.strokeStyle = "#5a3a1a";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(410, 480);
      ctx.lineTo(410 + Math.sin(sw) * 70, 480 - Math.cos(sw) * 50);
      ctx.stroke();
      ctx.fillStyle = "#f7f7f7";
      ctx.beginPath();
      ctx.moveTo(455, 530);
      ctx.lineTo(505, 530);
      ctx.lineTo(505, 546);
      ctx.lineTo(480, 562);
      ctx.lineTo(455, 546);
      ctx.closePath();
      ctx.fill();
      if ((st.phase === "pitch" || st.phase === "bat") && st.pitchT > 0) {
        var depth = st.u;
        var bx = 480 + (st.locX + st.aimX * 0.15) * (20 + depth * 70);
        var by = 220 + depth * 280;
        st.trail.push({ x: (bx - 480) / 1.55, y: (520 - by) / 1.15 });
        if (st.trail.length > 8) st.trail.shift();
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(bx, by, 5 + depth * 10, 0, 6.3);
        ctx.fill();
      }
      if (st.phase === "final") {
        round(ctx, 180, 220, 600, 220, 18, "#0d2748");
        ctx.fillStyle = "#ffd23f";
        ctx.font = "800 36px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("FINAL  ·  0 COINS", 480, 280);
        ctx.fillStyle = "#fff";
        ctx.font = "700 24px Trebuchet MS, sans-serif";
        ctx.fillText(clubOf(st.clubId).short + " " + st.home + "    " + clubOf(st.oppId).short + " " + st.away, 480, 330);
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
    ctx.fillStyle = "#0d2748";
    ctx.fillRect(0, 0, 960, 62);
    ctx.fillStyle = "#ffd23f";
    ctx.font = "800 20px Trebuchet MS, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(st.phase === "teams" ? "PICK YOUR CLUB" : "INNING " + st.inning + "  " + (st.half === "top" ? "TOP" : "BOT"), 16, 24);
    ctx.textAlign = "right";
    ctx.fillText(clubOf(st.clubId).short + " " + st.home + "  ·  " + clubOf(st.oppId).short + " " + st.away, 944, 24);
    ctx.textAlign = "left";
    ctx.fillStyle = "#fff";
    ctx.font = "700 16px Trebuchet MS, sans-serif";
    ctx.fillText("B " + st.balls + "   S " + st.strikes + "   OUT " + st.outs, 16, 48);
    if (st.msg && st.msgT > 0 && st.phase !== "final" && st.phase !== "replay") {
      ctx.font = "800 28px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd23f";
      ctx.fillText(st.msg, 480, 100);
    }
  }

  function syncTouchPad(st) {
    var doc = root.document;
    if (!doc || !doc.body || !doc.body.classList.contains("touch")) return;
    var pad = doc.querySelector("#mg .mg-pad");
    if (!pad) return;
    var mode = st.phase === "pitch" ? "pitch" : st.phase === "bat" ? "bat" : st.phase === "live" ? "live" : st.phase === "teams" ? "teams" : "next";
    var want = mode === "pitch" ? "▲|◀|▶|▼|Type|Pitch" : mode === "bat" ? "▲|◀|▶|▼|Power|Swing" : mode === "live" ? "▲|◀|▶|▼|Switch|Throw" : mode === "teams" ? "◀|▶|Play" : "Next";
    var have = Array.prototype.map.call(pad.querySelectorAll("button"), function (b) { return b.textContent; }).join("|");
    if (have === want) return;
    function btn(key, label, wide) {
      return '<button data-k="' + key + '"' + (wide ? ' class="wide"' : "") + ">" + label + "</button>";
    }
    var html;
    if (mode === "pitch") html = '<div class="pad-side left">' + btn("up", "▲") + btn("left", "◀") + btn("right", "▶") + btn("down", "▼") + '</div><div class="pad-side right">' + btn("n6", "Type") + btn("action", "Pitch", true) + "</div>";
    else if (mode === "bat") html = '<div class="pad-side left">' + btn("up", "▲") + btn("left", "◀") + btn("right", "▶") + btn("down", "▼") + '</div><div class="pad-side right">' + btn("n6", "Power") + btn("action", "Swing", true) + "</div>";
    else if (mode === "live") html = '<div class="pad-side left">' + btn("up", "▲") + btn("left", "◀") + btn("right", "▶") + btn("down", "▼") + '</div><div class="pad-side right">' + btn("b", "Switch") + btn("action", "Throw", true) + "</div>";
    else if (mode === "teams") html = '<div class="pad-side left">' + btn("left", "◀") + btn("right", "▶") + '</div><div class="pad-side right">' + btn("action", "Play", true) + "</div>";
    else html = '<div class="pad-side right">' + btn("action", "Next", true) + "</div>";
    pad.classList.remove("grid");
    pad.innerHTML = html;
    pad.classList.add("on");
  }

  function pose(g, kind) {
    var st = g.sim && g.sim.kind === "ballgame" ? g.sim : create({ seed: 4, team: "gulls", visitor: "gladiators" });
    if (g.sim && g.sim.kind !== "ballgame") g.sim = st;
    if (kind === "teams") { st.phase = "teams"; st.msgT = 0; return st; }
    st.clubId = "gulls";
    st.oppId = "gladiators";
    st.inning = 2;
    st.home = 1;
    st.away = 0;
    if (kind === "pitch") { st.half = "top"; freshPA(st); st.windT = 0.5; st.pitchT = st.dur * 0.45; st.u = 0.45; st.msg = "FASTBALL"; st.msgT = 0.8; syncTouchPad(st); return st; }
    if (kind === "bat") { st.half = "bot"; freshPA(st); st.windT = 0.5; st.pitchT = st.dur * 0.7; st.u = 0.7; st.msg = ""; st.msgT = 0; syncTouchPad(st); return st; }
    if (kind === "fly" || kind === "run") {
      st.half = "bot";
      st.bases = kind === "run" ? [false, true, false] : [false, false, false];
      st.preBases = st.bases.slice();
      putInPlay(st, kind === "run" ? "single" : "fly");
      st.ball.t = st.ball.ft * 0.45;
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
    if (kind === "replay") {
      st.phase = "replay";
      st.cam = "replay";
      st.playKind = "hr";
      st.land = { x: 20, y: 360 };
      st.msg = "HOME RUN";
      st.msgT = 2;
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
    dispose: dispose,
    syncTouchPad: syncTouchPad,
    RATINGS: RATINGS,
    INNINGS: INNINGS,
    spriteBoxes: function (st) {
      if (!st || !st.fielders) return [];
      return st.fielders.map(function (f) {
        var s = worldToScreen(f);
        return { left: s.x - 18, right: s.x + 18, top: s.y - 32, bottom: s.y + 22, id: f.id };
      });
    },
    update: function (n, dt, input) {
      var st = n.sim;
      if (!st) return;
      step(st, dt, input);
      syncTouchPad(st);
      if (st.over) n.over = true;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
