import test from "node:test";
import assert from "node:assert/strict";
import {createResume, watchRun} from "../web/js/resume.js";

function memory() {
  const m = new Map();
  return {getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v))};
}
const map = (effort, project = "") => ({effort, project});
const picker = map("", "");
const serve = (run, effort = "", project = "") => ({run, effort, project});

// A browser: localStorage is shared, each tab has its own sessionStorage.
function browser() {
  const local = memory();
  return (session = memory()) => createResume(session, local);
}

test("the first new tab after serve <map> gets that map", () => {
  const tab = browser();
  assert.deepEqual(tab().boot(serve("r1", "/a")), map("/a"));
});

test("later new tabs follow the last-opened map", () => {
  const tab = browser();
  const one = tab();
  one.remember(one.boot(serve("r1", "/a")));
  one.remember(map("/b", "/proj"));
  assert.deepEqual(tab().boot(serve("r1", "/a")), map("/b", "/proj"));
});

test("a new run with serve <map> wins over the last-opened map, once", () => {
  const tab = browser();
  tab().remember(map("/old"));
  assert.deepEqual(tab().boot(serve("r2", "/new")), map("/new"));
  assert.deepEqual(tab().boot(serve("r2", "/new")), map("/old"));
});

test("serve without a path gives a new tab the last-opened map", () => {
  const tab = browser();
  tab().remember(map("/a"));
  assert.deepEqual(tab().boot(serve("r2")), map("/a"));
});

test("serve <project> shows its list to the first new tab", () => {
  const tab = browser();
  tab().remember(map("/a"));
  assert.deepEqual(tab().boot(serve("r2", "", "/proj")), map("", "/proj"));
});

test("with nothing remembered a new tab gets what serve was given", () => {
  const tab = browser();
  tab().boot(serve("r1", "/a"));
  assert.deepEqual(tab().boot(serve("r1", "/a")), map("/a"));
  assert.deepEqual(browser()().boot(serve("r1")), picker);
});

test("a tab reloads its own map, also after a restart with another map", () => {
  const tab = browser();
  const session = memory();
  tab(session).boot(serve("r1", "/a"));
  assert.deepEqual(tab(session).boot(serve("r2", "/b")), map("/a"));
  // the reload did not use up the new run
  assert.deepEqual(tab().boot(serve("r2", "/b")), map("/b"));
});

test("switching maps in one tab does not change what another reloads", () => {
  const tab = browser();
  const one = memory(), two = memory();
  tab(one).remember(map("/a"));
  tab(two).remember(map("/b"));
  assert.deepEqual(tab(one).boot(serve("r1")), map("/a"));
});

test("a tab on the picker stays there, while new tabs keep the last-opened map", () => {
  const tab = browser();
  const session = memory();
  tab(session).remember(map("/a"));
  tab(session).remember(picker);
  assert.deepEqual(tab(session).boot(serve("r2", "/b")), picker);
  assert.deepEqual(tab().boot(serve("r1")), map("/a"));
});

test("a tab that booted onto the picker stays there after another tab opens a map", () => {
  const tab = browser();
  const session = memory();
  tab(session).boot(serve("r1"));
  tab().remember(map("/a"));
  assert.deepEqual(tab(session).boot(serve("r1")), picker);
});

test("broken or blocked storage falls back to what serve was given", () => {
  const junk = memory();
  junk.setItem("wayfinder.tabMap", "{not json");
  junk.setItem("wayfinder.lastMap", "7");
  assert.deepEqual(createResume(junk, junk).boot(serve("r1", "/a")), map("/a"));
  const r = createResume(null, null);
  r.remember(map("/b"));
  assert.deepEqual(r.boot(serve("r1", "/a")), map("/a"));
});

test("watchRun reloads only when another run answers", async () => {
  let tick, answer, reloads = 0, calls = 0;
  watchRun("a", {
    every: (fn) => { tick = fn; },
    fetch: () => { calls++; return answer(); },
    reload: () => { reloads++; }
  });
  const run = async (next) => { answer = next; tick(); await new Promise((r) => setImmediate(r)); };
  await run(() => Promise.resolve({json: () => ({run: "a"})}));
  await run(() => Promise.reject(new Error("restarting")));
  assert.equal(reloads, 0);
  await run(() => Promise.resolve({json: () => ({run: "b"})}));
  assert.equal(reloads, 1);
  assert.equal(calls, 3);
});
