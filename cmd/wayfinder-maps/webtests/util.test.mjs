import { test } from "node:test";
import assert from "node:assert/strict";
import { isWebURL, linkOut, prLabel } from "../web/js/util.js";

test("only http and https URLs count as web URLs", () => {
  for (const url of ["https://a.test/x", "http://a.test", "HTTPS://a.test"]) assert.equal(isWebURL(url), true, url);
  for (const url of ["javascript:alert(1)", " javascript:alert(1)", "data:text/html,x", "//a.test", "pull/4", "", undefined]) {
    assert.equal(isWebURL(url), false, String(url));
  }
});

test("linkOut links a web URL in a new tab", () => {
  const a = {};
  linkOut(a, "https://a.test/x");
  assert.deepEqual(a, { href: "https://a.test/x", target: "_blank", rel: "noopener" });
});

test("linkOut leaves the element inert for any other URL", () => {
  const a = {};
  linkOut(a, "javascript:alert(1)");
  assert.deepEqual(a, {});
});

test("a PR link is labelled by its number, on GitHub and Azure Repos", () => {
  assert.equal(prLabel("https://github.com/o/r/pull/12"), "PR #12");
  assert.equal(prLabel("https://dev.azure.com/o/p/_git/r/pullrequest/7"), "PR #7");
  assert.equal(prLabel("https://example.test/change/9"), "PR");
});
