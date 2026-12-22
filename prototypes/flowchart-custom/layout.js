// PROTOTYPE (throwaway): own layered layout. Ranks from columns.js, barycenter ordering, orthogonal routing.
import {columns, waves} from "/js/columns.js";

export function layout(g, o) {
  var S = o.dir === "S";
  var NW = 204, NH = 64, PW = 112, PH = 36;                 // node and pill size on screen
  var A = S ? NH : NW, B = S ? NW : NH;                      // along / across extents in the local frame
  var GA = S ? 56 : 84, GB = S ? 26 : 24, PITCH = A + GA, SLOT = B + GB;
  var nodes = g.nodes, by = {};
  nodes.forEach(function(n) { by[n.num] = n; });
  var col = columns(nodes, waves(nodes));
  Object.keys(col).forEach(function(k) { col[k] = Math.round(col[k]); }); // columns() can return fractions; a rounded rank keeps blocker + 1
  var maxL = 0; nodes.forEach(function(n) { maxL = Math.max(maxL, col[n.num]); });

  var edges = [], deg = {}, dep = {};
  nodes.forEach(function(n) {
    (n.blockers || []).forEach(function(b) {
      if (!by[b]) return;
      var e = (g.edges || []).find(function(x) { return x.from === b && x.to === n.num; });
      edges.push({from: b, to: n.num, satisfied: e ? e.satisfied : by[b].status === "resolved"});
      deg[b] = (deg[b] || 0) + 1; deg[n.num] = (deg[n.num] || 0) + 1; dep[b] = 1;
    });
  });
  var linked = nodes.filter(function(n) { return deg[n.num]; });
  var loose = nodes.filter(function(n) { return !deg[n.num]; });

  var uf = {};
  function find(x) { return uf[x] === x ? x : (uf[x] = find(uf[x])); }
  linked.forEach(function(n) { uf[n.num] = n.num; });
  edges.forEach(function(e) { uf[find(e.from)] = find(e.to); });
  var comps = {};
  linked.forEach(function(n) { (comps[find(n.num)] = comps[find(n.num)] || []).push(n.num); });
  var compList = Object.keys(comps).map(function(k) { return comps[k].sort(function(a, b) { return a - b; }); })
    .sort(function(a, b) { return a[0] - b[0]; });

  var START = {id: "start", l: -1, start: true}, GOAL = {id: "goal", l: maxL + 1, goal: true};
  var items = {}, segs = [], chains = [];
  function item(id, l, dummy) { return items[id] || (items[id] = {id: id, l: l, dummy: dummy, up: [], down: []}); }
  function chain(from, to, e, comp) {
    var pts = [from], l;
    for (l = from.l + 1; l < to.l; l++) { var d = item(e.key + ":" + l, l, true); d.comp = comp; pts.push(d); }
    pts.push(to);
    for (var i = 0; i + 1 < pts.length; i++) {
      var s = {a: pts[i], b: pts[i + 1], e: e};
      segs.push(s);
      if (!s.a.start && !s.b.goal) { s.a.down.push(s.b); }
      if (!s.b.goal && !s.a.start) { s.b.up.push(s.a); }
    }
    chains.push({pts: pts, e: e});
  }
  nodes.forEach(function(n) { var it = item(n.num, col[n.num], false); it.n = n; });
  compList.forEach(function(c, ci) { c.forEach(function(num) { items[num].comp = ci; }); });
  edges.forEach(function(e) { e.key = e.from + ">" + e.to; chain(items[e.from], items[e.to], e, items[e.from].comp); });
  linked.forEach(function(n) {
    var it = items[n.num];
    if (!(n.blockers || []).some(function(b) { return by[b]; })) chain(START, it, {key: "s>" + n.num, satisfied: true, edge: "start"}, it.comp);
    if (!dep[n.num]) chain(it, GOAL, {key: n.num + ">g", satisfied: n.status === "resolved", edge: "goal"}, it.comp);
  });

  // order each component's layers with barycenter sweeps, keep the fewest crossings
  var H = o.hint || {};
  function seed(it) {
    if (H[it.id] != null) return H[it.id];
    var nb = it.up.concat(it.down).filter(function(m) { return H[m.id] != null; });
    return nb.length ? nb.reduce(function(s, m) { return s + H[m.id]; }, 0) / nb.length : 1e9;
  }
  var ordered = compList.map(function(c, ci) {
    var L = [];
    Object.keys(items).forEach(function(k) { var it = items[k]; if (it.comp === ci) (L[it.l] = L[it.l] || []).push(it); });
    for (var l = 0; l <= maxL; l++) L[l] = (L[l] || []).sort(function(a, b) {
      var d = seed(a) - seed(b);
      return d || String(a.id).localeCompare(String(b.id), "en", {numeric: true});
    });
    function cross() {
      var n = 0;
      for (var l = 0; l < maxL; l++) {
        var ss = [];
        L[l].forEach(function(a, i) { a.down.forEach(function(b) { ss.push([i, L[l + 1].indexOf(b)]); }); });
        for (var i = 0; i < ss.length; i++) for (var j = i + 1; j < ss.length; j++)
          if ((ss[i][0] - ss[j][0]) * (ss[i][1] - ss[j][1]) < 0) n++;
      }
      return n;
    }
    function sweep(down) {
      var ks = down ? L.map(function(_, i) { return i; }).slice(1) : L.map(function(_, i) { return i; }).slice(0, -1).reverse();
      ks.forEach(function(k) {
        var ref = L[down ? k - 1 : k + 1];
        var key = new Map();
        L[k].forEach(function(it, i) {
          var nb = down ? it.up : it.down;
          key.set(it, nb.length ? nb.reduce(function(s, m) { return s + ref.indexOf(m); }, 0) / nb.length : i);
        });
        L[k].sort(function(a, b) { return key.get(a) - key.get(b); });
      });
    }
    var best = L.map(function(x) { return x.slice(); }), bc = cross();
    for (var it = 0; it < 24 && bc > 0; it++) {
      sweep(it % 2 === 0);
      var c2 = cross();
      if (c2 < bc) { bc = c2; best = L.map(function(x) { return x.slice(); }); }
    }
    best.forEach(function(row, k) { L[k] = row; });
    L.crossings = bc;
    return L;
  });

  // y by neighbour averaging with a minimum gap (forward and backward push averaged)
  function place(L) {
    L.forEach(function(row) { row.forEach(function(it, i) { it.y = i * SLOT; }); });
    function pass(k, nbKey) {
      var row = L[k], want = row.map(function(it) {
        var nb = it[nbKey]; return nb.length ? nb.reduce(function(s, m) { return s + m.y; }, 0) / nb.length : it.y;
      });
      var f = [], bk = [], i;
      for (i = 0; i < row.length; i++) f[i] = Math.max(want[i], i ? f[i - 1] + SLOT : -1e9);
      for (i = row.length - 1; i >= 0; i--) bk[i] = Math.min(want[i], i < row.length - 1 ? bk[i + 1] - SLOT : 1e9);
      row.forEach(function(it, i) { it.y = (f[i] + bk[i]) / 2; });
    }
    for (var r = 0; r < 8; r++) {
      for (var k = 1; k <= maxL; k++) pass(k, "up");
      for (k = maxL - 1; k >= 0; k--) pass(k, "down");
    }
  }
  var top = 0, compBox = [];
  ordered.forEach(function(L) {
    place(L);
    var lo = 1e9, hi = -1e9;
    L.forEach(function(row) { row.forEach(function(it) { lo = Math.min(lo, it.y); hi = Math.max(hi, it.y); }); });
    L.forEach(function(row) { row.forEach(function(it) { it.y += top - lo; }); });
    compBox.push([top, top + hi - lo]);
    top += hi - lo + SLOT * 0.9;
  });
  var span = Math.max(top - SLOT * 0.9, 0), mid = span / 2;

  // goal box holds the destination and its fog
  var GW = 250, fogH = g.fog.length * 34, GH = Math.max(64 + fogH + 18, 150);
  var gA = S ? GH : GW, gB = S ? GW : GH;
  START.x = -PITCH; START.y = mid; START.a = S ? PH : PW; START.b = S ? PW : PH;
  GOAL.x = (maxL + 1) * PITCH + (gA - A) / 2; GOAL.y = mid; GOAL.a = gA; GOAL.b = gB;
  var minY = Math.min(0, mid - gB / 2), maxY = Math.max(span, mid + gB / 2);
  items.start = START; items.goal = GOAL;
  Object.keys(items).forEach(function(k) { var it = items[k]; if (!it.start && !it.goal) { it.x = it.l * PITCH; it.a = A; it.b = B; } });

  // loose tickets: their own row below everything
  var looseY = maxY + SLOT * 1.1;
  loose.forEach(function(n, i) { var it = item(n.num, 0, false); it.n = n; it.x = i * PITCH; it.y = looseY; it.a = A; it.b = B; });

  // tracks: spread the vertical runs of each gap so they do not overlap
  var gaps = {};
  segs.forEach(function(s) {
    var ay = s.a.start ? START.y : s.a.y;
    var byy = s.b.goal ? Math.max(GOAL.y - gB / 2 + 14, Math.min(GOAL.y + gB / 2 - 14, ay)) : s.b.y;
    if (s.a.start) ay = START.y;
    s.ay = ay; s.by = byy;
    (gaps[s.a.l] = gaps[s.a.l] || []).push(s);
  });
  Object.keys(gaps).forEach(function(k) {
    var list = gaps[k].filter(function(s) { return Math.abs(s.ay - s.by) > 0.5; }), tracks = [];
    list.sort(function(p, q) { return Math.min(p.ay, p.by) - Math.min(q.ay, q.by); });
    list.forEach(function(s) {
      var lo = Math.min(s.ay, s.by) - 4, hi = Math.max(s.ay, s.by) + 4, t = 0;
      while (tracks[t] && tracks[t] > lo) t++;
      tracks[t] = hi; s.track = t;
    });
    var T = Math.max(tracks.length, 1), gapW = GA - 12;
    list.forEach(function(s) { s.tn = T; });
    gaps[k].forEach(function(s) { s.T = T; });
  });
  function endX(it, dir) { return it.x + dir * it.a / 2; }
  var paths = chains.map(function(c) {
    var pts = [];
    c.pts.forEach(function(it, i) {
      if (i === c.pts.length - 1) return;
      var s = segs.find(function(q) { return q.a === it && q.b === c.pts[i + 1] && q.e === c.e; });
      var x0 = endX(it, 1), x1 = endX(c.pts[i + 1], -1), tx;
      var T = s.T, t = s.track == null ? 0 : s.track;
      var gl = x0 + 6, gw = x1 - x0 - 12;
      tx = gl + gw * (T <= 1 ? 0.5 : (t + 1) / (T + 1)) + 0;
      pts.push([x0, s.ay]);
      if (Math.abs(s.ay - s.by) > 0.5) { pts.push([tx, s.ay]); pts.push([tx, s.by]); }
      pts.push([x1, s.by]);
    });
    return {pts: pts, e: c.e};
  });

  // rotate local (x along, y across) to screen
  var minX = -PITCH - A / 2 - 10;
  function map(x, yy) { return S ? [-yy, x] : [x, yy]; }
  var all = [];
  function box(p, w, h) { all.push([p[0] - w / 2, p[1] - h / 2], [p[0] + w / 2, p[1] + h / 2]); }
  var out = {nodes: [], paths: [], dir: o.dir};
  Object.keys(items).forEach(function(k) {
    var it = items[k]; if (it.dummy || it.start || it.goal) return;
    var p = map(it.x, it.y); out.nodes.push({n: it.n, x: p[0], y: p[1], w: NW, h: NH}); box(p, NW, NH);
  });
  var sp = map(START.x, START.y), gp = map(GOAL.x, GOAL.y);
  out.start = {x: sp[0], y: sp[1], w: PW, h: PH}; box(sp, PW, PH);
  out.goal = {x: gp[0], y: gp[1], w: GW, h: GH}; box(gp, GW, GH);
  var lp = map(-A / 2, looseY);
  out.loose = {x: lp[0], y: lp[1], n: loose.length}; 
  out.paths = paths.map(function(p) {
    var mp = p.pts.map(function(q) { var m = map(q[0], q[1]); all.push(m); return m; });
    return {pts: mp, local: p.pts, e: p.e};
  });
  var x0 = Math.min.apply(null, all.map(function(q) { return q[0]; })) - 40, y0 = Math.min.apply(null, all.map(function(q) { return q[1]; })) - 50;
  var x1 = Math.max.apply(null, all.map(function(q) { return q[0]; })) + 40, y1 = Math.max.apply(null, all.map(function(q) { return q[1]; })) + 40;
  out.bbox = [x0, y0, x1 - x0, y1 - y0];
  out.hint = {};
  Object.keys(items).forEach(function(k) { var it = items[k]; if (!it.start && !it.goal && it.comp != null) out.hint[k] = it.y; });
  out.stats = {ordCross: ordered.reduce(function(s, L) { return s + L.crossings; }, 0), geoCross: geoCross(out.paths), edges: out.paths.length, comps: compList.length, loose: loose.length};
  return out;
}

// proper crossings between orthogonal polylines of different edges
function geoCross(paths) {
  function segsOf(p) { var r = []; for (var i = 0; i + 1 < p.pts.length; i++) r.push([p.pts[i], p.pts[i + 1]]); return r; }
  var n = 0, E = 0.01;
  for (var i = 0; i < paths.length; i++) for (var j = i + 1; j < paths.length; j++) {
    segsOf(paths[i]).forEach(function(s) { segsOf(paths[j]).forEach(function(t) {
      var sh = Math.abs(s[0][1] - s[1][1]) < E, th = Math.abs(t[0][1] - t[1][1]) < E;
      if (sh === th) return;
      var h = sh ? s : t, v = sh ? t : s;
      var vx = v[0][0], hy = h[0][1];
      if (vx > Math.min(h[0][0], h[1][0]) + 1 && vx < Math.max(h[0][0], h[1][0]) - 1 &&
          hy > Math.min(v[0][1], v[1][1]) + 1 && hy < Math.max(v[0][1], v[1][1]) - 1) n++;
    }); });
  }
  return n;
}

// polyline with rounded corners
export function roundPath(pts, r) {
  var d = "M" + pts[0][0] + " " + pts[0][1];
  for (var i = 1; i < pts.length - 1; i++) {
    var p = pts[i - 1], c = pts[i], q = pts[i + 1];
    var l1 = Math.hypot(c[0] - p[0], c[1] - p[1]), l2 = Math.hypot(q[0] - c[0], q[1] - c[1]);
    if (!l1 || !l2) continue;
    var rr = Math.min(r, l1 / 2, l2 / 2);
    var a = [c[0] + (p[0] - c[0]) * rr / l1, c[1] + (p[1] - c[1]) * rr / l1];
    var b = [c[0] + (q[0] - c[0]) * rr / l2, c[1] + (q[1] - c[1]) * rr / l2];
    d += "L" + a[0] + " " + a[1] + "Q" + c[0] + " " + c[1] + " " + b[0] + " " + b[1];
  }
  var e = pts[pts.length - 1];
  return d + "L" + e[0] + " " + e[1];
}
