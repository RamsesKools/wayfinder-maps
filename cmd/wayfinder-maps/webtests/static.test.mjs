import test from "node:test";
import assert from "node:assert/strict";
import {isStatic, loadPrefs, savePrefs, overrides, watchLook} from "../web/js/static.js";

const memory = () => {
  const m = new Map();
  return {getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v))};
};
const blocked = {
  getItem() { throw new Error("SecurityError"); },
  setItem() { throw new Error("SecurityError"); },
};

test("isStatic follows the wayfinder-static meta", () => {
  const withMeta = {querySelector: (sel) => (sel === 'meta[name="wayfinder-static"]' ? {} : null)};
  const without = {querySelector: () => null};
  assert.equal(isStatic(withMeta), true);
  assert.equal(isStatic(without), false);
});

test("loadPrefs falls back to the defaults", () => {
  assert.deepEqual(loadPrefs(memory()), {direction: "E", freeze: false, zoomButtons: false, focus: "full", focusCategory: true, style: "starmap", theme: "dark", flowDir: "E"});
});

test("savePrefs round-trips and merges partial updates", () => {
  const s = memory();
  savePrefs(s, {direction: "SW"});
  savePrefs(s, {freezeNodes: true});
  assert.deepEqual(loadPrefs(s), {direction: "SW", freeze: true, zoomButtons: false, focus: "full", focusCategory: true, style: "starmap", theme: "dark", flowDir: "E"});
  savePrefs(s, {direction: "none"});
  assert.deepEqual(loadPrefs(s), {direction: "none", freeze: true, zoomButtons: false, focus: "full", focusCategory: true, style: "starmap", theme: "dark", flowDir: "E"});
});

test("loadPrefs ignores an invalid stored direction", () => {
  const s = memory();
  s.setItem("wayfinder.direction", "up");
  assert.equal(loadPrefs(s).direction, "E");
});

test("blocked storage is harmless", () => {
  assert.deepEqual(loadPrefs(blocked), {direction: "E", freeze: false, zoomButtons: false, focus: "full", focusCategory: true, style: "starmap", theme: "dark", flowDir: "E"});
  assert.doesNotThrow(() => savePrefs(blocked, {direction: "N"}));
  assert.deepEqual(loadPrefs(null), {direction: "E", freeze: false, zoomButtons: false, focus: "full", focusCategory: true, style: "starmap", theme: "dark", flowDir: "E"});
});

test("zoomButtons is saved and loaded", () => {
  const s = memory();
  assert.equal(loadPrefs(s).zoomButtons, false);
  savePrefs(s, {zoomButtons: true});
  assert.equal(loadPrefs(s).zoomButtons, true);
  savePrefs(s, {direction: "N"});
  assert.equal(loadPrefs(s).zoomButtons, true);
  savePrefs(s, {zoomButtons: false});
  assert.equal(loadPrefs(s).zoomButtons, false);
});

test("focus is saved, loaded, and an unknown value is ignored", () => {
  const s = memory();
  savePrefs(s, {focus: "up"});
  assert.equal(loadPrefs(s).focus, "up");
  s.setItem("wayfinder.focus", "sideways");
  assert.equal(loadPrefs(s).focus, "full");
});

test("focusCategory is saved, loaded, and on by default", () => {
  const s = memory();
  assert.equal(loadPrefs(s).focusCategory, true);
  savePrefs(s, {focusCategory: false});
  assert.equal(loadPrefs(s).focusCategory, false);
  savePrefs(s, {focusCategory: true, style: "starmap", theme: "dark", flowDir: "E"});
  assert.equal(loadPrefs(s).focusCategory, true);
});

test("style is saved, loaded, and an unknown value is ignored", () => {
  const s = memory();
  assert.equal(loadPrefs(s).style, "starmap");
  savePrefs(s, {style: "flowchart"});
  assert.equal(loadPrefs(s).style, "flowchart");
  savePrefs(s, {direction: "N"});
  assert.equal(loadPrefs(s).style, "flowchart");
  s.setItem("wayfinder.style", "gantt");
  assert.equal(loadPrefs(s).style, "starmap");
});

test("overrides reads zoom, freeze and compass from the address, anything else is no override", () => {
  const none = {zoom: null, freeze: null, dir: null, flowDir: null};
  assert.deepEqual(overrides(""), none);
  assert.deepEqual(overrides("?zoom=other&freeze=maybe&compass=up"), none);
  assert.equal(overrides("?zoom=buttons").zoom, true);
  assert.equal(overrides("?a=1&zoom=buttons").zoom, true);
  assert.equal(overrides("?zoom=wheel").zoom, false);
  assert.equal(overrides("?freeze=on").freeze, true);
  assert.equal(overrides("?freeze=off").freeze, false);
  assert.equal(overrides("?compass=SW").dir, "SW");
  assert.equal(overrides("?compass=sw").dir, "SW");
  assert.equal(overrides("?compass=none").dir, "none");
  assert.equal(overrides("?compass=NONE").dir, "none");
  assert.equal(overrides("?compass=s").flowDir, "S");
  assert.equal(overrides("?compass=w").flowDir, "W");
  assert.equal(overrides("?compass=SW").flowDir, null);
  assert.deepEqual(overrides("?zoom=buttons&freeze=on&compass=n"), {zoom: true, freeze: true, dir: "N", flowDir: "N"});
});

test("theme is saved, loaded, and an unknown value is ignored", () => {
  const s = memory();
  assert.equal(loadPrefs(s).theme, "dark");
  savePrefs(s, {theme: "light"});
  assert.equal(loadPrefs(s).theme, "light");
  s.setItem("wayfinder.theme", "sepia");
  assert.equal(loadPrefs(s).theme, "dark");
});

test("watchLook follows style and theme changes from another page only", () => {
  let listener;
  const stored = {"wayfinder.style": "flowchart", "wayfinder.theme": "light"};
  const seen = [];
  watchLook({addEventListener: (_, fn) => { listener = fn; }}, {getItem: (k) => stored[k] ?? null}, (style, theme) => seen.push([style, theme]));
  listener({key: "wayfinder.freeze"});
  listener({key: null});
  assert.deepEqual(seen, []);
  listener({key: "wayfinder.style"});
  listener({key: "wayfinder.theme"});
  assert.deepEqual(seen, [["flowchart", "light"], ["flowchart", "light"]]);
});

test("the flow direction is kept apart from the star map direction", () => {
  const s = memory();
  savePrefs(s, {direction: "SW"});
  savePrefs(s, {flowDir: "N"});
  assert.equal(loadPrefs(s).direction, "SW");
  assert.equal(loadPrefs(s).flowDir, "N");
  s.setItem("wayfinder.flowDir", "NE");
  assert.equal(loadPrefs(s).flowDir, "E");
});
