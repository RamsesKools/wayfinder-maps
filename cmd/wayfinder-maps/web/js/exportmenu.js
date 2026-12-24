// Export image: the whole map, painted by the viewer's own painters onto an offscreen
// canvas, and the small menu that picks format, scale and (in the native window) folder.
import {S, ctx, setContext} from "./state.js";
import {painter, fogDim} from "./draw.js";
import {menu} from "./menu.js";
import {mountBrowse} from "./browse.js";
import {save as saveSetting} from "./settings.js";
import {mapBounds, fitScale, imageName} from "./imagefit.js";

function paint(box, scale, clear) {
  var canvas = document.createElement("canvas");
  canvas.width = Math.round(box.w * scale); canvas.height = Math.round(box.h * scale);
  var g = canvas.getContext("2d");
  if (!g) return null;
  var screen = ctx, was = {cam: S.cam, ec: S.ec, mapAlpha: S.mapAlpha}, p = painter();
  S.cam = S.ec = {x: -box.x, y: -box.y, s: 1}; S.mapAlpha = 1;
  setContext(g);
  try {
    g.setTransform(scale, 0, 0, scale, 0, 0);
    if (!clear) p.backdrop(box.w, box.h);
    g.save(); g.translate(-box.x, -box.y); p.world(fogDim()); g.restore();
    p.labels(fogDim());
  } finally {
    setContext(screen); Object.assign(S, was);
  }
  return canvas;
}

// toImage retries smaller when the browser cannot hold a canvas that large.
function toImage(box, scale, type, clear) {
  var canvas = paint(box, scale, clear);
  return new Promise(function(done) {
    if (canvas) canvas.toBlob(done, type, 0.92); else done(null);
  }).then(function(blob) {
    if (blob) return {blob: blob, width: canvas.width, height: canvas.height};
    if (scale < 0.1) throw new Error("the map is too large for this browser");
    return toImage(box, scale / 1.5, type, clear);
  });
}

function download(blob, name) {
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  a.click(); // off the page, so the menu does not take it for a click outside
  setTimeout(function() { URL.revokeObjectURL(a.href); }, 60000);
}

// The native window ignores download links, so the server saves through a save dialog.
function saveViaServer(blob, name, dir) {
  var url = "/api/export?name=" + encodeURIComponent(name) + "&dir=" + encodeURIComponent(dir);
  return fetch(url, {method: "POST", headers: {"X-Wayfinder": "1"}, body: blob}).then(function(r) {
    if (!r.ok) return r.text().then(function(t) { throw new Error(t.trim()); });
    return r.json();
  }).then(function(d) { return d.path; });
}

export function mountExport() {
  var pop = document.getElementById("exportpop"), open = document.getElementById("exportbtn");
  var format = document.getElementById("expformat"), scale = document.getElementById("expscale");
  var dir = document.getElementById("expdir"), save = document.getElementById("expsave");
  var clear = document.getElementById("expclear"), clearRow = document.getElementById("expclearrow");
  var size = document.getElementById("expsize"), note = document.getElementById("expnote");
  var m = menu(document.getElementById("settings"), open, pop);

  function say(text, failed) { note.textContent = text; note.hidden = !text; note.classList.toggle("failed", !!failed); }
  function ready() { return S.screen === "map" && !!S.graph; }
  function showSize() {
    if (!ready()) { size.textContent = ""; return; }
    var box = mapBounds(S), s = fitScale(box, +scale.value);
    size.textContent = Math.round(box.w * s) + " \u00d7 " + Math.round(box.h * s) + (s < +scale.value ? " (capped)" : "");
  }
  open.onclick = function() {
    m.open(); showSize(); say(ready() ? "" : "Open a map first.");
    dir.value = S.exportDir; dir.classList.remove("bad");
    save.focus();
  };
  scale.onchange = showSize;
  format.onchange = function() { clearRow.hidden = format.value !== "png"; }; // JPG has no transparency
  dir.oninput = function() { dir.classList.remove("bad"); say(""); };
  // The folder is remembered for the next export.
  dir.onchange = function() {
    var v = dir.value.trim();
    saveSetting({exportDir: v}).then(function(r) {
      if (r && r.ok) { S.exportDir = v; return; }
      dir.classList.add("bad");
      if (r) return r.text().then(function(t) { say(t.trim(), true); });
      say("Could not remember the folder.", true);
    });
  };
  mountBrowse(document.getElementById("expbrowse"), dir);
  save.onclick = function() {
    if (!ready() || save.getAttribute("aria-disabled")) return;
    var ext = format.value, box = mapBounds(S), name = imageName(S.graph.name, ext);
    save.setAttribute("aria-disabled", "true"); say("");
    toImage(box, fitScale(box, +scale.value), ext === "jpg" ? "image/jpeg" : "image/png", ext === "png" && clear.checked).then(function(img) {
      var dims = img.width + " \u00d7 " + img.height;
      if (!S.nativeWindow) { download(img.blob, name); say("Downloaded " + name + ", " + dims); return; }
      return saveViaServer(img.blob, name, dir.value.trim()).then(function(path) { say(path ? "Saved to " + path + ", " + dims : ""); });
    }).catch(function(e) { say("Export failed: " + e.message, true); })
      .then(function() { save.removeAttribute("aria-disabled"); });
  };
}
