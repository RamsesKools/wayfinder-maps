import test from "node:test";
import assert from "node:assert/strict";
import {mapBounds, fitScale, imageName} from "../web/js/imagefit.js";

var box = (x, y) => ({x: x, y: y, w: 100, h: 40});

test("a flowchart's bounds hold its boxes and routes", () => {
  var b = mapBounds({drawn: "flowchart", shown: {nodes: [box(0, 0)], start: box(-300, 0), goal: box(300, 0), group: null,
    routes: [{pts: [{x: 0, y: 500}]}]}});
  assert.ok(b.x < -350 && b.x + b.w > 350);
  assert.ok(b.y < -20 && b.y + b.h > 500);
});

test("a star map's bounds hold its stars, endpoints and fog", () => {
  var b = mapBounds({drawn: "starmap", nodes: [{_x: 0, _y: 0}], startPt: {x: -400, y: 0, r: 20}, goalPt: {x: 400, y: 0, r: 200}, fogPts: [{x: 0, y: 600}]});
  assert.ok(b.x < -400 && b.x + b.w > 600);
  assert.ok(b.y < -200 && b.y + b.h > 690);
});

test("a map with nothing to draw still has a size", () => {
  var b = mapBounds({drawn: "starmap", nodes: [], startPt: null, goalPt: null, fogPts: []});
  assert.ok(b.w > 0 && b.h > 0);
});

test("the scale is lowered only for a map too large for a canvas", () => {
  assert.equal(fitScale({w: 1000, h: 800}, 4), 4);
  assert.equal(fitScale({w: 8192, h: 100}, 4), 2);
  var s = fitScale({w: 8000, h: 8000}, 4);
  assert.ok(8000 * 8000 * s * s <= (1 << 28) * 1.000001);
});

test("the file is named after the map", () => {
  assert.equal(imageName("Flowchart mode: for the viewer!", "png"), "flowchart-mode-for-the-viewer.png");
  assert.equal(imageName("", "jpg"), "wayfinder-map.jpg");
});
