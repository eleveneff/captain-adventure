/* clearHeld, ported from the RPG's world.js input reset (kit v1, v3.14).
   Drops every key in the maps it is given. The page events are blur, pagehide,
   and visibilitychange while hidden. */
(function (root) {
  var bag = root.CAKit || (root.CAKit = {});
  var maps = [];
  function clearHeld() {
    maps.forEach(function (map) {
      if (!map) return;
      Object.keys(map).forEach(function (k) { map[k] = 0; });
    });
  }
  function watch(map) {
    if (maps.indexOf(map) < 0) maps.push(map);
    return clearHeld;
  }
  if (root.document && !bag.__inputBound) {
    bag.__inputBound = true;
    root.addEventListener("blur", clearHeld);
    root.addEventListener("pagehide", clearHeld);
    root.document.addEventListener("visibilitychange", function () {
      if (root.document.hidden) clearHeld();
    });
  }
  bag.input = { clearHeld: clearHeld, watch: watch };
})(typeof window !== "undefined" ? window : globalThis);
