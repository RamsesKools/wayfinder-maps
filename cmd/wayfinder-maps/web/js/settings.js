// The gear popover in the top bar: home for viewer toggles.
import {S} from "./state.js";
import {menu} from "./menu.js";
import {savePrefs, localStore} from "./static.js";
import {describeUpdate} from "./update.js";
import {buildHud} from "./hud.js";

export function save(patch) {
  if (S.static) { savePrefs(localStore(), patch); return Promise.resolve({ok: true}); }
  return fetch("/api/settings", {method: "POST", headers: {"X-Wayfinder": "1"}, body: JSON.stringify(patch)}).catch(function() {});
}


// The effective mode is the page-address override when there is one, else the stored setting.
export function applyZoomMode() {
  S.zoomButtons = S.override.zoom === null ? S.zoomPref : S.override.zoom;
  document.body.classList.toggle("zoombuttons", S.zoomButtons);
  var zoomHint = S.zoomButtons ? "Press +/- to zoom" : "Scroll to zoom";
  document.getElementById("hint").textContent = "Drag to pan\n" + zoomHint + "\nClick a " + (S.style === "flowchart" ? "box" : "star") + " to open it";
}

// Auto-refresh makes the refresh button rarely needed, so it moves from the top bar into the popover.
function placeRefresh() {
  var ctl = document.getElementById("pullctl");
  if (S.autoRefresh) document.getElementById("pullslot").appendChild(ctl);
  else document.getElementById("topbar").insertBefore(ctl, document.getElementById("pullstat"));
}

var folderListeners = [];

// onFolderChange runs fn once a new Azure config folder is stored.
export function onFolderChange(fn) { folderListeners.push(fn); }

// mountFolder wires an input of the Azure config folder setting.
export function mountFolder(input) {
  function fill() { if (!input.classList.contains("bad")) input.value = S.azureConfigDir; }
  onFolderChange(fill);
  input.oninput = function() { input.classList.remove("bad"); };
  input.onchange = function() {
    save({azureConfigDir: input.value.trim()}).then(function(r) {
      if (!r || !r.ok) { input.classList.add("bad"); return; }
      S.azureConfigDir = input.value.trim();
      folderListeners.forEach(function(fn) { fn(); });
    });
  };
  return fill;
}

export function mountSettings(setStable, resetLayout) {
  placeRefresh();
  var help = menu(document.getElementById("help"), document.getElementById("helpbtn"), document.getElementById("helppop"));
  document.getElementById("helpbtn").onclick = help.toggle;
  var m = menu(document.getElementById("settings"), document.getElementById("setbtn"), document.getElementById("setpop"));
  document.getElementById("setbtn").onclick = m.toggle;
  var freeze = document.getElementById("freezenodes");
  freeze.onchange = function() { S.freeze = freeze.checked; save({freezeNodes: S.freeze}); };
  var zoom = document.getElementById("zoombuttons");
  zoom.onchange = function() { S.zoomPref = zoom.checked; save({zoomButtons: S.zoomPref}); applyZoomMode(); };
  var focusSel = document.getElementById("focusmode");
  focusSel.onchange = function() { S.focus = focusSel.value; save({focus: S.focus}); };
  var focusCat = document.getElementById("focuscat");
  focusCat.onchange = function() { S.categoryFocus = focusCat.checked; save({focusCategory: S.categoryFocus}); if (S.graph) buildHud(); };
  var stable = document.getElementById("stablelayout");
  stable.onchange = function() { setStable(stable.checked); save({stableLayout: stable.checked}); };
  document.getElementById("resetlayout").onclick = resetLayout;
  var auto = document.getElementById("autorefresh");
  auto.onchange = function() { S.autoRefresh = auto.checked; save({autoRefresh: S.autoRefresh}); placeRefresh(); };
  var upd = document.getElementById("updatecheck");
  upd.onchange = function() { S.updateCheck = upd.checked; save({updateCheck: S.updateCheck}).then(showUpdate); };
  var now = document.getElementById("updnow");
  now.onclick = function() { checkNow(now); };
  var install = document.getElementById("updinstall");
  install.onclick = function() { installNow(install, now); };
  var acct = document.getElementById("ghaccount");
  acct.oninput = function() { acct.classList.remove("bad"); };
  acct.onchange = function() {
    var v = acct.value.trim();
    save({ghAccount: v}).then(function(r) {
      if (r && r.ok) { S.ghAccount = v; acct.value = v; } else { acct.classList.add("bad"); }
    });
  };
  var syncFolder = mountFolder(document.getElementById("azuredir"));
  return function() {
    syncFolder();
    zoom.checked = S.zoomButtons; zoom.disabled = S.override.zoom !== null; focusSel.value = S.focus; focusCat.checked = S.categoryFocus;
    freeze.checked = S.freeze; freeze.disabled = S.override.freeze !== null; upd.checked = S.updateCheck; auto.checked = S.autoRefresh; stable.checked = S.stableLayout; placeRefresh(); acct.value = S.ghAccount; showUpdate();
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

var installing = false;

// askUpdate posts to an update endpoint; a refused or unanswered request rejects.
function askUpdate(url) {
  return fetch(url, {method: "POST", headers: {"X-Wayfinder": "1"}}).then(function(r) {
    if (!r.ok) return r.text().then(function(t) { throw new Error(t.trim()); });
    return r.json();
  });
}

// Busy buttons take aria-disabled rather than disabled, to keep focus and with it the popover's Escape.
function setBusy(btn, busy) {
  if (busy) btn.setAttribute("aria-disabled", "true"); else btn.removeAttribute("aria-disabled");
}

function isBusy(btn) { return btn.getAttribute("aria-disabled") === "true"; }

function checkNow(btn) {
  if (isBusy(btn)) return;
  setBusy(btn, true); btn.textContent = "Checking\u2026";
  document.getElementById("updnote").hidden = true;
  var mine = ++updateSeq;
  askUpdate("/api/update/check")
    .then(function(u) { if (mine === updateSeq) renderUpdate(describeUpdate(u, true)); })
    .catch(function(e) { if (mine === updateSeq) renderNote("Could not check: " + e.message, true); })
    .then(function() { setBusy(btn, false); btn.textContent = "Check now"; });
}

function installNow(btn, checkBtn) {
  if (isBusy(btn) || isBusy(checkBtn)) return;
  var label = btn.textContent;
  installing = true; setBusy(btn, true); setBusy(checkBtn, true); btn.textContent = "Updating\u2026";
  // A retry starts clean, without what the last failure left behind.
  document.getElementById("updnote").hidden = true; document.getElementById("updhint").hidden = true;
  // What an install did is news whatever else was asked meanwhile, so it always renders.
  function finish() { installing = false; setBusy(btn, false); setBusy(checkBtn, false); btn.textContent = label; updateSeq++; }
  askUpdate("/api/update/install")
    .then(function(u) { finish(); renderUpdate(describeUpdate(u, true)); })
    .catch(function(e) { finish(); renderNote("Update failed: " + e.message, true); });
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
  var restart = document.getElementById("updrestart");
  restart.textContent = d.restart; restart.hidden = !d.restart;
  if (!installing) showInstall(d.install);
  renderNote(d.note, d.failed);
}

function showInstall(label) {
  var btn = document.getElementById("updinstall");
  // A hidden button drops focus, and with it the popover's Escape.
  if (!label && document.activeElement === btn) document.getElementById("updnow").focus();
  btn.textContent = label; btn.hidden = !label;
}
