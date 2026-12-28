// The painter contract, run against a canvas that records what is drawn.
import { badgeOf } from "../web/js/category.js";
import { col } from "../web/js/theme.js";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const calls = [];
const state = {};
const ctx = new Proxy(state, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === "measureText") return (s) => ({ width: s.length * 6 });
    if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop() {} });
    return (...args) => calls.push({ op: k, args, alpha: t.globalAlpha });
  },
});

globalThis.window = { devicePixelRatio: 1 };
globalThis.document = { getElementById: (id) => (id === "topbar" ? { offsetHeight: 0 } : { getContext: () => ctx }) };
globalThis.Path2D = class {};
globalThis.innerWidth = 1000;
globalThis.innerHeight = 700;

let S, painters, arrangeFlow, layout, fitCamera, setupEndpoints, setupFog, w2s;
before(async () => {
  ({ S } = await import("../web/js/state.js"));
  ({ w2s } = await import("../web/js/draw.js"));
  const { starMap } = await import("../web/js/drawstarmap.js");
  const flow = await import("../web/js/drawflow.js");
  ({ layout, fitCamera } = await import("../web/js/layout.js"));
  ({ setupEndpoints } = await import("../web/js/endpoints.js"));
  ({ setupFog } = await import("../web/js/fog.js"));
  arrangeFlow = flow.arrangeFlow;
  painters = { starmap: starMap, flowchart: flow.flowChart };
});
beforeEach(() => { calls.length = 0; });

const fixture = JSON.parse(readFileSync(new URL("./testdata/implement-demo.json", import.meta.url)));

function load(style, fog = fixture.fog) {
  const nodes = structuredClone(fixture.nodes).sort((a, b) => a.num - b.num);
  Object.assign(S, { drawn: style, dir: "E", graph: { name: fixture.name, fog }, nodes, flow: null, shown: null, morph: null, selected: null, mapAlpha: 1, clock: 0 });
  S.byNum = Object.fromEntries(nodes.map((n) => [n.num, n]));
  S.edges = nodes.flatMap((n) => n.blockers.map((b) => ({ from: b, to: n.num, satisfied: S.byNum[b].status === "resolved" })));
  S.startPt = S.goalPt = null;
  S.fogPts = [];
  if (style === "flowchart") arrangeFlow();
  else { layout(); setupEndpoints(); setupFog(); }
  fitCamera();
  S.ec = { ...S.cam };
  const p = painters[style];
  nodes.forEach((n) => { n.px = n.x; n.py = n.y; n.fa = n.ha = 1; n.flare = 0; });
  p.place();
  S.edges.forEach((e) => { e.fa = 1; });
  return p;
}
const texts = () => calls.filter((c) => c.op === "fillText").map((c) => c.args[0]);

for (const style of ["starmap", "flowchart"]) {
  test(`${style}: a painter has every part of the contract`, () => {
    for (const k of ["backdrop", "place", "world", "labels", "hit", "fogAt"]) assert.equal(typeof painters[style]?.[k], "function", k);
  });

  test(`${style}: hit finds each ticket where it is drawn, and nothing off the map`, () => {
    const p = load(style);
    S.nodes.forEach((n) => { const s = w2s(n); assert.equal(p.hit(s.x, s.y), n, `#${n.num}`); });
    assert.equal(p.hit(-500, -500), null);
  });

  test(`${style}: hit reports the start`, () => {
    const p = load(style);
    const s = w2s(style === "flowchart" ? S.flow.start : S.startPt);
    assert.equal(p.hit(s.x, s.y), "start");
  });

  test(`${style}: badges are on open AFK and marked HITL tickets only`, () => {
    const p = load(style);
    S.cam.s = S.ec.s = 1;
    p.world(1);
    const badges = calls.filter((c) => c.op === "fill" && c.args[1] === "evenodd").length;
    assert.ok(S.nodes.some((n) => n.afk && n.status === "resolved"));
    assert.ok(S.nodes.some((n) => !n.afk && !n.hitlMarked && n.status === "frontier"));
    assert.equal(badges, S.nodes.filter((n) => badgeOf(n)).length);
  });

  test(`${style}: a faded out map draws nothing visible`, () => {
    const p = load(style);
    S.mapAlpha = 0;
    p.world(1);
    p.labels(1);
    // The star map also bakes the fade into label colours; here only the shapes matter.
    assert.ok(calls.filter((c) => c.op === "fill" || c.op === "stroke").every((c) => c.alpha === 0));
  });
}

test("flowchart: the whole box is clickable, not a circle around its centre", () => {
  const p = load("flowchart");
  const n = S.nodes[0], s = w2s(n), b = S.flow.nodes[0];
  assert.equal(p.hit(s.x + (b.w / 2 - 4) * S.ec.s, s.y + (b.h / 2 - 4) * S.ec.s), n);
});

test("flowchart: tickets sit where the layout puts them and the camera fits them", () => {
  load("flowchart");
  S.flow.nodes.forEach((b) => assert.deepEqual([S.byNum[b.num].x, S.byNum[b.num].y], [b.x, b.y]));
  const { x, y, w, h } = S.flow.bbox;
  assert.ok(x * S.cam.s + S.cam.x >= 0 && (x + w) * S.cam.s + S.cam.x <= innerWidth);
  assert.ok(y * S.cam.s + S.cam.y >= 0 && (y + h) * S.cam.s + S.cam.y <= innerHeight);
});

test("flowchart: the world names every ticket and puts every undecided item in the goal", () => {
  const p = load("flowchart");
  S.cam.s = S.ec.s = 1;
  p.world(1);
  const all = texts().join("\n");
  S.nodes.forEach((n) => assert.ok(all.includes(`#${String(n.num).padStart(2, "0")}`), `#${n.num}`));
  S.graph.fog.forEach((f) => assert.ok(all.includes(f.title.slice(0, 12)), f.title));
  assert.ok(all.includes("START") && all.includes("GOAL"));
});

test("flowchart: far out the goal is only its name", () => {
  const p = load("flowchart");
  S.cam.s = S.ec.s = 0.5;
  p.world(1);
  assert.ok(texts().includes("GOAL"));
  S.graph.fog.forEach((f) => assert.ok(!texts().some((t) => t.includes(f.title.slice(0, 12))), f.title));
});

test("flowchart: a dimmed ticket is drawn faint", () => {
  const p = load("flowchart");
  S.cam.s = S.ec.s = 1;
  S.nodes[0].fa = 0.15;
  p.world(1);
  const label = calls.find((c) => c.op === "fillText" && c.args[0].startsWith("#01"));
  assert.ok(label.alpha < 0.2, `alpha ${label.alpha}`);
});

test("a status has one colour, whatever the ticket type", () => {
  for (const status of ["resolved", "frontier", "claimed", "blocked", "out_of_scope"]) {
    const [a, b] = [col({ status }), col({ status, kind: "implement" })];
    assert.deepEqual([b.core, b.glow], [a.core, a.glow], status);
    assert.ok(b.r > a.r, `${status}: stations stay larger`);
  }
});

for (const style of ["starmap", "flowchart"]) {
  test(`${style}: the start names the map and its issue number`, () => {
    const p = load(style);
    S.cam.s = S.ec.s = 1;
    const draw = () => { calls.length = 0; p.world(1); p.labels(1); return texts(); };
    assert.ok(draw().includes("START"), "a local map has no number");
    S.graph.issue = { url: "https://github.com/o/r/issues/126" };
    S.graph.name = "Flowchart mode";
    const all = draw();
    assert.ok(all.includes("START #126"));
    assert.ok(all.includes("Flowchart mode"));
  });
}

test("flowchart: the start box is as large as a ticket", () => {
  load("flowchart");
  const { w, h } = S.flow.start, b = S.flow.nodes[0];
  assert.deepEqual([w, h], [b.w, b.h]);
});

test("starmap: light draws a paper halo under its labels, dark a shadow", () => {
  const p = load("starmap");
  S.cam.s = S.ec.s = 1;
  for (const light of [false, true]) {
    S.light = light;
    calls.length = 0;
    p.backdrop(1000, 700);
    p.world(1);
    p.labels(1);
    assert.equal(calls.some((c) => c.op === "strokeText"), light);
  }
  S.light = false;
});

test("starmap: the start title drops out with the ticket titles", () => {
  const p = load("starmap");
  const n = S.nodes[0], title = n.title.slice(0, 10);
  for (const [zoom, shown] of [[0.31, true], [0.29, false]]) {
    S.cam.s = S.ec.s = zoom;
    calls.length = 0;
    p.labels(1);
    assert.ok(texts().includes("START"), `START at ${zoom}`);
    assert.equal(texts().includes(S.graph.name), shown, `start title at ${zoom}`);
    assert.equal(texts().some((t) => t.includes(title)), shown, `ticket title at ${zoom}`);
  }
});

// A second ticket waiting on #01 arrives while the map is open.
function update(p) {
  const nn = { ...structuredClone(S.nodes[0]), num: 90, title: "Late arrival", blockers: [1], enter: 1 };
  S.nodes.push(nn);
  S.byNum[90] = nn;
  S.edges.push({ from: 1, to: 90, satisfied: false, fa: 1 });
  arrangeFlow(true);
  nn.fa = nn.ha = 1;
  return (clock) => { S.clock = clock; p.place(); calls.length = 0; p.world(1); };
}

test("flowchart: a live update morphs there over 600 ms, then rests", () => {
  const p = load("flowchart");
  S.cam.s = S.ec.s = 1;
  const at = () => S.nodes.map((n) => [n._x, n._y]).slice(0, -1);
  const before = S.nodes.map((n) => [n._x, n._y]);
  const frame = update(p);
  assert.deepEqual(at(), before, "nothing moves until a frame is drawn");
  frame(10);
  assert.deepEqual(at(), before);
  frame(10.3);
  const mid = at();
  assert.notDeepEqual(mid, before);
  frame(10.61);
  assert.notDeepEqual(at(), mid);
  S.flow.nodes.forEach((b) => assert.deepEqual([S.byNum[b.num]._x, S.byNum[b.num]._y], [b.x, b.y]));
  assert.equal(S.morph, null);
});

test("flowchart: a removed ticket fades out, a new one fades in", () => {
  const p = load("flowchart");
  S.cam.s = S.ec.s = 1;
  let frame = update(p);
  frame(1); frame(1.6);
  S.nodes.pop(); delete S.byNum[90]; S.edges.pop();
  arrangeFlow(true);
  const alpha = () => calls.find((c) => c.op === "fillText" && c.args[0].startsWith("#90"))?.alpha;
  frame = (clock) => { S.clock = clock; p.place(); calls.length = 0; p.world(1); };
  frame(2);
  assert.equal(alpha(), 1);
  frame(2.15);
  assert.ok(alpha() > 0 && alpha() < 1, `${alpha()}`);
  frame(2.6);
  assert.equal(alpha(), undefined);
});

test("flowchart: a layout that is not a live update is there at once", () => {
  load("flowchart");
  arrangeFlow();
  assert.equal(S.morph, null);
  S.flow.nodes.forEach((b) => assert.deepEqual([S.byNum[b.num]._x, S.byNum[b.num]._y], [b.x, b.y]));
});

test("flowchart: a ticket that has not faded in yet takes no clicks", () => {
  const p = load("flowchart");
  update(p)(1);
  const target = w2s(S.byNum[90]);
  assert.notEqual(p.hit(target.x, target.y)?.num, 90);
});

test("flowchart: an update that moves nothing does not restart the morph", () => {
  const p = load("flowchart");
  const frame = update(p);
  frame(10); frame(10.3);
  S.nodes[0].title = "Reworded";
  arrangeFlow(true);
  frame(10.61);
  assert.equal(S.morph, null);
});

test("flowchart: a removed fog entry fades out", () => {
  const p = load("flowchart");
  S.cam.s = S.ec.s = 1;
  const gone = S.graph.fog[0].title.slice(0, 12);
  const alpha = () => calls.find((c) => c.op === "fillText" && c.args[0].startsWith(gone))?.alpha;
  S.graph = { ...S.graph, fog: [] };
  arrangeFlow(true);
  const frame = (clock) => { S.clock = clock; p.place(); calls.length = 0; p.world(1); };
  frame(1);
  assert.equal(alpha(), 1);
  frame(1.15);
  assert.ok(alpha() > 0 && alpha() < 1, `${alpha()}`);
  frame(1.6);
  assert.equal(alpha(), undefined);
});

test("flowchart: a layout that is not a live update ignores the one before", () => {
  load("flowchart");
  const fresh = JSON.stringify(S.flow.seed);
  for (const k in S.flow.seed) S.flow.seed[k].y *= -1;
  arrangeFlow();
  assert.equal(JSON.stringify(S.flow.seed), fresh);
});

// Fog items: two with a ticket, one without, one pointing at a ticket that is not there.
const FOG = [
  { title: "Alpha", clearsWith: 18 },
  { title: "Bravo" },
  { title: "Charlie", clearsWith: 99 },
  { title: "Delta", clearsWith: 11 },
];

// loadFog returns the painter and the screen point of every fog item.
function loadFog(style) {
  const p = load(style, FOG);
  S.cam.s = S.ec.s = 1;
  let world = S.fogPts;
  if (style === "flowchart") {
    p.world(1);
    world = FOG.map((f) => ({ x: S.flow.goal.x, y: calls.find((c) => c.op === "fillText" && c.args[0] === f.title).args[2] - 4 }));
  }
  return { p, at: world.map((f) => w2s({ x: f.x, y: f.y })) };
}

for (const style of ["starmap", "flowchart"]) {
  test(`${style}: a fog item with a ticket leads to it`, () => {
    const { p, at } = loadFog(style);
    for (const [i, num] of [[0, 18], [3, 11]]) {
      assert.equal(p.hit(at[i].x, at[i].y), S.byNum[num], FOG[i].title);
      assert.equal(p.fogAt(at[i].x, at[i].y), S.byNum[num], FOG[i].title);
    }
  });

  test(`${style}: a fog item without a ticket, or with a missing one, does nothing`, () => {
    const { p, at } = loadFog(style);
    for (const i of [1, 2]) {
      assert.equal(p.hit(at[i].x, at[i].y), null, FOG[i].title);
      assert.equal(p.hit(at[i].x, at[i].y, 24), null, `${FOG[i].title}, tapped`);
      assert.equal(p.fogAt(at[i].x, at[i].y), null, FOG[i].title);
    }
  });
}

test("starmap: the label of a linked patch is clickable and names the ticket", () => {
  const { p, at } = loadFog("starmap");
  p.labels(1);
  assert.ok(texts().includes("Alpha #18"));
  assert.ok(texts().includes("Bravo") && texts().includes("Charlie"), "no number without a ticket");
  assert.equal(p.hit(at[0].x + 20, at[0].y + 16), S.byNum[18]);
});

test("starmap: only linked patches get a ring", () => {
  const p = load("starmap", FOG);
  p.world(1);
  const rings = S.fogPts.map((f) => calls.filter((c) => c.op === "arc" && c.args[0] === f.x && c.args[1] === f.y).length);
  assert.ok(rings[0] > rings[1], `linked ${rings[0]} arcs, unlinked ${rings[1]}`);
  assert.equal(rings[1], rings[2]);
});

test("flowchart: fog items are not clickable while the goal hides them", () => {
  const { p, at } = loadFog("flowchart");
  S.cam.s = 0.5;
  assert.equal(p.fogAt(at[0].x, at[0].y), null);
});

test("flowchart: a fog item is clicked where the morph has it", () => {
  const p = load("flowchart", FOG);
  S.cam.s = S.ec.s = 1;
  const row = () => {
    p.place(); calls.length = 0; p.world(1);
    return w2s({ x: S.shown.goal.x, y: calls.find((c) => c.op === "fillText" && c.args[0] === "Alpha").args[2] - 4 });
  };
  const before = row();
  update(p);
  S.clock = 1; row();
  S.clock = 1.3;
  const mid = row();
  assert.notDeepEqual(mid, before);
  assert.equal(p.fogAt(mid.x, mid.y), S.byNum[18]);
});

test("starmap: a linked patch's label stays clear of its ring at any zoom", () => {
  const p = load("starmap", FOG);
  for (const zoom of [0.5, 1, 4]) {
    S.cam.s = S.ec.s = zoom;
    calls.length = 0;
    p.world(1);
    p.labels(1);
    const f = S.fogPts[0];
    const ring = Math.max(...calls.filter((c) => c.op === "arc" && c.args[0] === f.x && c.args[1] === f.y && c.args[2] < 40).map((c) => c.args[2]));
    const baseline = calls.find((c) => c.op === "fillText" && c.args[0] === "Alpha #18").args[2];
    assert.ok(baseline - 10 > w2s({ x: f.x, y: f.y }).y + ring * zoom, `zoom ${zoom}`);
  }
});
