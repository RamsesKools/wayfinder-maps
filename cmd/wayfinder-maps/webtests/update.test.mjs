import test from "node:test";
import assert from "node:assert/strict";
import {describeUpdate} from "../web/js/update.js";

const behind = {enabled: true, current: "0.13.0", latest: "v0.14.0", outdated: true, hint: "brew update && brew upgrade wayfinder-maps"};
const current = {enabled: true, current: "0.14.0", latest: "v0.14.0"};

test("the passive view names the latest release and how to get it", () => {
  assert.deepEqual(describeUpdate(behind), {version: "v0.13.0 (latest v0.14.0)", old: true, note: "", failed: false, hint: "Update: brew update && brew upgrade wayfinder-maps", install: "", restart: ""});
  assert.deepEqual(describeUpdate(current), {version: "v0.14.0 (latest v0.14.0)", old: false, note: "", failed: false, hint: "", install: "", restart: ""});
});

test("with the automatic check off the passive view is just the version", () => {
  assert.deepEqual(describeUpdate({enabled: false, current: "0.13.0"}), {version: "v0.13.0", old: false, note: "", failed: false, hint: "", install: "", restart: ""});
  assert.deepEqual(describeUpdate({enabled: false, current: "dev"}), {version: "dev", old: false, note: "", failed: false, hint: "", install: "", restart: ""});
});

test("a check by hand says when this is the latest version", () => {
  assert.deepEqual(describeUpdate(current, true), {version: "v0.14.0", old: false, note: "You're on the latest version.", failed: false, hint: "", install: "", restart: ""});
});

test("a check by hand that finds a release says how to update, automatic check on or off", () => {
  for (const enabled of [true, false]) {
    assert.deepEqual(describeUpdate({...behind, enabled}, true),
      {version: "v0.13.0 (latest v0.14.0)", old: true, note: "A newer version is available.", failed: false, hint: "Update: brew update && brew upgrade wayfinder-maps", install: "", restart: ""});
  }
});

test("a failed check by hand says why, and never claims to be up to date", () => {
  assert.deepEqual(describeUpdate({enabled: true, current: "0.13.0", error: "resolve latest release: offline"}, true),
    {version: "v0.13.0", old: false, note: "Could not check: resolve latest release: offline", failed: true, hint: "", install: "", restart: ""});
});

const offer = {enabled: true, current: "0.13.0", latest: "v0.14.0", outdated: true, hint: "wayfinder-maps self-update", canUpdate: true};
const done = {enabled: true, current: "0.13.0", latest: "v0.14.0", outdated: true, restart: "v0.14.0"};
const restartLine = "v0.14.0 is installed. Restart wayfinder-maps to use it.";

test("an install that can update itself gets a button instead of a command", () => {
  for (const asked of [false, true]) {
    const d = describeUpdate(offer, asked);
    assert.deepEqual([d.install, d.hint], ["Update to v0.14.0", ""]);
  }
  assert.equal(describeUpdate({...offer, enabled: false}).install, "");
  assert.equal(describeUpdate({...offer, enabled: false}, true).install, "Update to v0.14.0");
});

test("after an update every view asks for a restart, and nothing else", () => {
  for (const asked of [false, true]) {
    assert.deepEqual(describeUpdate(done, asked),
      {version: "v0.13.0 (latest v0.14.0)", old: false, note: "", failed: false, hint: "", install: "", restart: restartLine});
  }
  assert.deepEqual(describeUpdate({enabled: false, current: "0.13.0", restart: "v0.14.0"}),
    {version: "v0.13.0", old: false, note: "", failed: false, hint: "", install: "", restart: restartLine});
});

test("a failed check still asks for a pending restart", () => {
  const d = describeUpdate({enabled: true, current: "0.13.0", restart: "v0.14.0", error: "offline"}, true);
  assert.deepEqual([d.note, d.restart], ["Could not check: offline", restartLine]);
});

test("a release newer than the one waiting for a restart is offered too", () => {
  const d = describeUpdate({...offer, latest: "v0.15.0", restart: "v0.14.0"}, true);
  assert.deepEqual([d.note, d.install, d.restart], ["A newer version is available.", "Update to v0.15.0", restartLine]);
});

test("a failed update says so, keeps the button and falls back to the command", () => {
  const d = describeUpdate({...offer, error: "checksum mismatch"}, true);
  assert.deepEqual([d.note, d.failed, d.install, d.hint], ["Update failed: checksum mismatch", true, "Update to v0.14.0", "Update: wayfinder-maps self-update"]);
});

test("a server that restarts itself asks for nothing", () => {
  const d = describeUpdate({enabled: true, current: "1.0.0", restart: "v1.1.0", auto: true});
  assert.equal(d.restart, "v1.1.0 is installed. Restarting\u2026");
});
