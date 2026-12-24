/* One place that drops stuck keys, sticks, and taps.
   iPad often hides the page or cancels a touch without a keyup or a pointerup.
   reset() also clears CAKit.input maps, so the canoe and the world share this. */
(function (root) {
  var _warnTs = {};
  function _warnOnce(tag, err) {
    var now = Date.now();
    if (_warnTs[tag] && now - _warnTs[tag] < 10000) return;
    _warnTs[tag] = now;
    if (typeof console !== "undefined" && console.warn) console.warn(tag, err);
  }
  var bags = [];
  function watch(bag) {
    if (bag && bags.indexOf(bag) < 0) bags.push(bag);
    return bag;
  }
  function blurFields() {
    var doc = root.document;
    if (!doc) return;
    var el = doc.activeElement;
    if (!el || !el.blur) return;
    var tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable) {
      try { el.blur(); } catch (e) { _warnOnce("input:blur", e); }
    }
  }
  function dropPause() {
    var doc = root.document;
    if (!doc) return;
    var mg = doc.getElementById("mg");
    var pause = doc.getElementById("mg-pause");
    if (pause && (!mg || mg.classList.contains("hidden"))) pause.remove();
  }
  function reset(reason) {
    var kit = root.CAKit && root.CAKit.input;
    if (kit && typeof kit.clearHeld === "function") {
      try { kit.clearHeld(); } catch (e) { _warnOnce("input:clearHeld", e); }
    }
    for (var i = 0; i < bags.length; i++) {
      try { bags[i].release && bags[i].release(reason || ""); } catch (e) { _warnOnce("input:release", e); }
    }
    blurFields();
    dropPause();
  }
  function anyDown() {
    for (var i = 0; i < bags.length; i++) {
      try { if (bags[i].down && bags[i].down()) return true; } catch (e) { _warnOnce("input:down", e); }
    }
    return false;
  }
  if (root.addEventListener) {
    root.addEventListener("blur", function () { reset("blur"); });
    root.addEventListener("pagehide", function () { reset("pagehide"); });
    root.addEventListener("visibilitychange", function () { reset("visibility"); });
    root.addEventListener("contextmenu", function () { reset("contextmenu"); });
    root.addEventListener("pointercancel", function () { reset("pointercancel"); });
    root.addEventListener("touchcancel", function () { reset("touchcancel"); });
  }
  root.CAInput = { watch: watch, reset: reset, anyDown: anyDown };
})(typeof window !== "undefined" ? window : globalThis);
