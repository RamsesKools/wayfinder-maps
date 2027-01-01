import test from "node:test";
import assert from "node:assert/strict";
import {createPulls, schedule, PROBE_MS} from "../web/js/pulls.js";

const sse = (...events) => new Response(events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join(""));
const batch = (n, of, total = 8) => ["progress", {done: 0, total, batch: n, batches: of}];
const start = ["progress", {done: 0, total: 0, batch: 0, batches: 0}];
const unchanged = () => sse(start, ["done", {pulled: false}]);
const changed = () => sse(start, batch(1, 1), ["done", {pulled: true}]);
const broke = () => sse(start, batch(0, 1), ["error", {message: "rate limited"}]);

// rig answers each request with the next of answers and records what the viewer would show.
function rig(...answers) {
  const r = {urls: [], shown: [], busy: [], refreshed: 0, timers: [], open: "/m"};
  r.pulls = createPulls({
    fetch: (url) => { r.urls.push(url); return Promise.resolve(answers.shift()).then((a) => (typeof a === "function" ? a() : a)); },
    status: (kind, text) => r.shown.push(kind ? `${kind}: ${text}` : "hidden"),
    busy: (b) => r.busy.push(b),
    live: (effort) => effort === r.open,
    refresh: () => { r.refreshed++; return Promise.resolve(); },
    later: (fn) => r.timers.push(fn),
  });
  return r;
}

test("a button pull shows its progress and result, and holds the button", async () => {
  const r = rig(sse(start, batch(1, 2), batch(2, 2), ["done", {}]));
  await r.pulls.run("/m", false);
  assert.deepEqual(r.urls, ["/api/pull?effort=%2Fm"]);
  assert.deepEqual(r.shown, ["run: starting…", "run: starting…", "run: 1/2 batches", "run: 2/2 batches", "done: Refreshed 8 items"]);
  assert.deepEqual(r.busy, [true, false]);
  assert.equal(r.refreshed, 1);
  r.timers[0]();
  assert.equal(r.shown.at(-1), "hidden");
});

test("a background check of an unmoved map shows nothing", async () => {
  const r = rig(unchanged());
  await r.pulls.run("/m", true);
  assert.deepEqual(r.urls, ["/api/autorefresh?effort=%2Fm"]);
  assert.deepEqual([r.shown, r.busy, r.refreshed], [[], [], 0]);
});

test("a background pull shows progress without holding the button, and refreshes the map", async () => {
  const r = rig(changed());
  await r.pulls.run("/m", true);
  assert.deepEqual(r.shown, ["run: 1/1 batches", "done: Refreshed 8 items"]);
  assert.deepEqual(r.busy, []);
  assert.equal(r.refreshed, 1);
});

test("a repeating background error shows once, and clears when a check works again", async () => {
  const r = rig(broke(), broke(), broke(), unchanged(), broke());
  await r.pulls.run("/m", true);
  assert.deepEqual(r.shown, ["run: 0/1 batches", "err: rate limited"]);
  r.shown.length = 0;
  await r.pulls.run("/m", true);
  await r.pulls.run("/m", true);
  assert.deepEqual(r.shown, []);
  await r.pulls.run("/m", true);
  assert.deepEqual(r.shown, ["hidden"]);
  r.shown.length = 0;
  await r.pulls.run("/m", true);
  assert.deepEqual(r.shown, ["run: 0/1 batches", "err: rate limited"]);
});

test("an unreachable server or a cut stream is reported", async () => {
  const r = rig(() => Promise.reject(new Error("Failed to fetch")), new Response("nope", {status: 400}), sse(start));
  for (const want of ["err: Failed to fetch", "err: nope", "err: Refresh ended without finishing"]) {
    r.pulls.reset();
    await r.pulls.run("/m", true);
    assert.equal(r.shown.at(-1), want);
  }
});

test("a button pull always reports its error, and the background does not repeat it", async () => {
  const r = rig(broke(), broke(), broke());
  await r.pulls.run("/m", true);
  r.shown.length = 0;
  await r.pulls.run("/m", false);
  assert.equal(r.shown.at(-1), "err: rate limited");
  r.shown.length = 0;
  await r.pulls.run("/m", true);
  assert.deepEqual(r.shown, []);
});

test("a button press takes the status line over from a background pull", async () => {
  let answerBackground, answerButton;
  const r = rig(new Promise((res) => { answerBackground = res; }), new Promise((res) => { answerButton = res; }));
  const background = r.pulls.run("/m", true);
  const button = r.pulls.run("/m", false);
  r.shown.length = 0;
  answerBackground(broke());
  await background;
  assert.deepEqual(r.shown, []);
  answerButton(sse(["done", {}]));
  await button;
  assert.deepEqual(r.shown, ["done: Refreshed 0 items"]);
});

test("a pull of a map that was left shows nothing, and a new map starts clean", async () => {
  const r = rig(broke(), broke(), broke());
  await r.pulls.run("/m", true);
  r.pulls.reset();
  r.open = "/other";
  r.shown.length = 0;
  await r.pulls.run("/m", true);
  assert.deepEqual(r.shown, []);
  await r.pulls.run("/other", true);
  assert.deepEqual(r.shown, ["run: 0/1 batches", "err: rate limited"]);
});

test("a check is due when a map opens, then once per interval", async () => {
  let now = 0, target = null;
  const ran = [];
  const tick = schedule({now: () => now, target: () => target, run: (eff) => { ran.push([eff, now]); return Promise.resolve(); }});
  const at = async (t, eff) => { now = t; target = eff; tick(); await null; await null; };
  await at(0, null);
  await at(1000, "/m");
  await at(1000 + PROBE_MS - 1, "/m");
  await at(1000 + PROBE_MS, "/m");
  await at(2000 + PROBE_MS, "/other");
  // Hidden (no target) past the interval: due as soon as the tab is back.
  await at(2000 + PROBE_MS * 3, null);
  await at(3000 + PROBE_MS * 3, "/other");
  assert.deepEqual(ran, [["/m", 1000], ["/m", 1000 + PROBE_MS], ["/other", 2000 + PROBE_MS], ["/other", 3000 + PROBE_MS * 3]]);
});

test("checks never overlap", () => {
  let now = 0, runs = 0;
  const tick = schedule({now: () => now, target: () => "/m", run: () => { runs++; return new Promise(() => {}); }});
  tick();
  now = PROBE_MS * 2;
  tick();
  assert.equal(runs, 1);
});

test("the interval is a minute", () => assert.equal(PROBE_MS, 60000));

test("a button pull holds only its own map's button until it ends", async () => {
  let endA, endB;
  const r = rig(new Promise((done) => { endA = done; }), new Promise((done) => { endB = done; }));
  r.open = "/a";
  const a = r.pulls.run("/a", false);
  r.open = "/b";
  assert.equal(r.pulls.pulling("/b"), false);
  const b = r.pulls.run("/b", false);
  endA(sse(start, ["done", {}]));
  await a;
  assert.deepEqual(r.busy, [true, true]);
  assert.equal(r.pulls.pulling("/b"), true);
  endB(sse(start, ["done", {}]));
  await b;
  assert.deepEqual(r.busy, [true, true, false]);
});
