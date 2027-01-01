import test from "node:test";
import assert from "node:assert/strict";

globalThis.document = { getElementById: () => ({ getContext: () => ({}) }) };
globalThis.window = {};
const sent = [];
globalThis.fetch = (url, opts) => { sent.push([url, opts.body]); return Promise.resolve(); };

const { S } = await import("../web/js/state.js");
const { mountLinks } = await import("../web/js/links.js");

let click;
mountLinks({ addEventListener: (type, fn) => { click = fn; } });

function clickOn(href, native) {
  S.nativeWindow = native;
  sent.length = 0;
  let prevented = false;
  const a = { href };
  click({ target: { closest: () => a }, preventDefault: () => { prevented = true; } });
  return prevented;
}

test("a browser keeps its own click behaviour, modifiers included", () => {
  assert.equal(clickOn("https://a.test/1", false), false);
  assert.deepEqual(sent, []);
});

test("the native window hands web links to the server", () => {
  assert.equal(clickOn("https://a.test/1", true), true);
  assert.deepEqual(sent, [["/api/open", "https://a.test/1"]]);
});

test("the native window opens web URLs only", () => {
  assert.equal(clickOn("javascript:alert(1)", true), false);
  assert.deepEqual(sent, []);
});
