import test from "node:test";
import assert from "node:assert/strict";
import {commentCountLabel, commentDate, commentToggleLabel, commentPreview} from "../web/js/comments.js";

test("commentCountLabel is empty at zero and counts in words otherwise", () => {
  assert.equal(commentCountLabel(0), "");
  assert.equal(commentCountLabel(1), "1 comment");
  assert.equal(commentCountLabel(3), "3 comments");
});

test("commentDate shows the UTC calendar day", () => {
  assert.equal(commentDate("2026-04-05T23:30:00Z"), "Apr 5, 2026");
  assert.equal(commentDate(""), "");
});

test("commentToggleLabel names the action the button takes", () => {
  assert.equal(commentToggleLabel(true), "Collapse comment");
  assert.equal(commentToggleLabel(false), "Expand comment");
});

test("commentPreview is the first line of text, without markdown markers", () => {
  assert.equal(commentPreview("\n\n## Outcome\n\nInvoices are immutable."), "Outcome");
  assert.equal(commentPreview("- Empty PR bodies\n- Draft PRs"), "Empty PR bodies");
  assert.equal(commentPreview("> Quoted `code` and **bold**"), "Quoted code and bold");
  assert.equal(commentPreview("1. First step"), "First step");
  assert.equal(commentPreview("  \n\t"), "");
});
