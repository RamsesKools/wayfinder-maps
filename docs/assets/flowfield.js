// The flowchart backdrop: faint little flowcharts on a dot grid.
// starfield.js owns the canvas and calls draw with t = 0 and sy = 0 under reduced motion.
(() => {
  const CELL = 28, BW = 26, BH = 11, COLW = 44, ROWH = 19, DOT = 4.5;
  const ROWS = 3, MAXCOLS = 8, CHARTW = 250, STEP = 30, ALPHA = 0.7;
  const mod = (v, m) => ((v % m) + m) % m;

  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rnd = rng(4207);
  const int = (n) => Math.floor(rnd() * n);

  // A start point, up to three layers of up to three boxes, and an end point, all connected.
  function chart(size) {
    const layers = [1];
    for (let left = size - 2, slots = 3; left > 0; slots--) {
      const min = Math.max(1, left - 3 * (slots - 1));
      const k = min + int(Math.min(3, left) - min + 1);
      layers.push(k); left -= k;
    }
    layers.push(1);

    const nodes = [], cols = layers.map((k, c) => Array.from({ length: k }, (_, i) => {
      const end = c === 0 ? "start" : c === layers.length - 1 ? "goal" : null;
      const lean = !end && k === 1 ? (int(3) - 1) * ROWH / 2 : 0;
      nodes.push({ x: c * COLW, y: (i - (k - 1) / 2) * ROWH + lean, end, hex: !end && rnd() < 0.3 });
      return nodes.length - 1;
    }));

    const edges = [];
    const link = (a, b) => { if (!edges.some(([p, q]) => p === a && q === b)) edges.push([a, b]); };
    for (let c = 1; c < cols.length; c++) {
      const from = cols[c - 1], to = cols[c];
      for (const b of to) link(from[int(from.length)], b);
      for (const a of from) if (!edges.some(([p]) => p === a)) link(a, to[int(to.length)]);
      if (rnd() < 0.25) link(from[int(from.length)], to[int(to.length)]);
    }
    return { nodes, edges };
  }

  // Three in five grid cells hold a chart, and one chart in five is a big one.
  const cells = Array.from({ length: ROWS * MAXCOLS }, (_, i) => ({ col: Math.floor(i / ROWS), row: i % ROWS }));
  const CHARTS = cells.filter((_, i) => (i * 3) % 5 < 3).map(({ col, row }, k) => {
    const size = k % 5 === 2 ? 6 + int(4) : [3, 4, 4, 5, 5][int(5)];
    return { ...chart(size), col, row, jx: rnd(), jy: rnd(), phase: rnd() * size * STEP, scale: 0.85 + rnd() * 0.25 };
  });

  function dots(ctx, W, H, sy, pal) {
    ctx.fillStyle = pal.grid;
    for (let y = mod(-sy * 0.12, CELL); y < H; y += CELL) {
      for (let x = CELL / 2; x < W; x += CELL) ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
    }
  }

  function shape(ctx, { x, y, end, hex }) {
    ctx.beginPath();
    if (end) {
      ctx.arc(end === "start" ? x + BW - DOT : x + DOT, y, DOT, 0, 6.2832);
    } else if (hex) {
      [[x, y], [x + 4, y - BH / 2], [x + BW - 4, y - BH / 2], [x + BW, y], [x + BW - 4, y + BH / 2], [x + 4, y + BH / 2]]
        .forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
      ctx.closePath();
    } else {
      ctx.roundRect(x, y - BH / 2, BW, BH, 2.5);
    }
    ctx.fill(); ctx.stroke();
  }

  // Right, up or down, right again, as the flowchart routes its edges.
  function edge(ctx, a, b) {
    const x0 = a.x + BW, x1 = b.end === "goal" ? b.x : b.x - 0.5, mx = (x0 + x1) / 2;
    ctx.beginPath();
    ctx.moveTo(x0, a.y); ctx.lineTo(mx, a.y); ctx.lineTo(mx, b.y); ctx.lineTo(x1, b.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x1 - 3, b.y - 1.8); ctx.lineTo(x1, b.y); ctx.lineTo(x1 - 3, b.y + 1.8);
    ctx.stroke();
  }

  // Every STEP seconds a chart resolves its next node, left to right, then starts over.
  function draw(ctx, W, H, t, sy, pal) {
    dots(ctx, W, H, sy, pal);
    const cols = Math.min(MAXCOLS, Math.max(2, Math.round(W / CHARTW)));
    const pad = 220, span = H + 2 * pad;
    ctx.lineWidth = 0.7;
    for (const c of CHARTS) {
      if (c.col >= cols) continue;
      const { nodes, edges } = c;
      const width = (Math.max(...nodes.map((n) => n.x)) + BW) * c.scale;
      const drift = t ? Math.sin(t / 23 + c.phase) * 14 : 0;
      const x = Math.min((c.col + 0.05 + c.jx * 0.3) / cols * W + drift, W - width - 8);
      const y = mod((c.row + 0.2 + c.jy * 0.6) / ROWS * H - sy * 0.12 + pad, span) - pad;
      const done = 1 + Math.floor((t + c.phase) / STEP) % nodes.length;
      ctx.save();
      ctx.translate(x, y); ctx.scale(c.scale, c.scale);
      for (const [a, b] of edges) {
        ctx.strokeStyle = a < done ? pal.done : pal.line;
        ctx.globalAlpha = ALPHA * (a < done ? 0.45 : 1);
        ctx.setLineDash(a < done ? [] : [2, 2]);
        edge(ctx, nodes[a], nodes[b]);
      }
      ctx.setLineDash([]);
      nodes.forEach((n, i) => {
        const tone = n.end === "goal" && i >= done ? pal.claim : i < done ? pal.done : i === done ? pal.open : pal.line;
        ctx.globalAlpha = ALPHA * (n.end || i <= done ? 0.65 : 1);
        ctx.strokeStyle = tone;
        ctx.fillStyle = n.end === "start" ? tone : pal.box;
        shape(ctx, n);
        if (n.end === "goal") { ctx.fillStyle = tone; ctx.beginPath(); ctx.arc(n.x + DOT, n.y, DOT / 2.2, 0, 6.2832); ctx.fill(); }
      });
      ctx.restore();
    }
  }

  window.flowfield = { draw };
})();
