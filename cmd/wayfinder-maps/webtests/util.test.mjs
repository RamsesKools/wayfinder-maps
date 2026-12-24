import { test } from "node:test";
import assert from "node:assert/strict";
import { isWebURL, linkOut } from "../web/js/util.js";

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
