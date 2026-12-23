// The part of the canvas 2D context the map painters use, recording SVG elements. DOM-free.

// Advance widths of printable ASCII in Helvetica, per 1000 units of font size.
var WIDTHS = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
var SANS_FALLBACK = ",-apple-system,Segoe UI,Roboto,Helvetica,Arial";

export function textWidth(text, size, font) {
  var mono = /monospace/.test(font), bold = /(^| )[6-9]00 /.test(font), w = 0;
  for (var ch of String(text)) {
    var c = ch.codePointAt(0);
    if (mono) w += 602;
    else if (c >= 32 && c < 127) w += WIDTHS[c - 32];
    else w += c === 0x2026 || c >= 0x2e80 ? 1000 : 556;
  }
  // The viewer's system fonts run a little wider than Helvetica; erring wide keeps text in its box.
  return w * size / 1000 * (mono ? 1 : bold ? 1.08 : 1.03);
}

export function num(v) { var r = Math.round(v * 100) / 100; return String(r === 0 ? 0 : r); }

export function escapeXml(s) {
  return String(s).replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Not every SVG reader takes rgba(), so the alpha becomes an opacity of its own.
function paint(color) {
  var m = /^rgba\(([^,]+),([^,]+),([^,]+),([^)]+)\)$/.exec(color);
  return m ? {color: "rgb(" + m[1].trim() + "," + m[2].trim() + "," + m[3].trim() + ")", alpha: +m[4]} : {color: color, alpha: 1};
}

var START = {globalAlpha: 1, fillStyle: "#000000", strokeStyle: "#000000", lineWidth: 1, lineJoin: "miter", lineDashOffset: 0,
  font: "10px sans-serif", textAlign: "start", shadowColor: "", shadowBlur: 0};
var ANCHOR = {center: "middle", right: "end", end: "end"};

export class SvgCanvas {
  // prefix keeps gradient ids apart when several canvases end up in one file.
  constructor(prefix) {
    Object.assign(this, START);
    this.prefix = prefix || "g";
    this.elements = [];
    this.defs = [];
    this.bounds = null;
    this.dash = [];
    this.m = {x: 0, y: 0, sx: 1, sy: 1};
    this.stack = [];
    this.rects = null;
    this.beginPath();
  }

  save() {
    var s = {dash: this.dash, m: Object.assign({}, this.m)};
    for (var k in START) s[k] = this[k];
    this.stack.push(s);
  }
  restore() { if (this.stack.length) Object.assign(this, this.stack.pop()); }
  setTransform() { this.m = {x: 0, y: 0, sx: 1, sy: 1}; }
  translate(x, y) { this.m.x += x * this.m.sx; this.m.y += y * this.m.sy; }
  scale(x, y) { this.m.sx *= x; this.m.sy *= y; }
  clip() {}
  setLineDash(d) { this.dash = d.slice(); }

  beginPath() { this.d = ""; this.at = null; this.from = null; this.box = null; }
  moveTo(x, y) { this.d += "M" + num(x) + " " + num(y); this.at = this.from = [x, y]; this.see(x, y); }
  lineTo(x, y) {
    if (!this.at) return this.moveTo(x, y);
    this.d += "L" + num(x) + " " + num(y); this.at = [x, y]; this.see(x, y);
  }
  closePath() { if (this.at) { this.d += "Z"; this.at = this.from; } }
  quadraticCurveTo(cx, cy, x, y) {
    if (!this.at) this.moveTo(cx, cy);
    this.d += "Q" + num(cx) + " " + num(cy) + " " + num(x) + " " + num(y); this.at = [x, y]; this.see(cx, cy); this.see(x, y);
  }
  arc(x, y, r, a0, a1) {
    if (Math.abs(a1 - a0) < 6.28) throw new Error("svg export: only full circles are supported");
    var to = function(sx) { return "A" + num(r) + " " + num(r) + " 0 1 1 " + num(sx) + " " + num(y); };
    this.moveTo(x + r, y);
    this.d += to(x - r) + to(x + r) + "Z";
    this.see(x - r, y - r); this.see(x + r, y + r);
  }
  arcTo(x1, y1, x2, y2, r) {
    if (!this.at) return this.moveTo(x1, y1);
    var ux = this.at[0] - x1, uy = this.at[1] - y1, vx = x2 - x1, vy = y2 - y1;
    var lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy), cross = ux * vy - uy * vx;
    if (!r || !lu || !lv || Math.abs(cross) < 1e-9 * lu * lv) return this.lineTo(x1, y1);
    var half = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / lu / lv))) / 2, d = r / Math.tan(half);
    this.lineTo(x1 + ux / lu * d, y1 + uy / lu * d);
    var qx = x1 + vx / lv * d, qy = y1 + vy / lv * d;
    this.d += "A" + num(r) + " " + num(r) + " 0 0 " + (cross < 0 ? 1 : 0) + " " + num(qx) + " " + num(qy);
    this.at = [qx, qy]; this.see(qx, qy);
  }

  // see widens the box of the current path, in the coordinates of the picture.
  see(x, y) { this.box = grow(this.box, this.m.x + x * this.m.sx, this.m.y + y * this.m.sy); }
  commit(box) {
    if (box) this.bounds = grow(grow(this.bounds, box.x0, box.y0), box.x1, box.y1);
  }

  createRadialGradient(x0, y0, r0, x, y, r) { return gradient("radialGradient", {cx: x, cy: y, r: r}); }
  createLinearGradient(x1, y1, x2, y2) { return gradient("linearGradient", {x1: x1, y1: y1, x2: x2, y2: y2}); }

  // ink returns the attributes that paint with a style, or null when nothing would show.
  ink(kind, style) {
    var color, alpha = this.globalAlpha;
    if (typeof style === "string") {
      var p = paint(style); color = p.color; alpha *= p.alpha;
    } else {
      var id = this.prefix + this.defs.length;
      var attrs = Object.keys(style.at).map(function(k) { return " " + k + '="' + num(style.at[k]) + '"'; }).join("");
      this.defs.push("<" + style.tag + ' id="' + id + '" gradientUnits="userSpaceOnUse"' + attrs + ">" + style.stops.map(function(s) {
        var c = paint(s[1]);
        return '<stop offset="' + s[0] + '" stop-color="' + c.color + '"' + (c.alpha < 1 ? ' stop-opacity="' + +c.alpha.toFixed(3) + '"' : "") + "/>";
      }).join("") + "</" + style.tag + ">");
      color = "url(#" + id + ")";
    }
    if (alpha < 0.002) return null;
    return kind + '="' + color + '"' + (alpha < 0.999 ? " " + kind + '-opacity="' + +alpha.toFixed(3) + '"' : "");
  }
  transform() {
    var m = this.m, t = (m.x || m.y ? "translate(" + num(m.x) + " " + num(m.y) + ")" : "") + (m.sx !== 1 || m.sy !== 1 ? "scale(" + num(m.sx) + " " + num(m.sy) + ")" : "");
    return t ? ' transform="' + t + '"' : "";
  }
  line() {
    return ' stroke-width="' + num(this.lineWidth) + '"' + (this.lineJoin !== "miter" ? ' stroke-linejoin="' + this.lineJoin + '"' : "") +
      (this.dash.length ? ' stroke-dasharray="' + this.dash.map(num).join(" ") + '"' : "") +
      (this.dash.length && num(this.lineDashOffset) !== "0" ? ' stroke-dashoffset="' + num(this.lineDashOffset) + '"' : "");
  }
  push(element) { this.rects = null; this.elements.push(element); }

  // fill takes the current path, or a Path2D with its fill rule.
  fill(path, rule) {
    var d = path ? path.d : this.d, ink = d && this.ink("fill", this.fillStyle);
    if (!ink) return;
    this.push('<path d="' + d + '" ' + ink + (rule === "evenodd" ? ' fill-rule="evenodd"' : "") + this.transform() + "/>");
    this.commit(this.box);
  }
  stroke() {
    var ink = this.d && this.ink("stroke", this.strokeStyle);
    if (!ink) return;
    this.push('<path d="' + this.d + '" fill="none" ' + ink + this.line() + this.transform() + "/>");
    this.commit(this.box);
  }
  // Runs of equal rectangles (the dot grid) share one path, which keeps the file small.
  fillRect(x, y, w, h) {
    var ink = this.ink("fill", this.fillStyle);
    if (!ink) return;
    var d = "M" + num(x) + " " + num(y) + "h" + num(w) + "v" + num(h) + "h" + num(-w) + "Z", attrs = ink + this.transform();
    if (this.rects && this.rects.attrs === attrs) this.rects.d += d;
    else { var run = {attrs: attrs, d: d}; this.push(run); this.rects = run; }
    this.commit(grow(grow(null, this.m.x + x * this.m.sx, this.m.y + y * this.m.sy), this.m.x + (x + w) * this.m.sx, this.m.y + (y + h) * this.m.sy));
  }

  size() { return +/([\d.]+)px/.exec(this.font)[1]; }
  measureText(text) { return {width: textWidth(text, this.size(), this.font)}; }
  text(text, x, y, attrs) {
    var m = /^(italic )?(?:(\d00) )?([\d.]+)px (.*)$/.exec(this.font), family = m[4].replace(/,system-ui/, ",system-ui" + SANS_FALLBACK);
    this.push('<text x="' + num(x) + '" y="' + num(y) + '" font-family="' + family + '" font-size="' + m[3] + '"' +
      (m[2] ? ' font-weight="' + m[2] + '"' : "") + (m[1] ? ' font-style="italic"' : "") +
      (ANCHOR[this.textAlign] ? ' text-anchor="' + ANCHOR[this.textAlign] + '"' : "") + " " + attrs + this.transform() + ">" + escapeXml(text) + "</text>");
    var w = textWidth(text, +m[3], this.font), left = x - (this.textAlign === "center" ? w / 2 : ANCHOR[this.textAlign] ? w : 0);
    this.box = null; this.see(left, y - +m[3]); this.see(left + w, y + +m[3] * 0.3); this.commit(this.box);
  }
  strokeText(text, x, y) {
    var ink = this.ink("stroke", this.strokeStyle);
    if (ink) this.text(text, x, y, 'fill="none" ' + ink + this.line());
  }
  fillText(text, x, y) {
    if (!text) return;
    // A blurred shadow becomes a soft outline under the text.
    if (this.shadowBlur > 0) {
      var halo = this.ink("stroke", this.shadowColor);
      if (halo) this.text(text, x, y, 'fill="none" ' + halo + ' stroke-width="' + num(this.shadowBlur * 0.75) + '" stroke-linejoin="round"');
    }
    var ink = this.ink("fill", this.fillStyle);
    if (ink) this.text(text, x, y, ink);
  }

  body() {
    return this.elements.map(function(e) { return typeof e === "string" ? e : '<path d="' + e.d + '" ' + e.attrs + "/>"; }).join("\n");
  }
}

function grow(box, x, y) {
  if (!box) return {x0: x, y0: y, x1: x, y1: y};
  return {x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y)};
}

function gradient(tag, at) {
  var g = {tag: tag, at: at, stops: [], addColorStop: function(o, c) { g.stops.push([o, c]); }};
  return g;
}
