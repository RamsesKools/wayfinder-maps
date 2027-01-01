import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/<!--[\s\S]*?-->/g, "");

test("index.html tags are balanced", () => {
  for (const tag of ["div", "span", "label", "button", "h2"]) {
    const open = (html.match(new RegExp(`<${tag}[\\s>]`, "g")) || []).length;
    const close = (html.match(new RegExp(`</${tag}>`, "g")) || []).length;
    assert.equal(open, close, `<${tag}> opened ${open}x, closed ${close}x`);
  }
});

test("the screens and overlays are siblings of the top bar, not inside it", () => {
  const top = html.indexOf('<div id="topbar">');
  let depth = 0, end = -1;
  for (const m of html.slice(top).matchAll(/<div[\s>]|<\/div>/g)) {
    depth += m[0] === "</div>" ? -1 : 1;
    if (depth === 0) { end = top + m.index + m[0].length; break; }
  }
  assert.notEqual(end, -1, "#topbar never closes");
  for (const id of ["hud", "panel", "splash", "maplist"]) {
    assert.ok(html.indexOf(`id="${id}"`) > end, `#${id} sits inside #topbar`);
  }
});

// The export has no server: whatever needs one carries data-server-only, and one CSS rule hides it in static mode.
test("server-only UI is marked data-server-only", () => {
  for (const id of ["backbtn", "pullctl", "pullstat", "updinfo", "splash", "maplist"]) {
    assert.match(html, new RegExp(`<[^>]*\\bid="${id}"[^>]*\\bdata-server-only\\b|<[^>]*\\bdata-server-only\\b[^>]*\\bid="${id}"`), `#${id} is not marked data-server-only`);
  }
  for (const input of ["stablelayout", "autorefresh", "updatecheck", "expdir"]) {
    assert.match(html, new RegExp(`<div class="setrow"[^>]*\\bdata-server-only\\b[^>]*><label class="setname" for="${input}"`), `the ${input} settings row is not marked data-server-only`);
  }
});

test("the text settings need a server and have a place to say why a value was refused", () => {
  for (const input of ["ghaccount", "azuredir", "azureext"]) {
    assert.match(html, new RegExp(`<div class="setrow field"[^>]*\\bdata-server-only\\b[^>]*><label class="setname" for="${input}"`), `the ${input} settings row is not marked data-server-only`);
    assert.match(html, new RegExp(`id="${input}note" role="status"`));
  }
});

test("the Azure DevOps settings are their own group, folded by default", () => {
  const group = html.match(/<details class="setgroup" data-group="azure"[^>]*>/)[0];
  assert.doesNotMatch(group, /\bopen\b/);
  for (const key of ["view", "map", "github", "updates"]) {
    assert.match(html, new RegExp(`<details class="setgroup" data-group="${key}"[^>]* open>`), `${key} is folded`);
  }
});

// One control moves between the two places, so its disabled state and click handler go with it.
test("the refresh control can move to the popover, and the pull status stays in the top bar", () => {
  assert.match(html, /<span id="pullctl"[^>]*\bhidden\b[^>]*><button id="pullbtn"[^>]*>[^<]*<\/button><span id="pullsrc"><\/span><span id="pullacct" hidden><\/span><\/span><span id="pullstat"/);
  const pop = html.indexOf('id="setpop"');
  for (const id of ["pullctl", "pullstat"]) assert.ok(html.indexOf(`id="${id}"`) < pop, `#${id} does not start in the top bar`);
  const slot = html.indexOf('<div id="pullslot"></div>');
  assert.ok(slot > html.indexOf('id="autorefresh"') && slot < html.indexOf('id="updatecheck"'), "#pullslot is not under the auto-refresh row");
});

test("the refresh and auto-refresh labels name no tracker", () => {
  assert.doesNotMatch(html.match(/<button id="pullbtn"[^>]*>[^<]*<\/button>/)[0], /GitHub|Azure/);
  const at = html.indexOf('for="autorefresh"');
  assert.doesNotMatch(html.slice(at, html.indexOf('id="autorefresh"', at)), /GitHub|Azure/);
});

test("the check-now button sits in the update check row, with room for its answer below", () => {
  const row = html.slice(html.indexOf('for="updatecheck"'), html.indexOf('id="updinfo"'));
  assert.match(row, /<button id="updnow"[^>]*type="button"[^>]*>Check now<\/button><label class="swl"><input id="updatecheck"/);
  assert.match(html, /<div id="updver"><\/div><div id="updnote" role="status" hidden><\/div><div id="updrestart" role="status" hidden><\/div><button id="updinstall"[^>]*type="button"[^>]*hidden><\/button><div id="updhint" hidden><\/div>/);
});

test("the reset button shares the stable layout row", () => {
  assert.match(html, /<div class="setrow" data-server-only><label class="setname" for="stablelayout">(?:(?!<div).)*<button id="resetlayout" class="rowbtn" type="button"[^>]*>Reset layout<\/button><label class="swl"><input id="stablelayout"/);
});

test("the zoom setting and its buttons work without a server", () => {
  assert.match(html, /<div class="setrow"><label class="setname" for="zoombuttons"/);
  assert.match(html, /<div id="zoombtns"><button id="zoomin"/);
});

test("one CSS rule hides data-server-only in static mode", () => {
  const css = readFileSync(new URL("../web/style.css", import.meta.url), "utf8");
  assert.match(css, /body\.static \[data-server-only\]\s*\{[^}]*display:\s*none\s*!important/);
});

test("the focus on category switch works without a server", () => {
  assert.match(html, /<div class="setrow"><label class="setname" for="focuscat"/);
});

test("the style toggle works without a server", () => {
  assert.match(html, /<button id="stylebtn" type="button">/);
});

test("the theme button works without a server", () => {
  assert.match(html, /<button id="themebtn" type="button">/);
});

// A classic script at the top of the body runs before the first paint; the module script does not.
test("the skeleton script runs first", () => {
  assert.match(html, /<body>\s*<script src="js\/skeleton\.js"><\/script>/);
});
