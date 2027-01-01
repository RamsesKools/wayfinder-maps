import { test } from "node:test";
import assert from "node:assert/strict";
import { isLight, palette } from "../web/js/theme.js";

test("the theme decides the look of every screen", () => {
  assert.equal(isLight("light"), true);
  assert.equal(isLight("dark"), false);
});

test("both palettes define the same colours", () => {
  const shape = (o) => Object.entries(o).sort().map(([k, v]) => (typeof v === "object" ? [k, shape(v)] : k));
  const colours = ({ status, ...rest }) => ({
    ...rest,
    status: Object.fromEntries(Object.entries(status).map(([k, { core, glow }]) => [k, { core, glow }])),
  });
  assert.deepEqual(shape(colours(palette(true))), shape(colours(palette(false))));
});
