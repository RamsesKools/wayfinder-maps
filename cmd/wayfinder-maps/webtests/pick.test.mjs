import test from "node:test";
import assert from "node:assert/strict";
import {gateFor, mapLabel, preselect, orgListed, filterRepos, stepIndex, pickAccount, GH_INSTALL_URL, AZ_INSTALL_URL} from "../web/js/pick.js";
import {readEvents} from "../web/js/sse.js";

const gh = st => gateFor("github", st), az = st => gateFor("azure-devops", st);

test("gateFor enables the button only for an installed, logged-in gh", () => {
  assert.deepEqual(gh({installed: true, loggedIn: true, account: "alice"}), {ok: true, hint: ""});
});

test("gateFor hints at the install page when gh is missing", () => {
  const g = gh({installed: false, loggedIn: false});
  assert.equal(g.ok, false);
  assert.equal(g.link, GH_INSTALL_URL);
  assert.equal(GH_INSTALL_URL, "https://cli.github.com");
  assert.match(g.hint, /not installed/);
  assert.match(g.then, /gh auth login/);
});

test("gateFor hints at gh auth login when not logged in", () => {
  const g = gh({installed: true, loggedIn: false});
  assert.equal(g.ok, false);
  assert.match(g.hint, /gh auth login/);
});

test("gateFor disables the button when the status could not be read", () => {
  assert.equal(gh(null).ok, false);
  assert.equal(az(null).ok, false);
});

test("gateFor names what az is missing, in the order to fix it", () => {
  assert.equal(az({installed: false}).link, AZ_INSTALL_URL);
  assert.match(az({installed: true, extension: false, loggedIn: false}).hint, /az extension add --name azure-devops/);
  assert.match(az({installed: true, extension: true, loggedIn: false}).hint, /az login --allow-no-subscriptions/);
  assert.deepEqual(az({installed: true, extension: true, loggedIn: true, account: ""}), {ok: true, hint: ""});
});

test("preselect takes the map a URL names, else the only one", () => {
  const maps = [{number: 1}, {number: 18}];
  assert.equal(preselect(maps, 18), maps[1]);
  assert.equal(preselect(maps, 7), null);
  assert.equal(preselect(maps.slice(0, 1), 7), null);
  assert.equal(preselect(maps, 0), null);
  assert.equal(preselect(maps.slice(0, 1), 0), maps[0]);
});

test("orgListed looks for any project of the same organization", () => {
  assert.equal(orgListed(["Acme/widgets"], "acme/gadgets"), true);
  assert.equal(orgListed(["acme-two/widgets"], "acme/gadgets"), false);
});

test("mapLabel shows name and percent completed, and flags closed maps", () => {
  assert.equal(mapLabel({title: "Live map", percent: 75, closed: false}), "Live map (75%)");
  assert.equal(mapLabel({title: "Old", percent: 100, closed: true}), "Old (100%, closed)");
});

test("readEvents feeds events split across chunks and resolves at the end", async () => {
  const enc = new TextEncoder();
  const body = new ReadableStream({start(c) {
    c.enqueue(enc.encode('event: progress\ndata: {"done":1,"total":2}\n\nevent: do'));
    c.enqueue(enc.encode('ne\ndata: {"path":"/x"}\n\n'));
    c.close();
  }});
  const got = [];
  await readEvents(new Response(body), ev => got.push(ev));
  assert.deepEqual(got, [
    {event: "progress", data: {done: 1, total: 2}},
    {event: "done", data: {path: "/x"}},
  ]);
});

test("filterRepos keeps repos containing the typed text, ignoring case, and all when nothing is typed", () => {
  const repos = ["acme/Widgets", "acme/gadgets", "alice/notes"];
  assert.deepEqual(filterRepos(repos, "WID"), ["acme/Widgets"]);
  assert.deepEqual(filterRepos(repos, "acme/"), ["acme/Widgets", "acme/gadgets"]);
  assert.deepEqual(filterRepos(repos, "  "), repos);
  assert.deepEqual(filterRepos(repos, "zzz"), []);
});

test("stepIndex walks the rows and wraps around", () => {
  assert.equal(stepIndex(-1, 3, 1), 0);
  assert.equal(stepIndex(-1, 3, -1), 2);
  assert.equal(stepIndex(2, 3, 1), 0);
  assert.equal(stepIndex(0, 3, -1), 2);
  assert.equal(stepIndex(-1, 0, 1), -1);
});

test("gateFor prefixes az commands with the folders in use", () => {
  const g = az({installed: true, extension: true, loggedIn: false, configDir: "/c", extensionDir: "/e"});
  assert.match(g.hint, /`AZURE_CONFIG_DIR="\/c" az login/);
  assert.doesNotMatch(g.hint, /AZURE_EXTENSION_DIR/);
  const e = az({installed: true, extension: false, loggedIn: false, configDir: "/c", extensionDir: "/e"});
  assert.match(e.hint, /`AZURE_CONFIG_DIR="\/c" AZURE_EXTENSION_DIR="\/e" az extension add/);
});

test("the splash acts as the account picked there, else the setting, else the active one", () => {
  const accounts = ["alice", "Bob", "carol"];
  assert.equal(pickAccount(accounts, "carol", "bob", "alice"), "carol");
  assert.equal(pickAccount(accounts, "", "bob", "alice"), "Bob");
  assert.equal(pickAccount(accounts, "gone", "", "alice"), "alice");
});
