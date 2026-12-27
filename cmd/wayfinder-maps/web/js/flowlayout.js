// Layered flowchart layout. No DOM, no state.
// Everything is computed in a local frame (x = rank along the flow, y = across)
// and turned to the flow direction at the end.
import {columns} from "./columns.js";
import {flowToWorld} from "./direction.js";
import {clamp} from "./util.js";

var SWEEPS = 24, PLACE_ROUNDS = 8, GOAL_INSET = 14, TRACK_INSET = 6, PORT_STEP = 6, MIN_STEP = 24, CLEARANCE = 6;
var GROUP_PAD = 14, GROUP_HEAD = 40, GROUP_GAP = 28, STACK_GAP = 12;

// flowLayout(graph, {dir, sizes, prev}) places graph.nodes ({num, blockers, status}).
//   dir    "E", "S", "W" or "N"
//   sizes  {ticket, start, goal}, each {w, h} on screen
//   prev   an earlier result: tickets that still share a column keep its order
//   stable tickets also keep their column in prev, unless a blocker pushes them further
// Returns {nodes: [{num,x,y,w,h}], start, goal, group, loose: [num], routes: [{from,to,satisfied,pts}],
// bbox: {x,y,w,h}, seed, drifted}; drifted says a ticket sits past its dependency depth.
// x,y are box centres; from/to are ticket numbers, "start", "goal" or "loose".
// group boxes the unconnected tickets, or is null.
export function flowLayout(graph, opts) {
  var dir = opts.dir, sizes = opts.sizes, vertical = dir === "S" || dir === "N";
  function local(s) { return vertical ? {a: s.h, b: s.w} : {a: s.w, b: s.h}; }
  var ticket = local(sizes.ticket);
  var pitch = ticket.a + (vertical ? 56 : 84), slot = ticket.b + (vertical ? 26 : 24);

  var nodes = graph.nodes || []; // Go sends null for an empty list
  var depth = columns(nodes, {});
  var rank = opts.stable && opts.prev ? keepColumns(nodes, depth, opts.prev.seed) : depth;
  var edges = blockerEdges(nodes, rank);
  var linked = {}, blocked = {}, blocking = {};
  edges.forEach(function(e) { linked[e.from] = linked[e.to] = blocked[e.to] = blocking[e.from] = true; });

  var items = new Map(), maxRank = 0;
  nodes.forEach(function(n) {
    if (!linked[n.num]) return;
    maxRank = Math.max(maxRank, rank[n.num]);
    items.set(n.num, {id: n.num, l: rank[n.num], up: [], down: []});
  });
  // Unconnected tickets close up along the map's length before they take another line. A short map
  // is stretched to hold a square of them.
  var loose = nodes.filter(function(n) { return !linked[n.num]; });
  var tight = ticket.a + STACK_GAP;
  var per = Math.min(loose.length, Math.max(Math.floor(maxRank * pitch / tight) + 1, Math.ceil(Math.sqrt(loose.length))));
  var last = Math.max(maxRank, per ? Math.ceil((per - 1) * tight / pitch) : 0);
  var start = {id: "start", l: -1}, goal = {id: "goal", l: last + 1};

  // A chain has one item per rank it spans, so long edges get their own slot.
  var chains = [];
  function chain(from, to, satisfied) {
    var pts = [from];
    for (var l = from.l + 1; l < to.l; l++) {
      var id = from.id + ">" + to.id + ":" + l;
      items.set(id, {id: id, l: l, up: [], down: []});
      pts.push(items.get(id));
    }
    pts.push(to);
    for (var i = 0; i + 1 < pts.length; i++) {
      var a = pts[i], b = pts[i + 1];
      if (a !== start && b !== goal) { a.down.push(b); b.up.push(a); }
    }
    chains.push({from: from.id, to: to.id, satisfied: satisfied, items: pts});
  }
  edges.forEach(function(e) { chain(items.get(e.from), items.get(e.to), e.satisfied); });
  nodes.forEach(function(n) {
    if (!linked[n.num]) return;
    if (!blocked[n.num]) chain(start, items.get(n.num), true);
    if (!blocking[n.num]) chain(items.get(n.num), goal, n.status === "resolved");
  });

  // The group's ends of its two routes; its place is set once the map's is known.
  var into = {id: "loose", l: 0}, outof = {id: "loose", l: goal.l - 1};
  if (per) {
    chain(start, into, true);
    chain(outof, goal, loose.every(function(n) { return n.status === "resolved"; }));
  }

  var hint = (opts.prev && opts.prev.seed) || {};
  var top = 0;
  components(items, chains, hint).forEach(function(comp) {
    var rows = order(comp, goal.l - 1, hint);
    top = place(rows, slot, top) + slot;
  });
  var span = Math.max(top - slot, 0), mid = Math.round(span / 2);

  var pill = local(sizes.start), box = local(sizes.goal);
  items.forEach(function(it) { it.x = it.l * pitch; it.a = ticket.a; });
  // A box longer than a ticket grows away from the map.
  Object.assign(start, {x: -pitch - Math.max(0, pill.a - ticket.a) / 2, y: mid, a: pill.a});
  Object.assign(goal, {x: goal.l * pitch + (box.a - ticket.a) / 2, y: mid, a: box.a});
  // A column beside the map needs its title's room between Start and Goal.
  if (per && vertical) { start.x -= GROUP_HEAD - GROUP_PAD; goal.x += GROUP_HEAD - GROUP_PAD; }

  // The group sits past all linked tickets, or else on the line from Start to Goal, its wide edge for the title on whichever side is up on screen.
  var group = null;
  if (per) {
    var head = function(up) { return up ? GROUP_HEAD : GROUP_PAD; };
    var before = head(dir === "S"), after = head(dir === "N"), over = head(!vertical);
    var step = per > 1 ? Math.min(pitch, last * pitch / (per - 1)) : 0, beside = ticket.b + STACK_GAP;
    var length = before + last * pitch + ticket.a + after;
    var breadth = over + (Math.ceil(loose.length / per) - 1) * beside + ticket.b + GROUP_PAD;
    var edge = items.size ? Math.max(span + ticket.b / 2, mid + box.b / 2, mid + pill.b / 2) + GROUP_GAP : mid - breadth / 2;
    group = {x: (last * pitch + after - before) / 2, y: edge + breadth / 2, a: length, b: breadth};
    [into, outof].forEach(function(end) { Object.assign(end, {x: group.x, y: group.y, a: length}); });
    loose.forEach(function(n, i) {
      items.set(n.num, {x: (i % per) * step, y: edge + over + ticket.b / 2 + Math.floor(i / per) * beside});
    });
  }

  var obstacles = [{x: start.x, y: start.y, w: start.a, h: pill.b}, {x: goal.x, y: goal.y, w: goal.a, h: box.b}];
  if (group) obstacles.push({x: group.x, y: group.y, w: group.a, h: group.b});
  items.forEach(function(it) { if (typeof it.id === "number") obstacles.push({x: it.x, y: it.y, w: it.a, h: ticket.b}); });
  var routes = route(chains, goal, Math.max(box.b / 2 - GOAL_INSET, 0), obstacles);

  function screen(it, size) {
    var p = flowToWorld(dir, it.x, it.y);
    return {x: p.x, y: p.y, w: size.w, h: size.h};
  }
  var out = {
    nodes: nodes.map(function(n) { return Object.assign({num: n.num}, screen(items.get(n.num), sizes.ticket)); }),
    start: screen(start, sizes.start),
    goal: screen(goal, sizes.goal),
    group: group && screen(group, vertical ? {w: group.b, h: group.a} : {w: group.a, h: group.b}),
    loose: loose.map(function(n) { return n.num; }),
    routes: routes.map(function(r) {
      return {from: r.from, to: r.to, satisfied: r.satisfied, pts: r.pts.map(function(p) { return flowToWorld(dir, p.x, p.y); })};
    }),
    seed: {},
    drifted: nodes.some(function(n) { return linked[n.num] && rank[n.num] !== depth[n.num]; })
  };
  out.bbox = bounds(out);
  // An unconnected ticket has no place in the order yet: once linked it is placed like a new one.
  items.forEach(function(it, id) { if (it.l != null) out.seed[id] = {y: it.y, l: it.l}; });
  return out;
}

// Every ticket stays in its previous column, or moves just past its furthest blocker.
function keepColumns(nodes, depth, prev) {
  var by = {}, rank = {};
  nodes.forEach(function(n) { by[n.num] = n; });
  function place(num) {
    if (rank[num] != null) return rank[num];
    var r = rank[num] = prev[num] ? prev[num].l : 0;
    (by[num].blockers || []).forEach(function(b) {
      // A blocker at no lesser depth closes a cycle on disk.
      if (by[b] && depth[b] < depth[num]) r = Math.max(r, place(b) + 1);
    });
    return (rank[num] = r);
  }
  nodes.forEach(function(n) { place(n.num); });
  return rank;
}

function blockerEdges(nodes, rank) {
  var by = {}, edges = [];
  nodes.forEach(function(n) { by[n.num] = n; });
  nodes.forEach(function(n) {
    new Set(n.blockers || []).forEach(function(b) {
      // An edge that does not advance a rank closes a cycle on disk; it is not drawn.
      if (by[b] && rank[b] < rank[n.num]) edges.push({from: b, to: n.num, satisfied: by[b].status === "resolved"});
    });
  });
  return edges;
}

// Connected groups of items, in their previous order, new ones by lowest ticket number.
function components(items, chains, hint) {
  var parent = new Map();
  items.forEach(function(it) { parent.set(it, it); });
  function find(x) {
    while (parent.get(x) !== x) x = parent.get(x);
    return x;
  }
  chains.forEach(function(c) {
    var own = c.items.filter(function(it) { return parent.has(it); });
    own.forEach(function(it) { parent.set(find(it), find(own[0])); });
  });
  var groups = new Map();
  items.forEach(function(it) {
    var root = find(it);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(it);
  });
  function lowest(g) { return Math.min.apply(null, g.map(function(it) { return typeof it.id === "number" ? it.id : Infinity; })); }
  function previous(g) {
    var known = g.filter(function(it) { return hint[it.id] != null; });
    return known.length ? mean(known.map(function(it) { return hint[it.id].y; })) : Number.MAX_VALUE;
  }
  return Array.from(groups.values()).sort(function(a, b) { return previous(a) - previous(b) || lowest(a) - lowest(b); });
}

// Rows of one component, one per rank, ordered to cross as little as possible.
function order(comp, last, hint) {
  function seed(it) {
    if (hint[it.id] != null) return hint[it.id].y;
    var known = it.up.concat(it.down).filter(function(m) { return hint[m.id] != null; });
    return known.length ? mean(known.map(function(m) { return hint[m.id].y; })) : Number.MAX_VALUE;
  }
  var rows = [];
  for (var l = 0; l <= last; l++) rows.push([]);
  comp.forEach(function(it) { rows[it.l].push(it); });
  rows.forEach(function(row) {
    row.sort(function(a, b) { return seed(a) - seed(b) || String(a.id).localeCompare(String(b.id), "en", {numeric: true}); });
  });
  var best = improve(rows, hint), held = {};
  best.forEach(function(row, l) { row.forEach(function(it, i) { held[it.id] = {y: i, l: l}; }); });
  // The next layout holds every ticket, so search that way too: feeding a result back then changes nothing.
  return improve(best, held);
}

// Sweeps from the best order until nothing crosses less.
function improve(best, hint) {
  var count = crossings(best), before;
  do {
    before = count;
    var rows = copy(best);
    for (var i = 0; i < SWEEPS && count > 0; i++) {
      sweep(rows, i % 2 === 0, hint);
      var c = crossings(rows);
      if (c < count) { count = c; best = copy(rows); }
    }
  } while (count < before);
  return best;
}

// Sort each row by the mean position of its neighbours in the row before it.
function sweep(rows, down, hint) {
  for (var i = 1; i < rows.length; i++) {
    var k = down ? i : rows.length - 1 - i;
    var ref = rows[down ? k - 1 : k + 1], key = new Map();
    rows[k].forEach(function(it, j) {
      var nb = down ? it.up : it.down;
      key.set(it, nb.length ? mean(nb.map(function(m) { return ref.indexOf(m); })) : j);
    });
    rows[k].sort(function(a, b) { return key.get(a) - key.get(b); });
    hold(rows[k], hint);
  }
}

// Tickets that shared a column in the previous layout go back in its order; all others stay put.
function hold(row, hint) {
  var columns = {};
  row.forEach(function(it, i) {
    if (typeof it.id !== "number" || hint[it.id] == null) return;
    (columns[hint[it.id].l] = columns[hint[it.id].l] || []).push(i);
  });
  Object.values(columns).forEach(function(at) {
    var held = at.map(function(i) { return row[i]; }).sort(function(a, b) { return hint[a.id].y - hint[b.id].y; });
    at.forEach(function(i, k) { row[i] = held[k]; });
  });
}

function crossings(rows) {
  var n = 0;
  for (var l = 0; l + 1 < rows.length; l++) {
    var links = [];
    rows[l].forEach(function(a, i) { a.down.forEach(function(b) { links.push([i, rows[l + 1].indexOf(b)]); }); });
    for (var i = 0; i < links.length; i++)
      for (var j = i + 1; j < links.length; j++)
        if ((links[i][0] - links[j][0]) * (links[i][1] - links[j][1]) < 0) n++;
  }
  return n;
}

// Sets y by averaging towards neighbours with at least a slot between them,
// starting at top. Returns the lowest y used.
function place(rows, slot, top) {
  rows.forEach(function(row) { row.forEach(function(it, i) { it.y = i * slot; }); });
  function pull(row, side) {
    var want = row.map(function(it) { return it[side].length ? mean(it[side].map(function(m) { return m.y; })) : it.y; });
    var fwd = [], back = [], i;
    for (i = 0; i < row.length; i++) fwd[i] = Math.max(want[i], i ? fwd[i - 1] + slot : -Infinity);
    for (i = row.length - 1; i >= 0; i--) back[i] = Math.min(want[i], i < row.length - 1 ? back[i + 1] - slot : Infinity);
    row.forEach(function(it, i) { it.y = (fwd[i] + back[i]) / 2; });
  }
  for (var r = 0; r < PLACE_ROUNDS; r++) {
    for (var k = 1; k < rows.length; k++) pull(rows[k], "up");
    for (k = rows.length - 2; k >= 0; k--) pull(rows[k], "down");
  }
  var all = rows.flat(), lo = Math.min.apply(null, all.map(function(it) { return it.y; })), hi = top;
  all.forEach(function(it) { it.y = Math.round(it.y - lo) + top; hi = Math.max(hi, it.y); });
  return hi;
}

// Orthogonal routes: every bend sits in the gap after a rank, on its own track.
function route(chains, goal, goalReach, obstacles) {
  var gaps = [];
  var routed = chains.map(function(c) {
    var segs = c.items.slice(1).map(function(b, i) {
      var a = c.items[i], s = {a: a, b: b, at: 0.5};
      (gaps[a.l + 1] = gaps[a.l + 1] || []).push(s);
      return s;
    });
    return {chain: c, segs: segs};
  });
  // In rank order, since a gap may move the dummy that the next one starts from.
  gaps.forEach(function(segs) {
    segs.forEach(function(s) {
      s.ay = s.a.y;
      s.by = s.b === goal ? clamp(s.ay, goal.y - goalReach, goal.y + goalReach) : s.b.y;
    });
    assignTracks(segs);
    segs.forEach(function(s) { if (s.b !== goal && typeof s.b.id === "string") s.b.y = s.by; });
  });
  var lines = routed.map(function(r) {
    var pts = [];
    r.segs.forEach(function(s) {
      var x0 = s.a.x + s.a.a / 2, x1 = s.b.x - s.b.a / 2;
      pts.push({x: x0, y: s.ay});
      if (s.ay !== s.by) {
        var x = x0 + TRACK_INSET + (x1 - x0 - 2 * TRACK_INSET) * s.at;
        pts.push({x: x, y: s.ay}, {x: x, y: s.by});
      }
      pts.push({x: x1, y: s.by});
    });
    return {from: r.chain.from, to: r.chain.to, satisfied: r.chain.satisfied, pts: straighten(pts)};
  });
  straightenRuns(lines, obstacles);
  return lines;
}

// Moves a run onto a neighbouring run's line wherever that costs nothing, so long routes bend less.
// The first and last run stay on their ports.
function straightenRuns(lines, obstacles) {
  var changed = true;
  function snap(line) {
    var pts = line.pts;
    // Runs are pts[i] to pts[i + 1] for even i.
    for (var i = 2; i + 3 < pts.length; i += 2) {
      for (var side of [i - 1, i + 2]) {
        var y = pts[side].y;
        if (y === pts[i].y) continue;
        var moved = straighten(pts.map(function(p, k) { return k === i || k === i + 1 ? {x: p.x, y: y} : p; }));
        if (blocked(moved, obstacles) || shares(line, moved, lines)) continue;
        // A small jog is always worth removing, a long move only if it crosses and bundles no more than before.
        if (Math.abs(y - pts[i].y) >= MIN_STEP && (crossed(line, moved, lines) > crossed(line, pts, lines) || bundled(line, moved, lines) > bundled(line, pts, lines))) continue;
        line.pts = moved;
        return true;
      }
    }
    return false;
  }
  while (changed) changed = lines.filter(snap).length > 0;
}

function segments(pts) {
  return pts.slice(1).map(function(q, i) {
    var p = pts[i], flat = p.y === q.y, a = flat ? p.x : p.y, b = flat ? q.x : q.y;
    return {flat: flat, at: flat ? p.y : p.x, lo: Math.min(a, b), hi: Math.max(a, b)};
  });
}

function blocked(pts, obstacles) {
  return segments(pts).some(function(s) {
    return obstacles.some(function(o) {
      var x = s.flat ? [s.lo, s.hi] : [s.at, s.at], y = s.flat ? [s.at, s.at] : [s.lo, s.hi];
      return x[1] > o.x - o.w / 2 && x[0] < o.x + o.w / 2 && y[1] > o.y - o.h / 2 - CLEARANCE && y[0] < o.y + o.h / 2 + CLEARANCE;
    });
  });
}

function overlaps(s, t) { return s.flat === t.flat && Math.abs(s.at - t.at) < 0.001 && Math.min(s.hi, t.hi) > Math.max(s.lo, t.lo); }

// Would pts run along the same line as a route that has neither end in common with line?
function shares(line, pts, lines) {
  var own = segments(pts);
  return lines.some(function(o) {
    if (o === line || o.from === line.from || o.to === line.to) return false;
    return segments(o.pts).some(function(t) { return own.some(function(s) { return overlaps(s, t); }); });
  });
}

// How many of the other routes' runs pts crosses.
function crossed(line, pts, lines) {
  var own = segments(pts), n = 0;
  lines.forEach(function(o) {
    if (o === line) return;
    segments(o.pts).forEach(function(t) {
      own.forEach(function(s) { if (s.flat !== t.flat && s.at > t.lo && s.at < t.hi && t.at > s.lo && t.at < s.hi) n++; });
    });
  });
  return n;
}

// How much of pts runs on top of related routes.
function bundled(line, pts, lines) {
  var own = segments(pts), n = 0;
  lines.forEach(function(o) {
    if (o === line) return;
    segments(o.pts).forEach(function(t) {
      own.forEach(function(s) { if (s.flat && overlaps(s, t)) n += Math.min(s.hi, t.hi) - Math.max(s.lo, t.lo); });
    });
  });
  return n;
}

// Spreads the cross runs of one gap over tracks, so no two routes share a line.
// A pair leaving or reaching one port from opposite sides shares a track, so the two mirror each other.
// A run leaving at the y where another arrives needs the earlier track.
function assignTracks(segs) {
  function low(s) { return Math.min(s.ay, s.by); }
  function high(s) { return Math.max(s.ay, s.by); }
  function mirrored(r, s) {
    return (r.a === s.a && r.ay === s.ay && (r.by - r.ay) * (s.by - s.ay) < 0) ||
      (r.b === s.b && r.by === s.by && (r.ay - r.by) * (s.ay - s.by) < 0);
  }
  var left = segs.filter(function(s) { return s.ay !== s.by; }).sort(function(p, q) { return low(p) - low(q) || high(q) - high(p); });
  var placed = [], tracks = [], taken = new Set();
  segs.forEach(function(s) { taken.add(s.ay).add(s.by); });
  function waitsOn(q) { return left.find(function(p) { return p.ay === q.by; }); }
  function free(s) {
    return function(t) {
      return (tracks[t] || []).every(function(r) { return low(s) - 4 >= high(r) + 4 || high(s) + 4 <= low(r) - 4 || mirrored(r, s); });
    };
  }
  while (left.length) {
    var s = left.find(function(q) { return !waitsOn(q); });
    if (!s) {
      // Runs waiting on each other, such as a straight swap: move one arrival aside.
      var seen = new Set();
      for (s = left[0]; !seen.has(s); s = waitsOn(s)) seen.add(s);
      s.by = aside(s.by, taken);
      continue;
    }
    var t = 0, fits = free(s);
    placed.forEach(function(p) { if (p.ay === s.by) t = Math.max(t, p.track + 1); });
    while (!fits(t)) t++;
    (tracks[t] = tracks[t] || []).push(s);
    s.track = t;
    placed.push(s);
    left.splice(left.indexOf(s), 1);
  }
  placed.forEach(function(s) { s.at = (s.track + 1) / (tracks.length + 1); });
}

// The nearest port offset from y that no run in the gap uses.
function aside(y, taken) {
  for (var d = PORT_STEP; ; d = d > 0 ? -d : PORT_STEP - d) {
    if (!taken.has(y + d)) {
      taken.add(y + d);
      return y + d;
    }
  }
}

// Drops repeated points and points in the middle of a straight run.
function straighten(pts) {
  var out = [];
  pts.forEach(function(p) {
    var a = out[out.length - 2], b = out[out.length - 1];
    if (b && b.x === p.x && b.y === p.y) return;
    if (a && ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y))) out.pop();
    out.push(p);
  });
  return out;
}

function bounds(out) {
  var xs = [], ys = [];
  out.nodes.concat(out.start, out.goal, out.group || []).forEach(function(b) {
    xs.push(b.x - b.w / 2, b.x + b.w / 2);
    ys.push(b.y - b.h / 2, b.y + b.h / 2);
  });
  out.routes.forEach(function(r) { r.pts.forEach(function(p) { xs.push(p.x); ys.push(p.y); }); });
  var x = Math.min.apply(null, xs), y = Math.min.apply(null, ys);
  return {x: x, y: y, w: Math.max.apply(null, xs) - x, h: Math.max.apply(null, ys) - y};
}

function mean(list) { return list.reduce(function(s, v) { return s + v; }, 0) / list.length; }
function copy(rows) { return rows.map(function(row) { return row.slice(); }); }
