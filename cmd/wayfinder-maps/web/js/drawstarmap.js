// The star map painter: status-coloured stars and stations, dependency edges and
// decluttered labels, drawn in the frame draw.js sets up. Dark is a glowing night
// sky, light a printed star chart (printchart.js).
import {badgeOf} from "./category.js";
import {S, ctx} from "./state.js";
import {mod, clamp, hexA, pad2, mulberry32} from "./util.js";
import {STATION, GLYPH, col, palette, mapText} from "./theme.js";
import {chartBackdrop, chartStar} from "./printchart.js";
import {drawFog, drawFogLabels, fogAt} from "./fog.js";
import {drawEndpoints, drawEndpointLabels, TITLE_ZOOM} from "./endpoints.js";
import {w2s} from "./draw.js";

// --- parallax starfield ----------------------------------------------------
var starLayers = [];
var POSEASE = 0.12; // node position tweening after a live update
export function initStars() {
  starLayers = [];
  var specs = [{f: 0.15, n: 140, sz: 0.7, a: 0.45}, {f: 0.30, n: 80, sz: 1.1, a: 0.65}, {f: 0.50, n: 34, sz: 1.7, a: 0.9}];
  var rnd = mulberry32(9001);
  specs.forEach(function(sp) {
    var arr = [];
    for (var i = 0; i < sp.n; i++) arr.push({x: rnd(), y: rnd(), t: rnd()});
    starLayers.push({f: sp.f, sz: sp.sz, a: sp.a, stars: arr});
  });
}
function backdrop(W, H) {
  if (S.light) return chartBackdrop(W, H, starLayers);
  ctx.fillStyle = "#05070d"; ctx.fillRect(0, 0, W, H);
  starLayers.forEach(function(L) {
    ctx.fillStyle = "rgba(255,255,255," + L.a + ")";
    for (var i = 0; i < L.stars.length; i++) {
      var s = L.stars[i];
      var x = mod(s.x * W + S.cam.x * L.f, W), y = mod(s.y * H + S.cam.y * L.f, H);
      var tw = 0.65 + 0.35 * Math.sin(s.t * 6.2831853);
      ctx.globalAlpha = L.a * tw;
      ctx.fillRect(x, y, L.sz, L.sz);
    }
  });
  ctx.globalAlpha = 1;
}

// --- stations, glyphs ------------------------------------------------
var BADGE = {afk: new Path2D(GLYPH.afk), hitl: new Path2D(GLYPH.hitl)};

function hexPath(x, y, R) {
  ctx.beginPath();
  for (var k = 0; k < 6; k++) {
    var a = -Math.PI / 2 + k * Math.PI / 3, px = x + Math.cos(a) * R, py = y + Math.sin(a) * R;
    if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

function drawStation(n, c, x, y, en) {
  var boost = Math.max(1, 0.5 / S.ec.s), R = c.r * 1.15 * boost * (0.4 + 0.6 * en);
  var g = ctx.createRadialGradient(x, y, 0, x, y, R);
  g.addColorStop(0, hexA(c.core, 1)); g.addColorStop(0.65, hexA(c.core, 0.94)); g.addColorStop(1, hexA(c.glow, 0.95));
  hexPath(x, y, R); ctx.fillStyle = g; ctx.fill();
  hexPath(x, y, R * 0.5); ctx.strokeStyle = "rgba(5,7,13,0.35)"; ctx.lineWidth = 1; ctx.stroke();
  stationRing(n, x, y, R + 4 * boost, en);
}

// The teal outer ring of a station, brighter while the ticket is live.
function stationRing(n, x, y, R, en) {
  var live = n.status === "frontier" || n.status === "claimed";
  hexPath(x, y, R); ctx.strokeStyle = hexA(STATION, (live ? 0.7 : 0.4) * en); ctx.lineWidth = 1.2; ctx.stroke();
}

export function drawBadge(kind, gx, gy, en) {
  var P = palette(S.light), color = P[kind];
  ctx.fillStyle = "rgba(" + P.badge + "," + (0.8 * en) + ")"; ctx.beginPath(); ctx.arc(gx, gy, 7.6, 0, 6.2831853); ctx.fill();
  ctx.strokeStyle = hexA(color, 0.5 * en); ctx.lineWidth = 1; ctx.stroke();
  ctx.save(); ctx.translate(gx - 5, gy - 5); ctx.fillStyle = hexA(color, 0.95 * en);
  ctx.fill(BADGE[kind], "evenodd"); ctx.restore();
}

// --- nodes, edges, labels ---------------------------------------------------
// drawEdge draws a curved line from the blocker (from) to the dependent (to),
// with an arrowhead landing on the dependent so the blocking direction reads at
// a glance: from --> to means "from unblocks to".
function drawEdge(e) {
  var a = S.byNum[e.from], b = S.byNum[e.to]; if (!a || !b) return;
  var ax = a._x, ay = a._y, bx = b._x, by = b._y;
  var mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
  var nx = -dy / len, ny = dx / len, bow = Math.min(46, len * 0.13);
  var cx = mx + nx * bow, cy = my + ny * bow;
  var sky = palette(S.light).sky;
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(cx, cy, bx, by);
  if (e.satisfied) { ctx.strokeStyle = sky.done; ctx.lineWidth = sky.doneWidth; ctx.setLineDash([]); }
  else { ctx.strokeStyle = sky.pending; ctx.lineWidth = sky.pendingWidth; ctx.setLineDash([4, 6]); }
  ctx.stroke(); ctx.setLineDash([]);
  // Flow particles: on a SATISFIED edge, motes drift blocker->dependent, reading
  // as energy having unlocked the next step. Staggered phases, dim at the ends.
  if (e.satisfied) {
    var nm = 2;
    for (var k = 0; k < nm; k++) {
      var u = mod(S.clock * 0.10 + k / nm + (e.from * 0.13 + e.to * 0.07), 1);
      var m = 1 - u, fx = m * m * ax + 2 * m * u * cx + u * u * bx, fy = m * m * ay + 2 * m * u * cy + u * u * by;
      ctx.fillStyle = hexA(sky.mote, sky.moteAlpha + 0.44 * Math.sin(u * Math.PI));
      ctx.beginPath(); ctx.arc(fx, fy, 1.7, 0, 6.2831853); ctx.fill();
    }
  }
  // Arrowhead at the curve MIDPOINT, pointing blocker->dependent, so direction
  // reads without crowding either vertex. For a quadratic Bezier the midpoint is
  // B(0.5)=0.25a+0.5c+0.25b and its tangent is simply b-a. The triangle is
  // centred on that point (tip half a length ahead, base half behind).
  var midx = 0.25 * ax + 0.5 * cx + 0.25 * bx, midy = 0.25 * ay + 0.5 * cy + 0.25 * by;
  var adx = bx - ax, ady = by - ay, al = Math.hypot(adx, ady) || 1, ux = adx / al, uy = ady / al;
  var ah = 7, aw = 3.8, px = -uy, py = ux;
  var tipx = midx + ux * (ah * 0.5), tipy = midy + uy * (ah * 0.5);
  ctx.beginPath();
  ctx.moveTo(tipx, tipy);
  ctx.lineTo(tipx - ux * ah + px * aw, tipy - uy * ah + py * aw);
  ctx.lineTo(tipx - ux * ah - px * aw, tipy - uy * ah - py * aw);
  ctx.closePath();
  // Opaque fill: a translucent arrow over the translucent line (or over another
  // arrow near a hub) compounds alpha and reads as two stacked shapes. The
  // satisfied/unsatisfied distinction rides on hue, not transparency.
  ctx.fillStyle = e.satisfied ? sky.arrowDone : sky.arrow;
  ctx.fill();
}

// A night body is a glow with a lit core.
function darkBody(n, c, x, y, en, beat) {
  var fl = n.flare || 0;
  var isF = n.status === "frontier";
  var pulse = isF ? (0.8 + 0.2 * beat) : 1;
  var gr = (isF ? c.gr * (0.92 + 0.16 * beat) : c.gr) * (0.55 + 0.45 * en) * (1 + fl * 0.5);
  var g = ctx.createRadialGradient(x, y, 0, x, y, gr);
  g.addColorStop(0, hexA(c.glow, Math.min(1, (0.85 * pulse + fl * 0.5) * en))); g.addColorStop(0.4, hexA(c.glow, 0.22 * pulse * en)); g.addColorStop(1, hexA(c.glow, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, gr, 0, 6.2831853); ctx.fill();
  if (n.kind === "implement") return drawStation(n, c, x, y, en);
  // Core: solid to ~0.6 of its radius, then feathered to nothing over the outer
  // 40%. A hard-edged disc reads as a flat sticker against the near-black sky;
  // letting the rim fall off makes the star look lit from within.
  var cr = c.r * (0.4 + 0.6 * en);
  var cg = ctx.createRadialGradient(x, y, 0, x, y, cr * 1.35);
  cg.addColorStop(0, hexA(c.core, 1)); cg.addColorStop(0.6, hexA(c.core, 0.92));
  cg.addColorStop(0.82, hexA(c.core, 0.45)); cg.addColorStop(1, hexA(c.core, 0));
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(x, y, cr * 1.35, 0, 6.2831853); ctx.fill();
}

function circlePath(x, y, R) { ctx.beginPath(); ctx.arc(x, y, R, 0, 6.2831853); }

// A day body is a chart symbol; only what is live glows, and the frontier pulses.
function lightBody(n, c, x, y, en, beat) {
  var station = n.kind === "implement", isF = n.status === "frontier";
  var boost = Math.max(1, 0.5 / S.ec.s);
  var R = c.r * (station ? 1.15 : 1) * boost * (0.4 + 0.6 * en);
  if (isF || n.status === "claimed") {
    var gr = c.gr * (isF ? 0.92 + 0.16 * beat : 1) * (0.55 + 0.45 * en), a = (isF ? 0.4 + 0.2 * beat : 0.4) * en;
    var g = ctx.createRadialGradient(x, y, 0, x, y, gr);
    g.addColorStop(0, hexA(c.glow, a)); g.addColorStop(0.45, hexA(c.glow, a * 0.4)); g.addColorStop(1, hexA(c.glow, 0));
    ctx.fillStyle = g; circlePath(x, y, gr); ctx.fill();
  }
  chartStar(n, c.core, x, y, R, station ? hexPath : circlePath);
  if (station) stationRing(n, x, y, R + 7 * boost, en);
}

function drawNode(n) {
  var P = palette(S.light), x = n._x, y = n._y;
  var c = Object.assign({}, col(n), P.status[n.status] || P.status.blocked);
  var out = S.light ? 1 : 0; // rings clear the chart symbol's outline
  var en = (n.enter != null) ? n.enter : 1; // 0..1 grow-in for a newly-added ticket
  var fl = n.flare || 0;                    // 1..0 burst on a status change
  // Frontier stars breathe: their glow pulses gently so the eye is drawn to what
  // is takeable now. Claimed stars carry orbital rings instead — someone
  // is already circling them.
  var isF = n.status === "frontier";
  var isC = n.status === "claimed";
  var beat = 0.5 + 0.5 * Math.sin(S.clock * 2.8);
  if (S.light) lightBody(n, c, x, y, en, beat);
  else darkBody(n, c, x, y, en, beat);
  // Flare: an expanding ring pulse marking a just-changed status.
  if (fl > 0) { ctx.strokeStyle = hexA(c.core, fl * 0.7); ctx.lineWidth = 1.5 + 2 * fl; ctx.beginPath(); ctx.arc(x, y, c.r + (1 - fl) * 40, 0, 6.2831853); ctx.stroke(); }
  if (isC) {
    ctx.strokeStyle = hexA(c.core, 0.45 + 0.25 * beat); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, c.r + out + 5 + 1.2 * beat, 0, 6.2831853); ctx.stroke();
    ctx.strokeStyle = hexA(c.core, 0.18 + 0.14 * beat); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, c.r + out + 11 + 1.8 * beat, 0, 6.2831853); ctx.stroke();
  }
  // Undermined: a red cracked halo — an uneven dashed ring, its gaps travelling,
  // marking a decision resting on a premise a later ticket destroyed.
  if (n.undermined) {
    ctx.strokeStyle = hexA(P.undermined, 0.55 + 0.2 * Math.sin(S.clock * 3.5 + n.num));
    ctx.lineWidth = 1.6; ctx.setLineDash([5, 4, 2, 4]); ctx.lineDashOffset = -S.clock * 9;
    ctx.beginPath(); ctx.arc(x, y, c.r + 9, 0, 6.2831853); ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
  var badge = badgeOf(n);
  if (badge && S.cam.s >= 0.25) drawBadge(badge, x + c.r + 9 + 2 * out, y - c.r - 9 - 2 * out, en);
  if (S.selected === n) { ctx.strokeStyle = P.selected; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, c.r + 11, 0, 6.2831853); ctx.stroke(); }
}

function drawLabels(a) {
  if (S.cam.s < 0.22 || a <= 0.002) return; // very far out: no text at all
  var numOnly = S.cam.s < TITLE_ZOOM;       // far out: ticket number only
  var fs = clamp(11 * Math.pow(S.cam.s, 0.3), 8, 13); // subtle shrink as you zoom out
  var SANS = "px ui-sans-serif,system-ui,sans-serif";
  var numFont = fs.toFixed(1) + SANS, titleFont = (fs + 1.5).toFixed(1) + SANS;
  ctx.textAlign = "left";
  var P = palette(S.light);
  // Greedy declutter: each label prefers to sit just under its star, but if that
  // box would collide with one already placed it is nudged down (then up) until
  // it clears. Deterministic order (nodes are number-sorted) keeps it stable.
  var placed = [], h = fs + 3.5, step = h + 2, tries = [0, step, -step, 2 * step, -2 * step, 3 * step];
  S.nodes.forEach(function(n) {
    if (n.ha < 0.002) return;
    var s = w2s(n), c = col(n);
    var label = pad2(n.num), title = "";
    if (!numOnly) { title = n.title.length > 30 ? n.title.slice(0, 29) + "…" : n.title; label += "  "; }
    ctx.font = numFont; var nw = ctx.measureText(label).width;
    ctx.font = titleFont; var w = nw + ctx.measureText(title).width, cx = s.x, cy = s.y + c.r * S.cam.s + fs + (S.light ? 7 : 3), fy = cy;
    for (var ti = 0; ti < tries.length; ti++) {
      var ty = cy + tries[ti], ok = true;
      for (var pi = 0; pi < placed.length; pi++) {
        var p = placed[pi];
        if (Math.abs(cx - p.x) < (w + p.w) / 2 + 4 && Math.abs(ty - p.y) < h + 2) { ok = false; break; }
      }
      if (ok) { fy = ty; break; }
    }
    placed.push({x: cx, y: fy, w: w});
    var la = a * n.fa * n.ha;
    if (la <= 0.002) return;
    ctx.fillStyle = hexA(P.label[n.status] || P.text, la);
    ctx.font = numFont; mapText(ctx, S.light, label, cx - w / 2, fy, la);
    if (title) { ctx.font = titleFont; mapText(ctx, S.light, title, cx - w / 2 + nw, fy, la); }
  });
  ctx.shadowBlur = 0;
}

// place eases each node toward its layout position, so a live update tweens, and adds the idle bob.
function place() { S.nodes.forEach(bob); }

function bob(n) {
  if (n.px == null) { n.px = n.x; n.py = n.y; }
  n.px += (n.x - n.px) * POSEASE; n.py += (n.y - n.py) * POSEASE;
  var ph = n.num * 1.7;
  n._x = n.px + (S.freeze ? 0 : Math.sin(S.clock * 0.7 + ph) * 2.4);
  n._y = n.py + (S.freeze ? 0 : Math.cos(S.clock * 0.55 + ph) * 2.4);
}

// world paints under the camera transform.
function world(fogDim) {
  ctx.globalAlpha = S.mapAlpha; drawEndpoints();
  ctx.globalAlpha = S.mapAlpha * fogDim; drawFog();
  S.edges.forEach(function(e) {
    var a = S.byNum[e.from], b = S.byNum[e.to], ha = a && b ? Math.min(a.ha, b.ha) : 1;
    if (ha < 0.002) return;
    ctx.globalAlpha = S.mapAlpha * e.fa * ha; drawEdge(e);
  });
  // Dimmed nodes go first so the lit chain stays on top.
  S.nodes.forEach(function(n) { if (n.fa < 1 && n.ha >= 0.002) { ctx.globalAlpha = S.mapAlpha * n.fa * n.ha; drawNode(n); } });
  S.nodes.forEach(function(n) { if (n.fa >= 1 && n.ha >= 0.002) { ctx.globalAlpha = S.mapAlpha * n.ha; drawNode(n); } });
}

// labels paints in screen space, taking the fade as an argument rather than through
// globalAlpha: WebKit's canvas ignores globalAlpha on fillText once a shadow is set,
// so text drawn that way stays fully opaque while the constellation dissolves. Baking
// the alpha into the text and shadow colours is honoured by every engine.
function labels(fogDim) {
  drawLabels(S.mapAlpha); drawEndpointLabels(S.mapAlpha); drawFogLabels(S.mapAlpha * fogDim);
}

// hit picks the nearest star within reach, else the start node, else a fog patch's ticket.
function hit(mx, my, pad) {
  var best = null, bd = 1e9, minHit = pad || 15;
  S.nodes.forEach(function(n) {
    var s = w2s(n); var d = Math.hypot(s.x - mx, s.y - my);
    if (d < Math.max(minHit, col(n).r * S.cam.s + 8) && d < bd) { bd = d; best = n; }
  });
  if (best) return best;
  var p = S.startPt && w2s(S.startPt);
  if (p && Math.hypot(p.x - mx, p.y - my) < Math.max(minHit, S.startPt.r * S.cam.s + 8)) return "start";
  return fogAt(mx, my, pad);
}

export var starMap = {backdrop: backdrop, place: place, world: world, labels: labels, hit: hit, fogAt: fogAt};
