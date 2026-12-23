// The light star map's own shapes, after a printed star chart: paper, ink specks,
// symbol stars, a ruled goal and stippled fog.
import {S, ctx} from "./state.js";
import {mod, mulberry32} from "./util.js";
import {palette} from "./theme.js";

var TAU = 6.2831853, INK = "27,38,41";
var SPECKS = ["#1b2629", "#3e77dc", "#4a6169"], SPECK_ALPHA = [0.18, 0.3, 0.42];

// Faint constellations, far fainter than a dependency so the two are not confused.
var rnd = mulberry32(5150);
var constellations = [0, 1, 2, 3, 4, 5].map(function(i) {
  var x = 0, y = 0, nodes = [{x: 0, y: 0}];
  for (var k = 3 + Math.floor(rnd() * 3); k > 0; k--) {
    var a = rnd() * TAU, d = 50 + rnd() * 70;
    x += Math.cos(a) * d; y += Math.sin(a) * d;
    nodes.push({x: x, y: y});
  }
  return {nodes: nodes, ax: ((i % 3) + rnd()) / 3, ay: (Math.floor(i / 3) + rnd()) / 2};
});

function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }

// chartBackdrop takes the star map's parallax layers; the nearest one is drawn as crosses.
export function chartBackdrop(W, H, layers) {
  ctx.fillStyle = palette(true).bg; ctx.fillRect(0, 0, W, H);
  layers.forEach(function(L, l) {
    var front = l === layers.length - 1;
    L.stars.forEach(function(s, i) {
      var x = mod(s.x * W + S.cam.x * L.f, W), y = mod(s.y * H + S.cam.y * L.f, H);
      ctx.globalAlpha = SPECK_ALPHA[l] * (0.65 + 0.35 * Math.sin(s.t * TAU));
      ctx.fillStyle = ctx.strokeStyle = SPECKS[i % SPECKS.length];
      if (front) {
        var r = L.sz * 1.6;
        ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
      } else { circle(x, y, L.sz / 2 + 0.4); ctx.fill(); }
    });
  });
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1; ctx.strokeStyle = "rgba(" + INK + ",0.06)"; ctx.fillStyle = "rgba(" + INK + ",0.16)";
  constellations.forEach(function(c) {
    var ox = mod(c.ax * W + S.cam.x * 0.5, W + 300) - 150, oy = mod(c.ay * H + S.cam.y * 0.5, H + 300) - 150;
    ctx.beginPath();
    c.nodes.forEach(function(n, k) { if (k) ctx.lineTo(ox + n.x, oy + n.y); else ctx.moveTo(ox, oy); });
    ctx.stroke();
    c.nodes.forEach(function(n) { circle(ox + n.x, oy + n.y, 1.6); ctx.fill(); });
  });
}

// chartStar draws a ticket's symbol: status reads from colour and shape. shape(x, y, r) traces the outline.
export function chartStar(n, color, x, y, R, shape) {
  var paper = palette(true).bg;
  shape(x, y, R + 3); ctx.fillStyle = paper; ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = color;
  if (n.status === "frontier") {
    ctx.lineWidth = 1.2; ctx.beginPath();
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function(d) {
      ctx.moveTo(x + d[0] * (R + 3), y + d[1] * (R + 3)); ctx.lineTo(x + d[0] * (R + 11), y + d[1] * (R + 11));
    });
    ctx.stroke();
  }
  if (n.status === "blocked" || n.status === "out_of_scope") {
    ctx.lineWidth = 1.6; if (n.status === "out_of_scope") ctx.setLineDash([2.5, 2.5]);
    shape(x, y, R); ctx.stroke(); ctx.setLineDash([]);
  } else {
    shape(x, y, R); ctx.fill();
    ctx.lineWidth = 1; shape(x, y, R + 3.5); ctx.stroke();
  }
}

export function chartEndpoints(s, g) {
  ctx.strokeStyle = "rgba(168,111,0,0.5)"; ctx.lineWidth = 1.2;
  circle(g.x, g.y, g.r); ctx.stroke();
  ctx.setLineDash([3, 5]); circle(g.x, g.y, g.r * 1.08); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = ctx.fillStyle = "#3e77dc"; ctx.lineWidth = 1.4;
  circle(s.x, s.y, s.r * 0.7); ctx.stroke();
  circle(s.x, s.y, s.r * 0.3); ctx.fill();
}

// chartCloud stipples a printed nebula, the same dots every frame.
export function chartCloud(f) {
  var r = mulberry32(Math.round(Math.abs(f.x * 7 + f.y * 13)) + 1);
  ctx.fillStyle = "rgba(106,79,176,0.32)";
  for (var i = 0; i < 260; i++) {
    var a = r() * TAU, d = Math.pow(r(), 0.8) * 62;
    ctx.fillRect(f.x + Math.cos(a) * d * 1.2, f.y + Math.sin(a) * d * 0.85, 1.3, 1.3);
  }
}
