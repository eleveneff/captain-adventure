/* Shared feel for the sports mini-games.
   Original synthesized tones (square / triangle). They stay silent when
   Captain Adventure's Sound toggle is off. No sampled commercial audio. */
(function (root) {
  var bag = root.CASports || (root.CASports = {});

  bag.CLUBS = [
    { id: "gulls", name: "HARBOR GULLS", short: "GULLS", speed: 3, power: 3, pass: 3, def: 3, kick: 3 },
    { id: "gladiators", name: "GOLDEN GATE GLADIATORS", short: "GLADIATORS", speed: 3, power: 5, pass: 3, def: 5, kick: 3 },
    { id: "rockets", name: "RUSHMORE ROCKETS", short: "ROCKETS", speed: 5, power: 3, pass: 3, def: 3, kick: 3 },
    { id: "outlaws", name: "ALAMO OUTLAWS", short: "OUTLAWS", speed: 3, power: 4, pass: 2, def: 3, kick: 2 },
    { id: "explorers", name: "GATEWAY ARCH EXPLORERS", short: "EXPLORERS", speed: 2, power: 2, pass: 5, def: 2, kick: 5 },
    { id: "minutemen", name: "MONUMENT MINUTEMEN", short: "MINUTEMEN", speed: 3, power: 3, pass: 4, def: 5, kick: 3 },
    { id: "torches", name: "LIBERTY TORCHES", short: "TORCHES", speed: 4, power: 3, pass: 4, def: 2, kick: 3 },
    { id: "coconuts", name: "COASTAL COCONUTS", short: "COCONUTS", speed: 5, power: 2, pass: 2, def: 2, kick: 4 }
  ];
  bag.CLUBS.forEach(function (c) {
    var k = root.CATeamColors && root.CATeamColors.kit(c.id);
    if (k) {
      c.name = k.name;
      c.short = k.short;
    }
    c.jersey = k ? k.primary : "#888888";
    c.trim = k ? k.secondary : "#ffffff";
    c.helmet = k ? k.helmet : c.jersey;
    c.number = k ? k.number : "#ffffff";
    c.pants = k ? k.pants : "#f8fafc";
  });
  bag.GULLS = bag.CLUBS[0];
  bag.OPPONENTS = bag.CLUBS.slice(1);
  bag.club = function (id) {
    for (var i = 0; i < bag.CLUBS.length; i++) if (bag.CLUBS[i].id === id) return bag.CLUBS[i];
    return bag.CLUBS[0];
  };
  bag.overall = function (club) {
    club = club && club.speed != null ? club : bag.club(club);
    var sum = (club.speed || 0) + (club.power || 0) + (club.pass || 0) + (club.def || 0) + (club.kick || 0);
    return Math.round(sum / 25 * 100);
  };
  /* The closest other club, walking forward through the list so a tie stays stable. */
  bag.nearestClub = function (id) {
    var start = 0;
    for (var i = 0; i < bag.CLUBS.length; i++) if (bag.CLUBS[i].id === id) start = i;
    var mine = bag.overall(bag.CLUBS[start]);
    var best = bag.CLUBS[(start + 1) % bag.CLUBS.length];
    var bestGap = Math.abs(bag.overall(best) - mine);
    for (var s = 2; s < bag.CLUBS.length; s++) {
      var c = bag.CLUBS[(start + s) % bag.CLUBS.length];
      var gap = Math.abs(bag.overall(c) - mine);
      if (gap < bestGap) { best = c; bestGap = gap; }
    }
    return best;
  };
  function stepOf(table, rating) {
    var i = Math.max(1, Math.min(5, rating | 0)) - 1;
    return table[i];
  }
  bag.skill = {
    speed: function (r) { return stepOf([0.9, 0.95, 1, 1.06, 1.12], r); },
    power: function (r) { return stepOf([-0.1, -0.05, 0, 0.06, 0.12], r); },
    pass: function (r) { return stepOf([-0.25, -0.12, 0, 0.15, 0.3], r); },
    react: function (r) { return stepOf([0.08, 0.04, 0, -0.04, -0.08], r); },
    kick: function (r) { return stepOf([0.92, 0.96, 1, 1.06, 1.12], r); }
  };
  bag.dayKey = function (d) {
    d = d || new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  };

  function state() {
    try {
      if (root.CaptainAdventure && root.CaptainAdventure.state) return root.CaptainAdventure.state();
    } catch (e) {}
    return null;
  }

  function soundOn(env) {
    if (env) return !!env();
    var s = state();
    if (s && s.sound === false) return false;
    return true;
  }

  var ctx = null;
  function ac() {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = ctx || new AC();
    return ctx;
  }

  function blip(freq, dur, type, env) {
    if (!soundOn(env)) return false;
    if (!env && root.CASfx && root.CASfx.play) {
      var cue = freq >= 720 ? "right" : freq <= 300 ? "wrong" : "hit";
      if (root.CASfx.play(cue)) return true;
    }
    try {
      var audio = ac();
      if (!audio) return false;
      var o = audio.createOscillator();
      var g = audio.createGain();
      o.type = type || "square";
      o.frequency.value = freq;
      o.connect(g);
      g.connect(audio.destination);
      var t = audio.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.12));
      o.start(t);
      o.stop(t + (dur || 0.12) + 0.02);
      return true;
    } catch (e) {
      return false;
    }
  }

  var music = null;
  var musicOn = false;
  /* Original 8-note loop. Not a commercial theme. */
  var TUNE = [392, 494, 587, 494, 523, 587, 659, 587];

  function startMusic(env) {
    if (musicOn) return false;
    if (!soundOn(env)) return false;
    try {
      if (!ac()) return false;
    } catch (e) {
      return false;
    }
    musicOn = true;
    var step = 0;
    function beat() {
      if (!musicOn) return;
      if (!soundOn(env)) { stopMusic(); return; }
      blip(TUNE[step % TUNE.length], 0.16, "square", env);
      step++;
      music = root.setTimeout(beat, 280);
    }
    beat();
    return true;
  }

  function stopMusic() {
    musicOn = false;
    if (music) { root.clearTimeout(music); music = null; }
  }

  function ensureArcade(s) {
    if (!s.mg || typeof s.mg !== "object") s.mg = {};
    var mg = s.mg;
    if (!mg.best || typeof mg.best !== "object") mg.best = {};
    if (!mg.arcade || typeof mg.arcade !== "object") mg.arcade = {};
    var a = mg.arcade;
    if (!a.diff) a.diff = {};
    if (!a.open) a.open = {};
    if (!a.opp || typeof a.opp !== "object") a.opp = {};
    if (!a.team) a.team = "gulls";
    if (!a.opp.visitor) a.opp.visitor = "gladiators";
    if (!a.cup) a.cup = { played: 0, wins: 0, badge: false, purseDay: "" };
    if (!("resume" in a)) a.resume = null;
    ["tecmo", "baseball", "football", "ballgame"].forEach(function (id) {
      if (!a.diff[id]) a.diff[id] = "easy";
      if (!a.open[id]) a.open[id] = { normal: false, hard: false };
    });
    if (!a.ballclub) a.ballclub = "gulls";
    if (!a.ballopp) a.ballopp = "gladiators";
    return a;
  }

  function awardCup(save, day) {
    if (!save) return 0;
    var a = ensureArcade(save);
    if (a.cup.played < 3 || a.cup.wins < 2) return 0;
    a.cup.badge = true;
    if (!save.badges || typeof save.badges !== "object") save.badges = {};
    save.badges["gridiron-cup"] = true;
    day = day || bag.dayKey();
    if (a.cup.purseDay === day) return 0;
    a.cup.purseDay = day;
    save.score = Math.max(0, Math.floor(Number(save.score) || 0)) + 20;
    return 20;
  }

  function noteFinish(id, decent, great) {
    var s = state();
    if (!s) return null;
    var a = ensureArcade(s);
    var diff = a.diff[id] || "easy";
    if (decent) a.open[id].normal = true;
    if (diff === "normal" && great) a.open[id].hard = true;
    return a;
  }

  function press(buf, input, names) {
    var hit = (input && input.hit) || {};
    names.forEach(function (n) { if (hit[n]) buf[n] = 0.1; });
  }
  function decay(buf, dt) {
    for (var k in buf) buf[k] = Math.max(0, buf[k] - dt);
  }
  function take(buf, name) {
    if (buf[name] > 0) { buf[name] = 0; return true; }
    return false;
  }

  function clubName(club) {
    if (!club) return "";
    return club.name || club.short || "";
  }
  function fitText(ctx, text, maxW, size, min, weight) {
    text = String(text || "");
    size = size || 28;
    min = min || 11;
    var face = weight || "800";
    ctx.font = face + " " + size + "px Trebuchet MS, sans-serif";
    while (size > min && ctx.measureText(text).width > maxW) {
      size -= 1;
      ctx.font = face + " " + size + "px Trebuchet MS, sans-serif";
    }
    return size;
  }
  function followCam(cam, want, dt, maxSpeed, rate) {
    if (cam == null || !isFinite(cam)) return want;
    var gap = want - cam;
    var step = gap * Math.min(1, Math.max(0, dt) * (rate || 8));
    var limit = (maxSpeed || 40) * Math.max(0, dt);
    if (step > limit) step = limit;
    if (step < -limit) step = -limit;
    return cam + step;
  }
  bag.clubName = clubName;
  bag.fitText = fitText;
  bag.followCam = followCam;
  bag.audio = { blip: blip, startMusic: startMusic, stopMusic: stopMusic, soundOn: soundOn };
  bag.ensureArcade = ensureArcade;
  bag.noteFinish = noteFinish;
  bag.awardCup = awardCup;
  bag.press = press;
  bag.decay = decay;
  bag.take = take;
  bag.rng = function (seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
