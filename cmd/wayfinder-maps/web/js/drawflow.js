// The flowchart painter: boxes and orthogonal routes from flowlayout.js, drawn in the frame draw.js sets up.
import {badgeOf} from "./category.js";
import {S, ctx} from "./state.js";
import {clamp, hexA, mod, pad2} from "./util.js";
import {palette} from "./theme.js";
import {flowLayout} from "./flowlayout.js";
import {tween} from "./flowtween.js";
import {drawBadge} from "./drawstarmap.js";
import {w2s} from "./draw.js";
import {startLabel} from "./endpoints.js";

var TICKET = {w: 220, h: 56}, START = {w: 220, h: 56}, GOAL_W = 250;
var GOAL_HEAD = 46, FOG_HEAD = 24, FOG_ROW = 32;
var MORPH = 0.6; // seconds a live update takes
var NUM_ONLY = 0.54; // below this zoom titles are too small to read
var TIP = 14, RADIUS = 10; // hexagon point depth and corner radius
var SANS = "ui-sans-serif,system-ui,sans-serif", MONO = "ui-monospace,SFMono-Regular,Menlo,monospace";
var TITLE_FONT = "14px " + SANS;

// arrangeFlow lays the open map out as a flowchart and moves the tickets onto their boxes.
// A live update morphs there from what is on screen, anything else is there at once.
// fresh forgets the previous layout, but still morphs.
export function arrangeFlow(live, fresh) {
  var fog = S.graph.fog || [];
  var goal = {w: GOAL_W, h: GOAL_HEAD + (fog.length ? FOG_HEAD + fog.length * FOG_ROW + 8 : 0)};
  var was = S.flow;
  S.flow = flowLayout({nodes: S.nodes}, {dir: S.flowDir, sizes: {ticket: TICKET, start: START, goal: goal}, prev: live && !fresh ? was : null, stable: S.stableLayout});
  S.flow.goal.rows = fog.map(function(f, i) { return {title: f.title, clearsWith: f.clearsWith, i: i}; });
  var same = live && S.morph && look(S.flow) === look(was);
  S.flow.nodes.forEach(function(b, i) { b.n = S.nodes[i]; b.n.x = b.x; b.n.y = b.y; });
  if (same) return; // the running morph already ends there
  var from = live ? S.shown : null;
  S.morph = from ? {from: from, at: null} : null;
  show(from || S.flow, from ? 0 : 1);
}

function look(layout) {
  return JSON.stringify(layout, function(k, v) { return k === "n" || k === "seed" ? undefined : v; });
}

function show(from, p) {
  S.shown = tween(from, S.flow, p);
  S.shown.nodes.forEach(function(b) { b.n._x = b.x; b.n._y = b.y; });
}

// The clock starts on the first frame drawn, so an update in a hidden tab still morphs.
function place() {
  if (!S.morph) return;
  if (S.morph.at === null) S.morph.at = S.clock;
  var p = clamp((S.clock - S.morph.at) / MORPH, 0, 1);
  show(S.morph.from, p);
  if (p >= 1) S.morph = null;
}

// --- shapes -----------------------------------------------------------------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x - w / 2 + r, y - h / 2);
  ctx.arcTo(x + w / 2, y - h / 2, x + w / 2, y + h / 2, r);
  ctx.arcTo(x + w / 2, y + h / 2, x - w / 2, y + h / 2, r);
  ctx.arcTo(x - w / 2, y + h / 2, x - w / 2, y - h / 2, r);
  ctx.arcTo(x - w / 2, y - h / 2, x + w / 2, y - h / 2, r);
  ctx.closePath();
}

// boxPath outlines a ticket, grown by g on every side.
function boxPath(n, g) {
  var x = n._x, y = n._y, w = TICKET.w / 2 + g, h = TICKET.h / 2 + g;
  if (n.kind !== "implement") return roundRect(x, y, w * 2, h * 2, RADIUS + g);
  var tip = TIP * h / (TICKET.h / 2);
  ctx.beginPath();
  ctx.moveTo(x - w, y); ctx.lineTo(x - w + tip, y - h); ctx.lineTo(x + w - tip, y - h);
  ctx.lineTo(x + w, y); ctx.lineTo(x + w - tip, y + h); ctx.lineTo(x - w + tip, y + h);
  ctx.closePath();
}

function outline(n, grow, color, width) {
  boxPath(n, grow); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}

function fit(text, width) {
  if (ctx.measureText(text).width <= width) return text;
  while (text.length > 1 && ctx.measureText(text + "…").width > width) text = text.slice(0, -1);
  return text.trimEnd() + "…";
}

// wrap breaks a title over at most two lines of the given width.
function wrap(text, width) {
  var words = text.split(" "), first = words.shift();
  while (words.length && ctx.measureText(first + " " + words[0]).width <= width) first += " " + words.shift();
  return words.length ? [fit(first, width), fit(words.join(" "), width)] : [fit(first, width)];
}

// --- tickets ----------------------------------------------------------------
function drawTicket(n, alpha) {
  var P = palette(S.light), c = P.status[n.status] || P.status.blocked, x = n._x, y = n._y;
  var en = n.enter != null ? n.enter : 1, fl = n.flare || 0;
  var isF = n.status === "frontier", isC = n.status === "claimed";
  var beat = 0.5 + 0.5 * Math.sin(S.clock * 2.8);
  ctx.globalAlpha = alpha * (0.2 + 0.8 * en);
  if (isF) outline(n, 4, hexA(c.glow, (0.22 + 0.2 * beat) * P.halo), 6);
  if (isC) {
    outline(n, 3, hexA(c.glow, (0.16 + 0.1 * beat) * P.halo), 8);
    outline(n, 5 + 1.2 * beat, hexA(c.core, (0.45 + 0.25 * beat) * P.halo), 1.5);
    outline(n, 11 + 1.8 * beat, hexA(c.core, (0.18 + 0.14 * beat) * P.halo), 1);
  }
  boxPath(n, 0);
  ctx.fillStyle = P.box; ctx.fill();
  ctx.fillStyle = hexA(c.glow, isF || isC ? P.tintLit : P.tint); ctx.fill();
  ctx.strokeStyle = c.glow; ctx.lineWidth = isF || isC ? 2 : 1.4; ctx.stroke();
  if (fl > 0) outline(n, (1 - fl) * 30, hexA(c.core, fl * 0.7), 1.5 + 2 * fl);
  if (n.undermined) {
    ctx.setLineDash([7, 4, 2, 4]); outline(n, 4, P.undermined, 2); ctx.setLineDash([]);
  }
  if (S.selected === n) outline(n, n.undermined ? 8 : 5, P.selected, 1.5);
  drawTitle(n, c, x, y);
  var badge = badgeOf(n);
  if (badge && S.cam.s >= 0.25) drawBadge(badge, x + TICKET.w / 2 - TIP - 4, y - TICKET.h / 2, en);
}

function drawTitle(n, c, x, y) {
  if (S.cam.s < 0.2) return;
  var P = palette(S.light), color = P.label[n.status] || P.text, label = "#" + pad2(n.num);
  ctx.textAlign = "center";
  if (S.cam.s < NUM_ONLY) { // far out: a big ticket number is all that stays readable
    ctx.font = "600 24px " + MONO; ctx.fillStyle = color;
    ctx.fillText(label, x, y + 8);
    return;
  }
  ctx.font = TITLE_FONT;
  var lines = wrap(n.title, TICKET.w - 2 * TIP - 8), top = y - (lines.length * 16 + 14) / 2 + 9;
  ctx.font = "600 12px " + MONO; ctx.fillStyle = hexA(c.core, 0.8);
  ctx.fillText(label + " " + (n.type || ""), x, top);
  ctx.font = TITLE_FONT; ctx.fillStyle = color;
  lines.forEach(function(line, i) { ctx.fillText(line, x, top + 17 + i * 16); });
}

// --- routes -----------------------------------------------------------------
// A route on its way out has lost its tickets or edge, and keeps the dimming it last had.
function routeStyle(r, edges) {
  var ends = r.from === "start" || r.to === "goal";
  if (r.from === "loose" || r.to === "loose") {
    var loose = S.flow.loose.map(function(n) { return S.byNum[n].ha; });
    if (loose.length) r.dim = Math.max.apply(null, loose);
  } else if (ends) {
    var end = S.byNum[r.from === "start" ? r.to : r.from];
    if (end) r.dim = end.ha;
  } else {
    var e = edges[r.from + ">" + r.to], a = S.byNum[r.from], b = S.byNum[r.to];
    if (e && a && b) r.dim = e.fa * Math.min(a.ha, b.ha);
  }
  return {r: r, alpha: (r.dim != null ? r.dim : 1) * r.alpha, ends: ends};
}

function drawRoute(it, satisfied, alpha) {
  var r = it.r, pts = r.pts, last = pts[pts.length - 1], prev = pts[pts.length - 2];
  var P = palette(S.light), color = satisfied ? (it.ends ? P.endDone : P.routeDone) : (it.ends ? P.end : P.route);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color; ctx.lineWidth = it.ends ? 1.2 : 1.6;
  ctx.setLineDash(satisfied ? [] : [6, 5]);
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (var i = 1; i + 1 < pts.length; i++) {
    var p = pts[i - 1], q = pts[i], s = pts[i + 1];
    var bend = Math.min(RADIUS, Math.hypot(q.x - p.x, q.y - p.y) / 2, Math.hypot(s.x - q.x, s.y - q.y) / 2);
    ctx.arcTo(q.x, q.y, s.x, s.y, bend);
  }
  ctx.lineTo(last.x, last.y); ctx.stroke(); ctx.setLineDash([]);
  var len = Math.hypot(last.x - prev.x, last.y - prev.y) || 1, ux = (last.x - prev.x) / len, uy = (last.y - prev.y) / len;
  ctx.beginPath(); ctx.moveTo(last.x, last.y);
  ctx.lineTo(last.x - ux * 8 - uy * 4, last.y - uy * 8 + ux * 4);
  ctx.lineTo(last.x - ux * 8 + uy * 4, last.y - uy * 8 - ux * 4);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}

function drawRoutes() {
  var edges = {};
  S.edges.forEach(function(e) { edges[e.from + ">" + e.to] = e; });
  // Lit and satisfied routes go last, so they stay on top where routes share a line.
  S.shown.routes.map(function(r) { return routeStyle(r, edges); })
    .sort(function(a, b) { return a.alpha - b.alpha || a.r.sat - b.r.sat; })
    .forEach(function(it) {
      // A route whose dependency is turning cross fades between its two looks.
      [false, true].forEach(function(satisfied) {
        var alpha = S.mapAlpha * it.alpha * (satisfied ? it.r.sat : 1 - it.r.sat);
        if (alpha >= 0.002) drawRoute(it, satisfied, alpha);
      });
    });
}

// --- start and goal ---------------------------------------------------------
function drawStart() {
  var P = palette(S.light), s = S.shown.start;
  roundRect(s.x, s.y, s.w, s.h, s.h / 2);
  ctx.fillStyle = P.startFill; ctx.fill(); ctx.strokeStyle = P.startLine; ctx.lineWidth = 1.4; ctx.stroke();
  if (S.cam.s < 0.2) return;
  var st = startLabel();
  ctx.textAlign = "center"; ctx.fillStyle = P.startText;
  if (S.cam.s < NUM_ONLY) { ctx.font = "600 24px " + SANS; ctx.fillText("START", s.x, s.y + 8); return; }
  ctx.font = "12px " + SANS;
  var lines = st.name ? wrap(st.name, s.w - s.h) : [], top = s.y - (lines.length * 15 + 14) / 2 + 9;
  ctx.font = "600 12px " + MONO; ctx.fillText(st.tag, s.x, top);
  ctx.font = "12px " + SANS;
  lines.forEach(function(line, i) { ctx.fillText(line, s.x, top + 17 + i * 15); });
}

// fogRow is the box of the i-th undecided item inside the goal box g.
function fogRow(g, i) {
  return {x: g.x, y: g.y - g.h / 2 + GOAL_HEAD + FOG_HEAD + i * FOG_ROW + FOG_ROW / 2 - 3, w: g.w - 24, h: FOG_ROW - 5};
}

// fogAt returns the ticket that clears the fog item at a screen point, or null.
// The nearest row in reach wins, so an unlinked one is never taken for its neighbour.
function fogAt(mx, my, pad) {
  if (!S.shown || S.cam.s < NUM_ONLY) return null; // the rows are not drawn
  var best = null, bd = Infinity;
  S.shown.goal.rows.forEach(function(f) {
    var row = fogRow(S.shown.goal, f.i), d = Math.abs(my - w2s(row).y);
    if (f.alpha >= 0.5 && d < bd && inBox(row, row.w, row.h, mx, my, pad || 0)) { bd = d; best = f; }
  });
  return (best && S.byNum[best.clearsWith]) || null;
}

function drawGoal(fogDim) {
  var P = palette(S.light), g = S.shown.goal, left = g.x - g.w / 2, top = g.y - g.h / 2;
  roundRect(g.x, g.y, g.w, g.h, 14);
  ctx.fillStyle = P.goalFill; ctx.fill(); ctx.strokeStyle = P.goalLine; ctx.lineWidth = 1.6; ctx.stroke();
  if (S.cam.s < 0.2) return;
  ctx.textAlign = "center"; ctx.fillStyle = P.goalText;
  if (S.cam.s < NUM_ONLY) { ctx.font = "600 24px " + SANS; ctx.fillText("GOAL", g.x, g.y + 8); return; }
  ctx.font = "600 13px " + SANS;
  ctx.fillText(fit("GOAL" + (S.graph.name ? ": " + S.graph.name : ""), g.w - 24), g.x, top + 28);
  if (!g.rows.length) return;
  ctx.save(); roundRect(g.x, g.y, g.w, g.h, 14); ctx.clip(); // the box may still be growing
  ctx.globalAlpha = S.mapAlpha * fogDim * Math.max.apply(null, g.rows.map(function(f) { return f.alpha; }));
  ctx.textAlign = "left"; ctx.font = "600 9.5px " + MONO; ctx.fillStyle = P.fogHead;
  ctx.fillText("NOT YET SPECIFIED", left + 14, top + GOAL_HEAD + 12);
  g.rows.forEach(function(f) {
    var row = fogRow(g, f.i), y = row.y;
    ctx.globalAlpha = S.mapAlpha * fogDim * f.alpha;
    roundRect(row.x, y, row.w, row.h, 6);
    ctx.fillStyle = P.fogFill; ctx.fill();
    ctx.setLineDash([3, 4]); ctx.strokeStyle = P.fogLine; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    var ref = f.clearsWith ? "#" + pad2(f.clearsWith) : "";
    ctx.textAlign = "left"; ctx.font = "italic 11px " + SANS; ctx.fillStyle = P.fogText;
    ctx.fillText(fit(f.title, g.w - (ref ? 80 : 44)), left + 20, y + 4);
    ctx.textAlign = "right"; ctx.font = "10px " + MONO;
    ctx.fillText(ref, left + g.w - 20, y + 4);
  });
  ctx.restore();
}

function drawGroup() {
  var P = palette(S.light), g = S.shown.group;
  if (!g) return;
  // As lit as its brightest ticket; on its way out it keeps the dimming it last had.
  var lit = S.flow.loose.map(function(n) { return Math.min(S.byNum[n].fa, 1) * S.byNum[n].ha; });
  if (lit.length) g.dim = Math.max.apply(null, lit);
  ctx.globalAlpha = S.mapAlpha * g.alpha * (g.dim != null ? g.dim : 1);
  roundRect(g.x, g.y, g.w, g.h, 14);
  ctx.setLineDash([6, 5]); ctx.strokeStyle = P.startLine; ctx.lineWidth = 1.4; ctx.stroke(); ctx.setLineDash([]);
  if (S.cam.s < 0.2) return;
  var far = S.cam.s < NUM_ONLY;
  ctx.textAlign = "center"; ctx.fillStyle = P.startText; ctx.font = "600 " + (far ? 18 : 12) + "px " + SANS;
  ctx.fillText(fit(far ? "NO DEPENDENCIES" : "Tickets without dependencies", g.w - 16), g.x, g.y - g.h / 2 + (far ? 27 : 24));
}

// --- painter ----------------------------------------------------------------
// The docs site's flowchart dot grid (docs/assets/flowfield.js), drifting with a pan.
var CELL = 28, DRIFT = 0.12;

function backdrop(W, H) {
  var P = palette(S.light);
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = P.grid;
  for (var y = mod(S.cam.y * DRIFT, CELL); y < H; y += CELL) {
    for (var x = mod(CELL / 2 + S.cam.x * DRIFT, CELL); x < W; x += CELL) ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
  }
}

function world(fogDim) {
  if (!S.shown) return;
  drawGroup();
  drawRoutes();
  ctx.globalAlpha = S.mapAlpha; drawStart(); drawGoal(fogDim);
  // Dimmed tickets go first so the lit chain stays on top.
  function tickets(lit) {
    S.shown.nodes.forEach(function(b) {
      var n = b.n;
      if ((n.fa >= 1) === lit && n.ha * b.alpha >= 0.002) drawTicket(n, S.mapAlpha * Math.min(n.fa, 1) * n.ha * b.alpha);
    });
  }
  tickets(false);
  tickets(true);
}

// All flowchart text sits inside boxes and scales with them, so world() draws it.
function labels() {}

// inBox: is screen point (mx,my) within pad of the box of size w by h centred on the world point n.
function inBox(n, w, h, mx, my, pad) {
  var p = w2s(n);
  return Math.abs(mx - p.x) <= w / 2 * S.ec.s + pad && Math.abs(my - p.y) <= h / 2 * S.ec.s + pad;
}

function hit(mx, my, pad) {
  var p = pad || 0;
  // What is on screen, so a ticket that is still faint or already gone takes no clicks.
  var b = S.shown && S.shown.nodes.find(function(b) { return b.alpha >= 0.5 && S.byNum[b.num] && inBox(b.n, TICKET.w, TICKET.h, mx, my, p); });
  if (b) return b.n;
  if (S.shown && inBox(S.shown.start, START.w, START.h, mx, my, p)) return "start";
  return fogAt(mx, my, p);
}

export var flowChart = {backdrop: backdrop, place: place, world: world, labels: labels, hit: hit, fogAt: fogAt};
