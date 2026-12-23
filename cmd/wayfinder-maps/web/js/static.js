// Static mode: an exported site has no server, so the map comes from graph.json
// and the few viewer preferences that still apply live in localStorage. No DOM, no state.
import {DEFAULT, isDir, isFlowDir} from "./direction.js";
import {FOCUS_MODES} from "./focus.js";

var DIR_KEY = "wayfinder.direction", FREEZE_KEY = "wayfinder.freeze", ZOOM_KEY = "wayfinder.zoomButtons", FOCUS_KEY = "wayfinder.focus", FOCUSCAT_KEY = "wayfinder.focusCategory", STYLE_KEY = "wayfinder.style", THEME_KEY = "wayfinder.theme", FLOWDIR_KEY = "wayfinder.flowDir";

export function localStore() {
  try { return localStorage; } catch (e) { return null; }
}

// Page-address overrides for one page load, so an embed can choose without touching the reader's saved settings:
// ?zoom=buttons|wheel, ?freeze=on|off, ?compass=<point>|none. Anything else is no override (null).
// A compass point the flowchart can take overrides its direction too.
export function overrides(search) {
  var q = new URLSearchParams(search), z = q.get("zoom"), f = q.get("freeze"), c = (q.get("compass") || "").toLowerCase();
  var dir = c === "none" ? "none" : c.toUpperCase();
  return {
    zoom: z === "buttons" ? true : z === "wheel" ? false : null,
    freeze: f === "on" ? true : f === "off" ? false : null,
    dir: isDir(dir) ? dir : null,
    flowDir: isFlowDir(dir) ? dir : null
  };
}

export function isStatic(doc) { return !!doc.querySelector('meta[name="wayfinder-static"]'); }

// Storage can throw (sandboxed iframes, blocked cookies); preferences then just do not persist.
export function loadPrefs(storage) {
  var dir = DEFAULT, freeze = false, zoomButtons = false, focus = "full", focusCategory = true, style = "starmap", theme = "dark", flowDir = DEFAULT;
  try {
    var d = storage.getItem(DIR_KEY);
    if (isDir(d)) dir = d;
    freeze = storage.getItem(FREEZE_KEY) === "true";
    zoomButtons = storage.getItem(ZOOM_KEY) === "true";
    var f = storage.getItem(FOCUS_KEY);
    if (FOCUS_MODES.indexOf(f) >= 0) focus = f;
    focusCategory = storage.getItem(FOCUSCAT_KEY) !== "false";
    if (storage.getItem(STYLE_KEY) === "flowchart") style = "flowchart";
    if (storage.getItem(THEME_KEY) === "light") theme = "light";
    var fd = storage.getItem(FLOWDIR_KEY);
    if (isFlowDir(fd)) flowDir = fd;
  } catch (e) {}
  return {direction: dir, freeze: freeze, zoomButtons: zoomButtons, focus: focus, focusCategory: focusCategory, style: style, theme: theme, flowDir: flowDir};
}

// An export follows the look another page of its origin picks, such as the docs header.
export function watchLook(target, storage, apply) {
  target.addEventListener("storage", function(e) {
    if (e.key !== STYLE_KEY && e.key !== THEME_KEY) return;
    var prefs = loadPrefs(storage);
    apply(prefs.style, prefs.theme);
  });
}

export function savePrefs(storage, patch) {
  try {
    if (patch.direction !== undefined) storage.setItem(DIR_KEY, patch.direction);
    if (patch.freezeNodes !== undefined) storage.setItem(FREEZE_KEY, patch.freezeNodes);
    if (patch.zoomButtons !== undefined) storage.setItem(ZOOM_KEY, patch.zoomButtons);
    if (patch.focus !== undefined) storage.setItem(FOCUS_KEY, patch.focus);
    if (patch.focusCategory !== undefined) storage.setItem(FOCUSCAT_KEY, patch.focusCategory);
    if (patch.style !== undefined) storage.setItem(STYLE_KEY, patch.style);
    if (patch.theme !== undefined) storage.setItem(THEME_KEY, patch.theme);
    if (patch.flowDir !== undefined) storage.setItem(FLOWDIR_KEY, patch.flowDir);
  } catch (e) {}
}
