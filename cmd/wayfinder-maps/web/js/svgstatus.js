// The status bar of an SVG export: the viewer's bottom bar (hud.js, style.css) drawn on a canvas, without its controls.
import {blockedCount, frontierSplit} from "./category.js";
import {GLYPH, STATION, palette} from "./theme.js";

// Copies of the style.css variables the bar uses; svg.test.mjs holds them to that file.
export const CSS = {
  dark: {
    "--c-text": "#e6e9ef", "--c-muted": "#8b93a3", "--c-line": "#262b36", "--c-line-2": "#20242e", "--c-line-3": "#1b212e",
    "--c-hud-a": "rgba(7,10,16,.94)", "--c-bar-a": "#6d86ad", "--c-bar-b": "#b9c9e0",
    "--c-st-resolved": "#b9d6c4", "--c-st-resolved-line": "#42604f", "--c-st-claimed": "#ffd873", "--c-st-claimed-line": "#8a6a20",
    "--c-st-blocked": "#e2c3c3", "--c-st-blocked-line": "#6e5252", "--c-st-oos": "#8a8496", "--c-st-oos-line": "#4a4550"
  },
  light: {
    "--c-text": "#1b2629", "--c-muted": "#5f757e", "--c-line": "rgba(27,38,41,.16)", "--c-line-2": "rgba(27,38,41,.11)", "--c-line-3": "rgba(27,38,41,.14)",
    "--c-hud-a": "rgba(255,255,255,.95)", "--c-bar-a": "#3e77dc", "--c-bar-b": "#8fb2ee",
    "--c-st-resolved": "#2f5a44", "--c-st-resolved-line": "#8fbfa4", "--c-st-claimed": "#7d5500", "--c-st-claimed-line": "#dba83c",
    "--c-st-blocked": "#7a4c4c", "--c-st-blocked-line": "#cfaaaa", "--c-st-oos": "#6f6977", "--c-st-oos-line": "#c4c0ca"
  }
};

var FONT = "px ui-sans-serif,system-ui,sans-serif";
var PAD = 22, GAP = 20, BAR = 120, TITLE_MIN = 220;
var STATUSES = ["frontier", "claimed", "blocked", "resolved"];

// statusBar lays the bar out and returns {minWidth, height, draw(ctx, y, width)}.
export function statusBar(ctx, graph, nodes, style, light) {
  var V = CSS[light ? "light" : "dark"], P = palette(light), flow = style === "flowchart";
  var c = graph.counts, impl = !!(c.implement && c.implement.total > 0), f = frontierSplit(nodes);

  function width(text, size) { ctx.font = size + FONT; return ctx.measureText(text).width; }
  function text(t, x, y, size, color, weight) {
    ctx.font = (weight ? weight + " " : "") + size + FONT; ctx.fillStyle = color; ctx.textAlign = "left"; ctx.fillText(t, x, y);
  }
  function rect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function fit(t, size, max, weight) {
    ctx.font = (weight ? weight + " " : "") + size + FONT;
    if (ctx.measureText(t).width <= max) return t;
    while (t.length > 1 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
    return t.trimEnd() + "…";
  }
  function divider(x, y, h) { ctx.fillStyle = V["--c-line-2"]; ctx.fillRect(x, y, 1, h); }

  // Each block is {w, draw(x, mid)}, centred on the bar's middle line.
  function chips(list) {
    var ws = list.map(function(it) { return width(it[1], 11) + 18; });
    return {w: ws.reduce(function(a, w) { return a + w + 6; }, -6), draw: function(x, mid) {
      list.forEach(function(it, i) {
        rect(x + 0.5, mid - 10, ws[i] - 1, 20, 10); ctx.strokeStyle = V["--c-st-" + it[0] + "-line"]; ctx.lineWidth = 1; ctx.stroke();
        text(it[1], x + 9, mid + 4, 11, V["--c-st-" + it[0]]);
        x += ws[i] + 6;
      });
    }};
  }
  function kindRow(k, kind, resolved) {
    var list = [["resolved", resolved]];
    if (k.claimed) list.push(["claimed", k.claimed + " claimed"]);
    list.push(["blocked", blockedCount(nodes, kind) + " blocked"]);
    if (k.outOfScope) list.push(["oos", k.outOfScope + " out of scope"]);
    return chips(list);
  }
  function counts() {
    if (!impl) {
      var list = [["resolved", c.resolved + " resolved"]];
      if (c.claimed) list.push(["claimed", c.claimed + " claimed"]);
      list.push(["blocked", blockedCount(nodes) + " blocked"]);
      if (c.outOfScope) list.push(["oos", c.outOfScope + " out of scope"]);
      return chips(list);
    }
    var rows = [["decisions", "decision", c.decisions], ["implement", "implement", c.implement]].map(function(r) {
      return {label: r[0], chips: kindRow(r[2], r[1], r[2].resolved + "/" + r[2].total + " resolved")};
    });
    return {w: 70 + Math.max(rows[0].chips.w, rows[1].chips.w), draw: function(x, mid) {
      rows.forEach(function(r, i) {
        var y = mid - 12 + i * 24;
        text(r.label, x, y + 4, 11, V["--c-muted"]);
        r.chips.draw(x + 70, y);
      });
    }};
  }
  function progress() {
    return {w: BAR, draw: function(x, mid) {
      rect(x, mid - 3, BAR, 6, 3); ctx.fillStyle = V["--c-line-2"]; ctx.fill();
      var w = c.total ? Math.round(c.resolved * 100 / c.total) / 100 * BAR : 0;
      if (!w) return;
      var g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, V["--c-bar-a"]); g.addColorStop(1, V["--c-bar-b"]);
      rect(x, mid - 3, w, 6, Math.min(3, w / 2)); ctx.fillStyle = g; ctx.fill();
    }};
  }
  function dots() {
    var cols = [0, 1].map(function(col) { return Math.max(width(STATUSES[col], 11), width(STATUSES[col + 2], 11)) + 12; });
    return {w: cols[0] + cols[1] + 12, draw: function(x, mid) {
      STATUSES.forEach(function(st, i) {
        var cx = x + (i % 2 ? cols[0] + 12 : 0), y = mid + (i < 2 ? -9 : 9);
        ctx.beginPath(); ctx.arc(cx + 4, y, 4, 0, 6.2831853); ctx.fillStyle = P.status[st].core; ctx.fill();
        text(st, cx + 12, y + 4, 11, V["--c-muted"]);
      });
    }};
  }
  function glyph(path, color, x, y, scale) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.fillStyle = color; ctx.fill(new Path2D(path), "evenodd"); ctx.restore();
  }
  function icons(list) {
    var iw = Math.max.apply(null, list.map(function(it) { return it.iw; }));
    var w = iw + 5 + Math.max.apply(null, list.map(function(it) { return width(it.label, 11); }));
    return {w: w, draw: function(x, mid) {
      list.forEach(function(it, i) {
        var y = mid + (list.length > 1 ? -9 + i * 18 : 0);
        it.draw(x, y);
        text(it.label, x + iw + 5, y + 4, 11, V["--c-muted"]);
      });
    }};
  }
  function shapes() {
    return icons([["decision", flow ? GLYPH.box : GLYPH.star, P.decision], ["implement", flow ? GLYPH.hex : GLYPH.station, flow ? P.decision : STATION]].map(function(it) {
      // The flowchart boxes are wide and flat, so their 10x10 viewBox is cropped, as in the viewer.
      return {label: it[0], iw: flow ? 18 : 13, draw: function(x, y) {
        if (flow) glyph(it[1], it[2], x, y - 9, 1.8); else glyph(it[1], it[2], x, y - 6.5, 1.3);
      }};
    }));
  }
  function who() {
    return icons([[f.afk, GLYPH.afk, P.afk, "AFK"], [f.hitl, GLYPH.hitl, P.hitl, "HITL"]].filter(function(it) { return it[0]; }).map(function(it) {
      return {label: it[3] + " " + it[0], iw: 11, draw: function(x, y) { glyph(it[1], it[2], x, y - 5.5, 1.1); }};
    }));
  }

  var height = impl ? 84 : 66;
  var legend = [dots()];
  if (impl) legend.push(shapes());
  if (f.total) legend.push(who());
  var blocks = [counts(), progress()];
  var legendW = legend.reduce(function(a, b) { return a + b.w + 25; }, -25);
  var fixed = blocks.reduce(function(a, b) { return a + b.w + GAP; }, 0) + legendW + GAP + 2 * PAD;
  var name = graph.name || "", dest = graph.destination || "";
  ctx.font = "600 14" + FONT;
  var titleMin = Math.min(TITLE_MIN, Math.max(ctx.measureText(name).width, width(dest, 11)));

  return {minWidth: Math.ceil(fixed + titleMin), height: height, draw: function(top, W) {
    var mid = top + height / 2, titleW = W - fixed, x = PAD;
    ctx.globalAlpha = 1;
    ctx.fillStyle = V["--c-hud-a"]; ctx.fillRect(0, top, W, height);
    ctx.fillStyle = V["--c-line-3"]; ctx.fillRect(0, top, W, 1);
    text(fit(name, 14, titleW, 600), x, mid + (dest ? -3 : 5), 14, V["--c-text"], 600);
    if (dest) text(fit(dest, 11, titleW), x, mid + 14, 11, V["--c-muted"]);
    x += titleW + GAP;
    blocks.forEach(function(b) { b.draw(x, mid); x += b.w + GAP; });
    legend.forEach(function(b, i) {
      if (i) { divider(x - 13, mid - 17, 34); }
      b.draw(x, mid); x += b.w + 25;
    });
  }};
}
