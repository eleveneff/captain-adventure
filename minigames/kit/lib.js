/* Shared mini-game kit, ported from eleveneff/american-beginnings-rpg
   world/minigames/lib.js. Kit v1. See that repo's world/minigames/CHANGELOG.md.
   Captain loads this as a classic script. The math is the RPG kit's. */
(function (root) {
  var bag = root.CAKit || (root.CAKit = {});
  bag.KIT_VERSION = 1;
  bag.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  bag.lerp = function (a, b, t) { return a + (b - a) * t; };
  bag.ease = function (t) { return t * t * (3 - 2 * t); };
  bag.rng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
