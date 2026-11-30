// The gear popover in the top bar: home for viewer toggles.
import {S} from "./state.js";
import {menu} from "./menu.js";
import {savePrefs, localStore} from "./static.js";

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

// The version line comes from the server's cached lookup, so this never costs a GitHub request.
function showUpdate() {
  if (S.static) return;
  fetch("/api/update").then(function(r) { return r.json(); }).then(function(u) { renderUpdate(u); }).catch(function() {});
}

export function renderUpdate(u) {
  var box = document.getElementById("updinfo"), ver = document.getElementById("updver"), hint = document.getElementById("updhint");
  var cur = u.current === "dev" ? "dev" : "v" + u.current;
  var text = cur;
  if (u.enabled && u.latest) text = cur + " (latest " + u.latest + ")";
  ver.textContent = text;
  box.classList.toggle("old", !!u.outdated);
  hint.hidden = !(u.enabled && u.outdated && u.hint);
  hint.textContent = u.hint ? "Update: " + u.hint : "";
  box.hidden = false;
}
