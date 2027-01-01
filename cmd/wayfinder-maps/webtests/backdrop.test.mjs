import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

// The splash and map list share the docs site's backdrop: go:embed cannot reach into docs/, so these are copies.
test("the backdrop scripts are the docs site's own", () => {
  for (const name of ["starfield.js", "flowfield.js"]) {
    assert.equal(read(`../web/js/${name}`), read(`../../../docs/assets/${name}`), `copy docs/assets/${name} to web/js/${name}`);
  }
});

test("the backdrop's colours match the docs site's", () => {
  const tokens = (css) => [...css.matchAll(/--(?:sf|ff)-(?!glass|panel)[\w-]+:\s*[^;]+;/g)].map((m) => m[0].replace(/\s+/g, "").replace("var(--sk-glass)", ""));
  assert.deepEqual(tokens(read("../web/style.css")).sort(), tokens(read("../../../docs/assets/custom.css")).sort());
});
