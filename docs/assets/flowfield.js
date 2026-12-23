// The flowchart backdrop. starfield.js owns the canvas and calls draw with t = 0 and sy = 0 under reduced motion.
(() => {
  const CELL = 28, MAJOR = 5;
  const mod = (v, m) => ((v % m) + m) % m;

  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function grid(ctx, W, H, sy, pal, blueprint) {
    const off = -sy * 0.12;
    ctx.fillStyle = ctx.strokeStyle = pal.grid;
    for (let y = mod(off, CELL); y < H; y += CELL) {
      for (let x = CELL / 2; x < W; x += CELL) ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
    }
    if (!blueprint) return;
    const step = CELL * MAJOR;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = mod(off, step); y < H; y += step) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(W, Math.round(y) + 0.5); }
    for (let x = CELL / 2; x < W; x += step) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H); }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Right, up or down, right again, as the flowchart routes its edges.
  function elbow(x0, y0, x1, y1, bend) {
    const mx = x0 + (x1 - x0) * bend;
    return [[x0, y0], [mx, y0], [mx, y1], [x1, y1]];
  }

  const length = (pts) => pts.reduce((sum, p, i) => i ? sum + Math.abs(p[0] - pts[i - 1][0]) + Math.abs(p[1] - pts[i - 1][1]) : 0, 0);

  // The part of the route between distances a and b.
  function trace(ctx, pts, a, b) {
    let at = 0;
    ctx.beginPath();
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const d = Math.abs(x1 - x0) + Math.abs(y1 - y0);
      const from = Math.max(a, at), to = Math.min(b, at + d);
      if (to > from) {
        const p = (s) => [x0 + (x1 - x0) * (s - at) / d, y0 + (y1 - y0) * (s - at) / d];
        ctx.lineTo(...p(from)); ctx.lineTo(...p(to));
      }
      at += d;
    }
    ctx.stroke();
  }

  const rnd = rng(4207);
  const WIRES = Array.from({ length: 18 }, (_, i) => ({
    ax: ((i % 3) + rnd()) / 3, ay: (Math.floor(i / 3) + rnd()) / 6,
    w: 6 + Math.floor(rnd() * 8), h: Math.floor(rnd() * 9) - 4, bend: 0.3 + rnd() * 0.4,
    speed: 25 + rnd() * 30, phase: rnd(), tone: ["open", "done", "done", "claim"][Math.floor(rnd() * 4)],
  }));
  const PACKET = 36, REST = 260;

  function packets(ctx, W, H, t, sy, pal) {
    grid(ctx, W, H, sy, pal, false);
    const off = -sy * 0.12, pad = 5 * CELL, span = H + 2 * pad;
    const snap = (v) => Math.round(v / CELL) * CELL;
    for (const w of WIRES) {
      const x0 = snap(w.ax * W) + CELL / 2;
      const y0 = mod(snap(w.ay * H) + off + pad, snap(span)) - pad;
      const pts = elbow(x0, y0, x0 + w.w * CELL, y0 + w.h * CELL, w.bend);
      const len = length(pts);
      ctx.lineWidth = 1.2; ctx.strokeStyle = pal.line;
      trace(ctx, pts, 0, len);
      ctx.fillStyle = pal.box;
      for (const [x, y] of [pts[0], pts[3]]) { ctx.beginPath(); ctx.roundRect(x - 5, y - 4, 10, 8, 2); ctx.fill(); ctx.stroke(); }
      const head = mod(t * w.speed + w.phase * (len + REST), len + REST);
      ctx.strokeStyle = pal[w.tone]; ctx.lineWidth = 2; ctx.globalAlpha = 0.7;
      trace(ctx, pts, head - PACKET, Math.min(head, len));
      ctx.globalAlpha = 1;
    }
  }

  // [column, row, hexagon?] boxes and the edges between them.
  const SHAPES = [
    { nodes: [[0, 0], [0, 2], [1, 1], [2, 0, 1], [2, 2, 1]], edges: [[0, 2], [1, 2], [2, 3], [2, 4]] },
    { nodes: [[0, 1], [1, 0], [1, 2], [2, 1, 1]], edges: [[0, 1], [0, 2], [1, 3], [2, 3]] },
    { nodes: [[0, 0], [1, 0], [2, 0, 1], [1, 1], [2, 1, 1]], edges: [[0, 1], [1, 2], [0, 3], [3, 4]] },
    { nodes: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1, 1]], edges: [[0, 3], [1, 3], [2, 3], [3, 4]] },
  ];
  const STEP = 2.5;
  const place = (cols, rows, scale) => Array.from({ length: cols * rows }, (_, i) => ({
    ax: ((i % cols) + 0.1 + rnd() * 0.5) / cols, ay: (Math.floor(i / cols) + 0.1 + rnd() * 0.6) / rows,
    shape: SHAPES[(i * 3 + 1) % SHAPES.length], phase: rnd() * 40, scale: scale(),
  }));
  const BIG = {
    bw: 70, bh: 28, colw: 122, rowh: 50, inset: 10, radius: 6, head: 6, line: 1.2, dash: 4, text: true, alpha: 1,
    ghosts: place(3, 2, () => 0.85 + rnd() * 0.35),
  };
  const SMALL = {
    bw: 26, bh: 11, colw: 44, rowh: 19, inset: 4, radius: 2.5, head: 3, line: 0.7, dash: 2, text: false, alpha: 0.7,
    ghosts: place(4, 3, () => 0.9 + rnd() * 0.2),
  };

  function box(ctx, x, y, hex, { bw, bh, inset, radius }) {
    ctx.beginPath();
    if (hex) {
      [[x, y + bh / 2], [x + inset, y], [x + bw - inset, y], [x + bw, y + bh / 2], [x + bw - inset, y + bh], [x + inset, y + bh]]
        .forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
      ctx.closePath();
    } else {
      ctx.roundRect(x, y, bw, bh, radius);
    }
    ctx.fill(); ctx.stroke();
  }

  // Each fragment slowly resolves left to right, box by box, then starts over.
  function ghosts(ctx, W, H, t, sy, pal, look) {
    const { bw, bh, colw, rowh, head, alpha } = look;
    grid(ctx, W, H, sy, pal, false);
    const pad = 220, span = H + 2 * pad;
    for (const g of look.ghosts) {
      const { nodes, edges } = g.shape;
      const x = g.ax * W + (t ? Math.sin(t / 23 + g.phase) * 14 : 0);
      const y = mod(g.ay * H - sy * 0.12 + pad, span) - pad;
      const done = Math.floor(((t + g.phase) / STEP) % (nodes.length + 3));
      ctx.save();
      ctx.translate(x, y); ctx.scale(g.scale, g.scale);
      for (const [a, b] of edges) {
        const x1 = nodes[b][0] * colw;
        const pts = elbow(nodes[a][0] * colw + bw, nodes[a][1] * rowh + bh / 2, x1, nodes[b][1] * rowh + bh / 2, 0.5);
        ctx.strokeStyle = a < done ? pal.done : pal.line;
        ctx.globalAlpha = alpha * (a < done ? 0.45 : 1);
        ctx.lineWidth = look.line;
        ctx.setLineDash(a < done ? [] : [look.dash, look.dash]);
        trace(ctx, pts, 0, length(pts));
        ctx.setLineDash([]);
        const end = pts[3][1];
        ctx.beginPath(); ctx.moveTo(x1 - head, end - head * 0.6); ctx.lineTo(x1, end); ctx.lineTo(x1 - head, end + head * 0.6); ctx.stroke();
      }
      nodes.forEach(([c, r, hex], i) => {
        const tone = i < done ? pal.done : i === done ? pal.open : pal.line;
        ctx.globalAlpha = alpha * (i <= done ? 0.55 : 1);
        ctx.fillStyle = pal.box; ctx.strokeStyle = tone; ctx.lineWidth = look.line;
        box(ctx, c * colw, r * rowh, hex, look);
        if (!look.text) return;
        ctx.fillStyle = tone;
        ctx.fillRect(c * colw + 14, r * rowh + 9, 34, 3);
        ctx.fillRect(c * colw + 14, r * rowh + 17, 22, 3);
      });
      ctx.restore();
    }
  }

  window.flowfield = {
    draw(ctx, W, H, t, sy, pal) {
      let kind = null;
      try { kind = localStorage.getItem("wayfinder.backdrop"); } catch (e) {}
      ctx.globalAlpha = 1;
      if (kind === "packets") packets(ctx, W, H, t, sy, pal);
      else if (kind === "ghost") ghosts(ctx, W, H, t, sy, pal, BIG);
      else if (kind === "grid") grid(ctx, W, H, sy, pal, true);
      else ghosts(ctx, W, H, t, sy, pal, SMALL);
    },
  };
})();
