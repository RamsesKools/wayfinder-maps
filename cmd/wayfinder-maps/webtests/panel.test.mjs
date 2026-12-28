import { test } from "node:test";
import assert from "node:assert/strict";

// The least DOM panel.js needs to build its links.
function element(tag) {
  const children = [], parts = {};
  return {
    tag, children, textContent: tag, style: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    appendChild(c) { children.push(c); return c; },
    setAttribute() {}, addEventListener() {},
    querySelector(s) { return (parts[s] ||= element(s)); },
    getContext() { return {}; },
  };
}
const all = (e) => [e, ...e.children.flatMap(all)];
const panel = element("div"), opened = [];
globalThis.document = {
  body: element("body"),
  getElementById: (id) => (id === "panel" ? panel : element(id)),
  querySelector: (s) => element(s),
  createElement: element,
  createElementNS: (ns, tag) => element(tag),
  createTextNode: (text) => element(text),
};
globalThis.window = { open: (url) => { opened.push(url); return {}; } };

const { tracker } = await import("../web/js/tracker.js");
const { S } = await import("../web/js/state.js");
const { fillPanel, fillMapPanel, openExternal } = await import("../web/js/panel.js");

const hrefs = () => all(panel.querySelector(".meta")).concat(all(panel.querySelector(".md")))
  .filter((e) => e.tag === "a").map((e) => e.href);
const reset = () => [".meta", ".md"].forEach((s) => { panel.querySelector(s).children.length = 0; });
const comment = (url) => ({ author: "a", createdAt: "2026-01-01T00:00:00Z", url, body: "b" });

function fill(url) {
  reset();
  S.nodes = [];
  S.graph = { name: "m", body: "" };
  fillPanel({ num: 1, title: "t", status: "open", body: "", pr: url, issueUrl: url, comments: [comment(url)] });
  const ticket = hrefs();
  reset();
  S.graph = { name: "m", body: "", issue: { url, commentCount: 1, comments: [comment(url)] } };
  fillMapPanel();
  return ticket.concat(hrefs());
}

test("the panel links web URLs from map data", () => {
  assert.deepEqual(fill("https://a.test/1"), Array(5).fill("https://a.test/1"));
});

test("the panel never links a script URL from map data", () => {
  assert.deepEqual(fill("javascript:alert(1)"), Array(5).fill(undefined));
});

test("the PR chip draws the icon of where the PR lives, whatever the map's tracker", () => {
  for (const [url, backend] of [["https://github.com/o/r/pull/12", "github"], ["https://dev.azure.com/o/p/_git/r/pullrequest/7", "azure-devops"]]) {
    for (const map of ["github", "azure-devops"]) {
      reset();
      S.nodes = [];
      S.graph = { name: "m", body: "", backend: map };
      fillPanel({ num: 1, title: "t", status: "open", body: "", pr: url });
      const chip = all(panel.querySelector(".meta")).find((e) => e.tag === "a");
      assert.equal(chip.innerHTML, tracker(backend).mark, url);
      assert.match(chip.children[0].textContent, /^PR #\d+$/);
    }
  }
});

test("the panel says who can take a frontier ticket, and repeats the badge on other open ones", () => {
  const who = (status, afk, hitlMarked) => {
    reset();
    S.nodes = [];
    S.graph = { name: "m", body: "" };
    fillPanel({ num: 1, title: "t", status, afk, hitlMarked, body: "" });
    return all(panel.querySelector(".meta")).map((e) => e.textContent).filter((t) => ["AFK", "HITL", "agent can take", "needs you"].includes(t));
  };
  const icons = (...args) => {
    who(...args);
    const chip = all(panel.querySelector(".meta")).find((e) => e.children.some((c) => c.textContent === "needs you"));
    return chip.children.filter((e) => e.tag === "svg").length;
  };
  assert.equal(icons("frontier", false, true), 1);
  assert.equal(icons("frontier", false), 0);
  assert.deepEqual(who("frontier", true), ["agent can take"]);
  assert.deepEqual(who("frontier", false), ["needs you"]);
  for (const status of ["blocked", "claimed"]) {
    assert.deepEqual(who(status, true), ["AFK"], status);
    assert.deepEqual(who(status, false, true), ["HITL"], status);
    assert.deepEqual(who(status, false), [], status);
  }
  for (const status of ["resolved", "out_of_scope"]) {
    assert.deepEqual(who(status, true), [], status);
    assert.deepEqual(who(status, false, true), [], status);
  }
});

test("openExternal opens web URLs only", () => {
  openExternal("javascript:alert(1)");
  openExternal("https://a.test/1");
  assert.deepEqual(opened, ["https://a.test/1"]);
});
