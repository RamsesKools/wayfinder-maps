import { test } from "node:test";
import assert from "node:assert/strict";
import { chain } from "../web/js/focus.js";

const edge = (from, to) => ({ from, to });
const nums = (set) => [...set].sort((a, b) => a - b);

test("a lone ticket lights only itself", () => {
  const f = chain([edge(1, 2)], 3, "full");
  assert.deepEqual(nums(f.nodes), [3]);
  assert.equal(f.edges.size, 0);
});

test("a linear chain lights every ticket and edge in it", () => {
  const es = [edge(1, 2), edge(2, 3), edge(3, 4)];
  const f = chain(es, 2, "full");
  assert.deepEqual(nums(f.nodes), [1, 2, 3, 4]);
  assert.deepEqual([...f.edges].sort(), [...es].sort());
});

test("an edge that bypasses the selection dims", () => {
  const direct = edge(1, 3), via1 = edge(1, 2), via2 = edge(2, 3);
  const f = chain([direct, via1, via2], 2, "full");
  assert.deepEqual(nums(f.nodes), [1, 2, 3]);
  assert.equal(f.edges.has(direct), false);
  assert.equal(f.edges.has(via1), true);
  assert.equal(f.edges.has(via2), true);
});

test("sibling dependents and their blockers light, unrelated blockers do not", () => {
  // 1 -> 2 -> 3, 2 -> 4, and 5 -> 3 blocks only the downstream 3.
  const es = [edge(1, 2), edge(2, 3), edge(2, 4), edge(5, 3)];
  const f = chain(es, 2, "full");
  assert.deepEqual(nums(f.nodes), [1, 2, 3, 4]);
  assert.equal(f.edges.has(es[3]), false);
});

test("transitive upstream and downstream, but not the ticket's other branches", () => {
  // 1 -> 2 -> 3 -> 4 and 6 -> 7 is a separate island.
  const es = [edge(1, 2), edge(2, 3), edge(3, 4), edge(6, 7)];
  const f = chain(es, 3, "full");
  assert.deepEqual(nums(f.nodes), [1, 2, 3, 4]);
  assert.equal(f.edges.has(es[3]), false);
});

test("direct links light only the immediate blockers and dependents", () => {
  // 0 -> 1 -> 2 -> 3 and 2 -> 4.
  const es = [edge(0, 1), edge(1, 2), edge(2, 3), edge(2, 4)];
  const f = chain(es, 2, "direct");
  assert.deepEqual(nums(f.nodes), [1, 2, 3, 4]);
  assert.deepEqual([...f.edges].sort(), [es[1], es[2], es[3]].sort());
});

test("direct links skip an edge between two neighbours of the selection", () => {
  // 1 -> 2 and 1 -> 3 -> 2 both reach 2, but only the edges touching 2 are direct.
  const es = [edge(1, 2), edge(1, 3), edge(3, 2)];
  const f = chain(es, 2, "direct");
  assert.equal(f.edges.has(es[1]), false);
  assert.equal(f.edges.has(es[0]), true);
});

test("upstream lights the blockers chain only", () => {
  // 1 -> 2 -> 3 -> 4, 2 -> 5.
  const es = [edge(1, 2), edge(2, 3), edge(3, 4), edge(2, 5)];
  const f = chain(es, 3, "up");
  assert.deepEqual(nums(f.nodes), [1, 2, 3]);
  assert.deepEqual([...f.edges].sort(), [es[0], es[1]].sort());
});

test("downstream lights the dependents chain only", () => {
  // 1 -> 2 -> 3 -> 4, 2 -> 5.
  const es = [edge(1, 2), edge(2, 3), edge(3, 4), edge(2, 5)];
  const f = chain(es, 3, "down");
  assert.deepEqual(nums(f.nodes), [3, 4]);
  assert.deepEqual([...f.edges], [es[2]]);
});
