// The frame: the render loop, camera easing, focus dimming and the map
// fade-in/out transition. The painter of the style on screen draws inside it.
//
// A painter is {begin(), backdrop(W,H), place(n), world(fogDim), labels(fogDim), hit(mx,my,pad)}:
// begin runs first in a frame, backdrop fills the screen, place sets a node's display position _x/_y from its
// eased px/py, world draws under the camera transform, labels draws in screen
// space, and hit returns the ticket at a screen point, "start" or null. Both draws
// apply S.mapAlpha and each node's and edge's focus alpha (fa, ha) themselves.
import {S, ctx, dpr} from "./state.js";
import {clamp} from "./util.js";
import {chain} from "./focus.js";
import {catKey, litCategory, isFinished} from "./category.js";
import {starMap} from "./drawstarmap.js";
import {flowChart} from "./drawflow.js";

var EASE = 0.28;    // cam eases toward goal each frame
var POSEASE = 0.12; // node position tweening after a live update
var FOCUS_DIM = 0.15, FOCUS_RATE = 6; // off-chain opacity; focus fade rate per second
var T0 = (window.performance && performance.now ? performance.now() : Date.now());
var focusEdges = null, focusNum = null, focusMode = null, focusSet = null, fogDim = 1;

// focusOf returns the lit part of the graph for the lit category, else the selected ticket; null when nothing dims.
function focusOf() {
  if (S.category) return categoryOf();
  var n = S.selected;
  if (!n || !S.byNum[n.num] || S.focus === "off") return null;
  if (focusEdges !== S.edges || focusNum !== n.num || focusMode !== S.focus) { focusEdges = S.edges; focusNum = n.num; focusMode = S.focus; focusSet = chain(S.edges, n.num, S.focus); }
  return focusSet;
}

var catCache = {nodes: null, edges: null, key: null, set: null};
function categoryOf() {
  var key = catKey(S.category);
  if (catCache.nodes !== S.nodes || catCache.edges !== S.edges || catCache.key !== key) catCache = {nodes: S.nodes, edges: S.edges, key: key, set: litCategory(S.nodes, S.edges, S.category)};
  return catCache.set;
}


// easeFocus moves each node, edge and the fog/endpoints toward their focus opacity.
// A new edge or node starts at its target so a live update does not flash it in.
function easeFocus(F, dt) {
  var k = 1 - Math.exp(-dt * FOCUS_RATE);
  function step(v, tgt) { v += (tgt - v) * k; return Math.abs(tgt - v) < 0.002 ? tgt : v; }
  S.nodes.forEach(function(n) {
    if (n.fa == null) n.fa = F && !F.nodes.has(n.num) ? FOCUS_DIM : 1;
    n.fa = step(n.fa, F && !F.nodes.has(n.num) ? FOCUS_DIM : 1);
    var shown = S.todoOnly && isFinished(n) && !(F && F.nodes.has(n.num)) ? FOCUS_DIM : 1;
    if (n.ha == null) n.ha = shown;
    n.ha = step(n.ha, shown);
  });
  S.edges.forEach(function(e) {
    if (e.fa == null) e.fa = F && !F.edges.has(e) ? FOCUS_DIM : 1;
    e.fa = step(e.fa, F && !F.edges.has(e) ? FOCUS_DIM : 1);
  });
  fogDim = step(fogDim, F ? FOCUS_DIM : 1);
}

export function startFade(from, to, dur, cb) {
  var f = S.fade;
  f.from = from; f.to = to; f.t = 0; f.dur = dur; f.cb = cb || null; f.on = true;
  S.mapAlpha = from;
}

// w2s maps a node's DISPLAY position (set each frame by the painter) to screen.
// It reads the effective camera ec (base cam folded with the transition zoom)
// so nodes, labels and hit-testing all stay aligned mid-transition.
export function w2s(n) {
  var x = (n._x != null ? n._x : n.x), y = (n._y != null ? n._y : n.y);
  return {x: x * S.ec.s + S.ec.x, y: y * S.ec.s + S.ec.y};
}

export function painter() { return S.drawn === "flowchart" ? flowChart : starMap; }

export function render() {
  var paint = painter();
  var W = innerWidth, H = innerHeight;
  var now = ((window.performance && performance.now ? performance.now() : Date.now()) - T0) / 1000;
  var dt = now - S.lastClock; if (dt < 0 || dt > 0.1) dt = 0.016; S.lastClock = now; S.clock = now;
  // Per node: ease the render base (px,py) toward the true layout position so a
  // structural update tweens rather than jumps; let the painter place it; decay the
  // status-change flare and ramp a new node's grow-in. Edges/labels/hit-testing
  // all read _x/_y, so nothing detaches.
  paint.begin();
  for (var i = 0; i < S.nodes.length; i++) {
    var n = S.nodes[i];
    if (n.px == null) { n.px = n.x; n.py = n.y; }
    n.px += (n.x - n.px) * POSEASE; n.py += (n.y - n.py) * POSEASE;
    paint.place(n);
    if (n.flare > 0) n.flare = Math.max(0, n.flare - dt / 1.1);
    if (n.enter != null && n.enter < 1) n.enter = Math.min(1, n.enter + dt / 0.55);
  }
  // Camera eases toward its goal every frame — pan, zoom and select all just
  // move the goal, giving weighty motion instead of instant jumps.
  S.cam.x += (S.goal.x - S.cam.x) * EASE; S.cam.y += (S.goal.y - S.cam.y) * EASE; S.cam.s += (S.goal.s - S.cam.s) * EASE;
  // Advance the load/unload fade (smoothstep), then derive the effective camera:
  // a gentle zoom coupled to mapAlpha, taken about the viewport centre.
  if (S.fade.on) {
    S.fade.t += dt; var u = clamp(S.fade.t / S.fade.dur, 0, 1); var e = u * u * (3 - 2 * u);
    S.mapAlpha = S.fade.from + (S.fade.to - S.fade.from) * e;
    if (u >= 1) { S.fade.on = false; if (S.fade.cb) { var cb = S.fade.cb; S.fade.cb = null; cb(); } }
  }
  var zt = 0.95 + 0.05 * S.mapAlpha, Cx = W / 2, Cy = H / 2;
  S.ec.s = S.cam.s * zt; S.ec.x = Cx + (S.cam.x - Cx) * zt; S.ec.y = Cy + (S.cam.y - Cy) * zt;
  var F = focusOf();
  easeFocus(F, dt);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paint.backdrop(W, H); // never fades
  ctx.save(); ctx.globalAlpha = S.mapAlpha; ctx.translate(S.ec.x, S.ec.y); ctx.scale(S.ec.s, S.ec.s);
  paint.world(fogDim);
  ctx.restore();
  paint.labels(fogDim);
  requestAnimationFrame(render);
}
