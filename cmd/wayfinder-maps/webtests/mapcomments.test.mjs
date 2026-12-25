import { test } from "node:test";
import assert from "node:assert/strict";

// The least DOM panel.js needs to fill the map panel.
function element(tag) {
  const children = [], parts = {};
  return {
    tag, children, style: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    appendChild(c) { children.push(c); return c; },
    setAttribute() {}, addEventListener() {}, getContext: () => ({}),
    querySelector(s) { return (parts[s] ||= element(s)); },
  };
}
const all = (e) => [e, ...e.children.flatMap(all)];
const panel = element("div");
globalThis.document = {
  body: element("body"),
  getElementById: (id) => (id === "panel" ? panel : element(id)),
  querySelector: element,
  createElement: element,
  createElementNS: (ns, tag) => element(tag),
  createTextNode: element,
};
globalThis.window = {};

const { S } = await import("../web/js/state.js");
const { fillMapPanel } = await import("../web/js/panel.js");
const { tracker } = await import("../web/js/tracker.js");

test("a map without a web link shows its comments and no map link", () => {
  S.graph = { name: "m", body: "", issue: { url: "", commentCount: 1, comments: [
    { author: "Pat", createdAt: "2026-01-01T00:00:00Z", url: "https://dev.azure.com/acme/_workitems/edit/1", body: "Note." },
  ] } };

  fillMapPanel();

  const meta = all(panel.querySelector(".meta")), md = all(panel.querySelector(".md"));
  assert.ok(!meta.some((e) => e.tag === "a"), "map link");
  assert.ok(meta.some((e) => e.textContent === "1 comment"), "comment count");
  assert.ok(md.some((e) => e.textContent === "Pat"), "comment");
});

test("comment links name the map's tracker", () => {
  for (const [backend, name] of [["azure-devops", "Azure DevOps"], ["", "GitHub"]]) {
    panel.querySelector(".meta").children.length = 0;
    panel.querySelector(".md").children.length = 0;
    const url = "https://a.test/1";
    S.graph = { name: "m", body: "", backend, issue: { url, commentCount: 1, comments: [
      { author: "Pat", createdAt: "2026-01-01T00:00:00Z", url, body: "Note." },
    ] } };

    fillMapPanel();

    const icon = all(panel.querySelector(".md")).find((e) => e.className === "cgh");
    assert.equal(icon.title, "View comment on " + name);
    assert.equal(icon.innerHTML, tracker(backend).mark);
    const chip = all(panel.querySelector(".meta")).find((e) => e.tag === "a");
    assert.ok(chip.innerHTML.includes("View map on " + name));
  }
});
