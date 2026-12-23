// The frames between two flowchart layouts (see flowlayout.js). No DOM, no state.
import {clamp} from "./util.js";

// tween(from, to, p) is the frame at share p of the way from a layout, or an earlier frame, to a layout.
// Returns {nodes, start, goal, group, routes} like a layout, with an alpha on each and sat (0..1) on routes.
export function tween(from, to, p) {
  var e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2;
  function each(as, bs, key, shape, fix) {
    var was = new Map(as.map(function(a) { return [key(a), a]; })), is = new Set(bs.map(key));
    var out = bs.map(function(b) { return blend(was.get(key(b)), b, shape, fix && !was.has(key(b)) && b); });
    if (p < 1) as.forEach(function(a) { if (!is.has(key(a))) out.push(blend(a, null, shape, fix && a)); });
    return out;
  }
  // Newcomers show in the second half and leavers go in the first.
  function blend(a, b, shape, fixed) {
    var old = a && (a.alpha != null ? a.alpha : 1);
    var alpha = !a ? clamp(2 * e - 1, 0, 1) : !b ? old * clamp(1 - 2 * e, 0, 1) : mix(old, 1);
    var out = Object.assign({}, a, b, shape(a || b, b || a), {alpha: alpha});
    if (fixed) out.pts = attach(out.pts, fixed, a ? from : to);
    return out;
  }
  function mix(a, b) { return a * (1 - e) + b * e; }
  function box(a, b) { return {x: mix(a.x, b.x), y: mix(a.y, b.y), w: mix(a.w, b.w), h: mix(a.h, b.h)}; }
  function sat(r) { return r.sat != null ? r.sat : +r.satisfied; }
  function line(a, b) {
    var n = Math.max(a.pts.length, b.pts.length), u = pad(a.pts, n), v = pad(b.pts, n);
    return {sat: mix(sat(a), sat(b)), pts: p >= 1 ? b.pts : u.map(function(q, i) { return {x: mix(q.x, v[i].x), y: mix(q.y, v[i].y)}; })};
  }
  var nodes = each(from.nodes, to.nodes, function(n) { return n.num; }, box);
  var start = blend(from.start, to.start, box), goal = blend(from.goal, to.goal, box);
  goal.rows = each(from.goal.rows || [], to.goal.rows || [], function(r) { return r.title; }, function(a, b) { return {i: mix(a.i, b.i)}; });
  function boxes(f) {
    var by = new Map(f.nodes.map(function(n) { return [n.num, n]; }));
    return by.set("start", f.start).set("goal", f.goal).set("loose", f.group);
  }
  var group = to.group || (from.group && p < 1) ? blend(from.group, to.group, box) : null;
  var now;
  // A route only one side has would stay behind as its boxes move, so its ends go with them.
  function attach(pts, r, layout) {
    now = now || boxes({nodes: nodes, start: start, goal: goal, group: group});
    var then = boxes(layout), out = pad(pts, 4), n = out.length;
    var cross = Math.abs(out[0].x - out[1].x) < 1e-6 ? "x" : "y", along = cross === "x" ? "y" : "x";
    [[r.from, 0, 1], [r.to, n - 1, n - 2]].forEach(function(end) {
      var a = then.get(end[0]), b = now.get(end[0]), port = out[end[1]], moved = {};
      var half = (cross === "x" ? b.w : b.h) / 2;
      moved[along] = port[along] + (b[along] - a[along]);
      moved[cross] = b[cross] + clamp(port[cross] - a[cross], -half, half);
      var run = {};
      run[along] = out[end[2]][along];
      run[cross] = moved[cross];
      out[end[1]] = moved;
      out[end[2]] = run;
    });
    return out;
  }
  return {nodes: nodes, start: start, goal: goal, group: group, routes: each(from.routes, to.routes, function(r) { return r.from + ">" + r.to; }, line, true)};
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
