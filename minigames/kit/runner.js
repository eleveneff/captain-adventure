/* Runner, ported from eleveneff/american-beginnings-rpg world/minigames/runner.js. Kit v1.
   The player stays near the camera and the hazards come to them. Screen-right is local -x.
   This port does not import three.js: a player or a prop only needs position and rotation.
   Captain's Missouri ride uses it for the lane. The scrolling river strip stays in the RPG,
   because Captain already has its own river mesh. */
(function (root) {
  var bag = root.CAKit || (root.CAKit = {});
  var clamp = bag.clamp;
  var lerp = bag.lerp;
  function makeRunner(cfg) {
    cfg = cfg || {};
    var player = cfg.player || { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } };
    var R = {
      px: 0, vx: 0, dist: 0, jumpT: 0, JUMP: 0.75, jumpArm: 0, t: 0,
      speed: cfg.speed || 0, baseSpeed: cfg.speed || 0, objs: [], bumpT: 0, done: false,
      add: function (obj, o) {
        var it = Object.assign({ obj: obj, x: 0, z: 40, r: 0.6, kind: "deco", y: 0 }, o || {});
        if (obj && obj.position) obj.position.set(it.x, it.y, it.z);
        R.objs.push(it);
        return it;
      },
      remove: function (it) { it.dead = true; },
      update: function (dt, inp) {
        inp = inp || { x: 0, y: 0 };
        R.t += dt;
        if (R.bumpT > 0) R.bumpT -= dt;
        if (R.jumpT > 0) R.jumpT = Math.max(0, R.jumpT - dt);
        if (R.jumpArm > 0) {
          R.jumpArm -= dt;
          var soon = R.objs.some(function (it) {
            return !it.dead && !it.hitDone && it.kind === "bad" && it.jumpable !== false && it.z > -0.2 && it.z < 2.4 && Math.abs(it.x - R.px) < it.r + (cfg.pr || 0.45) + 0.35;
          });
          if (soon && R.jumpT <= 0) { R.jumpT = R.JUMP; R.jumpArm = 0; if (cfg.onJump) cfg.onJump(null, R); }
        }
        var lat = cfg.lat || 5;
        var limit = cfg.W == null ? 3.2 : cfg.W;
        R.vx = lerp(R.vx, -inp.x * lat, Math.min(1, dt * 8));
        R.px = clamp(R.px + R.vx * dt, -limit, limit);
        var sp = R.speed * (R.bumpT > 0 ? 0.45 : 1);
        R.dist += sp * dt;
        if (cfg.spawn) cfg.spawn(dt, sp, R);
        R.objs.forEach(function (it) {
          if (it.dead) return;
          it.z -= sp * dt;
          if (it.obj && it.obj.position) it.obj.position.z = it.z;
          if (!it.hitDone && it.kind !== "deco" && Math.abs(it.z) < (it.rz || 0.7) && Math.abs(it.x - R.px) < it.r + (cfg.pr || 0.45)) {
            it.hitDone = true;
            if (it.kind === "bad") {
              if ((R.jumpT > 0.08 || R.jumpArm > 0) && it.jumpable !== false) { R.jumpT = Math.max(R.jumpT, 0.2); R.jumpArm = 0; if (cfg.onJump) cfg.onJump(it, R); }
              else if (R.bumpT <= 0) { R.bumpT = 0.9; if (cfg.onBad) cfg.onBad(it, R); }
            } else {
              if (cfg.onGood) cfg.onGood(it, R);
              if (!it.keep) R.remove(it);
            }
          }
          if (it.z < -9) R.remove(it);
        });
        if (R.objs.length > 60) R.objs = R.objs.filter(function (o) { return !o.dead; });
        player.position.x = R.px;
        var hop = R.jumpT > 0 ? Math.sin(Math.PI * R.jumpT / R.JUMP) * (cfg.jumpH || 0.9) : 0;
        var bob = R.bumpT > 0 ? Math.abs(Math.sin(R.bumpT * 18)) * 0.08 : 0;
        player.position.y = (cfg.py ? cfg.py(R.px, 0) : 0) + bob + hop;
        player.rotation.z = clamp(R.vx * 0.05, -0.25, 0.25) * (cfg.lean == null ? 1 : cfg.lean);
        player.rotation.y = clamp(-R.vx * 0.04, -0.2, 0.2);
      },
      jump: function () {
        if (R.bumpT > 0 && R.bumpT > 0.75) { R.bumpT = 0; R.jumpT = R.JUMP; R.jumpArm = 0; return true; }
        if (R.jumpT <= 0) { R.jumpT = R.JUMP; R.jumpArm = 0; return true; }
        R.jumpArm = 0.13;
        return false;
      }
    };
    return R;
  }
  bag.runner = { makeRunner: makeRunner };
})(typeof window !== "undefined" ? window : globalThis);
