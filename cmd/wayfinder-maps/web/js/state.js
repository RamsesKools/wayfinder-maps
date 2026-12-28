// Shared mutable state for the star-map app. Everything that more than one
// module reads or reassigns lives as a field on the single S object: ES module
// bindings are read-only from the importing side, so writes go through S.
// State touched by only one module (starfield layers, drag tracking) stays
// local to that module instead.
export const canvas = document.getElementById("sky");
export let ctx = canvas.getContext("2d");
// setContext points the painters at another canvas, for the image export.
export function setContext(c) { ctx = c; }
export const dpr = Math.max(1, window.devicePixelRatio || 1);

export const S = {
  cam: {x: 0, y: 0, s: 1},
  goal: {x: 0, y: 0, s: 1}, // cam eases toward goal each frame: pan, zoom, and select all move the goal
  ec: {x: 0, y: 0, s: 1},   // effective camera: cam folded with the map-transition zoom

  graph: null,
  nodes: [],
  edges: [],
  byNum: {},
  selected: null,

  // Static mode: an exported site with no server behind it (see static.js).
  static: false,
  // The page is shown in the app's native window, which cannot download files.
  nativeWindow: false,
  // Where the native window's image save dialog starts (the stored setting); "" means ~/Downloads.
  exportDir: "",

  // Zoom with the +/- buttons instead of the wheel, so scrolling over an embedded map scrolls the page.
  // zoomButtons is the effective value: the stored setting (zoomPref) unless the page address overrides it.
  zoomButtons: false,
  zoomPref: false,
  // Page-address overrides (see overrides in static.js): zoom, freeze, dir and flowDir, each null when absent.
  override: {zoom: null, freeze: null, dir: null, flowDir: null},

  // Map style, the light or dark setting, and light: whether the map on screen is drawn light (see theme.js).
  theme: "dark",
  light: false,

  // Flow direction of the map: a compass point, or "none" for the radial layout.
  dir: "E",

  // Freeze nodes: no idle bob; layout, tweens and every other effect keep moving.
  freeze: false,

  // Focus on the selected ticket: off, full, direct, up or down (see focus.js).
  focus: "full",

  // Focus on Category: the setting, and the category lit from the status bar (see category.js).
  categoryFocus: true,
  category: null,

  // Focus on unresolved: dim finished tickets and the edges touching them (see isFinished in category.js).
  todoOnly: false,

  // Update check: the opt-out switch (the stored setting).
  updateCheck: true,

  // Auto-refresh of mirrored maps (the stored setting), and the open effort once it is known to be pullable.
  autoRefresh: true,
  stableLayout: false,
  pullable: null,

  // Default gh account for pull and Open from GitHub; "" means the active one.
  ghAccount: "",
  // Where az keeps its login; "" means its default folder.
  azureConfigDir: "",
  // Where az keeps its extensions; "" means where az looks by itself.
  azureExtensionDir: "",
  // The tracker chosen on the splash.
  splashTracker: "github",

  // Map style: the chosen setting, and the style the open map is currently drawn in.
  style: "starmap",
  drawn: "starmap",
  // The last flowchart layout (see flowlayout.js), which also keeps tickets in order,
  // the frame on screen (see flowtween.js), and the morph running towards the layout.
  flowDir: "E",
  flow: null,
  shown: null,
  morph: null,

  clock: 0,
  lastClock: 0,

  // live-reload polling
  lastVersion: null,
  polling: false,

  screen: "splash", // splash | maplist | map
  currentEffort: null,
  lastProject: null,

  // Map-layer transition: mapAlpha (0..1) fades the constellation in/out and a
  // coupled gentle zoom (about the viewport centre) rides along, so opening,
  // leaving or switching a map dissolves over ~2s instead of snapping.
  mapAlpha: 1,
  fade: {on: false, t: 0, dur: 2.0, from: 1, to: 1, cb: null},

  // Fog patches (open questions not yet sharp enough to ticket), placed by
  // fog.js; also read by fitCamera so nebulae stay inside the fitted view.
  fogPts: [],

  // Virtual start/goal {x,y,r}, placed by endpoints.js from the laid-out nodes;
  // both stay null in the radial layout.
  startPt: null,
  goalPt: null
};
