// The gear popover in the top bar: home for viewer toggles.
import {S} from "./state.js";
import {menu} from "./menu.js";
import {savePrefs, localStore} from "./static.js";
import {describeUpdate} from "./update.js";

function save(patch) {
  if (S.static) { savePrefs(localStore(), patch); return Promise.resolve({ok: true}); }
  return fetch("/api/settings", {method: "POST", headers: {"X-Wayfinder": "1"}, body: JSON.stringify(patch)}).catch(function() {});
}

const HINT = "drag to pan \u00b7 scroll to zoom \u00b7 click a star";
const HINT_BUTTONS = "drag to pan \u00b7 press +/- to zoom \u00b7 click a star";

// The effective mode is the page-address override when there is one, else the stored setting.
export function applyZoomMode() {
  S.zoomButtons = S.override.zoom === null ? S.zoomPref : S.override.zoom;
  document.body.classList.toggle("zoombuttons", S.zoomButtons);
  document.getElementById("hint").textContent = S.zoomButtons ? HINT_BUTTONS : HINT;
}

// Auto-refresh makes the refresh button rarely needed, so it moves from the top bar into the popover.
function placeRefresh() {
  var ctl = document.getElementById("pullctl");
  if (S.autoRefresh) document.getElementById("pullslot").appendChild(ctl);
  else document.getElementById("topbar").insertBefore(ctl, document.getElementById("pullstat"));
}

export function mountSettings() {
  placeRefresh();
  var m = menu(document.getElementById("settings"), document.getElementById("setbtn"), document.getElementById("setpop"));
  document.getElementById("setbtn").onclick = m.toggle;
  var freeze = document.getElementById("freezenodes");
  freeze.onchange = function() { S.freeze = freeze.checked; save({freezeNodes: S.freeze}); };
  var zoom = document.getElementById("zoombuttons");
  zoom.onchange = function() { S.zoomPref = zoom.checked; save({zoomButtons: S.zoomPref}); applyZoomMode(); };
  var auto = document.getElementById("autorefresh");
  auto.onchange = function() { S.autoRefresh = auto.checked; save({autoRefresh: S.autoRefresh}); placeRefresh(); };
  var upd = document.getElementById("updatecheck");
  upd.onchange = function() { S.updateCheck = upd.checked; save({updateCheck: S.updateCheck}).then(showUpdate); };
  var now = document.getElementById("updnow");
  now.onclick = function() { checkNow(now); };
  var acct = document.getElementById("ghaccount");
  acct.oninput = function() { acct.classList.remove("bad"); };
  acct.onchange = function() {
    var v = acct.value.trim();
    save({ghAccount: v}).then(function(r) {
      if (r && r.ok) { S.ghAccount = v; acct.value = v; } else { acct.classList.add("bad"); }
    });
  };
  return function() {
    zoom.checked = S.zoomButtons; zoom.disabled = S.override.zoom !== null;
    freeze.checked = S.freeze; freeze.disabled = S.override.freeze !== null; upd.checked = S.updateCheck; auto.checked = S.autoRefresh; placeRefresh(); acct.value = S.ghAccount; showUpdate();
  };
}

// A later request owns the version area, so a slow earlier answer never overwrites it.
var updateSeq = 0;

// The version line comes from the server's cached lookup, so this never costs a GitHub request.
function showUpdate() {
  if (S.static) return;
  var mine = ++updateSeq;
  fetch("/api/update").then(function(r) { return r.json(); }).then(function(u) { if (mine === updateSeq) renderUpdate(describeUpdate(u)); }).catch(function() {});
}

function checkNow(btn) {
  if (btn.getAttribute("aria-disabled") === "true") return;
  // aria-disabled rather than disabled keeps focus, and with it the popover's Escape.
  btn.setAttribute("aria-disabled", "true"); btn.textContent = "Checking\u2026";
  document.getElementById("updnote").hidden = true;
  var mine = ++updateSeq;
  fetch("/api/update/check", {method: "POST", headers: {"X-Wayfinder": "1"}})
    .then(function(r) {
      if (!r.ok) return r.text().then(function(t) { throw new Error(t.trim()); });
      return r.json();
    })
    .then(function(u) { if (mine === updateSeq) renderUpdate(describeUpdate(u, true)); })
    .catch(function(e) { if (mine === updateSeq) renderNote("Could not check: " + e.message, true); })
    .then(function() { btn.removeAttribute("aria-disabled"); btn.textContent = "Check now"; });
}

function renderNote(text, failed) {
  var note = document.getElementById("updnote"), box = document.getElementById("updinfo");
  note.textContent = text; note.hidden = !text;
  box.classList.toggle("failed", failed); box.hidden = false;
}

function renderUpdate(d) {
  var hint = document.getElementById("updhint");
  document.getElementById("updver").textContent = d.version;
  document.getElementById("updinfo").classList.toggle("old", d.old);
  hint.textContent = d.hint; hint.hidden = !d.hint;
  renderNote(d.note, d.failed);
}
