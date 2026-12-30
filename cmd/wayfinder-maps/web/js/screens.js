// The three screens (splash, map list, star-map), the transitions between
// them, graph loading, and the live-reload poller.
import {S} from "./state.js";
import {el} from "./util.js";
import {layout, relayoutWarm, fitCamera} from "./layout.js";
import {setupFog} from "./fog.js";
import {setupEndpoints} from "./endpoints.js";
import {buildHud} from "./hud.js";
import {fillPanel, fillMapPanel, closePanel} from "./panel.js";
import {startFade} from "./draw.js";
import {createPulls, schedule} from "./pulls.js";
import {tracker} from "./tracker.js";
import {mergeNode} from "./merge.js";
import {refreshPicker} from "./picker.js";
import {savePrefs, localStore} from "./static.js";
import {placeRefresh, setRefreshBusy} from "./settings.js";
import {why} from "./why.js";
import {isLight} from "./theme.js";
import {createResume, sessionStore} from "./resume.js";
import {arrangeFlow} from "./drawflow.js";

export var resume = createResume(sessionStore(), localStore());

function sortNodes(g) { return (g.nodes || []).slice().sort(function(a, b) { return a.num - b.num; }); }

// applyGraph loads a graph cold: fresh node objects (no px) so layout runs from
// scratch, then fit the camera. Used when a map is first opened or switched to.
function applyGraph(g) {
  S.category = null;
  S.graph = g; S.nodes = sortNodes(g); S.edges = g.edges || []; S.byNum = {}; S.nodes.forEach(function(n) { S.byNum[n.num] = n; });
  S.flow = null;
  layoutFresh(); buildHud();
}

// arrange places the nodes for the chosen style; warm keeps a star map's tickets where they are.
function arrange(warm) {
  if (S.drawn !== S.style) warm = false;
  S.drawn = S.style;
  applyTheme();
  if (S.drawn === "flowchart") { S.startPt = S.goalPt = null; S.fogPts = []; arrangeFlow(warm); syncReset(); return; }
  if (warm) relayoutWarm(); else layout();
  setupEndpoints(); setupFog(); syncReset();
}

// There is something to reset only while the stable layout holds a ticket past its depth.
function syncReset() {
  var btn = document.getElementById("resetlayout");
  var reason = S.screen !== "map" ? "Reset layout is disabled until a map is opened."
    : S.style !== "flowchart" ? "Only the flowchart has a layout to reset."
    : !S.stableLayout ? "Turn on Stable layout first."
    : !(S.flow && S.flow.drifted) ? "Nothing to reset: every ticket is at its depth." : "";
  btn.setAttribute("aria-disabled", !!reason);
  why(btn, btn, reason);
}

// Switching the stable layout off brings a drifted flowchart back at once.
export function setStable(on) {
  S.stableLayout = on;
  if (!on && S.drawn === "flowchart" && S.flow) arrangeFlow(true);
  syncReset();
}

export function resetLayout() {
  if (document.getElementById("resetlayout").getAttribute("aria-disabled") === "true") return;
  arrangeFlow(true, true);
  syncReset();
}

// layoutFresh lays the loaded nodes out from scratch in the current direction,
// snaps them there and fits the camera.
function layoutFresh() {
  arrange(false); S.nodes.forEach(function(n) { n.px = n.x; n.py = n.y; n._x = n.x; n._y = n.y; }); fitCamera();
  S.goal.x = S.cam.x; S.goal.y = S.cam.y; S.goal.s = S.cam.s;
}

// setDirection switches the flow direction: the open map dissolves, re-lays
// itself out and fades back in. The choice is saved server-side so it survives
// restarts, including app mode's random port.
export function setDirection(dir) {
  var flow = S.style === "flowchart", key = flow ? "flowDir" : "dir";
  if (dir === S[key]) return;
  S[key] = dir;
  if (S.override[key] === null) save(flow ? {flowDir: dir} : {direction: dir}); // an address override lasts for this page load only
  redraw();
}

export function setStyle(style) {
  if (style === S.style) return;
  S.style = style;
  save({style: style});
  syncBackdrop();
  syncReset();
  redraw();
}

function applyTheme() {
  S.light = isLight(S.theme);
  document.documentElement.classList.toggle("light", S.light);
  if (S.screen === "map") keepLook();
  syncBackdrop();
}

// starfield.js follows these attributes, the docs site's own: it draws while a scheme is set.
function syncBackdrop() {
  var on = S.screen !== "map", data = document.body.dataset;
  var scheme = on ? (S.light ? "default" : "slate") : undefined;
  document.body.classList.toggle("backdrop", on);
  document.documentElement.dataset.wfStyle = S.style;
  if (data.mdColorScheme === scheme) return;
  if (on) data.mdColorScheme = scheme; else delete data.mdColorScheme;
}

// The loading skeleton draws the next load in this look.
function keepLook() {
  try { localStorage.setItem("wayfinder.look", S.light ? "light" : "dark"); } catch (e) {}
}

export function setTheme(theme) {
  if (theme === S.theme) return;
  S.theme = theme;
  save({theme: theme});
  applyTheme();
  if (S.graph) buildHud();
}

function save(patch) {
  if (S.static) savePrefs(localStore(), patch);
  else fetch("/api/settings", {method: "POST", headers: {"X-Wayfinder": "1"}, body: JSON.stringify(patch)}).catch(function() {});
}

// redraw dissolves the open map, lays it out again and fades it back in.
function redraw() {
  if (!S.currentEffort || !S.graph) return;
  startFade(S.mapAlpha, 0, 0.25, function() {
    layoutFresh(); buildHud();
    startFade(0, 1, 0.45);
  });
}

// updateGraph folds a freshly-fetched graph into the live scene: surviving nodes
// are mutated in place (so selection and screen position persist), status changes
// fire a flare, new tickets grow in, and layout re-runs with a warm start so
// positions tween (the flowchart morphs from what it shows, see arrangeFlow). The camera is deliberately left alone.
function updateGraph(ng) {
  var incoming = sortNodes(ng), keep = [];
  incoming.forEach(function(nn) {
    var old = S.byNum[nn.num];
    if (old) keep.push(mergeNode(old, nn));
    else { nn.enter = 0; nn.flare = 1; keep.push(nn); }
  });
  S.nodes = keep; S.byNum = {}; S.nodes.forEach(function(n) { S.byNum[n.num] = n; });
  S.edges = ng.edges || []; S.graph = ng;
  arrange(true); // star map: survivors pinned, only new nodes placed
  // New nodes appear at their final spot.
  S.nodes.forEach(function(n) { if (n.px == null) { n.px = n.x; n.py = n.y; } });
  buildHud(); // note: no fitCamera, keep the user's view
  if (S.selected) { if (S.byNum[S.selected.num]) fillPanel(S.selected); else closePanel(); }
  else if (S.mapOpen) fillMapPanel();
}

// refreshMap force-fetches the open map and folds it in, without waiting for
// the poller's next tick.
function refreshMap() {
  var eff = S.currentEffort;
  if (!eff) return Promise.resolve();
  return fetch("/api/graph?effort=" + encodeURIComponent(eff)).then(function(r) { return r.json(); }).then(function(g) {
    if (S.currentEffort === eff) updateGraph(g);
  });
}

// setPullStat shows the pull status next to the button: kind is "run" (spinner),
// "done", "err" or "" (hidden). The full text is also the tooltip.
function setPullStat(kind, text) {
  var st = document.getElementById("pullstat");
  st.hidden = !kind; st.className = kind; st.title = text || "";
  st.querySelector(".txt").textContent = text || "";
}

var pulls = createPulls({
  fetch: function(url, opts) { return fetch(url, opts); },
  status: setPullStat,
  busy: function(b) {
    var btn = document.getElementById("pullbtn");
    // A disabled button drops focus, and the popover only hears Escape while focus is inside it.
    if (b && document.activeElement === btn && btn.closest("#setpop")) document.getElementById("setbtn").focus();
    setRefreshBusy(b);
    if (!b) placeRefresh(); // the map may have changed meanwhile
  },
  live: function(effort) { return S.currentEffort === effort; },
  refresh: refreshMap,
  later: function(fn, ms) { setTimeout(fn, ms); }
});

// pullMap re-pulls a mirrored map into .plan/ on the server, which
// streams progress as SSE (POST, so fetch rather than EventSource), then shows
// the result.
export function pullMap() {
  if (!S.currentEffort || pulls.pulling(S.currentEffort)) return;
  pulls.run(S.currentEffort, false);
}

// startAutoRefresh keeps an open mirrored map current while the tab is
// visible. The server pulls only when the tracker moved.
export function startAutoRefresh() {
  var tick = schedule({
    now: Date.now,
    target: function() {
      var idle = S.autoRefresh && S.currentEffort && S.currentEffort === S.pullable && document.visibilityState === "visible" && !document.getElementById("pullbtn").disabled;
      return idle ? S.currentEffort : null;
    },
    run: function(effort) { return pulls.run(effort, true); }
  });
  setInterval(tick, 1000);
}

// showPullButton reveals the refresh control (button, source and gh account) only
// for mirrored maps.
function showPullButton(eff) {
  var ctl = document.getElementById("pullctl"), acct = document.getElementById("pullacct");
  pulls.reset(); S.pullable = null; placeRefresh();
  fetch("/api/source?effort=" + encodeURIComponent(eff)).then(function(r) { return r.json(); }).then(function(s) {
    if (S.currentEffort !== eff || !s.pullable) return;
    S.pullable = eff;
    if (!document.getElementById("projtag").textContent) document.getElementById("projtag").textContent = s.repo;
    var from = s.repo + "#" + s.map;
    ctl.hidden = false;
    setRefreshBusy(pulls.pulling(eff));
    document.getElementById("pullbtn").textContent = "\u21bb Refresh from " + tracker(s.backend).name;
    document.getElementById("pullsrc").textContent = from;
    document.getElementById("pullbtn").title = "Refresh " + from + (s.account ? " as " + s.account : "");
    if (s.account) { acct.hidden = false; acct.textContent = "@" + s.account; acct.title = "gh account used to pull " + from; }
  }).catch(function() {});
}

// One poller for the whole app: only runs while a map is open, and re-checks the
// effort mid-flight so switching maps never applies stale data.
export function startPolling() {
  setInterval(function() {
    var eff = S.currentEffort;
    if (!eff || S.polling) return; S.polling = true;
    fetch("/api/version?effort=" + encodeURIComponent(eff)).then(function(r) { return r.text(); }).then(function(v) {
      v = v.trim();
      if (S.currentEffort !== eff) return;
      if (S.lastVersion === null) { S.lastVersion = v; return; }
      if (v === S.lastVersion) return;
      S.lastVersion = v;
      return fetch("/api/graph?effort=" + encodeURIComponent(eff)).then(function(r) { return r.json(); }).then(function(g) { if (S.currentEffort === eff) updateGraph(g); });
    }).then(function() { S.polling = false; }).catch(function() { S.polling = false; });
  }, 1500);
}

// unmountMap tears the constellation down cleanly: no stale nodes/edges/fog can
// bleed through the (semi-transparent) splash or map-list overlays, and the
// poller goes idle because currentEffort is cleared.
function unmountMap() {
  S.currentEffort = null; S.lastVersion = null; S.selected = null;
  S.graph = null; S.flow = S.shown = S.morph = null; S.nodes = []; S.edges = []; S.byNum = {}; S.fogPts = []; S.startPt = S.goalPt = null; syncReset();
  closePanel();
}

// leaveMap runs next (splash or the map list) straight away and lets the
// constellation dissolve behind the overlay, which is semi-transparent — so the
// reader gets the destination immediately and the stars fade out under it rather
// than making them wait. The unmount is deferred to the end of the fade.
//
// Opening another map mid-dissolve is safe: loadMap starts a new fade, and
// startFade replaces fade.cb, so this fade's pending unmountMap is dropped and
// cannot wipe the freshly loaded graph. The map chrome is hidden up front so it
// doesn't hang over the dissolving stars.
export function leaveMap(next) {
  S.currentEffort = null; // stop the poller applying mid-dissolve
  document.getElementById("hud").style.display = "none";
  document.getElementById("topbar").style.display = "none";
  closePanel();
  if (S.screen !== "map" || !S.nodes.length) { unmountMap(); next(); return; }
  next();                                  // destination appears at once
  startFade(S.mapAlpha, 0, 1.8, unmountMap); // stars dissolve behind it
}

// The style, theme and settings buttons sit in the top bar on a map, else in the screen's own corner.
function placeControls(screen) {
  var bar = document.getElementById("mapctls"), help = document.getElementById("help");
  var style = document.getElementById("stylebtn"), theme = document.getElementById("themebtn"), settings = document.getElementById("settings");
  if (screen === "map") {
    bar.insertBefore(style, help); bar.insertBefore(theme, help); bar.appendChild(settings);
  } else {
    var corner = document.querySelector("#" + screen + " .screenctls");
    corner.appendChild(style); corner.appendChild(theme); corner.appendChild(settings);
    document.getElementById("exportpop").hidden = true;
  }
  var exp = document.getElementById("exportbtn");
  exp.disabled = screen !== "map";
  why(exp, exp, exp.disabled ? "Export is disabled until a map is opened." : "");
  placeRefresh();
  syncReset();
}

function setScreen(s) {
  S.screen = s;
  applyTheme();
  document.body.classList.remove("loading");
  document.getElementById("splash").style.display = s === "splash" ? "flex" : "none";
  document.getElementById("maplist").style.display = s === "maplist" ? "flex" : "none";
  placeControls(s);
  document.getElementById("hud").style.display = s === "map" ? "flex" : "none";
  document.getElementById("topbar").style.display = s === "map" ? "flex" : "none";
  if (s !== "map") closePanel();
}

// renderRecents paints the list of projects and single maps. The remove endpoint answers with the trimmed
// list, so forgetting an entry re-renders from the server's truth rather than
// from a guess about what is left.
function renderRecents(rs) {
  var rc = document.getElementById("recents"); rc.innerHTML = "";
  if (!rs || !rs.length) { rc.innerHTML = "<div class='muted' style='text-align:left;font-size:12px'>No recent maps yet.</div>"; return; }
  rs.forEach(function(p) {
    var isMap = p.kind === "map";
    var b = el("button", "recent" + (p.cached ? " cached" : ""));
    b.appendChild(el("span", "rname", p.name));
    var meta = el("span", "rmeta", p.cached ? "" : isMap ? "local" : p.maps + " map" + (p.maps === 1 ? "" : "s"));
    if (p.cached) {
      var t = tracker(p.backend);
      meta.title = t.name;
      meta.innerHTML = t.mark;
      meta.firstChild.removeAttribute("aria-hidden");
      meta.firstChild.setAttribute("aria-label", t.name);
    }
    b.appendChild(meta);
    // A span, not a button: this row is itself a button, and nesting one inside
    // another is invalid. stopPropagation keeps the dismiss from opening the
    // project it is dismissing.
    var x = el("span", "rx", "×"); x.title = isMap ? "Forget this map" : "Forget this project";
    x.onclick = function(ev) {
      ev.stopPropagation();
      fetch("/api/recents/remove?project=" + encodeURIComponent(p.path), {method: "POST"})
        .then(function(r) { return r.json(); }).then(renderRecents);
    };
    b.appendChild(x);
    if (p.cached) {
      var c = el("span", "rclean", "clean up"); c.title = "Delete the cached copy from disk and forget it (pull again to get it back)";
      c.onclick = function(ev) {
        ev.stopPropagation();
        fetch("/api/recents/cleanup?project=" + encodeURIComponent(p.path), {method: "POST", headers: {"X-Wayfinder": "1"}})
          .then(function(r) { return r.ok ? r.json() : Promise.reject(); }).then(renderRecents).catch(function() {});
      };
      b.appendChild(c);
    }
    b.title = p.path;
    b.onclick = function() {
      if (!isMap) { openProject(p.path); return; }
      S.lastProject = null; // a lone map has no project list to go back to
      loadMap(p.path);
    };
    rc.appendChild(b);
  });
}

export function showSplash() {
  resume.remember({effort: "", project: ""});
  setScreen("splash");
  document.getElementById("recents").innerHTML = "";
  fetch("/api/recents").then(function(r) { return r.json(); }).then(renderRecents);
  refreshPicker();
}

export function openProject(path) {
  S.lastProject = path;
  resume.remember({effort: "", project: path});
  fetch("/api/maps?project=" + encodeURIComponent(path)).then(function(r) { return r.json(); }).then(function(maps) {
    document.getElementById("projname").textContent = path.replace(/\/+$/, "").split("/").pop();
    var g = document.getElementById("cards"); g.innerHTML = "";
    if (!maps || !maps.length) { g.innerHTML = "<div class='muted'>No wayfinder maps in this project's .plan/</div>"; }
    (maps || []).forEach(function(m) {
      var c = el("button", "card");
      c.appendChild(el("div", "cname", m.name));
      var meta = el("div", "cmeta");
      meta.appendChild(el("span", null, m.resolved + "/" + m.total + " resolved"));
      if (m.frontier) meta.appendChild(el("span", "cfront", m.frontier + " on frontier"));
      c.appendChild(meta);
      var bar = el("div", "cbar"), sp = document.createElement("span");
      sp.style.width = (m.total ? Math.round(m.resolved * 100 / m.total) : 0) + "%"; bar.appendChild(sp); c.appendChild(bar);
      c.onclick = function() { loadMap(m.path); };
      g.appendChild(c);
    });
    setScreen("maplist");
  });
}

// projectName is the map's home folder for the top-left tag: the project the
// user browsed in from, or — when the CLI opened an effort directly — the
// folder that owns the effort's .plan/.
function projectName(effort) {
  if (S.lastProject) return S.lastProject.replace(/\/+$/, "").split("/").pop();
  var i = effort.indexOf("/.plan/");
  if (i > 0) return effort.slice(0, i).split("/").pop();
  return "";
}

// loadStaticMap opens the snapshot an export wrote next to the page.
export function loadStaticMap() {
  S.currentEffort = "static"; S.selected = null;
  return fetch("graph.json").then(function(r) { return r.json(); }).then(function(g) {
    document.title = g.name + " · wayfinder-maps";
    setScreen("map"); applyGraph(g); startFade(0, 1, 2.2);
  });
}

export function loadMap(effort) {
  S.currentEffort = effort; S.lastVersion = null; S.selected = null;
  document.getElementById("projtag").textContent = projectName(effort);
  showPullButton(effort);
  fetch("/api/graph?open=1&effort=" + encodeURIComponent(effort)).then(function(r) { return r.ok ? r.json() : Promise.reject(); }).then(function(g) {
    if (S.currentEffort !== effort) return; // left or switched while loading
    resume.remember({effort: effort, project: S.lastProject || ""});
    setScreen("map"); applyGraph(g); startFade(0, 1, 2.2); // dissolve the constellation in
  }, function() {
    if (S.currentEffort !== effort) return;
    S.currentEffort = null;
    showSplash();
  });
}
