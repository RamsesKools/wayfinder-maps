// The SVG export: the canvas that records it, and the picture it makes.
import "../svghost.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { SvgCanvas, textWidth } = await import("../web/js/svgcanvas.js");
const { CSS } = await import("../web/js/svgstatus.js");
const { renderSVG } = await import("../web/js/svgexport.js");
const { naturalCompare } = await import("../web/js/util.js");

test("rgba colours and the global alpha become one opacity", () => {
  const c = new SvgCanvas();
  c.fillStyle = "rgba(1,2,3,0.5)";
  c.globalAlpha = 0.5;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(10, 0); c.fill();
  assert.match(c.body(), /fill="rgb\(1,2,3\)" fill-opacity="0.25"/);
});

test("what would not show is left out and takes no room", () => {
  const c = new SvgCanvas();
  c.globalAlpha = 0;
  c.fillRect(0, 0, 10, 10); c.fillText("hidden", 0, 0);
  assert.equal(c.body(), "");
  assert.equal(c.bounds, null);
});

test("the bounds follow translation, circles and text alignment", () => {
  const c = new SvgCanvas();
  c.translate(100, 0);
  c.beginPath(); c.arc(0, 0, 5, 0, 6.2831853); c.fill();
  assert.deepEqual(c.bounds, { x0: 95, y0: -5, x1: 105, y1: 5 });
  c.textAlign = "right";
  c.fillText("wide enough to reach left", 0, 0);
  assert.ok(c.bounds.x0 < 0);
});

test("text is escaped and control characters dropped", () => {
  const c = new SvgCanvas();
  c.fillText('<a & "b">\u0007', 0, 0);
  assert.match(c.body(), />&lt;a &amp; &quot;b&quot;&gt;<\/text>/);
});

test("narrow letters measure less than wide ones, and monospace does not care", () => {
  assert.ok(textWidth("iiii", 12, "12px sans") < textWidth("mmmm", 12, "12px sans"));
  assert.equal(textWidth("iiii", 12, "12px monospace"), textWidth("mmmm", 12, "12px monospace"));
});

test("naturalCompare orders numbers by value", () => {
  assert.deepEqual([10, "2>goal:1", 2, "10>goal:1", "1>goal:2"].sort(naturalCompare), ["1>goal:2", 2, "2>goal:1", 10, "10>goal:1"]);
  assert.deepEqual(["10>a", "9>a", "9"].sort(naturalCompare), ["9", "9>a", "10>a"]);
});

test("the status bar colours are the ones in style.css", () => {
  const css = readFileSync(new URL("../web/style.css", import.meta.url), "utf8");
  for (const [theme, head] of [["dark", ":root{"], ["light", ":root.light{"]]) {
    const block = css.slice(css.indexOf(head), css.indexOf("}", css.indexOf(head)));
    for (const [name, value] of Object.entries(CSS[theme])) assert.ok(block.includes(`${name}:${value};`), `${theme} ${name}`);
  }
});

// Every branch of the painters that a ticket or fog patch can take.
const node = (num, status, blockers = [], more = {}) => ({ num, title: `Ticket ${num} <&>`, type: "task", kind: "decision", status, afk: num % 2 === 0, blockers, ...more });
const nodes = [
  node(1, "resolved"), node(2, "frontier", [1]), node(3, "claimed", [1], { kind: "implement" }),
  node(4, "blocked", [2, 3], { undermined: true }), node(5, "out_of_scope"), node(6, "frontier", [1], { kind: "implement", afk: false }),
];
const graph = {
  name: "Every look", destination: "", nodes,
  edges: nodes.flatMap((n) => n.blockers.map((b) => ({ from: b, to: n.num, satisfied: b === 1 }))),
  fog: [{ title: "Tied to a ticket", clearsWith: 4 }, { title: "On its own" }],
  counts: { total: 6, resolved: 1, claimed: 1, outOfScope: 1, implement: { total: 2, resolved: 0, claimed: 1 }, decisions: { total: 4, resolved: 1, outOfScope: 1 } },
};

for (const style of ["starmap", "flowchart"]) {
  for (const theme of ["dark", "light"]) {
    for (const compass of style === "flowchart" ? ["E", "S", "W", "N"] : ["E", "NW", "none"]) {
      test(`${style} ${theme} ${compass}: draws every ticket and the status bar`, () => {
        const svg = renderSVG(graph, { style, theme, compass, statusBar: true });
        assert.doesNotMatch(svg, /NaN|undefined|Infinity|rgba\(/);
        for (const n of nodes) assert.match(svg, new RegExp(`Ticket ${n.num} &lt;&amp;&gt;`));
        assert.match(svg, />Every look<\/text>/);
        assert.equal(svg, renderSVG(graph, { style, theme, compass, statusBar: true }));
      });
    }
  }
  test(`${style}: an empty map still makes a picture`, () => {
    const svg = renderSVG({ name: "Empty", nodes: null, edges: null, fog: null, counts: { total: 0, resolved: 0, implement: { total: 0 } } }, { style, theme: "dark", compass: "E", statusBar: true });
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
  });
}

test("the picture leaves the graph it was given alone", () => {
  const before = JSON.stringify(graph);
  renderSVG(graph, { style: "starmap", theme: "dark", compass: "E" });
  assert.equal(JSON.stringify(graph), before);
});
