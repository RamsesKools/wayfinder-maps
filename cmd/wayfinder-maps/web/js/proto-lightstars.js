// PROTOTYPE, throwaway (#137): three light star maps, switched with ?variant=A|B|C.
import {S, ctx} from "./state.js";
import {mod, clamp, hexA, pad2, mulberry32} from "./util.js";
import {palette, col} from "./theme.js";
import {w2s} from "./draw.js";
import {starMap, drawWho} from "./drawstarmap.js";
import {ringPx, labelAt, labelText, labelFont} from "./fog.js";
import {startLabel, TITLE_ZOOM} from "./endpoints.js";

var TAU = 6.2831853;
var SANS = "ui-sans-serif,system-ui,sans-serif", SERIF = "'Iowan Old Style',Palatino,Georgia,serif";
var THEMES = {
  A: {name: "Printed chart (docs site)", paper: "#f8f7f6", ink: "#1b2629", font: SANS, style: ""},
  B: {name: "Engraved atlas", paper: "#f3ead7", ink: "#3a2c1a", font: SERIF, style: "italic "},
  C: {name: "Daylight sky", paper: "#eef3fb", ink: "#1b2629", font: SANS, style: ""}
};
var KEYS = Object.keys(THEMES);
var variant = new URLSearchParams(typeof location === "undefined" ? "" : location.search).get("variant");
if (!THEMES[variant]) variant = "A";
function T() { return THEMES[variant]; }
function ink(a) { var h = T().ink; return hexA(h, a); }
function status(n) { var P = palette(true); return P.status[n.status] || P.status.blocked; }

function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
function poly(x, y, pts, R, r, rot) {
  ctx.beginPath();
  for (var k = 0; k < pts * 2; k++) {
    var a = (rot == null ? -Math.PI / 2 : rot) + k * Math.PI / pts, q = k % 2 ? r : R;
    var px = x + Math.cos(a) * q, py = y + Math.sin(a) * q;
    if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}
function hex(x, y, R) { poly(x, y, 3, R, R); }

// --- backdrops ---------------------------------------------------------------
var rnd = mulberry32(9001);
var specks = [[0.15, 220, 0.7, 0.18], [0.30, 120, 1.1, 0.3], [0.50, 50, 1.8, 0.42]].map(function(l) {
  var a = []; for (var i = 0; i < l[1]; i++) a.push({x: rnd(), y: rnd(), t: rnd(), c: Math.floor(rnd() * 3)});
  return {f: l[0], sz: l[2], a: l[3], stars: a};
});
var sky = [0, 1, 2, 3, 4, 5].map(function(i) {
  var x = 0, y = 0, nodes = [{x: 0, y: 0}];
  for (var k = 3 + Math.floor(rnd() * 3); k > 0; k--) { var a = rnd() * TAU, d = 50 + rnd() * 70; x += Math.cos(a) * d; y += Math.sin(a) * d; nodes.push({x: x, y: y}); }
  return {nodes: nodes, ax: ((i % 3) + rnd()) / 3, ay: (Math.floor(i / 3) + rnd()) / 2};
});

function fillSpecks(W, H, colors, crosses) {
  specks.forEach(function(L, i) {
    var front = crosses && i === specks.length - 1;
    L.stars.forEach(function(s) {
      var x = mod(s.x * W + S.cam.x * L.f, W), y = mod(s.y * H + S.cam.y * L.f, H);
      ctx.globalAlpha = L.a * (0.65 + 0.35 * Math.sin(s.t * TAU));
      ctx.fillStyle = ctx.strokeStyle = colors[s.c];
      if (front) { var r = L.sz * 1.6; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke(); }
      else { circle(x, y, L.sz / 2 + 0.4); ctx.fill(); }
    });
  });
  ctx.globalAlpha = 1;
}

function graticule(W, H) {
  var cx = 0, cy = 0; S.nodes.forEach(function(n) { cx += n.x; cy += n.y; });
  var len = S.nodes.length || 1, x = cx / len * S.ec.s + S.ec.x, y = cy / len * S.ec.s + S.ec.y;
  var R = Math.hypot(W, H) * 2;
  ctx.lineWidth = 1;
  for (var r = 150, i = 1; r * S.ec.s < R && i < 40; r += 150, i++) {
    ctx.strokeStyle = ink(i % 3 ? 0.07 : 0.15); circle(x, y, r * S.ec.s); ctx.stroke();
  }
  ctx.strokeStyle = ink(0.07);
  for (var k = 0; k < 24; k++) {
    var a = k * TAU / 24;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 150 * S.ec.s, y + Math.sin(a) * 150 * S.ec.s); ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); ctx.stroke();
  }
}

function backdrop(W, H) {
  ctx.fillStyle = T().paper; ctx.fillRect(0, 0, W, H);
  if (variant === "A") {
    fillSpecks(W, H, ["#1b2629", "#3e77dc", "#4a6169"], true);
    ctx.lineWidth = 1;
    sky.forEach(function(c) {
      var f = 0.5, ox = mod(c.ax * W + S.cam.x * f, W + 300) - 150, oy = mod(c.ay * H + S.cam.y * f, H + 300) - 150;
      ctx.strokeStyle = ink(0.06); ctx.beginPath();
      c.nodes.forEach(function(n, k) { if (k) ctx.lineTo(ox + n.x, oy + n.y); else ctx.moveTo(ox, oy); }); ctx.stroke();
      ctx.fillStyle = ink(0.16); c.nodes.forEach(function(n) { circle(ox + n.x, oy + n.y, 1.6); ctx.fill(); });
    });
  } else if (variant === "B") {
    fillSpecks(W, H, ["#3a2c1a", "#6b5433", "#8c6a3f"], false);
    graticule(W, H);
    var v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    v.addColorStop(0, "rgba(120,88,40,0)"); v.addColorStop(1, "rgba(120,88,40,0.22)");
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  } else {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#dbe7fb"); g.addColorStop(0.6, "#eef3fb"); g.addColorStop(1, "#fbf6ee");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    fillSpecks(W, H, ["#ffffff", "#5b86d6", "#d99a2b"], false);
  }
}

// --- endpoints and fog -------------------------------------------------------
function curve(ax, ay, bx, by) {
  var dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, bow = Math.min(40, len * 0.1);
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2 - dy / len * bow, (ay + by) / 2 + dx / len * bow, bx, by); ctx.stroke();
}
function glow(x, y, r, color, a) {
  var g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hexA(color, a)); g.addColorStop(0.45, hexA(color, a * 0.4)); g.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = g; circle(x, y, r); ctx.fill();
}
function endpoints() {
  var s = S.startPt, g = S.goalPt; if (!s || !g) return;
  var hasDep = {}; S.edges.forEach(function(e) { hasDep[e.from] = true; });
  var base = ctx.globalAlpha;
  ctx.strokeStyle = ink(0.2); ctx.lineWidth = 1; ctx.setLineDash([2, 7]);
  S.nodes.forEach(function(n) {
    if (n.ha < 0.002) return;
    ctx.globalAlpha = base * n.ha;
    if (!(n.blockers || []).length) curve(s.x, s.y, n._x, n._y);
    if (!hasDep[n.num]) curve(n._x, n._y, g.x, g.y);
  });
  ctx.globalAlpha = base; ctx.setLineDash([]);
  if (variant === "C") { glow(g.x, g.y, g.r * 1.15, "#e8a02c", 0.22); glow(s.x, s.y, s.r * 2.4, "#3e77dc", 0.4); }
  else {
    var gold = variant === "B" ? "#8a5a14" : "#a86f00";
    ctx.strokeStyle = hexA(gold, 0.5); ctx.lineWidth = 1.2;
    circle(g.x, g.y, g.r); ctx.stroke(); ctx.setLineDash([3, 5]); circle(g.x, g.y, g.r * 1.08); ctx.stroke(); ctx.setLineDash([]);
    if (variant === "B") { ctx.strokeStyle = hexA(gold, 0.25); poly(g.x, g.y, 8, g.r, g.r * 0.18); ctx.stroke(); }
  }
  var blue = variant === "B" ? T().ink : "#3e77dc";
  ctx.strokeStyle = blue; ctx.lineWidth = 1.4; circle(s.x, s.y, s.r * 0.7); ctx.stroke();
  ctx.fillStyle = blue; circle(s.x, s.y, s.r * 0.3); ctx.fill();
}

function fogColor() { return variant === "B" ? "#6e4a5e" : "#6a4fb0"; }
function fog() {
  var c = fogColor();
  S.fogPts.forEach(function(f) {
    if (f.anchor) {
      ctx.strokeStyle = hexA(c, 0.35); ctx.lineWidth = 1; ctx.setLineDash([3, 7]); ctx.lineDashOffset = -S.clock * 4;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.anchor._x, f.anchor._y); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
    }
    if (variant === "C") glow(f.x, f.y, 92, "#8c6ad8", 0.28);
    else {
      // Printed nebula: a stipple cloud.
      var r = mulberry32(Math.round(Math.abs(f.x * 7 + f.y * 13)) + 1);
      ctx.fillStyle = hexA(c, variant === "B" ? 0.4 : 0.32);
      for (var i = 0; i < 260; i++) { var a = r() * TAU, d = Math.pow(r(), 0.8) * 62; ctx.fillRect(f.x + Math.cos(a) * d * 1.2, f.y + Math.sin(a) * d * 0.85, 1.3, 1.3); }
    }
    var k = Math.max(1, 0.5 / S.ec.s);
    ctx.fillStyle = c; circle(f.x, f.y, (f.anchor ? 4 : 2.4) * k); ctx.fill();
    if (f.anchor) { ctx.strokeStyle = hexA(c, 0.9); ctx.lineWidth = k; circle(f.x, f.y, 7.5 * k); ctx.stroke(); }
  });
}

// --- edges and nodes ---------------------------------------------------------
function edge(e) {
  var a = S.byNum[e.from], b = S.byNum[e.to]; if (!a || !b) return;
  var ax = a._x, ay = a._y, bx = b._x, by = b._y, dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
  var ux = dx / len, uy = dy / len, bow = variant === "C" ? Math.min(46, len * 0.13) : 0;
  var cx = (ax + bx) / 2 - uy * bow, cy = (ay + by) / 2 + ux * bow;
  var done = e.satisfied, color;
  if (variant === "A") color = done ? "#3f7a5c" : "#8a979d";
  else if (variant === "B") color = done ? "#3a2c1a" : "#9a8565";
  else color = done ? "#4f8a63" : "#9aa6b8";
  ctx.strokeStyle = color; ctx.lineWidth = done ? 1.5 : 1.1; ctx.setLineDash(done ? [] : [4, 5]);
  ctx.beginPath();
  if (bow) { ctx.moveTo(ax, ay); ctx.quadraticCurveTo(cx, cy, bx, by); }
  else {
    // Chart lines stop short of the stars.
    var ga = col(a).r + 9, gb = col(b).r + 9;
    ctx.moveTo(ax + ux * ga, ay + uy * ga); ctx.lineTo(bx - ux * gb, by - uy * gb);
  }
  ctx.stroke(); ctx.setLineDash([]);
  if (done && variant === "C") for (var k = 0; k < 2; k++) {
    var u = mod(S.clock * 0.1 + k / 2 + (e.from * 0.13 + e.to * 0.07), 1), m = 1 - u;
    ctx.fillStyle = hexA("#3f7a5c", 0.2 + 0.6 * Math.sin(u * Math.PI));
    circle(m * m * ax + 2 * m * u * cx + u * u * bx, m * m * ay + 2 * m * u * cy + u * u * by, 2); ctx.fill();
  }
  var mx = 0.25 * ax + 0.5 * cx + 0.25 * bx, my = 0.25 * ay + 0.5 * cy + 0.25 * by;
  var tx = mx + ux * 3.5, ty = my + uy * 3.5;
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(tx, ty);
  ctx.lineTo(tx - ux * 7 - uy * 3.8, ty - uy * 7 + ux * 3.8); ctx.lineTo(tx - ux * 7 + uy * 3.8, ty - uy * 7 - ux * 3.8); ctx.closePath(); ctx.fill();
}

// Each body draws the mark and returns nothing; status reads from colour and shape.
var BODY = {
  A: function(n, c, x, y, R, station) {
    var s = n.status, shape = station ? hex : circle;
    ctx.fillStyle = T().paper; shape(x, y, R + 3); ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = c.core;
    if (s === "frontier") {
      ctx.lineWidth = 1.2; ctx.beginPath();
      [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function(d) { ctx.moveTo(x + d[0] * (R + 3), y + d[1] * (R + 3)); ctx.lineTo(x + d[0] * (R + 11), y + d[1] * (R + 11)); });
      ctx.stroke();
    }
    if (s === "blocked" || s === "out_of_scope") {
      ctx.lineWidth = 1.6; if (s === "out_of_scope") ctx.setLineDash([2.5, 2.5]);
      shape(x, y, R); ctx.stroke(); ctx.setLineDash([]);
    } else {
      shape(x, y, R); ctx.fill();
      ctx.lineWidth = 1; shape(x, y, R + 3.5); ctx.stroke();
    }
  },
  B: function(n, c, x, y, R, station) {
    var s = n.status, pts = station ? 6 : {frontier: 8, claimed: 6, resolved: 5, blocked: 4, out_of_scope: 4}[s];
    var big = R * (station ? 1.35 : 1.75), small = big * (station ? 0.72 : 0.42);
    ctx.fillStyle = T().paper; circle(x, y, big + 2); ctx.fill();
    ctx.fillStyle = ctx.strokeStyle = c.core; ctx.lineWidth = 1.3;
    poly(x, y, pts, big, small);
    if (s === "blocked" || s === "out_of_scope") ctx.stroke();
    else {
      ctx.fill(); ctx.strokeStyle = ink(0.75); ctx.lineWidth = 0.8; ctx.stroke();
      if (s === "frontier") { ctx.strokeStyle = c.core; circle(x, y, big + 4); ctx.stroke(); }
    }
    ctx.fillStyle = T().paper; circle(x, y, Math.max(1.3, R * 0.22)); ctx.fill();
  },
  C: function(n, c, x, y, R, station) {
    var halo = n.status === "frontier" ? 0.55 + 0.15 * Math.sin(S.clock * 2.8) : n.status === "claimed" ? 0.55 : 0.28;
    glow(x, y, col(n).gr, c.glow, halo);
    var shape = station ? hex : circle;
    ctx.fillStyle = "#fff"; shape(x, y, R + 2.5); ctx.fill();
    ctx.fillStyle = c.glow; shape(x, y, R); ctx.fill();
    ctx.strokeStyle = c.core; ctx.lineWidth = 1.2; shape(x, y, R); ctx.stroke();
  }
};

function node(n) {
  var c = status(n), x = n._x, y = n._y, en = n.enter != null ? n.enter : 1, fl = n.flare || 0;
  var station = n.kind === "implement", r = col(n).r, R = r * (station ? 1.15 : 1) * Math.max(1, 0.5 / S.ec.s) * (0.4 + 0.6 * en);
  var beat = 0.5 + 0.5 * Math.sin(S.clock * 2.8);
  BODY[variant](n, c, x, y, R, station);
  if (fl > 0) { ctx.strokeStyle = hexA(c.core, fl * 0.7); ctx.lineWidth = 1.5 + 2 * fl; circle(x, y, r + (1 - fl) * 40); ctx.stroke(); }
  if (n.status === "claimed") {
    ctx.strokeStyle = hexA(c.core, 0.5 + 0.3 * beat); ctx.lineWidth = 1.3; circle(x, y, R + 6 + 1.2 * beat); ctx.stroke();
    ctx.strokeStyle = hexA(c.core, 0.25 + 0.15 * beat); ctx.lineWidth = 1; circle(x, y, R + 11 + 1.8 * beat); ctx.stroke();
  }
  if (n.undermined) {
    ctx.strokeStyle = hexA(palette(true).undermined, 0.8); ctx.lineWidth = 1.6; ctx.setLineDash([5, 4, 2, 4]); ctx.lineDashOffset = -S.clock * 9;
    circle(x, y, r + 10); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
  if (n.status === "frontier" && S.cam.s >= 0.25) drawWho(x + r + 11, y - r - 11, n.afk, en);
  if (S.selected === n) { ctx.strokeStyle = palette(true).selected; ctx.lineWidth = 1.5; circle(x, y, R + 13); ctx.stroke(); }
}

function world(fogDim) {
  ctx.globalAlpha = S.mapAlpha; endpoints();
  ctx.globalAlpha = S.mapAlpha * fogDim; fog();
  S.edges.forEach(function(e) {
    var a = S.byNum[e.from], b = S.byNum[e.to], ha = a && b ? Math.min(a.ha, b.ha) : 1;
    if (ha < 0.002) return;
    ctx.globalAlpha = S.mapAlpha * e.fa * ha; edge(e);
  });
  [false, true].forEach(function(lit) {
    S.nodes.forEach(function(n) { if ((n.fa >= 1) === lit && n.ha >= 0.002) { ctx.globalAlpha = S.mapAlpha * n.fa * n.ha; node(n); } });
  });
}

// --- labels ------------------------------------------------------------------
// text writes with a paper-coloured halo so it stays readable over lines.
function text(str, x, y, color, a) {
  ctx.lineJoin = "round"; ctx.lineWidth = 3; ctx.strokeStyle = hexA(T().paper, 0.85 * a); ctx.strokeText(str, x, y);
  ctx.fillStyle = hexA(color, a); ctx.fillText(str, x, y);
}
function labels(fogDim) {
  var a = S.mapAlpha; if (a <= 0.002 || S.cam.s < 0.22) return;
  var P = palette(true), font = T().style, fam = T().font, big = variant === "B" ? 1.1 : 1;
  var fs = clamp(11 * Math.pow(S.cam.s, 0.3), 8, 13) * big;
  ctx.textAlign = "center"; ctx.font = font + fs.toFixed(1) + "px " + fam;
  var placed = [], h = fs + 2, step = h + 2, tries = [0, step, -step, 2 * step, -2 * step, 3 * step];
  S.nodes.forEach(function(n) {
    if (n.ha < 0.002) return;
    var s = w2s(n), label = pad2(n.num);
    if (S.cam.s >= TITLE_ZOOM) label += "  " + (n.title.length > 30 ? n.title.slice(0, 29) + "…" : n.title);
    var w = ctx.measureText(label).width, cy = s.y + col(n).r * S.cam.s + fs + 7, fy = cy;
    for (var i = 0; i < tries.length; i++) {
      var ty = cy + tries[i];
      if (placed.every(function(p) { return Math.abs(s.x - p.x) >= (w + p.w) / 2 + 4 || Math.abs(ty - p.y) >= h + 2; })) { fy = ty; break; }
    }
    placed.push({x: s.x, y: fy, w: w});
    var la = a * n.fa * n.ha;
    if (la > 0.002) text(label, s.x, fy, P.label[n.status] || P.text, la);
  });
  var st = S.startPt, g = S.goalPt;
  if (st && g) {
    var sl = startLabel(), sx = st.x * S.ec.s + S.ec.x, sy = (st.y + st.r * 1.6) * S.ec.s + S.ec.y + fs;
    ctx.font = "600 " + fs.toFixed(1) + "px " + fam;
    text(sl.tag, sx, sy, P.startText, a);
    var t = "GOAL" + (S.graph.name ? ": " + S.graph.name : ""); if (t.length > 40) t = t.slice(0, 39) + "…";
    text(t, g.x * S.ec.s + S.ec.x, (g.y - g.r * 0.85) * S.ec.s + S.ec.y, P.goalText, a);
    ctx.font = font + (fs - 1).toFixed(1) + "px " + fam;
    if (S.cam.s >= TITLE_ZOOM) text(sl.name.length > 32 ? sl.name.slice(0, 31) + "…" : sl.name, sx, sy + fs * 1.3, P.startText, a);
  }
  if (S.cam.s >= 0.42 && S.fogPts.length) {
    ctx.font = labelFont();
    S.fogPts.forEach(function(f) { var at = labelAt(f); text(labelText(f), at.x, at.y, fogColor(), a * fogDim); });
  }
}

export var lightStarMap = {backdrop: backdrop, place: starMap.place, world: world, labels: labels, hit: starMap.hit, fogAt: starMap.fogAt};

// --- prototype switcher ------------------------------------------------------
function mountSwitcher() {
  var bar = document.createElement("div");
  bar.style.cssText = "position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:30;display:flex;gap:10px;align-items:center;white-space:nowrap;padding:6px 12px;border-radius:999px;background:#ff3d81;color:#fff;font:600 12px " + SANS + ";box-shadow:0 4px 14px rgba(0,0,0,.35)";
  bar.innerHTML = '<button data-d="-1">&lt;</button><span></span><button data-d="1">&gt;</button><label><input type="checkbox"> two switches</label>';
  bar.querySelectorAll("button").forEach(function(b) { b.style.cssText = "border:0;background:none;color:inherit;font:inherit;cursor:pointer;padding:0 4px"; });
  function show() { bar.querySelector("span").textContent = "PROTOTYPE " + variant + ": " + T().name; }
  function cycle(d) {
    variant = KEYS[mod(KEYS.indexOf(variant) + d, KEYS.length)];
    var u = new URL(location.href); u.searchParams.set("variant", variant); history.replaceState(history.state, "", u); show();
  }
  bar.querySelectorAll("button").forEach(function(b) { b.onclick = function() { cycle(+b.dataset.d); }; });
  addEventListener("keydown", function(ev) {
    if (/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
    if (ev.key === "ArrowLeft") cycle(-1); else if (ev.key === "ArrowRight") cycle(1);
  });
  
  // Mock of the follow-up question: the two round buttons as two icon switches.
  var mock = document.createElement("style");
  mock.textContent = "body.protoswitch #stylebtn,body.protoswitch #themebtn{visibility:hidden}" +
    "#protosw{position:fixed;left:64px;bottom:calc(var(--hudh,80px) + 19px);z-index:8;display:none;gap:8px}body.protoswitch #protosw{display:flex}" +
    "#protosw button{display:flex;padding:2px;border-radius:999px;border:1px solid var(--c-line);background:var(--c-glass);color:var(--c-text-2);cursor:pointer}" +
    "#protosw span{display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%}" +
    "#protosw span.on{background:var(--c-accent);color:#fff}" +
    "#protosw svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.4}#protosw svg.f{fill:currentColor;stroke:none}";
  var sw = document.createElement("div"); sw.id = "protosw";
  function svg(sel, filled) { var s = document.querySelector(sel).cloneNode(true); s.removeAttribute("class"); if (filled) s.setAttribute("class", "f"); return s; }
  function pair(btn, icons, filled, current) {
    var b = document.createElement("button");
    var spans = icons.map(function(i) { var s = document.createElement("span"); s.appendChild(svg(btn + " ." + i, filled)); b.appendChild(s); return s; });
    b.onclick = function() { document.querySelector(btn).click(); };
    sw.appendChild(b);
    return function() { var k = current(); spans.forEach(function(s, i) { s.className = i === k ? "on" : ""; }); };
  }
  var syncs = [
    pair("#stylebtn", ["tostars", "toflow"], false, function() { return S.style === "flowchart" ? 1 : 0; }),
    pair("#themebtn", ["tolight", "todark"], true, function() { return S.theme === "light" ? 0 : 1; })
  ];
  setInterval(function() { syncs.forEach(function(f) { f(); }); bar.style.display = sw.style.visibility = S.screen === "map" ? "" : "none"; }, 100);
  bar.querySelector("input").onchange = function(ev) { document.body.classList.toggle("protoswitch", ev.target.checked); ev.target.blur(); };
  show();
  document.head.appendChild(mock); document.body.appendChild(sw); document.body.appendChild(bar);
}
if (typeof location !== "undefined") mountSwitcher(); // not under node tests
