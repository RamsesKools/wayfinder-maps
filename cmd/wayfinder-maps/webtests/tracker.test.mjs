import test from "node:test";
import assert from "node:assert/strict";
import {tracker, mapNumber} from "../web/js/tracker.js";

test("each backend has its own name and icon", () => {
  assert.equal(tracker("github").name, "GitHub");
  assert.equal(tracker("azure-devops").name, "Azure DevOps");
  assert.notEqual(tracker("azure-devops").mark, tracker("github").mark);
  for (const b of ["github", "azure-devops"]) assert.match(tracker(b).mark, /^<svg [^>]*aria-hidden="true"><path d="[^"]+"\/><\/svg>$/);
});

test("a mirror that names no backend is a GitHub one", () => {
  for (const b of [undefined, ""]) assert.equal(tracker(b).name, "GitHub");
});

test("only a GitHub map has a use for the gh account", () => {
  assert.equal(tracker("github").usesGh, true);
  assert.equal(tracker("azure-devops").usesGh, false);
});

test("the start takes the map's number from either tracker's link", () => {
  assert.equal(mapNumber("https://github.com/acme/widgets/issues/10"), "10");
  assert.equal(mapNumber("https://dev.azure.com/acme/_workitems/edit/18"), "18");
  for (const url of [undefined, "", "https://github.com/acme/widgets/pull/3"]) assert.equal(mapNumber(url), "");
});
