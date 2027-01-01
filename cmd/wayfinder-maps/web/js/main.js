// Boot: size the canvas, start the render loop and the poller, wire the
// top-level buttons, and open the tab's map (see resume.js).
import {S, canvas, dpr} from "./state.js";
import {render} from "./draw.js";
import {initStars} from "./drawstarmap.js";
import "./input.js"; // wires pan/zoom/click on the canvas
import "./panel.js"; // wires the panel close button and cross-ticket links
import {startPolling, startAutoRefresh, showSplash, openProject, loadMap, loadStaticMap, leaveMap, pullMap, setDirection, setStyle, setTheme, setStable, resetLayout, resume} from "./screens.js";
import {watchRun} from "./resume.js";
import {mountPicker} from "./picker.js";
import {mountCompass} from "./compass.js";
import {mountStyle, mountTheme} from "./stylebtn.js";
import {mountSettings, applyZoomMode} from "./settings.js";
import {mountExport} from "./exportmenu.js";
import {DEFAULT, isDir, isFlowDir} from "./direction.js";
import {mountLinks} from "./links.js";
import {isStatic, loadPrefs, localStore, overrides, watchLook} from "./static.js";
import {FOCUS_MODES} from "./focus.js";

// An exported site has no server: the map comes from graph.json and the server-only UI is hidden by CSS.
S.static = isStatic(document);
document.body.classList.toggle("static", S.static);
S.nativeWindow = !S.static && new URLSearchParams(location.search).has("window");
document.body.classList.toggle("window", S.nativeWindow);

function resize() {
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  canvas.style.width = innerWidth + "px"; canvas.style.height = innerHeight + "px";
}
window.addEventListener("resize", resize);

document.getElementById("openfolder").onclick = function() {
  fetch("/api/pick").then(function(r) { return r.json(); }).then(function(d) { if (d.path) openProject(d.path); });
};
document.getElementById("openanother").onclick = function() { leaveMap(showSplash); };
document.getElementById("backbtn").onclick = function() {
  leaveMap(function() { if (S.lastProject) openProject(S.lastProject); else showSplash(); });
};

document.getElementById("pullbtn").onclick = pullMap;
mountPicker(function(path, refresh) { S.lastProject = null; loadMap(path); if (refresh) pullMap(); });

// The compass rides above the HUD bar, whose height changes with its content and width.
var hudEl = document.getElementById("hud"), panelEl = document.getElementById("panel");
// The detail panel ends on the status bar's top edge where the bar spans under it, else at the screen bottom.
function syncPanelBottom() {
  var h = hudEl.getBoundingClientRect(), under = h.height > 0 && h.right > innerWidth - panelEl.offsetWidth;
  document.documentElement.style.setProperty("--panelbottom", (under ? innerHeight - h.top : 0) + "px");
}
new ResizeObserver(function() { document.documentElement.style.setProperty("--hudh", hudEl.offsetHeight + "px"); syncPanelBottom(); keepHudHeight(); }).observe(hudEl);
addEventListener("resize", syncPanelBottom);
syncPanelBottom();

// The loading skeleton draws the open bar at this height.
function keepHudHeight() {
  if (S.screen !== "map" || !hudEl.offsetHeight || hudEl.classList.contains("folded")) return;
  try { sessionStorage.setItem("wayfinder.hudh", hudEl.offsetHeight); } catch (e) {}
}

// The detail panel starts under the top bar, whose height changes as it wraps.
var topbarEl = document.getElementById("topbar");
new ResizeObserver(function() { document.documentElement.style.setProperty("--topbarb", topbarEl.getBoundingClientRect().bottom + "px"); }).observe(topbarEl);

var compassEl = document.getElementById("compass");
var setCompass = mountCompass(compassEl, function(d) { setDirection(d); syncCompass(); });
var syncStyleBtn = mountStyle(document.getElementById("stylebtn"), function(style) { setStyle(style); syncStyle(); });
// Each style keeps its own direction, and the flowchart offers fewer (see style.css).
function syncCompass() {
  var flow = S.style === "flowchart";
  compassEl.classList.toggle("flow", flow);
  setCompass(flow ? S.flowDir : S.dir);
}
var syncThemeBtn = mountTheme(document.getElementById("themebtn"), function(theme) { setTheme(theme); syncThemeBtn(); });
function syncStyle() { syncStyleBtn(); syncThemeBtn(); syncCompass(); applyZoomMode(); }
var syncSettings = mountSettings(setStable, resetLayout);
mountExport();
mountLinks(document);
S.override = overrides(location.search);

// An address override wins over the saved value.
function ov(override, saved) { return override === null ? saved : override; }

function bootStatic() {
  var prefs = loadPrefs(localStore());
  S.dir = ov(S.override.dir, prefs.direction); S.freeze = ov(S.override.freeze, prefs.freeze); S.zoomPref = prefs.zoomButtons; S.focus = prefs.focus; S.categoryFocus = prefs.focusCategory; S.style = prefs.style; S.theme = prefs.theme; S.flowDir = ov(S.override.flowDir, prefs.flowDir); syncStyle(); syncSettings();
  watchLook(window, localStore(), function(style, theme) { setTheme(theme); setStyle(style); syncStyle(); });
  loadStaticMap().catch(function(e) { console.error("wayfinder-maps: could not load graph.json", e); });
}

function bootServer() {
  startPolling();
  startAutoRefresh();
  // The saved settings have to be known before the first layout runs.
  fetch("/api/settings").then(function(r) { return r.json(); }).then(function(st) {
    S.dir = ov(S.override.dir, isDir(st.direction) ? st.direction : DEFAULT); S.style = st.style === "flowchart" ? "flowchart" : "starmap"; S.theme = st.theme === "light" ? "light" : "dark";
    S.flowDir = ov(S.override.flowDir, isFlowDir(st.flowDir) ? st.flowDir : DEFAULT);
    S.freeze = ov(S.override.freeze, st.freezeNodes === true); S.zoomPref = st.zoomButtons === true; syncStyle(); S.focus = FOCUS_MODES.indexOf(st.focus) >= 0 ? st.focus : "full"; S.categoryFocus = st.focusCategory !== false; S.updateCheck = st.updateCheck !== false; S.autoRefresh = st.autoRefresh !== false; S.stableLayout = st.stableLayout === true; S.ghAccount = typeof st.ghAccount === "string" ? st.ghAccount : ""; S.exportDir = typeof st.exportDir === "string" ? st.exportDir : ""; S.azureConfigDir = typeof st.azureConfigDir === "string" ? st.azureConfigDir : ""; S.azureExtensionDir = typeof st.azureExtensionDir === "string" ? st.azureExtensionDir : ""; S.splashTracker = st.splashTracker === "azure-devops" ? "azure-devops" : "github"; syncSettings();
  }).catch(function() {}).then(function() { return fetch("/api/initial"); }).then(function(r) { return r.json(); }).then(function(init) {
    var at = resume.boot(init);
    watchRun(init.run, {fetch: function(url) { return fetch(url); }, every: setInterval.bind(window), reload: function() { location.reload(); }});
    if (at.effort) { S.lastProject = at.project || null; loadMap(at.effort); }
    else if (at.project) openProject(at.project);
    else showSplash();
  }).catch(showSplash);
}

// The page arrives marked with the look of the map opening first (see serveBootLook), so no other one is painted before the settings are in.
if (document.documentElement.dataset.boot === "flowchart") {
  S.style = S.drawn = "flowchart"; S.light = document.documentElement.classList.contains("light");
}
S.light = document.documentElement.classList.contains("light"); // the skeleton's look, until a screen is set
resize(); initStars(); render();
if (S.static) bootStatic(); else bootServer();
