(() => {
  const root = document.querySelector(".story");
  if (!root) return;
  const chapters = [...root.querySelectorAll(".story__chapter")];
  const NS = "http://www.w3.org/2000/svg";
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const STATUSES = ["resolved", "frontier", "blocked"];
  const RADIUS = {
    decision: { resolved: [5.4, 24], frontier: [8.1, 46], blocked: [4.5, 20] },
    implement: { resolved: [6.2, 25], frontier: [9.2, 46], blocked: [5.2, 21] },
  };
  // Colors come from the --sm-* tokens in custom.css, so both styles and themes need no redraw.
  const WHO = {
    afk: "M4.5 0.4h1v2.6h-1zM2 3h6a1.4 1.4 0 0 1 1.4 1.4v3.6a1.4 1.4 0 0 1-1.4 1.4h-6a1.4 1.4 0 0 1-1.4-1.4v-3.6a1.4 1.4 0 0 1 1.4-1.4zM3.1 5.2a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0-1.8 0zM5.1 5.2a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0-1.8 0z",
    hitl: "M2.8 2.8a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0zM1 9.6c0-2.8 1.7-4.2 4-4.2s4 1.4 4 4.2z",
  };
  // Half widths and half height of the flowchart boxes.
  const BOX = { start: 28, goal: 62, decision: 32, implement: 32 }, BOXH = 17;
  // The flowchart goal box lists what is undecided, one row less as the fog clears.
  const GOAL_HEAD = 30, FOG_HEAD = 14, FOG_ROW = 22, FOG_ROWS = [3, 3, 2, 1, 0];

  const NODES = [
    { id: "s", kind: "start", x: 46, y: 195, fx: 32, fy: 195, on: 0 },
    { id: "g", kind: "goal", x: 540, y: 195, fx: 532, fy: 195, on: 0, done: 4 },
    { id: "d1", kind: "decision", num: "01", x: 136, y: 112, fx: 108, fy: 112, on: 1, done: 2, label: "Audience", who: "hitl" },
    { id: "d2", kind: "decision", num: "02", x: 136, y: 278, fx: 108, fy: 278, on: 1, done: 2, label: "Format", who: "afk" },
    { id: "d3", kind: "decision", num: "03", x: 240, y: 195, fx: 188, fy: 195, on: 1, done: 2, label: "Sources", who: "afk" },
    { id: "d4", kind: "decision", num: "04", x: 340, y: 112, fx: 268, fy: 112, on: 1, done: 3, label: "Grouping", who: "afk" },
    { id: "d5", kind: "decision", num: "05", x: 340, y: 278, fx: 268, fy: 278, on: 1, done: 3, label: "Hosting", who: "hitl" },
    { id: "i1", kind: "implement", num: "06", x: 436, y: 140, fx: 348, fy: 140, on: 3, done: 3, label: "Parse PRs", who: "afk" },
    { id: "i2", kind: "implement", num: "07", x: 436, y: 252, fx: 348, fy: 252, on: 3, done: 4, label: "Render", who: "afk" },
    { id: "i3", kind: "implement", num: "08", x: 486, y: 195, fx: 424, fy: 195, on: 3, done: 4, label: "Publish", who: "afk" },
  ];
  const EDGES = [
    ["s", "d1"], ["s", "d2"], ["d1", "d3"], ["d2", "d3"], ["d3", "d4"], ["d3", "d5"],
    ["d4", "i1"], ["d5", "i2"], ["i1", "i3"], ["i2", "i3"], ["i3", "g"],
  ];
  const FOG = [1, 0.8, 0.55, 0.3, 0];
  const byId = Object.fromEntries(NODES.map((n) => [n.id, n]));
  const work = NODES.filter((n) => n.kind === "decision" || n.kind === "implement");

  const resolved = (n, step) => n.kind === "start" || step >= n.done;
  const statusOf = (n, step) => {
    if (step >= n.done) return "resolved";
    const blockers = EDGES.filter((e) => e[1] === n.id).map((e) => byId[e[0]]);
    return blockers.every((b) => resolved(b, step)) ? "frontier" : "blocked";
  };

  const el = (name, attrs = {}, parent) => {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const hexPoints = (R) => Array.from({ length: 6 }, (_, k) => {
    const a = -Math.PI / 2 + (k * Math.PI) / 3;
    return `${(Math.cos(a) * R).toFixed(2)},${(Math.sin(a) * R).toFixed(2)}`;
  }).join(" ");

  // An orthogonal route from the right side of one box to the left side of the next.
  const route = (x1, y1, x2, y2) => {
    if (y1 === y2) return `M${x1} ${y1}H${x2}`;
    const mid = (x1 + x2) / 2, s = Math.sign(y2 - y1), r = 6;
    return `M${x1} ${y1}H${mid - r}Q${mid} ${y1} ${mid} ${y1 + s * r}V${y2 - s * r}Q${mid} ${y2} ${mid + r} ${y2}H${x2}`;
  };

  let uidN = 0;
  const build = (stage, onDot) => {
    const uid = `sm${uidN++}`;
    const gradient = (defs, id, stops) => {
      const g = el("radialGradient", { id: `${uid}-${id}` }, defs);
      stops.forEach(([o, c, a]) => el("stop", { offset: o, style: `stop-color:var(--sm-${c})`, "stop-opacity": a }, g));
    };
    const svg = el("svg", { class: "story__svg", viewBox: "0 0 600 420", role: "presentation" });
    const defs = el("defs", {}, svg);
    for (const st of STATUSES) {
      const glow = `${st}-glow`, core = `${st}-core`;
      gradient(defs, `sg-${st}`, [["0", glow, 0.85], ["0.4", glow, 0.22], ["1", glow, 0]]);
      gradient(defs, `sc-${st}`, [["0", core, 1], ["0.6", core, 0.92], ["0.82", core, 0.45], ["1", core, 0]]);
      gradient(defs, `ss-${st}`, [["0", core, 1], ["0.65", core, 0.94], ["1", glow, 0.95]]);
    }
    gradient(defs, "sg-start", [["0", "start", 0.7], ["0.4", "start", 0.22], ["1", "start", 0]]);
    gradient(defs, "sg-goal", [["0", "goal-glow", 0.8], ["0.45", "goal-glow", 0.25], ["1", "goal-glow", 0]]);
    gradient(defs, "sf-a", [["0", "fog-a", 0.55], ["1", "fog-a", 0]]);
    gradient(defs, "sf-b", [["0", "fog-b", 0.4], ["1", "fog-b", 0]]);
    gradient(defs, "sf-c", [["0", "fog-c", 0.5], ["1", "fog-c", 0]]);
    const grid = el("pattern", { id: `${uid}-grid`, width: 20, height: 20, patternUnits: "userSpaceOnUse" }, defs);
    el("circle", { cx: 10, cy: 10, r: 0.9, class: "sdot" }, grid);

    const sky = el("g", { class: "ssky as-star" }, svg);
    let seed = 9001;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 110; i++) {
      const c = el("circle", { cx: (rnd() * 600).toFixed(1), cy: (rnd() * 420).toFixed(1), r: (0.5 + rnd() * 0.9).toFixed(2), opacity: (0.25 + rnd() * 0.6).toFixed(2) }, sky);
      if (!still && i % 4 === 0) c.style.animationDelay = `${(rnd() * 4).toFixed(1)}s`, c.classList.add("tw");
    }
    el("rect", { width: 600, height: 420, fill: `url(#${uid}-grid)`, class: "as-flow" }, svg);

    const fog = el("g", { class: "sfog" }, svg);
    const puffLayer = el("g", { class: "as-star" }, fog);
    const puffs = [
      [430, 195, 130, "sf-a"], [350, 135, 90, "sf-c"], [350, 255, 95, "sf-a"], [500, 105, 85, "sf-b"],
      [500, 290, 90, "sf-c"], [250, 195, 75, "sf-a"], [545, 195, 70, "sf-b"],
    ];
    puffs.forEach(([x, y, r, g], i) => {
      const c = el("circle", { cx: x, cy: y, r, fill: `url(#${uid}-${g})`, class: "sfog__puff" }, puffLayer);
      c.style.setProperty("--d", `${i * 1.3}s`);
    });
    const fogStar = el("g", { class: "as-star" }, fog);
    const FOG_ITEMS = [[440, 160, "Translations?"], [505, 312, "Release automation?"], [330, 195, "Truncation rules?"]];
    FOG_ITEMS.forEach(([x, y, t]) => {
      el("text", { x, y, class: "sfog__t", "text-anchor": "middle" }, fogStar).textContent = t;
    });

    const arrow = (parent, tx, ty, ux, uy) => {
      const ah = 7, aw = 3.8, px = -uy, py = ux;
      el("polygon", { class: "se__arrow", points: `${tx},${ty} ${tx - ux * ah + px * aw},${ty - uy * ah + py * aw} ${tx - ux * ah - px * aw},${ty - uy * ah - py * aw}` }, parent);
    };
    const edgeLayer = el("g", {}, svg);
    const nodeLayer = el("g", {}, svg);
    const edges = EDGES.map(([a, b], i) => {
      const p = byId[a], q = byId[b];
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1;
      const bow = Math.min(16, len * 0.13), nx = -dy / len, ny = dx / len;
      const cx = mx + nx * bow, cy = my + ny * bow;
      const d = `M${p.x} ${p.y}Q${cx} ${cy} ${q.x} ${q.y}`;
      const g = el("g", { class: "se" }, edgeLayer);
      const star = el("g", { class: "as-star" }, g), flow = el("g", { class: "as-flow" }, g);
      el("path", { d, class: "se__line" }, star);
      const ux = dx / len, uy = dy / len;
      arrow(star, 0.25 * p.x + 0.5 * cx + 0.25 * q.x + ux * 3.5, 0.25 * p.y + 0.5 * cy + 0.25 * q.y + uy * 3.5, ux, uy);
      if (!still) {
        const m = el("circle", { r: 1.7, class: "se__mote" }, star);
        el("animateMotion", { dur: `${6 + (i % 3)}s`, repeatCount: "indefinite", path: d, begin: `${(i * 0.7).toFixed(1)}s` }, m);
      }
      const x2 = q.fx - BOX[q.kind];
      el("path", { d: route(p.fx + BOX[p.kind], p.fy, x2, q.fy), class: "se__line" }, flow);
      arrow(flow, x2, q.fy, 1, 0);
      return { g, from: p, to: q, on: Math.max(p.on, q.on) };
    });

    const glyph = (parent, who, x, y) => {
      const g = el("g", { class: `sn__who sn__who--${who}`, transform: `translate(${x} ${y})` }, parent);
      el("circle", { r: 7.6 }, g);
      el("path", { d: WHO[who], transform: "translate(-5 -5)", "fill-rule": "evenodd" }, g);
      return g;
    };
    const text = (parent, cls, y, content) => {
      el("text", { class: cls, y, "text-anchor": "middle" }, parent).textContent = content;
    };

    const nodes = NODES.map((n) => {
      const g = el("g", { class: `sn sn--${n.kind}` }, nodeLayer);
      const star = el("g", { class: "as-star", transform: `translate(${n.x} ${n.y})` }, g);
      const flow = el("g", { class: "as-flow", transform: `translate(${n.fx} ${n.fy})` }, g);
      const hw = BOX[n.kind];
      const rec = { n, g };
      if (n.kind === "start") {
        el("circle", { r: 26, fill: `url(#${uid}-sg-start)` }, star);
        el("circle", { r: 4.5, class: "sn__dot" }, star);
        text(star, "sn__tag", 26, "START");
        el("rect", { x: -hw, y: -BOXH, width: hw * 2, height: BOXH * 2, rx: BOXH, class: "sn__box" }, flow);
        text(flow, "sn__tag", 3.5, "START");
      } else if (n.kind === "goal") {
        el("circle", { r: 54, fill: `url(#${uid}-sg-goal)`, class: "sn__goalglow" }, star);
        el("circle", { r: 5, class: "sn__dot" }, star);
        text(star, "sn__tag sn__tag--goal", 54, "GOAL: Release notes");
        rec.box = el("rect", { x: -hw, width: hw * 2, rx: 8, class: "sn__box" }, flow);
        rec.title = el("text", { class: "sn__tag sn__tag--goal", "text-anchor": "middle" }, flow);
        rec.title.textContent = "GOAL: Release notes";
        rec.fogHead = el("text", { class: "sn__foghead", x: 6 - hw }, flow);
        rec.fogHead.textContent = "NOT YET SPECIFIED";
        rec.rows = FOG_ITEMS.map(([, , t]) => {
          const row = el("g", {}, flow);
          el("rect", { x: 6 - hw, width: hw * 2 - 12, height: FOG_ROW - 4, rx: 4, class: "sfog__box" }, row);
          el("text", { x: 12 - hw, y: 12, class: "sfog__t" }, row).textContent = t;
          return row;
        });
      } else {
        rec.flare = el("circle", { class: "sn__flare", r: 8 }, star);
        rec.glow = el("circle", { class: "sn__glow" }, star);
        rec.core = n.kind === "implement" ? el("polygon", {}, star) : el("circle", {}, star);
        rec.ring = n.kind === "implement" ? el("polygon", { class: "sn__ring" }, star) : null;
        rec.label = el("text", { class: "sn__label", "text-anchor": "middle" }, star);
        rec.label.textContent = `${n.num}  ${n.label}`;
        if (n.kind === "implement") {
          el("polygon", { class: "sn__box", points: `${-hw},0 ${9 - hw},${-BOXH} ${hw - 9},${-BOXH} ${hw},0 ${hw - 9},${BOXH} ${9 - hw},${BOXH}` }, flow);
        } else {
          el("rect", { x: -hw, y: -BOXH, width: hw * 2, height: BOXH * 2, rx: 5, class: "sn__box" }, flow);
        }
        text(flow, "sn__num", -2, `#${n.num}`);
        text(flow, "sn__name", 10, n.label);
        rec.who = [glyph(star, n.who, 0, 0), glyph(flow, n.who, hw - 6, -BOXH)];
      }
      return rec;
    });

    const paint = (rec, st) => {
      const { n } = rec, [r, gr] = RADIUS[n.kind][st];
      rec.glow.setAttribute("r", gr);
      rec.glow.setAttribute("fill", `url(#${uid}-sg-${st})`);
      if (n.kind === "implement") {
        const R = r * 1.15;
        rec.core.setAttribute("points", hexPoints(R));
        rec.core.setAttribute("fill", `url(#${uid}-ss-${st})`);
        rec.ring.setAttribute("points", hexPoints(R + 4));
        rec.ring.style.opacity = st === "frontier" ? 0.7 : 0.4;
      } else {
        rec.core.setAttribute("r", r * 1.35);
        rec.core.setAttribute("fill", `url(#${uid}-sc-${st})`);
      }
      rec.label.setAttribute("y", r + 16);
      rec.who[0].setAttribute("transform", `translate(${r + 9} ${-r - 9})`);
      for (const w of rec.who) w.style.opacity = st === "frontier" ? 1 : 0;
    };

    const hud = document.createElement("div");
    hud.className = "story__hud";
    const pills = document.createElement("div");
    pills.className = "hud__pills";
    const bar = document.createElement("div");
    bar.className = "hud__bar";
    const fill = document.createElement("i");
    bar.appendChild(fill);
    hud.append(pills, bar);

    const dots = document.createElement("div");
    dots.className = "story__dots";
    const dotBtns = chapters.map((_, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", `Chapter ${i + 1}`);
      b.addEventListener("click", () => onDot(i));
      dots.appendChild(b);
      return b;
    });
    stage.append(svg, dots);
    stage.after(hud);
    const pill = (text, who) => {
      const s = document.createElement("span");
      s.className = "hud__pill";
      if (who) {
        const ic = el("svg", { viewBox: "0 0 10 10", width: 10, height: 10, class: `hud__ic sn__who--${who}` });
        el("path", { d: WHO[who], "fill-rule": "evenodd" }, ic);
        s.appendChild(ic);
      }
      s.append(text);
      pills.appendChild(s);
    };

    const fillGoal = ({ box, title, fogHead, rows }, count) => {
      const h = GOAL_HEAD + (count ? FOG_HEAD + count * FOG_ROW + 4 : 0), top = -h / 2;
      box.setAttribute("y", top);
      box.setAttribute("height", h);
      title.setAttribute("y", top + 19);
      fogHead.setAttribute("y", top + GOAL_HEAD + 7);
      fogHead.style.display = count ? "" : "none";
      rows.forEach((row, i) => {
        row.setAttribute("transform", `translate(0 ${top + GOAL_HEAD + FOG_HEAD + i * FOG_ROW})`);
        row.style.display = i < count ? "" : "none";
      });
    };

    const prev = new Map();
    let current = -1;
    const setStep = (n) => {
      if (n === current) return;
      const first = current < 0;
      current = n;

      for (const rec of nodes) {
        const on = n >= rec.n.on;
        rec.g.classList.toggle("is-on", on);
        if (rec.n.kind === "goal") {
          rec.g.classList.toggle("is-done", n >= rec.n.done);
          fillGoal(rec, FOG_ROWS[n] ?? 0);
        }
        if (!rec.core) continue;
        const st = statusOf(rec.n, n);
        rec.g.classList.remove("st-resolved", "st-frontier", "st-blocked");
        rec.g.classList.add(`st-${st}`);
        paint(rec, st);
        if (!first && prev.get(rec.n.id) && prev.get(rec.n.id) !== st && on) {
          rec.flare.classList.remove("is-flaring");
          void rec.flare.getBoundingClientRect();
          rec.flare.classList.add("is-flaring");
        }
        prev.set(rec.n.id, st);
      }
      for (const e of edges) {
        e.g.classList.toggle("is-on", n >= e.on);
        e.g.classList.toggle("is-sat", resolved(e.from, n));
      }

      fog.style.setProperty("--fog", String(FOG[n] ?? 0));

      const done = work.filter((w) => n >= w.done);
      const dec = work.filter((w) => w.kind === "decision");
      const imp = work.filter((w) => w.kind === "implement");
      const front = work.filter((w) => n >= w.on && statusOf(w, n) === "frontier");
      const afk = front.filter((w) => w.who === "afk").length, hum = front.length - afk;
      pills.textContent = "";
      if (n === 0) {
        pill("destination known");
        pill("route unknown");
      } else {
        if (afk) pill(`${afk} can take`, "afk");
        if (hum) pill(`${hum} need${hum === 1 ? "s" : ""} you`, "hitl");
        pill(`decisions ${dec.filter((w) => n >= w.done).length}/${dec.length}`);
        if (n >= 3) pill(`implement ${imp.filter((w) => n >= w.done).length}/${imp.length}`);
      }
      fill.style.width = `${(done.length / work.length) * 100}%`;

      dotBtns.forEach((b, i) => b.classList.toggle("is-active", i === n));
    };
    return { setStep, destroy: () => { svg.remove(); dots.remove(); hud.remove(); } };
  };

  const narrow = matchMedia("(max-width: 44.9375em)");
  const pin = root.querySelector(".story__pin");
  const stage = root.querySelector(".story__stage");
  let built = [];

  const jump = (i) => chapters[i].scrollIntoView({ behavior: "smooth", block: narrow.matches ? "start" : "center" });

  let wideMap = null;
  const activate = (n) => {
    if (!wideMap) return;
    root.dataset.step = String(n);
    wideMap.setStep(n);
    chapters.forEach((c, i) => c.classList.toggle("is-active", i === n));
  };

  // The active step is the last one whose heading has scrolled above 60% of the viewport.
  const sync = () => {
    const line = window.innerHeight * 0.6;
    activate(Math.max(0, chapters.findLastIndex((c) => c.querySelector("h3").getBoundingClientRect().top < line)));
  };

  const layout = () => {
    built.forEach((b) => b.destroy());
    built = [];
    root.querySelectorAll(".story__card").forEach((c) => c.remove());
    wideMap = null;
    if (narrow.matches) {
      chapters.forEach((c, i) => {
        const card = document.createElement("div");
        card.className = "story__card";
        const cardStage = document.createElement("div");
        cardStage.className = "story__stage";
        card.appendChild(cardStage);
        c.querySelector("h3").after(card);
        const m = build(cardStage, jump);
        m.setStep(i);
        built.push(m);
      });
    } else {
      wideMap = build(stage, jump);
      built.push(wideMap);
      sync();
    }
  };

  root.classList.add("story--live");
  layout();
  narrow.addEventListener("change", layout);
  addEventListener("scroll", sync, { passive: true });
  addEventListener("resize", sync);
})();
