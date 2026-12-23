import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { flowLayout } from "../web/js/flowlayout.js";
import { tween } from "../web/js/flowtween.js";

const SIZES = { ticket: { w: 204, h: 64 }, start: { w: 204, h: 64 }, goal: { w: 250, h: 180 } };
const DIRS = ["E", "S", "N"];
const demo = JSON.parse(readFileSync(new URL("./testdata/docs-site-search.json", import.meta.url))).nodes;
const node = (num, blockers = [], status = "blocked") => ({ num, blockers, status });
const lay = (nodes, dir = "E", prev) => flowLayout({ nodes }, { dir, sizes: SIZES, prev });

const without = (nodes, num) => nodes.filter((n) => n.num !== num).map((n) => ({ ...n, blockers: n.blockers.filter((b) => b !== num) }));
const EDITS = {
  "add tickets": (ns) => [...ns, node(90, [38]), node(91, [90, 44])],
  "add links": (ns) => ns.map((n) => ({ 55: { ...n, blockers: [...n.blockers, 52] }, 66: { ...n, blockers: [...n.blockers, 59] } })[n.num] || n),
  "delete a ticket": (ns) => without(ns, 42),
  "resolve a ticket": (ns) => ns.map((n) => (n.status === "frontier" ? { ...n, status: "resolved" } : n)),
};

const pair = (edit, dir = "E") => {
  const a = lay(demo, dir);
  return [a, lay(EDITS[edit](demo), dir, a)];
};
const box = (f, num) => f.nodes.find((b) => b.num === num);
const route = (f, from, to) => f.routes.find((r) => r.from === from && r.to === to);
const chain = [node(1), node(2, [1])];

test("a surviving box travels from its old place to its new one", () => {
  const a = lay([node(1), node(2)]), b = lay([node(1), node(2, [1])], "E", a);
  const [from, to] = [box(a, 2), box(b, 2)];
  assert.notDeepEqual([from.x, from.y], [to.x, to.y]);
  for (const [p, share] of [[0, 0], [0.5, 0.5], [1, 1]]) {
    const at = box(tween(a, b, p), 2);
    assert.deepEqual([at.x, at.y, at.alpha], [from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share, 1], `at ${p}`);
  }
});

test("a new box appears in place as the others arrive, a removed one leaves before they move in", () => {
  const a = lay(chain), b = lay([...chain, node(3, [2])], "E", a);
  const alpha = (from, to, p) => box(tween(from, to, p), 3)?.alpha;
  assert.deepEqual([0, 0.5, 1].map((p) => alpha(a, b, p)), [0, 0, 1]);
  assert.deepEqual([0, 0.5, 1].map((p) => alpha(b, a, p)), [1, 0, undefined]);
  assert.deepEqual([box(tween(a, b, 0.2), 3).x, box(tween(b, a, 0.2), 3).x], [box(b, 3).x, box(b, 3).x]);
});

test("a dependency that gets satisfied turns gradually", () => {
  const a = lay(chain), b = lay([node(1, [], "resolved"), node(2, [1])], "E", a);
  assert.deepEqual([0, 0.5, 1].map((p) => route(tween(a, b, p), 1, 2).sat), [0, 0.5, 1]);
});

test("routes stay orthogonal and attached to their boxes all the way, fading ones too", () => {
  for (const dir of DIRS) for (const edit of Object.keys(EDITS)) {
    const [a, b] = pair(edit, dir);
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      const f = tween(a, b, p), by = new Map([...f.nodes.map((n) => [n.num, n]), ["start", f.start], ["goal", f.goal], ["loose", f.group]]);
      for (const r of f.routes) {
        const at = `${dir} ${edit} ${p} ${r.from}>${r.to}`;
        r.pts.slice(1).forEach((q, i) => assert.ok(Math.abs(q.x - r.pts[i].x) < 1e-6 || Math.abs(q.y - r.pts[i].y) < 1e-6, `${at}: diagonal`));
        for (const [pt, end] of [[r.pts[0], by.get(r.from)], [r.pts.at(-1), by.get(r.to)]]) {
          assert.ok(Math.abs(pt.x - end.x) <= end.w / 2 + 1e-6 && Math.abs(pt.y - end.y) <= end.h / 2 + 1e-6, `${at}: detached`);
        }
      }
    }
  }
});

// Where everything visible is drawn, and how strongly.
const drawn = (f) => ({
  boxes: [...f.nodes, f.start, f.goal].map((b) => [b.x, b.y, b.w, b.h, b.alpha]),
  routes: f.routes.map((r) => ({ id: `${r.from}>${r.to}`, alpha: r.alpha, sat: r.sat, length: r.pts.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - r.pts[i].x, q.y - r.pts[i].y), 0), ends: [r.pts[0], r.pts.at(-1)] })),
});

test("nothing jumps when a tween starts or ends", () => {
  for (const edit of Object.keys(EDITS)) {
    const [a, b] = pair(edit);
    const still = (f) => drawn(tween(f, f, 1));
    const first = drawn(tween(a, b, 0)), old = still(a);
    for (const r of old.routes) assert.deepEqual(first.routes.find((s) => s.id === r.id), r, `${edit}: ${r.id}`);
    for (const r of first.routes) if (!old.routes.some((s) => s.id === r.id)) assert.equal(r.alpha, 0, `${edit}: ${r.id} pops in`);
    assert.deepEqual(drawn(tween(a, b, 1)), still(b), edit);
  }
});

test("a change during a tween carries on from what is on screen", () => {
  const [a, b] = pair("delete a ticket"), c = lay(EDITS["add tickets"](demo), "E", b);
  for (const p of [0.3, 0.7]) {
    const mid = tween(a, b, p), next = drawn(tween(mid, c, 0)), was = drawn(mid);
    for (const r of was.routes) {
      const now = next.routes.find((s) => s.id === r.id);
      assert.deepEqual([now.alpha, now.sat, now.ends], [r.alpha, r.sat, r.ends], `${p}: ${r.id}`);
      assert.ok(Math.abs(now.length - r.length) < 1e-6, `${p}: ${r.id}`);
    }
    mid.nodes.forEach((n) => assert.deepEqual(box(tween(mid, c, 0), n.num), n, `${p}: #${n.num}`));
  }
});

test("fog rows in the goal fade and slide like tickets do", () => {
  const fog = (...titles) => titles.map((title, i) => ({ title, i }));
  const a = lay(chain), b = lay(chain, "E", a);
  a.goal.rows = fog("one", "two");
  b.goal.rows = fog("two", "three");
  const rows = (p) => tween(a, b, p).goal.rows.map((r) => [r.title, r.i, r.alpha]);
  assert.deepEqual(rows(0), [["two", 1, 1], ["three", 1, 0], ["one", 0, 1]]);
  assert.deepEqual(rows(0.5), [["two", 0.5, 1], ["three", 1, 0], ["one", 0, 0]]);
  assert.deepEqual(rows(1), [["two", 0, 1], ["three", 1, 1]]);
});

test("the group of unconnected tickets fades in and out with its routes", () => {
  const a = lay(chain), b = lay([...chain, node(3)], "E", a);
  assert.deepEqual([0, 0.5, 1].map((p) => tween(a, b, p).group.alpha), [0, 0, 1]);
  assert.deepEqual([0, 0.5].map((p) => tween(b, a, p).group.alpha), [1, 0]);
  assert.equal(tween(b, a, 1).group, null);
  assert.equal(tween(a, a, 0.5).group, null);
});
