/* One color scheme for every club in Gridiron Blitz and baseball.
   Names stay the invented ones. A club wears the same colors in both games.
   Jerseys are a solid primary so a team reads at a glance. The colors are
   original kid-bright mixes, not a real league kit. */
(function (root) {
  var TEAMS = {
    gulls: { id: "gulls", name: "HARBOR GULLS", short: "GULLS", primary: "#38bdf8", secondary: "#0c4a6e", helmet: "#38bdf8", number: "#082f49", pants: "#f8fafc" },
    gladiators: { id: "gladiators", name: "GOLDEN GATE GLADIATORS", short: "GLADIATORS", primary: "#7f1d1d", secondary: "#fde68a", helmet: "#7f1d1d", number: "#ffffff", pants: "#fde68a" },
    rockets: { id: "rockets", name: "RUSHMORE ROCKETS", short: "ROCKETS", primary: "#ea580c", secondary: "#134e4a", helmet: "#ea580c", number: "#1c1917", pants: "#134e4a" },
    outlaws: { id: "outlaws", name: "ALAMO OUTLAWS", short: "OUTLAWS", primary: "#fde047", secondary: "#78350f", helmet: "#fde047", number: "#1c1917", pants: "#78350f" },
    explorers: { id: "explorers", name: "GATEWAY ARCH EXPLORERS", short: "EXPLORERS", primary: "#4c1d95", secondary: "#f8fafc", helmet: "#4c1d95", number: "#ffffff", pants: "#f8fafc" },
    minutemen: { id: "minutemen", name: "MONUMENT MINUTEMEN", short: "MINUTEMEN", primary: "#0e7490", secondary: "#ffffff", helmet: "#0e7490", number: "#ffffff", pants: "#f8fafc" },
    torches: { id: "torches", name: "LIBERTY TORCHES", short: "TORCHES", primary: "#22c55e", secondary: "#ffffff", helmet: "#22c55e", number: "#1c1917", pants: "#f8fafc" },
    coconuts: { id: "coconuts", name: "COASTAL COCONUTS", short: "COCONUTS", primary: "#f9a8d4", secondary: "#831843", helmet: "#f9a8d4", number: "#1c1917", pants: "#831843" }
  };
  var ORDER = ["gulls", "gladiators", "rockets", "outlaws", "explorers", "minutemen", "torches", "coconuts"];

  function kit(id) {
    return TEAMS[id] || TEAMS.gulls;
  }
  function lin(c) {
    c = c / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  function oklab(hex) {
    var n = parseInt(String(hex).replace("#", ""), 16);
    var r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
    var l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
    var m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
    var s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
    var l_ = Math.cbrt(l), m_ = Math.cbrt(m), s_ = Math.cbrt(s);
    return [
      0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
      1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
      0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
    ];
  }
  function apart(a, b) {
    var A = oklab(a), B = oklab(b);
    return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
  }
  function contrast(a, b) {
    function lum(hex) {
      var n = parseInt(String(hex).replace("#", ""), 16);
      var r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), bl = lin(n & 255);
      return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    }
    var L1 = lum(a), L2 = lum(b);
    return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
  }

  root.CATeamColors = {
    teams: TEAMS,
    order: ORDER,
    ids: function () { return ORDER.slice(); },
    kit: kit,
    apart: apart,
    contrast: contrast
  };
})(typeof window !== "undefined" ? window : globalThis);
