import { test } from "node:test";
import assert from "node:assert/strict";
import { isLight, palette } from "../web/js/theme.js";

test("only the flowchart on the map screen goes light", () => {
  assert.equal(isLight("light", "flowchart", "map"), true);
  assert.equal(isLight("dark", "flowchart", "map"), false);
  assert.equal(isLight("light", "starmap", "map"), false);
  assert.equal(isLight("light", "flowchart", "splash"), false);
});

test("both palettes define the same colours", () => {
  const shape = (o) => Object.entries(o).sort().map(([k, v]) => (typeof v === "object" ? [k, shape(v)] : k));
  const colours = ({ status, ...rest }) => ({
    ...rest,
    status: Object.fromEntries(Object.entries(status).map(([k, { core, glow }]) => [k, { core, glow }])),
  });
  assert.deepEqual(shape(colours(palette(true))), shape(colours(palette(false))));
});
