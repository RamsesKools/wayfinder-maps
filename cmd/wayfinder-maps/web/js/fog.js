// Fog patches (open questions not yet sharp enough to ticket) sit as faint
// nebulae, each tethered to the ticket that will clear it. Positions are
// deterministic. With a flow direction they sit inside the goal cloud, spread
// by the golden angle. In the radial layout they sit in the void past the
// outermost ring: an anchored patch out past its ticket's angle, an unanchored
// one spread by the golden angle. A patch with a ticket carries a ringed beacon and its number,
// and is clickable.
import {S, ctx} from "./state.js";
import {clamp, hexA, mulberry32, pad2} from "./util.js";
import {palette, mapText} from "./theme.js";
import {chartCloud} from "./printchart.js";

export function setupFog() {
  S.fogPts = [];
  if (!S.graph || !S.graph.fog || !S.graph.fog.length) return;
  var g = S.goalPt;
  if (!g) { setupRimFog(); return; }
  var rnd = mulberry32(4242), n = S.graph.fog.length;
  S.graph.fog.forEach(function(f, i) {
    var anc = f.clearsWith ? S.byNum[f.clearsWith] : null;
    var ang = i * 2.399963 + rnd() * 0.4, rad = n === 1 ? 0 : g.r * 0.55 * Math.sqrt((i + 0.5) / n);
    S.fogPts.push({title: f.title, anchor: anc || null, x: g.x + Math.cos(ang) * rad, y: g.y + Math.sin(ang) * rad});
  });
}

function setupRimFog() {
  if (!S.nodes.length) return;
  var cx = 0, cy = 0; S.nodes.forEach(function(n) { cx += n.x; cy += n.y; }); cx /= S.nodes.length; cy /= S.nodes.length;
  var rim = 0; S.nodes.forEach(function(n) { rim = Math.max(rim, Math.hypot(n.x - cx, n.y - cy)); }); rim += 130;
  var rnd = mulberry32(4242);
  S.graph.fog.forEach(function(f, i) {
    var anc = f.clearsWith ? S.byNum[f.clearsWith] : null;
    var ang = anc ? Math.atan2(anc.y - cy, anc.x - cx) + (rnd() - 0.5) * 0.3 : (i * 2.399963 + rnd() * 0.4);
    S.fogPts.push({title: f.title, anchor: anc || null, x: cx + Math.cos(ang) * rim, y: cy + Math.sin(ang) * rim});
  });
}

export function drawFog() {
  var sky = palette(S.light).sky;
  for (var i = 0; i < S.fogPts.length; i++) {
    var f = S.fogPts[i];
    if (f.anchor) {
      ctx.strokeStyle = sky.fogLine; ctx.lineWidth = 1; ctx.setLineDash([3, 7]); ctx.lineDashOffset = -S.clock * 4;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.anchor._x, f.anchor._y); ctx.stroke();
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
    }
    if (S.light) chartCloud(f);
    else {
      var breathe = 0.85 + 0.18 * Math.sin(S.clock * 0.8 + f.x * 0.01), R = 92;
      var g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
      g.addColorStop(0, "rgba(140,112,216," + (0.36 * breathe) + ")");
      g.addColorStop(0.45, "rgba(104,92,186," + (0.16 * breathe) + ")");
      g.addColorStop(1, "rgba(92,82,170,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, R, 0, 6.2831853); ctx.fill();
    }
    if (f.anchor) drawBeacon(f);
    else { ctx.fillStyle = sky.fogDot; ctx.beginPath(); ctx.arc(f.x, f.y, 2.4, 0, 6.2831853); ctx.fill(); }
  }
}

function ringPx() { return RING * boost() * S.ec.s; }

// boost keeps the beacon visible when zoomed far out.
function boost() { return Math.max(1, 0.5 / S.ec.s); }

function drawBeacon(f) {
  var k = boost(), sky = palette(S.light).sky;
  ctx.fillStyle = sky.beacon; ctx.beginPath(); ctx.arc(f.x, f.y, 4 * k, 0, 6.2831853); ctx.fill();
  ctx.strokeStyle = sky.beaconRing; ctx.lineWidth = k;
  ctx.beginPath(); ctx.arc(f.x, f.y, RING * k, 0, 6.2831853); ctx.stroke();
}

var LABEL_ZOOM = 0.42, LABEL_DROP = 18, RING = 7.5;

function labelFont() {
  return "italic " + clamp(10 * Math.pow(S.cam.s, 0.3), 7.5, 11.5).toFixed(1) + "px ui-sans-serif,system-ui,sans-serif";
}

function labelText(f) {
  var t = f.title.length > 26 ? f.title.slice(0, 25) + "…" : f.title;
  return f.anchor ? t + " #" + pad2(f.anchor.num) : t;
}

// labelAt places a patch's label in screen space, below its dot or beacon.
function labelAt(f) {
  return {x: f.x * S.ec.s + S.ec.x, y: f.y * S.ec.s + S.ec.y + (f.anchor ? Math.max(LABEL_DROP, ringPx() + 13) : LABEL_DROP)};
}

// fogAt returns the ticket that clears the patch at a screen point, or null.
// The nearest patch in reach wins, so an unlinked one is never taken for its neighbour.
export function fogAt(mx, my, pad) {
  var best = null, bd = Infinity, labelled = S.cam.s >= LABEL_ZOOM;
  ctx.font = labelFont();
  S.fogPts.forEach(function(f) {
    var at = labelAt(f);
    var d = Math.hypot(f.x * S.ec.s + S.ec.x - mx, f.y * S.ec.s + S.ec.y - my);
    var onLabel = labelled && Math.abs(mx - at.x) <= ctx.measureText(labelText(f)).width / 2 && Math.abs(my - at.y + 4) <= 9;
    if (onLabel) d = 0;
    else if (d > Math.max(pad || 15, ringPx() + 6)) return;
    if (d < bd) { bd = d; best = f; }
  });
  return best ? best.anchor : null;
}

export function drawFogLabels(a) {
  if (S.cam.s < LABEL_ZOOM || !S.fogPts.length || a <= 0.002) return;
  ctx.textAlign = "center"; ctx.font = labelFont();
  ctx.fillStyle = hexA(palette(S.light).sky.fog, 0.8 * a);
  for (var i = 0; i < S.fogPts.length; i++) {
    var at = labelAt(S.fogPts[i]);
    mapText(ctx, S.light, labelText(S.fogPts[i]), at.x, at.y, a);
  }
  ctx.shadowBlur = 0;
}
