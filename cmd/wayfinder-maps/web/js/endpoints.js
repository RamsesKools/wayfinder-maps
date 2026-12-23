// The virtual start (behind the map) and goal (ahead of it) along the flow
// direction. Start feeds every root ticket; the goal is an abstract cloud that
// every dead-end ticket flows into and that holds the fog. Neither is a ticket,
// so neither is selectable. The radial layout has neither.
import {S, ctx} from "./state.js";
import {clamp, hexA} from "./util.js";
import {palette, mapText} from "./theme.js";
import {chartEndpoints} from "./printchart.js";
import {NONE, placeEndpoints} from "./direction.js";

export function setupEndpoints() {
  S.startPt = S.goalPt = null;
  if (!S.nodes.length || S.dir === NONE) return;
  var nf = (S.graph && S.graph.fog ? S.graph.fog.length : 0);
  var pts = S.nodes.map(function(n) { return {x: n.x, y: n.y, root: !(n.blockers || []).length}; });
  var e = placeEndpoints(S.dir, pts, nf);
  S.startPt = e.start; S.goalPt = e.goal;
}

export var TITLE_ZOOM = 0.42; // below this the star map drops titles

// startLabel is what both styles write on the start: a GitHub map adds its issue number.
export function startLabel() {
  var g = S.graph || {}, num = g.issue && /\/issues\/(\d+)$/.exec(g.issue.url);
  return {tag: num ? "START #" + num[1] : "START", name: g.name || ""};
}

function curve(ax, ay, bx, by) {
  var dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, bow = Math.min(40, len * 0.1);
  ctx.beginPath(); ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo((ax + bx) / 2 - dy / len * bow, (ay + by) / 2 + dx / len * bow, bx, by); ctx.stroke();
}

export function drawEndpoints() {
  var s = S.startPt, g = S.goalPt; if (!s || !g) return;
  var hasDep = {};
  S.edges.forEach(function(e) { hasDep[e.from] = true; });
  ctx.strokeStyle = palette(S.light).sky.end; ctx.lineWidth = 1.1; ctx.setLineDash([2, 8]);
  var base = ctx.globalAlpha;
  S.nodes.forEach(function(n) {
    if (n.ha < 0.002) return;
    ctx.globalAlpha = base * n.ha;
    if (!(n.blockers || []).length) curve(s.x, s.y, n._x, n._y);
    if (!hasDep[n.num]) curve(n._x, n._y, g.x, g.y);
  });
  ctx.globalAlpha = base;
  ctx.setLineDash([]);
  if (S.light) return chartEndpoints(s, g);
  var breathe = 0.9 + 0.1 * Math.sin(S.clock * 0.6);
  var cg = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.r * 1.15);
  cg.addColorStop(0, "rgba(255,226,150," + (0.2 * breathe) + ")");
  cg.addColorStop(0.5, "rgba(230,170,110," + (0.08 * breathe) + ")");
  cg.addColorStop(1, "rgba(230,170,110,0)");
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(g.x, g.y, g.r * 1.15, 0, 6.2831853); ctx.fill();
  var sg = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 2.2);
  sg.addColorStop(0, "rgba(220,235,255,0.95)"); sg.addColorStop(0.4, "rgba(150,190,240,0.35)"); sg.addColorStop(1, "rgba(150,190,240,0)");
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 2.2, 0, 6.2831853); ctx.fill();
  ctx.strokeStyle = hexA("#a8c8f0", 0.6); ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.6, 0, 6.2831853); ctx.stroke();
}

export function drawEndpointLabels(a) {
  var s = S.startPt, g = S.goalPt; if (!s || !g || S.cam.s < 0.22 || a <= 0.002) return;
  var fs = clamp(12 * Math.pow(S.cam.s, 0.3), 9, 14);
  ctx.textAlign = "center"; ctx.font = "600 " + fs.toFixed(1) + "px ui-sans-serif,system-ui,sans-serif";
  var sky = palette(S.light).sky;
  ctx.fillStyle = hexA(sky.start, 0.9 * a);
  var st = startLabel(), sx = s.x * S.ec.s + S.ec.x, sy = (s.y + s.r * 1.6) * S.ec.s + S.ec.y + fs;
  mapText(ctx, S.light, st.tag, sx, sy, a);
  ctx.font = (fs - 1).toFixed(1) + "px ui-sans-serif,system-ui,sans-serif";
  if (S.cam.s >= TITLE_ZOOM) mapText(ctx, S.light, st.name.length > 32 ? st.name.slice(0, 31) + "…" : st.name, sx, sy + fs * 1.3, a);
  ctx.font = "600 " + fs.toFixed(1) + "px ui-sans-serif,system-ui,sans-serif";
  ctx.fillStyle = hexA(sky.goal, 0.9 * a);
  var t = "GOAL" + (S.graph && S.graph.name ? ": " + S.graph.name : ""); if (t.length > 40) t = t.slice(0, 39) + "…";
  mapText(ctx, S.light, t, g.x * S.ec.s + S.ec.x, (g.y - g.r * 0.85) * S.ec.s + S.ec.y, a);
  ctx.shadowBlur = 0;
}
