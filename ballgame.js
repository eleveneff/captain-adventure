/* Three-inning baseball. Derby stays in homerun.js. Runs feed host score. */
(function (root) {
  if (root.CASportsCore && root.CASportsCore.useCore && root.CASportsCore.useCore("ballgame")) {
    root.CASportsCore.installBallgame();
    return;
  }
  var S = root.CASports;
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
  function clampDt(dt) {
    return S && S.clampDt ? S.clampDt(dt) : Math.min(Math.max(0, Number(dt) || 0), 0.05);
  }
  function warn(tag, e) {
    if (S && S.warnOnce) { S.warnOnce(tag, e); return; }
    if (typeof console !== "undefined" && console.warn) console.warn(tag, e);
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
      if (st.hold <= 0 || S.take(st.buf, "action")) freshPA(st);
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
    if (n) n._bgDisposed = true;
    CROWD = null;
    CROWD_KEY = "";
    fieldSlot.img = null;
    pitchSlot.img = null;
    if (S && S.removePhoneHud) S.removePhoneHud();
    if (S && S.audio && S.audio.stopMusic) S.audio.stopMusic();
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
      if (n) n._bgDisposed = false;
      if (S && S.installPhoneHud) S.installPhoneHud();
    },
    update: function (n, dt, input) {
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
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
