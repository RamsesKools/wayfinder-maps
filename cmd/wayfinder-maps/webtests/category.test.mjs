import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesCategory, catKey, countCategory, litCategory, isFinished, badgeOf } from "../web/js/category.js";

const nodes = [
  { num: 1, status: "frontier", kind: "decision", afk: true },
  { num: 2, status: "frontier", kind: "decision", afk: false },
  { num: 3, status: "resolved", kind: "decision" },
  { num: 4, status: "blocked", kind: "implement" },
  { num: 5, status: "claimed", kind: "implement" },
  { num: 6, status: "resolved", kind: "implement" },
  { num: 7, status: "out_of_scope" },
];
const edges = [
  { from: 1, to: 4 },
  { from: 4, to: 5 },
  { from: 3, to: 6 },
  { from: 2, to: 7 },
];
const nums = (set) => [...set].sort((a, b) => a - b);

test("a frontier category matches only frontier tickets with the same afk split", () => {
  const afk = { status: "frontier", afk: true };
  assert.deepEqual(nums(nodes.filter((n) => matchesCategory(n, afk)).map((n) => n.num)), [1]);
  const hitl = { status: "frontier", afk: false };
  assert.deepEqual(nums(nodes.filter((n) => matchesCategory(n, hitl)).map((n) => n.num)), [2]);
});

test("a status category with no kind matches that status across both kinds", () => {
  const resolved = { status: "resolved" };
  assert.deepEqual(nums(nodes.filter((n) => matchesCategory(n, resolved)).map((n) => n.num)), [3, 6]);
});

test("a kind category matches every ticket of that kind", () => {
  const impl = { kind: "implement" };
  assert.deepEqual(nums(nodes.filter((n) => matchesCategory(n, impl)).map((n) => n.num)), [4, 5, 6]);
});

test("a kind and status category matches both at once", () => {
  const implBlocked = { kind: "implement", status: "blocked" };
  assert.deepEqual(nums(nodes.filter((n) => matchesCategory(n, implBlocked)).map((n) => n.num)), [4]);
});

test("a ticket with no kind counts as a decision", () => {
  assert.equal(matchesCategory(nodes[2], { kind: "decision", status: "resolved" }), true);
  assert.equal(matchesCategory(nodes[6], { kind: "decision" }), true);
  assert.equal(matchesCategory(nodes[6], { kind: "implement" }), false);
});

test("countCategory counts the tickets a category lights", () => {
  assert.equal(countCategory(nodes, { status: "resolved" }), 2);
  assert.equal(countCategory(nodes, { kind: "implement", status: "out_of_scope" }), 0);
});

test("litCategory lights matching nodes and only edges with both ends lit", () => {
  const f = litCategory(nodes, edges, { kind: "implement" });
  assert.deepEqual(nums(f.nodes), [4, 5, 6]);
  assert.deepEqual([...f.edges], [edges[1]]);
});

test("litCategory of a status spanning both kinds keeps the edges between them", () => {
  const f = litCategory(nodes, edges, { status: "resolved" });
  assert.deepEqual(nums(f.nodes), [3, 6]);
  assert.deepEqual([...f.edges], [edges[2]]);
});

test("catKey is stable for equal categories and differs otherwise", () => {
  assert.equal(catKey({ status: "frontier", afk: true }), catKey({ afk: true, status: "frontier" }));
  assert.notEqual(catKey({ status: "frontier", afk: true }), catKey({ status: "frontier", afk: false }));
  assert.notEqual(catKey({ kind: "implement" }), catKey({ status: "implement" }));
});

test("isFinished covers resolved and out of scope, never open work", () => {
  assert.deepEqual(nodes.filter(isFinished).map((n) => n.num), [3, 6, 7]);
});

test("badges go on open tickets: AFK, or explicitly marked HITL", () => {
  for (const status of ["frontier", "claimed", "blocked"]) {
    assert.equal(badgeOf({ status, afk: true }), "afk");
    assert.equal(badgeOf({ status, hitlMarked: true }), "hitl");
    assert.equal(badgeOf({ status }), null);
  }
  for (const status of ["resolved", "out_of_scope"]) {
    assert.equal(badgeOf({ status, afk: true }), null);
    assert.equal(badgeOf({ status, hitlMarked: true }), null);
  }
});
