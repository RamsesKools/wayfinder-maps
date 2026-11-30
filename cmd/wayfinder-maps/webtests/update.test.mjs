import test from "node:test";
import assert from "node:assert/strict";
import {describeUpdate} from "../web/js/update.js";

const behind = {enabled: true, current: "0.13.0", latest: "v0.14.0", outdated: true, hint: "brew update && brew upgrade wayfinder-maps"};
const current = {enabled: true, current: "0.14.0", latest: "v0.14.0"};

test("the passive view names the latest release and how to get it", () => {
  assert.deepEqual(describeUpdate(behind), {version: "v0.13.0 (latest v0.14.0)", old: true, note: "", failed: false, hint: "Update: brew update && brew upgrade wayfinder-maps"});
  assert.deepEqual(describeUpdate(current), {version: "v0.14.0 (latest v0.14.0)", old: false, note: "", failed: false, hint: ""});
});

test("with the automatic check off the passive view is just the version", () => {
  assert.deepEqual(describeUpdate({enabled: false, current: "0.13.0"}), {version: "v0.13.0", old: false, note: "", failed: false, hint: ""});
  assert.deepEqual(describeUpdate({enabled: false, current: "dev"}), {version: "dev", old: false, note: "", failed: false, hint: ""});
});

test("a check by hand says when this is the latest version", () => {
  assert.deepEqual(describeUpdate(current, true), {version: "v0.14.0", old: false, note: "You're on the latest version.", failed: false, hint: ""});
});

test("a check by hand that finds a release says how to update, automatic check on or off", () => {
  for (const enabled of [true, false]) {
    assert.deepEqual(describeUpdate({...behind, enabled}, true),
      {version: "v0.13.0 (latest v0.14.0)", old: true, note: "A newer version is available.", failed: false, hint: "Update: brew update && brew upgrade wayfinder-maps"});
  }
});

test("a failed check by hand says why, and never claims to be up to date", () => {
  assert.deepEqual(describeUpdate({enabled: true, current: "0.13.0", error: "resolve latest release: offline"}, true),
    {version: "v0.13.0", old: false, note: "Could not check: resolve latest release: offline", failed: true, hint: ""});
});
