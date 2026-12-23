import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {createResume} from "../web/js/resume.js";

const src = readFileSync(new URL("../web/js/skeleton.js", import.meta.url), "utf8");

function memory() {
  const m = new Map();
  return {getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v))};
}
const map = (effort, project = "") => ({effort, project});

function load({tab = memory(), local = memory(), isStatic = false} = {}) {
  const classes = new Set(), root = new Set(), vars = {};
  vm.runInNewContext(src, {
    sessionStorage: tab, localStorage: local,
    document: {
      querySelector: () => (isStatic ? {} : null),
      body: {classList: {add: (c) => classes.add(c)}},
      documentElement: {classList: {add: (c) => root.add(c)}, style: {setProperty: (k, v) => { vars[k] = v; }}},
    },
  });
  return {classes: [...classes].sort(), root: [...root], vars};
}

function browser(...places) {
  const tab = memory(), local = memory();
  const resume = createResume(tab, local);
  places.forEach((p) => resume.remember(p));
  return {tab, local};
}

test("a tab about to reopen its map gets the skeleton", () => {
  assert.deepEqual(load(browser(map("/a"))).classes, ["loading"]);
});

test("a tab left on the picker or a project list does not", () => {
  assert.deepEqual(load(browser(map("/a"), map("", ""))).classes, []);
  assert.deepEqual(load(browser(map("/a"), map("", "/proj"))).classes, []);
});

test("a new tab gets it when a map was opened before", () => {
  const {local} = browser(map("/a"));
  assert.deepEqual(load({local}).classes, ["loading"]);
  assert.deepEqual(load().classes, []);
});

test("the export never gets it", () => {
  assert.deepEqual(load({...browser(map("/a")), isStatic: true}).classes, []);
});

test("the bar keeps its last height and fold", () => {
  const b = browser(map("/a"));
  b.tab.setItem("wayfinder.hudh", "96");
  assert.deepEqual(load(b).vars, {"--hudh": "96px", "--skelh": "96px"});
  b.local.setItem("hudFolded", "1");
  assert.deepEqual(load(b), {classes: ["hudfolded", "loading"], root: [], vars: {}});
});

test("it keeps the look the map last had", () => {
  const b = browser(map("/a"));
  const look = (v) => { b.local.setItem("wayfinder.look", v); const r = load(b); return [r.root, r.classes]; };
  assert.deepEqual(look("light"), [["light"], ["flowskel", "loading"]]);
  assert.deepEqual(look("flow"), [[], ["flowskel", "loading"]]);
  assert.deepEqual(look("stars"), [[], ["loading"]]);
});

test("blocked or garbled storage means no skeleton", () => {
  const blocked = {getItem: () => { throw new Error("blocked"); }};
  assert.deepEqual(load({tab: blocked, local: blocked}).classes, []);
  const tab = memory();
  tab.setItem("wayfinder.tabMap", "{nonsense");
  assert.deepEqual(load({tab}).classes, []);
});
