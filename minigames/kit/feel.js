/* Shared arcade feel, ported from eleveneff/american-beginnings-rpg
   world/minigames/feel.js. Kit v1.
   chaseCam there writes the camera. This port also returns the pose, so a
   game that already owns its camera (the Missouri canoe) can add a roll. */
(function (root) {
  var bag = root.CAKit || (root.CAKit = {});
  var BUFFER_S = 0.12;
  var COYOTE_S = 0.15;
  var HITSTOP_S = 3 / 60;
  var SHAKE_S = 0.09;
  function now() { return (root.performance ? root.performance.now() : Date.now()) / 1000; }
  function makeFeel() {
    return {
      pressAt: -1e9,
      coyoteUntil: -1e9,
      hitStop: 0,
      shakeT: 0,
      shakeAmp: 0,
      press: function () { this.pressAt = now(); },
      age: function () { return now() - this.pressAt; },
      pressedWithin: function (s) { return this.age() <= (s == null ? BUFFER_S : s); },
      consume: function (s) {
        var ok = this.pressedWithin(s);
        if (ok) this.pressAt = -1e9;
        return ok;
      },
      markOk: function (s) { this.coyoteUntil = now() + (s == null ? COYOTE_S : s); },
      inCoyote: function () { return now() < this.coyoteUntil; },
      startHitStop: function (s) { this.hitStop = Math.max(this.hitStop, s == null ? HITSTOP_S : s); },
      startShake: function (s, amp) { this.shakeT = s == null ? SHAKE_S : s; this.shakeAmp = amp == null ? 0.07 : amp; },
      tick: function (dt) {
        if (this.hitStop > 0) { this.hitStop = Math.max(0, this.hitStop - dt); return 0; }
        if (this.shakeT > 0) this.shakeT = Math.max(0, this.shakeT - dt);
        return dt;
      },
      offset: function () {
        if (this.shakeT <= 0) return null;
        var a = this.shakeAmp * (this.shakeT / SHAKE_S);
        return { x: (Math.random() - 0.5) * 2 * a, y: (Math.random() - 0.5) * 1.2 * a, z: (Math.random() - 0.5) * 2 * a };
      }
    };
  }
  /* Same chase numbers as the RPG. Returns the eye and the look point. */
  function chasePose(o) {
    o = o || {};
    var speed = o.speed || 0;
    var top = o.top || 10;
    var k = Math.max(0, Math.min(1, speed / Math.max(0.01, top)));
    var behind = o.behind == null ? 7.2 : o.behind;
    var height = o.height == null ? 3.3 : o.height;
    var look = o.look == null ? 10 : o.look;
    var lookY = o.lookY == null ? 1.15 : o.lookY;
    var x = o.x || 0;
    var y = o.y || 0;
    var fov0 = o.fov0 == null ? 58 : o.fov0;
    var fovKick = o.fovKick == null ? 10 : o.fovKick;
    return {
      k: k,
      x: x * 0.15,
      y: y + height,
      z: -behind,
      lx: x * 0.35,
      ly: y + lookY,
      lz: look,
      fov: fov0 + fovKick * k * k
    };
  }
  function chaseCam(ctx, o) {
    var pose = chasePose(o);
    if (ctx && ctx.cam) ctx.cam(pose.x, pose.y, pose.z, pose.lx, pose.ly, pose.lz);
    if (ctx && ctx.setFov) ctx.setFov(pose.fov);
    return pose.k;
  }
  function rubber(offset, t, speed, opt) {
    opt = opt || {};
    var dead = opt.dead == null ? 8 : opt.dead;
    var maxGap = opt.maxGap == null ? 20 : opt.maxGap;
    var cap = opt.cap == null ? 0.28 : opt.cap;
    var start = opt.start == null ? 2.5 : opt.start;
    var minSpeed = opt.minSpeed == null ? 2 : opt.minSpeed;
    if (t < start || speed < minSpeed) return 0;
    var a = Math.abs(offset);
    if (a < dead) return 0;
    var sign = offset > 0 ? 1 : -1;
    var k = Math.min(1, (a - dead) / Math.max(0.01, maxGap - dead));
    return sign * cap * k;
  }
  bag.feel = { BUFFER_S: BUFFER_S, COYOTE_S: COYOTE_S, HITSTOP_S: HITSTOP_S, SHAKE_S: SHAKE_S, makeFeel: makeFeel, chasePose: chasePose, chaseCam: chaseCam, rubber: rubber };
})(typeof window !== "undefined" ? window : globalThis);
