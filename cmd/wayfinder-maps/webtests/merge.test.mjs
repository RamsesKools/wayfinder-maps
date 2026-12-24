import test from "node:test";
import assert from "node:assert/strict";
import {mergeNode} from "../web/js/merge.js";

const node = {num: 1, status: "frontier", title: "Old", x: 5};

test("a live update brings new comments and keeps the node where it is", () => {
  const old = {...node};
  const got = mergeNode(old, {num: 1, status: "frontier", title: "New", commentCount: 1, comments: [{body: "hi"}], issueUrl: "u"});
  assert.equal(got, old);
  assert.deepEqual([old.title, old.commentCount, old.comments.length, old.issueUrl, old.x, old.flare], ["New", 1, 1, "u", 5, undefined]);
});

test("a changed status flares, and a dropped field is cleared", () => {
  const old = {...node, claimedBy: "Pat"};
  mergeNode(old, {num: 1, status: "resolved"});
  assert.deepEqual([old.flare, old.claimedBy], [1, undefined]);
});
