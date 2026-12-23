// The frames between two flowchart layouts (see flowlayout.js). No DOM, no state.
import {clamp} from "./util.js";

// tween(from, to, p) is the frame at share p of the way from a layout, or an earlier frame, to a layout.
// Returns {nodes, start, goal, routes} like a layout, with an alpha on each and sat (0..1) on routes.
export function tween(from, to, p) {
  var e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2;
  function each(as, bs, key, shape) {
    var was = new Map(as.map(function(a) { return [key(a), a]; })), is = new Set(bs.map(key));
    var out = bs.map(function(b) { return blend(was.get(key(b)), b, shape); });
    if (p < 1) as.forEach(function(a) { if (!is.has(key(a))) out.push(blend(a, null, shape)); });
    return out;
  }
  // Newcomers show in the second half and leavers go in the first, so neither is seen against moving boxes.
  function blend(a, b, shape) {
    var old = a && (a.alpha != null ? a.alpha : 1);
    var alpha = !a ? clamp(2 * e - 1, 0, 1) : !b ? old * clamp(1 - 2 * e, 0, 1) : mix(old, 1);
    return Object.assign({}, a, b, shape(a || b, b || a), {alpha: alpha});
  }
  function mix(a, b) { return a * (1 - e) + b * e; }
  function box(a, b) { return {x: mix(a.x, b.x), y: mix(a.y, b.y), w: mix(a.w, b.w), h: mix(a.h, b.h)}; }
  function sat(r) { return r.sat != null ? r.sat : +r.satisfied; }
  function line(a, b) {
    var n = Math.max(a.pts.length, b.pts.length), u = pad(a.pts, n), v = pad(b.pts, n);
    return {sat: mix(sat(a), sat(b)), pts: p >= 1 ? b.pts : u.map(function(q, i) { return {x: mix(q.x, v[i].x), y: mix(q.y, v[i].y)}; })};
  }
  return {
    nodes: each(from.nodes, to.nodes, function(n) { return n.num; }, box),
    start: blend(from.start, to.start, box),
    goal: blend(from.goal, to.goal, box),
    routes: each(from.routes, to.routes, function(r) { return r.from + ">" + r.to; }, line)
  };
}

// Gives an orthogonal route n points by adding jogs of no height to its longest run along the flow,
// so two routes match point for point and stay orthogonal in between.
function pad(pts, n) {
  var out = pts.slice();
  while (out.length < n) {
    var at = 0, longest = -1;
    for (var i = 0; i + 1 < out.length; i += 2) {
      var len = Math.hypot(out[i + 1].x - out[i].x, out[i + 1].y - out[i].y);
      if (len > longest) { longest = len; at = i; }
    }
    var mid = {x: (out[at].x + out[at + 1].x) / 2, y: (out[at].y + out[at + 1].y) / 2};
    out.splice(at + 1, 0, mid, mid);
  }
  return out;
}
