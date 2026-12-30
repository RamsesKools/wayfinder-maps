// The gear popover in the top bar: home for viewer toggles.
import {S} from "./state.js";
import {menu} from "./menu.js";
import {savePrefs, localStore} from "./static.js";
import {describeUpdate} from "./update.js";
import {buildHud} from "./hud.js";
import {why} from "./why.js";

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
// There it stays, greyed out, while there is nothing to refresh.
export function placeRefresh() {
  var ctl = document.getElementById("pullctl"), btn = document.getElementById("pullbtn");
  if (S.autoRefresh) document.getElementById("pullslot").appendChild(ctl);
  else document.getElementById("topbar").insertBefore(ctl, document.getElementById("pullstat"));
  var none = !S.currentEffort || S.pullable !== S.currentEffort;
  ctl.hidden = none && !S.autoRefresh;
  if (!none) return;
  btn.disabled = true; btn.textContent = "\u21bb Refresh"; btn.title = "";
  why(btn, btn, !S.currentEffort ? "Map refresh is disabled until a map is opened." : "This map was not pulled from a tracker, so there is nothing to refresh.");
  document.getElementById("pullsrc").textContent = "";
  document.getElementById("pullacct").hidden = true;
}

export function setRefreshBusy(busy) {
  var btn = document.getElementById("pullbtn");
  btn.disabled = busy;
  why(btn, btn, busy ? "A refresh is already running." : "");
}

// A switch the page address decides for this load.
function lock(input, locked) {
  input.disabled = locked;
  why(input, input.parentNode, locked ? "Set by the page address, so it cannot be changed here." : "");
}

var savedListeners = [], fillers = [];

// onSaved runs fn with the key of each text setting once it is stored.
export function onSaved(fn) { savedListeners.push(fn); }

export function syncFields() { fillers.forEach(function(fill) { fill(); }); }

function say(note, input, text, bad) {
  note.textContent = text; note.hidden = !text;
  note.classList.toggle("bad", !!bad); input.classList.toggle("bad", !!bad);
}

var APPLY_AFTER = 900, SAVED_FOR = 2000;

// mountField wires a text input of the setting S[key]: it saves shortly after typing
// stops, and the note says that it did, or why the value was refused.
export function mountField(input, note, key) {
  var timer = null, fade = null, seq = 0, sent = null;
  function fill() {
    if (!input.classList.contains("bad") && document.activeElement !== input) input.value = S[key];
  }
  function apply() {
    clearTimeout(timer);
    var v = input.value.trim(), mine;
    if (v === (sent === null ? S[key] : sent)) return;
    mine = ++seq; sent = v;
    save({[key]: v}).then(function(r) {
      if (mine === seq) sent = null;
      // An answer about text that has since changed says nothing about the field.
      var latest = mine === seq && input.value.trim() === v;
      if (r && r.ok) {
        S[key] = v;
        if (latest) {
          say(note, input, "Saved");
          fade = setTimeout(function() { say(note, input, ""); }, SAVED_FOR);
        }
        savedListeners.forEach(function(fn) { fn(key); });
        return;
      }
      if (!latest) return;
      if (!r) return say(note, input, "Could not save: no answer from wayfinder-maps", true);
      return r.text().then(function(t) { if (input.value.trim() === v) say(note, input, t.trim(), true); });
    });
  }
  input.oninput = function() {
    clearTimeout(timer); clearTimeout(fade); say(note, input, "");
    // A trailing slash is a path still being typed; Enter or leaving applies it.
    if (!input.value.trim().endsWith("/")) timer = setTimeout(apply, APPLY_AFTER);
  };
  input.onchange = apply; // Enter or leaving the field applies at once
  fillers.push(fill);
  onSaved(function(saved) {
    if (saved !== key) return;
    // A value saved through another field replaces one refused here.
    if (input.classList.contains("bad")) say(note, input, "");
    fill();
  });
}

function folderInfo(id, text) {
  var e = document.getElementById(id);
  e.textContent = text; e.hidden = !text;
}

// showFolders says which az folders are in use where the fields alone do not.
export function showFolders() {
  if (S.static) return;
  fetch("/api/azure/folders", {headers: {"X-Wayfinder": "1"}}).then(function(r) { return r.json(); }).then(function(f) {
    var config = f.config.env ? "AZURE_CONFIG_DIR is set and overrides this setting. In use: " + f.config.inUse : "";
    folderInfo("azuredirinfo", config);
    folderInfo("splashazuredirinfo", config);
    folderInfo("azureextinfo", f.extensions.env ? "AZURE_EXTENSION_DIR is set and overrides this setting. In use: " + f.extensions.inUse
      : S.azureExtensionDir ? "" : "Empty, in use: " + f.extensions.inUse);
  }).catch(function() {});
}

var GROUPS_KEY = "wayfinder.settingGroups";

// A popover taller than the window scrolls below the gear. Otherwise it stays unclipped,
// so a row's tip can hang below it.
function mountScroll() {
  var body = document.getElementById("setbody");
  function fit() {
    if (document.getElementById("setpop").hidden) return;
    var room = innerHeight - body.getBoundingClientRect().top - 12;
    var height = Array.from(body.children).reduce(function(sum, c) { return sum + c.offsetHeight; }, 0);
    body.classList.toggle("scroll", height > room);
    body.style.maxHeight = height > room ? room + "px" : "";
  }
  // Deferred, as a scrollbar resizes the groups being observed.
  var sizes = new ResizeObserver(function() { requestAnimationFrame(fit); });
  Array.from(body.children).forEach(function(c) { sizes.observe(c); });
  addEventListener("resize", fit);
}

// The settings groups stay as the reader folded them.
function mountGroups() {
  var open = {};
  try { open = JSON.parse(localStorage.getItem(GROUPS_KEY)) || {}; } catch (e) {}
  document.querySelectorAll(".setgroup").forEach(function(g) {
    var key = g.dataset.group;
    if (typeof open[key] === "boolean") g.open = open[key];
    g.addEventListener("toggle", function() {
      open[key] = g.open;
      try { localStorage.setItem(GROUPS_KEY, JSON.stringify(open)); } catch (e) {}
    });
  });
}

export function mountSettings(setStable, resetLayout) {
  placeRefresh();
  mountScroll();
  var help = menu(document.getElementById("help"), document.getElementById("helpbtn"), document.getElementById("helppop"));
  document.getElementById("helpbtn").onclick = help.toggle;
  var m = menu(document.getElementById("settings"), document.getElementById("setbtn"), document.getElementById("setpop"));
  document.getElementById("setbtn").onclick = function() { m.toggle(); if (m.isOpen()) showFolders(); };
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
  [["ghaccount", "ghAccount"], ["azuredir", "azureConfigDir"], ["azureext", "azureExtensionDir"], ["splashazuredir", "azureConfigDir"]].forEach(function(f) {
    mountField(document.getElementById(f[0]), document.getElementById(f[0] + "note"), f[1]);
  });
  // The splash field explains itself as its settings row does.
  document.getElementById("splashazuredirhelp").textContent = document.getElementById("azuredirhelp").textContent;
  onSaved(function(key) { if (key !== "ghAccount") showFolders(); });
  mountGroups();
  return function() {
    syncFields(); showFolders();
    zoom.checked = S.zoomButtons; lock(zoom, S.override.zoom !== null); focusSel.value = S.focus; focusCat.checked = S.categoryFocus;
    freeze.checked = S.freeze; lock(freeze, S.override.freeze !== null); upd.checked = S.updateCheck; auto.checked = S.autoRefresh; stable.checked = S.stableLayout; placeRefresh(); showUpdate();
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
