// Sizing for the image export: how large the whole map is, how far it can scale, and its file name. No DOM, no state.
var MARGIN = 24, MAX_SIDE = 16384, MAX_AREA = 1 << 28;
var LABEL = 130, GOAL_LABEL = 150, FOG = 92; // star map reach in world units, at zoom 1

// mapBounds is the box {x, y, w, h} around everything the style on screen draws, in world units.
export function mapBounds(S) {
  var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  function add(x, y, left, up, right, down) {
    x0 = Math.min(x0, x - left); y0 = Math.min(y0, y - up);
    x1 = Math.max(x1, x + (right === undefined ? left : right)); y1 = Math.max(y1, y + (down === undefined ? up : down));
  }
  if (S.drawn === "flowchart") {
    var f = S.shown;
    f.nodes.concat(f.start, f.goal, f.group || []).forEach(function(b) { add(b.x, b.y, b.w / 2 + 16, b.h / 2 + 16); });
    f.routes.forEach(function(r) { r.pts.forEach(function(p) { add(p.x, p.y, 4, 4); }); });
  } else {
    S.nodes.forEach(function(n) { add(n._x, n._y, LABEL, 50, LABEL, 80); });
    if (S.startPt) add(S.startPt.x, S.startPt.y, LABEL, S.startPt.r * 2.2);
    if (S.goalPt) add(S.goalPt.x, S.goalPt.y, Math.max(GOAL_LABEL, S.goalPt.r * 1.15), S.goalPt.r * 1.15);
    S.fogPts.forEach(function(p) { add(p.x, p.y, FOG, FOG); });
  }
  if (x0 > x1) x0 = y0 = x1 = y1 = 0;
  x0 = Math.floor(x0) - MARGIN; y0 = Math.floor(y0) - MARGIN;
  return {x: x0, y: y0, w: Math.ceil(x1) + MARGIN - x0, h: Math.ceil(y1) + MARGIN - y0};
}

// fitScale lowers the wanted scale until the image fits what a canvas can hold.
export function fitScale(box, want) {
  return Math.min(want, MAX_SIDE / box.w, MAX_SIDE / box.h, Math.sqrt(MAX_AREA / (box.w * box.h)));
}

export function imageName(mapName, ext) {
  var slug = (mapName || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return (slug || "wayfinder-map") + "." + ext;
}
