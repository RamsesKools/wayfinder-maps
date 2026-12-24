import test from "node:test";
import assert from "node:assert/strict";
import {tracker} from "../web/js/tracker.js";

test("each backend has its own name and icon", () => {
  assert.equal(tracker("github").name, "GitHub");
  assert.equal(tracker("azure-devops").name, "Azure DevOps");
  assert.notEqual(tracker("azure-devops").mark, tracker("github").mark);
  for (const b of ["github", "azure-devops"]) assert.match(tracker(b).mark, /^<svg [^>]*aria-hidden="true"><path d="[^"]+"\/><\/svg>$/);
});

test("a mirror that names no backend is a GitHub one", () => {
  for (const b of [undefined, ""]) assert.equal(tracker(b).name, "GitHub");
});
