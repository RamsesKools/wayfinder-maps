import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { flowLayout } from "../web/js/flowlayout.js";
import { flowToLocal as toLocal } from "../web/js/direction.js";
import { mulberry32 } from "../web/js/util.js";

const DIRS = ["E", "S", "W", "N"];
const SIZES = { ticket: { w: 204, h: 64 }, start: { w: 112, h: 36 }, goal: { w: 250, h: 180 } };
const EPS = 1e-6;

const fixture = (name) => JSON.parse(readFileSync(new URL(`./testdata/${name}.json`, import.meta.url)));
const node = (num, blockers = []) => ({ num, blockers, status: "blocked" });

function randomDag(seed) {
  const rnd = mulberry32(seed);
  const n = 1 + Math.floor(rnd() * 40), p = rnd() * 0.15;
  const nodes = [];
  for (let num = 1; num <= n; num++) nodes.push(node(num, nodes.filter(() => rnd() < p).map((m) => m.num)));
  return { nodes };
}

const graphs = () => [
  ["docs-site-search", fixture("docs-site-search")],
  ["implement-demo", fixture("implement-demo")],
  ...Array.from({ length: 200 }, (_, i) => [`random ${i}`, randomDag(i + 1)]),
  ["empty", { nodes: [] }],
  ["all unconnected", { nodes: [node(1), node(2), node(3)] }],
];

const lay = (g, dir = "E", prev) => flowLayout(g, { dir, sizes: SIZES, prev });

function depths(g) {
  const by = new Map(g.nodes.map((n) => [n.num, n])), memo = new Map();
  const depth = (n) => {
    if (!memo.has(n.num)) memo.set(n.num, Math.max(0, ...n.blockers.filter((b) => by.has(b)).map((b) => depth(by.get(b)) + 1)));
    return memo.get(n.num);
  };
  g.nodes.forEach(depth);
  return memo;
}
const connected = (g) => new Set(g.nodes.flatMap((n) => (n.blockers.length ? [n.num, ...n.blockers] : [])));

const boxes = (l) => [...l.nodes, { num: "start", ...l.start }, { num: "goal", ...l.goal }];
// What must stay apart, and what a route may end on: the group stands in for the tickets inside it.
const outer = (l) => [...boxes(l).filter((b) => !l.loose.includes(b.num)), ...(l.group ? [{ num: "loose", ...l.group }] : [])];
const inside = (p, b) => Math.abs(p.x - b.x) < b.w / 2 - EPS && Math.abs(p.y - b.y) < b.h / 2 - EPS;
const onEdge = (p, b) => !inside(p, b) && Math.abs(p.x - b.x) <= b.w / 2 + EPS && Math.abs(p.y - b.y) <= b.h / 2 + EPS;
const overlap = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - EPS && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - EPS;
function crosses(p, q, b) {
  const lo = (k) => Math.min(p[k], q[k]), hi = (k) => Math.max(p[k], q[k]);
  return hi("x") > b.x - b.w / 2 + EPS && lo("x") < b.x + b.w / 2 - EPS && hi("y") > b.y - b.h / 2 + EPS && lo("y") < b.y + b.h / 2 - EPS;
}

test("every number is finite and no two boxes overlap", () => {
  for (const [name, g] of graphs()) for (const d of DIRS) {
    const l = lay(g, d), all = outer(l);
    const held = l.nodes.filter((b) => l.loose.includes(b.num));
    held.forEach((a, i) => {
      assert.ok([-1, 1].every((s) => Math.abs(a.x + s * a.w / 2 - l.group.x) < l.group.w / 2 && Math.abs(a.y + s * a.h / 2 - l.group.y) < l.group.h / 2), `${name} ${d}: #${a.num} outside the group`);
      held.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${name} ${d}: ${a.num} over ${b.num}`));
    });
    assert.equal(l.nodes.length, g.nodes.length, name);
    const nums = [...all.flatMap((b) => [b.x, b.y, b.w, b.h]), ...l.routes.flatMap((r) => r.pts.flatMap((p) => [p.x, p.y])), ...Object.values(l.bbox)];
    assert.ok(nums.every(Number.isFinite), `${name} ${d}: not finite`);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${name} ${d}: ${a.num} over ${b.num}`)));
  }
});

test("every connected box sits at its dependency depth, unconnected ones in a group apart", () => {
  for (const [name, g] of graphs()) for (const d of DIRS) {
    const l = lay(g, d), depth = depths(g), linked = connected(g);
    const along = new Map(l.nodes.map((b) => [b.num, toLocal(d, b.x, b.y).x]));
    const across = new Map(l.nodes.map((b) => [b.num, toLocal(d, b.x, b.y).y]));
    const step = l.nodes.find((b) => linked.has(b.num) && depth.get(b.num) === 1);
    const pitch = step ? along.get(step.num) : 0;
    linked.forEach((num) => assert.ok(Math.abs(along.get(num) - depth.get(num) * pitch) < EPS, `${name} ${d}: #${num}`));

    const loose = g.nodes.filter((n) => !linked.has(n.num)).map((n) => n.num);
    assert.deepEqual(l.loose, loose, `${name} ${d}`);
    if (!loose.length) continue;
    linked.forEach((num) => loose.forEach((n) => assert.ok(across.get(num) < across.get(n), `${name} ${d}: #${num} past #${n}`)));
  }
});

test("every route runs orthogonally from its source box to its target box, around all others", () => {
  for (const [name, g] of graphs()) for (const d of DIRS) {
    const l = lay(g, d), by = new Map(outer(l).map((b) => [b.num, b]));
    const blockerEdges = g.nodes.flatMap((n) => n.blockers.map((b) => `${b}>${n.num}`));
    const routed = l.routes.filter((r) => typeof r.from === "number" && typeof r.to === "number").map((r) => `${r.from}>${r.to}`);
    assert.deepEqual(routed.sort(), blockerEdges.sort(), `${name} ${d}`);
    for (const r of l.routes) {
      const at = `${name} ${d} ${r.from}>${r.to}`, from = by.get(r.from), to = by.get(r.to);
      assert.ok(onEdge(r.pts[0], from), `${at}: leaves its source`);
      assert.ok(onEdge(r.pts.at(-1), to), `${at}: reaches its target`);
      r.pts.slice(1).forEach((q, i) => {
        const p = r.pts[i], dx = Math.abs(p.x - q.x), dy = Math.abs(p.y - q.y);
        assert.ok((dx < EPS) !== (dy < EPS), `${at}: segment ${i} is diagonal or empty`);
        outer(l).forEach((b) => assert.ok(!crosses(p, q, b), `${at}: crosses ${b.num}`));
      });
    }
  }
});

test("start feeds every connected root and every connected leaf feeds the goal", () => {
  const l = lay({ nodes: [node(1), node(2, [1]), { ...node(3, [1]), status: "resolved" }, node(4)] });
  assert.deepEqual(l.routes.map((r) => [r.from, r.to, r.satisfied]).sort(), [
    [1, 2, false], [1, 3, false], [2, "goal", false], [3, "goal", true], ["start", 1, true],
    ["start", "loose", true], ["loose", "goal", false],
  ].sort());
});

test("E reads left to right, S top to bottom, W right to left, N bottom to top", () => {
  const g = { nodes: [node(1), node(2, [1])] };
  const ahead = { E: (a, b) => b.x > a.x, W: (a, b) => b.x < a.x, S: (a, b) => b.y > a.y, N: (a, b) => b.y < a.y };
  for (const d of DIRS) {
    const l = lay(g, d), [a, b] = l.nodes;
    assert.ok(ahead[d](l.start, a) && ahead[d](a, b) && ahead[d](b, l.goal), d);
    assert.equal(a.w, SIZES.ticket.w);
  }
});

test("the same input gives the same output", () => {
  for (const [name, g] of graphs()) for (const d of DIRS) assert.deepEqual(lay(g, d), lay(structuredClone(g), d), `${name} ${d}`);
});

// Ticket numbers per column, in order across the flow.
function columnOrder(l, d, skip) {
  const cols = {};
  l.nodes.filter((b) => b.num !== skip && !l.loose.includes(b.num))
    .map((b) => ({ num: b.num, ...toLocal(d, b.x, b.y) }))
    .sort((a, b) => a.y - b.y)
    .forEach((p) => (cols[Math.round(p.x)] ||= []).push(p.num));
  return cols;
}

test("adding an unrelated ticket keeps the order of every column", () => {
  for (const [name, g] of graphs()) for (const d of DIRS) {
    const before = lay(g, d), after = lay({ ...g, nodes: [...g.nodes, node(1000)] }, d, before);
    assert.deepEqual(columnOrder(after, d, 1000), columnOrder(before, d), `${name} ${d}`);
  }
});

test("the previous layout keeps an order a fresh layout would not pick", () => {
  const then = { nodes: [node(1), node(2, [1, 5]), node(3, [1, 4]), node(4), node(5)] };
  const now = { nodes: [node(1), node(2, [1]), node(3, [1]), node(4), node(5)] };
  for (const d of DIRS) {
    const prev = lay(then, d);
    const column = (l) => Object.values(columnOrder(l, d)).at(-1);
    assert.deepEqual(column(lay(now, d)), [2, 3], d);
    assert.deepEqual(column(lay(now, d, prev)), [3, 2], d);
  }
});

test("the order survives a change of direction", () => {
  const g = fixture("docs-site-search");
  const east = lay(g, "E");
  assert.deepEqual(Object.values(columnOrder(lay(g, "S", east), "S")), Object.values(columnOrder(east, "E")));
});

test("unknown blockers, self blockers, repeats and cycles on disk do not break it", () => {
  const g = { nodes: [node(1, [99, 1]), node(2, [1, 1]), node(3, [4]), node(4, [3]), { num: 5, blockers: null }] };
  const l = lay(g);
  assert.equal(l.nodes.length, 5);
  assert.deepEqual(lay({ nodes: null }).nodes, []);
  assert.equal(l.routes.filter((r) => r.from === 1 && r.to === 2).length, 1);
  assert.ok(l.routes.every((r) => r.pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))));
});

test("laying out a map again from its own result changes nothing", () => {
  // A graph whose boxes moved when it was laid out again.
  const moved = [[1], [3, [1]], [4], [5, [4]], [8], [12, [3, 4, 8]], [16, [3, 5]], [17, [8, 16]]].map(([num, blockers]) => node(num, blockers));
  const shown = ({ seed, ...drawn }) => drawn;
  for (const [name, g] of [...graphs(), ["moved boxes", { nodes: moved }]]) for (const d of DIRS) {
    const first = lay(g, d);
    assert.deepEqual(shown(lay(g, d, first)), shown(first), `${name} ${d}`);
  }
});

test("routes without a shared end never run along the same line", () => {
  for (const [name, g] of graphs()) for (const d of DIRS) {
    const segs = lay(g, d).routes.flatMap((r) => r.pts.slice(1).map((q, i) => ({ r, p: r.pts[i], q })));
    for (const [k, other] of [["x", "y"], ["y", "x"]]) {
      const lines = new Map();
      for (const s of segs.filter((s) => Math.abs(s.p[k] - s.q[k]) < EPS)) {
        const at = Math.round(s.p[k] * 1000);
        if (!lines.has(at)) lines.set(at, []);
        const span = { r: s.r, lo: Math.min(s.p[other], s.q[other]), hi: Math.max(s.p[other], s.q[other]) };
        for (const t of lines.get(at)) {
          if (t.r.from === span.r.from || t.r.to === span.r.to) continue;
          assert.ok(Math.min(t.hi, span.hi) - Math.max(t.lo, span.lo) < EPS,
            `${name} ${d}: ${t.r.from}>${t.r.to} and ${span.r.from}>${span.r.to} share ${k}=${s.p[k]}`);
        }
        lines.get(at).push(span);
      }
    }
  }
});

test("bbox is the tight box around every box and route point", () => {
  for (const [name, g] of graphs()) for (const d of DIRS) {
    const l = lay(g, d);
    const pts = [...[...boxes(l), ...(l.group ? [l.group] : [])].flatMap((b) => [{ x: b.x - b.w / 2, y: b.y - b.h / 2 }, { x: b.x + b.w / 2, y: b.y + b.h / 2 }]), ...l.routes.flatMap((r) => r.pts)];
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const { x, y, w, h } = l.bbox;
    [[x, Math.min(...xs)], [y, Math.min(...ys)], [x + w, Math.max(...xs)], [y + h, Math.max(...ys)]]
      .forEach(([got, want]) => assert.ok(Math.abs(got - want) < EPS, `${name} ${d}: ${got} != ${want}`));
  }
});

test("linking an unconnected low ticket does not swap the groups", () => {
  const nodes = [node(1), node(2), node(3, [2]), node(4), node(5, [4])];
  const linked = nodes.map((n) => (n.num === 5 ? node(5, [4, 1]) : n));
  for (const d of DIRS) {
    const across = (l, num) => toLocal(d, l.nodes[num - 1].x, l.nodes[num - 1].y).y;
    const after = lay({ nodes: linked }, d, lay({ nodes }, d));
    assert.ok(across(after, 2) < across(after, 4), d);
  }
});

test("start and goal boxes of any size stay clear of the tickets", () => {
  const big = { w: 900, h: 900 };
  for (const d of DIRS) {
    const l = flowLayout(fixture("implement-demo"), { dir: d, sizes: { ...SIZES, start: big, goal: big } });
    const all = boxes(l);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${d}: ${a.num} over ${b.num}`)));
  }
});

test("long routes have no small jogs", () => {
  for (const name of ["docs-site-search", "implement-demo"]) for (const d of DIRS) {
    for (const r of lay(fixture(name), d).routes) {
      const across = r.pts.map((p) => Math.round(toLocal(d, p.x, p.y).y * 1000) / 1000);
      // A step between the two ports is the offset of the boxes themselves, not a jog.
      across.slice(1).forEach((y, i) => {
        const step = Math.abs(y - across[i]), between = across[i] === across[0] && y === across.at(-1);
        assert.ok(between || step === 0 || step >= 24, `${name} ${d} ${r.from}>${r.to}: jog of ${step}`);
      });
    }
  }
});

// Where each route of a small graph turns across the flow: the x of its first and last cross run.
const lanes = (l, from, to) => {
  const { pts } = l.routes.find((r) => r.from === from && r.to === to);
  return { first: pts[1]?.x, last: pts.at(-2)?.x };
};

test("a pair leaving or reaching a box from opposite sides shares a lane", () => {
  const out = lay({ nodes: [node(1), node(2, [1]), node(3, [1])] });
  assert.equal(lanes(out, 1, 2).first, lanes(out, 1, 3).first);
  const into = lay({ nodes: [node(1), node(2), node(3, [1, 2])] });
  assert.equal(lanes(into, 1, 3).last, lanes(into, 2, 3).last);
});

test("a fan keeps one lane per arrow on each side, the farthest turning first, mirrored", () => {
  const l = lay({ nodes: [node(1), node(2, [1]), node(3, [1]), node(4, [1]), node(5, [1])] });
  const x = [2, 3, 4, 5].map((to) => lanes(l, 1, to).first);
  assert.ok(x[0] < x[1], `${x}`);
  assert.deepEqual([x[3], x[2]], [x[0], x[1]]);
});

test("a long route with room beside it does not step like a staircase", () => {
  const g = { nodes: [node(1), node(2, [1]), node(3, [1, 2]), node(4, [2, 3]), node(5, [1, 2, 3, 4]), node(6, [2, 4])] };
  const { pts } = lay(g).routes.find((r) => r.from === 2 && r.to === 5);
  assert.ok(pts.length <= 6, JSON.stringify(pts));
});

// The connected group of every ticket: groups are stacked as blocks, so order only holds within one.
function groups(nodes) {
  const root = new Map(nodes.map((n) => [n.num, n.num]));
  const find = (n) => (root.get(n) === n ? n : find(root.get(n)));
  nodes.forEach((n) => (n.blockers || []).filter((b) => root.has(b)).forEach((b) => root.set(find(b), find(n.num))));
  return (num) => find(num);
}

// Column by column, the tickets that share it before and after an edit, in the order each layout has them.
function shared(before, after, d) {
  const was = Object.values(columnOrder(before, d)), now = Object.values(columnOrder(after, d));
  return was.flatMap((col) => now.map((next) => [col.filter((n) => next.includes(n)), next.filter((n) => col.includes(n))]));
}

test("adding a leaf keeps the order of the tickets already there", () => {
  for (const [name, g] of graphs().slice(0, 40)) {
    const before = lay(g);
    for (const leafOf of g.nodes) {
      const after = lay({ nodes: [...g.nodes, node(1000, [leafOf.num])] }, "E", before);
      for (const [was, now] of shared(before, after, "E")) assert.deepEqual(now, was, `${name}: after #${leafOf.num}`);
    }
  }
});

test("after any edit, linked tickets that still share a column keep their order", () => {
  for (const [name, g] of graphs().slice(0, 60)) {
    if (!g.nodes.length) continue;
    const before = lay(g), rnd = mulberry32(7), pick = () => g.nodes[Math.floor(rnd() * g.nodes.length)];
    for (let i = 0; i < 5; i++) {
      const [a, b] = [pick(), pick()].sort((x, y) => x.num - y.num), gone = pick();
      const relink = (num, blockers) => g.nodes.map((n) => (n.num === num ? { ...n, blockers } : n));
      const edits = {
        "add a link": relink(b.num, [...(b.blockers || []), a.num]),
        "drop the links of a ticket": relink(a.num, []),
        "delete a ticket": g.nodes.filter((n) => n !== gone).map((n) => ({ ...n, blockers: (n.blockers || []).filter((x) => x !== gone.num) })),
      };
      for (const [edit, nodes] of Object.entries(edits)) {
        const group = groups(nodes);
        for (const [was, now] of shared(before, lay({ nodes }, "E", before), "E")) {
          for (const root of new Set(was.map(group))) {
            const own = (list) => list.filter((n) => group(n) === root);
            assert.deepEqual(own(now), own(was), `${name}: ${edit}`);
          }
        }
      }
    }
  }
});

const chain = () => ({ nodes: [node(1), node(2, [1]), node(3, [2]), node(4, [3])] });
const cut = () => ({ nodes: [node(1), node(2, [1]), node(3), node(4, [3])] });
const column = (l, num) => l.seed[num].l;
const relay = (g, prev, stable = true) => flowLayout(g, { dir: "E", sizes: SIZES, prev, stable });

test("a stable layout keeps a ticket in place when its blocker goes", () => {
  const l = relay(cut(), lay(chain()));
  assert.deepEqual([1, 2, 3, 4].map((n) => column(l, n)), [0, 1, 2, 3]);
  assert.equal(l.drifted, true);
});

test("a stable layout still moves a ticket that a blocker pushes further", () => {
  const g = { nodes: [node(1), node(2, [1]), node(3, [2]), node(4), node(5, [4])] };
  const before = relay(g);
  g.nodes[3] = node(4, [3]);
  const l = relay(g, before);
  assert.deepEqual([4, 5].map((n) => column(l, n)), [3, 4]);
  assert.equal(l.drifted, false);
});

test("without a stable layout or a previous layout, tickets sit at their depth", () => {
  const drifted = relay(cut(), lay(chain()));
  for (const l of [relay(cut(), drifted, false), relay(cut())]) {
    assert.deepEqual([1, 2, 3, 4].map((n) => column(l, n)), [0, 1, 0, 1]);
    assert.equal(l.drifted, false);
  }
});

test("a stable layout keeps blockers first and settle, on any map", () => {
  for (let seed = 1; seed <= 100; seed++) {
    const g = randomDag(seed), rnd = mulberry32(seed + 1000);
    const before = relay(g);
    g.nodes.forEach((n) => { n.blockers = n.blockers.filter(() => rnd() < 0.6); });
    const l = relay(g, before);
    for (const n of g.nodes) for (const b of n.blockers) assert.ok(column(l, b) < column(l, n.num), `random ${seed}: ${b}>${n.num}`);
    assert.deepEqual(relay(g, l), l, `random ${seed}`);
  }
});

test("unconnected tickets close up along the map before they take another line", () => {
  const map = (n) => ({ nodes: [node(1), node(2, [1]), node(3, [2]), node(4, [3]), ...Array.from({ length: n }, (_, i) => node(10 + i))] });
  for (const d of DIRS) {
    const lines = (n) => {
      const l = lay(map(n), d), at = l.loose.map((num) => toLocal(d, ...Object.values(l.nodes.find((b) => b.num === num)).slice(1, 3)));
      return { across: new Set(at.map((p) => Math.round(p.y))).size, step: at[1].x - at[0].x };
    };
    assert.equal(lines(4).across, 1, d);
    assert.equal(lines(5).across, 1, d);
    assert.ok(lines(5).step < lines(4).step, d);
    assert.ok(lines(40).across > 1, d);
  }
});

test("with nothing linked the group sits on the line from start to goal", () => {
  for (const n of [1, 3, 6, 40]) {
    for (const d of DIRS) {
      const l = lay({ nodes: Array.from({ length: n }, (_, i) => node(i + 1)) }, d);
      const across = (p) => toLocal(d, p.x, p.y).y;
      assert.equal(across(l.group), across(l.start), `${n} ${d}`);
      assert.equal(across(l.goal), across(l.start), `${n} ${d}`);
      l.routes.forEach((r) => assert.equal(r.pts.length, 2, `${n} ${d}: ${r.from} to ${r.to} bends`));
    }
  }
});

// The group's title is on top in every direction, so its box and arrows are not mirrored from S to N.
const unmirrored = (l) => ({ ...l, group: null, routes: l.routes.filter((r) => r.from !== "loose" && r.to !== "loose") });

test("W mirrors E and N mirrors S", () => {
  const flip = (l, k) => JSON.parse(JSON.stringify([l.nodes, l.start, l.goal, l.group, l.routes], (key, v) => (key === k ? 0 - v : v)));
  const same = (l) => JSON.parse(JSON.stringify([l.nodes, l.start, l.goal, l.group, l.routes]));
  for (const [name, g] of graphs()) {
    assert.deepEqual(same(lay(g, "W")), flip(lay(g, "E"), "x"), `${name} W`);
    assert.deepEqual(same(unmirrored(lay(g, "N"))), flip(unmirrored(lay(g, "S")), "y"), `${name} N`);
  }
});
