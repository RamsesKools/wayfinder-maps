import test from "node:test";
import assert from "node:assert/strict";
import {commentCountLabel, commentDate} from "../web/js/comments.js";

test("commentCountLabel is empty at zero and counts in words otherwise", () => {
  assert.equal(commentCountLabel(0), "");
  assert.equal(commentCountLabel(1), "1 comment");
  assert.equal(commentCountLabel(3), "3 comments");
});

test("commentDate shows the UTC calendar day", () => {
  assert.equal(commentDate("2026-04-05T23:30:00Z"), "Apr 5, 2026");
  assert.equal(commentDate(""), "");
});
