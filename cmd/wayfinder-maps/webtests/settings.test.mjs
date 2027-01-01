import { test, mock } from "node:test";
import assert from "node:assert/strict";

function field() {
  const classes = new Set();
  return {
    value: "", textContent: "", hidden: true,
    classList: {
      contains: (c) => classes.has(c),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
    },
  };
}
// The modules settings.js imports wire themselves to the page on load: any element does.
const element = () => ({ addEventListener() {}, appendChild() {}, setAttribute() {}, getContext: () => ({}),
  classList: { add() {}, toggle() {}, contains: () => false }, style: {}, querySelector: element });
globalThis.document = { activeElement: null, body: element(), getElementById: element, querySelector: element, createElement: element, addEventListener() {} };
globalThis.window = { addEventListener() {} };
globalThis.addEventListener = () => {};
const sent = [];
let answer;
globalThis.fetch = (url, opts) => { sent.push(JSON.parse(opts.body)); return new Promise((done) => { answer = done; }); };

const { S } = await import("../web/js/state.js");
const { mountField, syncFields } = await import("../web/js/settings.js");

const settle = () => new Promise((done) => setImmediate(done));
const type = (input, value) => { input.value = value; input.oninput(); };
const refused = { ok: false, text: () => Promise.resolve("Folder does not exist\n") };

function mounted() {
  S.azureConfigDir = "";
  sent.length = 0;
  const a = field(), noteA = field(), b = field(), noteB = field();
  mountField(a, noteA, "azureConfigDir");
  mountField(b, noteB, "azureConfigDir");
  syncFields();
  return { a, noteA, b, noteB };
}

test("a field saves after a pause, but not a path ending in a slash until Enter", (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => mock.timers.reset());
  const { a } = mounted();
  type(a, "~/");
  mock.timers.tick(5000);
  assert.deepEqual(sent, []);
  type(a, "~/work");
  mock.timers.tick(900);
  type(a, "/srv/az/");
  mock.timers.tick(5000);
  a.onchange();
  assert.deepEqual(sent, [{ azureConfigDir: "~/work" }, { azureConfigDir: "/srv/az/" }]);
});

test("a late refusal does not show against newer text", async () => {
  const { a, noteA } = mounted();
  a.value = "~/nop";
  a.onchange();
  a.value = "~/nopxx";
  answer(refused);
  await settle();
  assert.equal(noteA.textContent, "");
  assert.equal(a.classList.contains("bad"), false);
});

test("a value saved through the twin field replaces a refused one", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => mock.timers.reset());
  const { a, noteA, b } = mounted();
  a.value = "~/nope";
  a.onchange();
  answer(refused);
  await settle();
  assert.equal(noteA.textContent, "Folder does not exist");
  b.value = "~/work";
  b.onchange();
  answer({ ok: true });
  await settle();
  assert.equal(a.value, "~/work");
  assert.equal(noteA.textContent, "");
  assert.equal(a.classList.contains("bad"), false);
});
