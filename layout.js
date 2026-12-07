/* One place for the world size. The engine reads these before it builds the sea. */
(function (root) {
  var seaSpread0 = Math.sqrt(1.25);
  var ringSpread = 1.28;
  var isleGrow = 1.1;
  var homeGrow = 1.1;
  var oceanGrow = 1.2 * 1.15;
  var trackSlide = 1.12;
  var trackWide = 1.18;
  var trackIn0 = 58;
  var trackWidth0 = 10;
  var trackIn = trackIn0 * trackSlide;
  var trackWidth = trackWidth0 * trackWide;
  var trackOut = trackIn + trackWidth;
  root.CA_LAYOUT = {
    ver: 5,
    seaSpread0: seaSpread0,
    ringSpread: ringSpread,
    seaSpread: seaSpread0 * ringSpread,
    isleGrow: isleGrow,
    homeGrow: homeGrow,
    oceanGrow: oceanGrow,
    trackIn: trackIn,
    trackOut: trackOut,
    trackMid: (trackIn + trackOut) / 2,
    trackWidth: trackWidth,
    lane: function (radius) {
      return trackIn + ((radius - trackIn0) / trackWidth0) * trackWidth;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
