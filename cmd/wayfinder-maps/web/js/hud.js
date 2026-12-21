// The bottom HUD bar: map title, status count chips with the Focus on unresolved switch, progress bar and legend.
// Chips and legend items light their category on click (see category.js).
import {S} from "./state.js";
import {el, glyphSvg} from "./util.js";
import {COL, GLYPH, AFKCOL, HITLCOL, STATION} from "./theme.js";
import {catKey, countCategory, isFinished} from "./category.js";
import {GH_MARK, openMapPanel, closePanel, openExternal} from "./panel.js";
import {commentCountLabel} from "./comments.js";

const BUBBLE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v6a1.5 1.5 0 0 1-1.5 1.5H6.2L3.5 13.2V11H3.5A1.5 1.5 0 0 1 2 9.5z"/></svg>';

const SHORT_TITLE = 24;
const TODO_KEY = "wayfinder.todoOnly";

export function buildHud() {
  if (!buildHud.todoInit) { buildHud.todoInit = true; try { S.todoOnly = localStorage.getItem(TODO_KEY) === "1"; } catch (e) {} }
  if (S.category && !lightable(S.category)) S.category = null;
  var hud = document.getElementById("hud"); hud.innerHTML = "";
  var title = el("div", "htitle");
  var head = el("div", "mhead");
  var h1 = el("h1", "tl"), name = S.graph.name;
  h1.title = name;
  h1.onclick = function() { openMapPanel(false); };
  h1.appendChild(el("span", "tfull", name));
  h1.appendChild(el("span", "tshort", name.length > SHORT_TITLE ? name.slice(0, SHORT_TITLE).trimEnd() + "..." : name));
  head.appendChild(h1);
  if (S.graph.issue) mapIssueActions(head, S.graph.issue);
  title.appendChild(head);
  if (S.graph.destination) title.appendChild(el("div", "dest", S.graph.destination));
  hud.appendChild(title);
  var c = S.graph.counts, impl = c.implement && c.implement.total > 0;
  hud.classList.toggle("hasimpl", !!impl);
  if (!hud.dataset.foldInit) { hud.dataset.foldInit = "1"; try { hud.classList.toggle("folded", localStorage.getItem("hudFolded") === "1"); } catch (e) {} }
  document.body.classList.toggle("hudfolded", hud.classList.contains("folded"));
  var counts = el("div", "counts"), f = frontierSplit();
  if (impl) {
    var front = el("div", "cfront");
    front.appendChild(todoSwitch());
    counts.appendChild(front);
    var kinds = el("div", "ckinds");
    kinds.appendChild(kindRow("decisions", "#9fb4d6", null, c.decisions, "decision"));
    kinds.appendChild(kindRow("implement", STATION, GLYPH.station, c.implement, "implement"));
    counts.appendChild(kinds);
  } else {
    chip(counts, "resolved", c.resolved + " resolved", null, null, {status: "resolved"});
    counts.appendChild(todoSwitch());
    if (c.claimed) chip(counts, "claimed", c.claimed + " claimed", null, null, {status: "claimed"});
    chip(counts, "blocked", blockedCount() + " blocked", null, null, {status: "blocked"});
    if (c.outOfScope) chip(counts, "oos", c.outOfScope + " out of scope", null, null, {status: "out_of_scope"});
  }
  hud.appendChild(counts);
  var bar = el("div", "bar"); var span = document.createElement("span");
  span.style.width = (c.total ? Math.round(c.resolved * 100 / c.total) : 0) + "%"; bar.appendChild(span); hud.appendChild(bar);
  var lg = el("div", "legend");
  [["frontier", "frontier"], ["claimed", "claimed"], ["blocked", "blocked"], ["resolved", "resolved"]].forEach(function(p) {
    var b = catEl("", {status: p[0]}); var d = el("span", "dot"); d.style.background = COL[p[0]].core; b.appendChild(d); b.appendChild(document.createTextNode(p[1])); lg.appendChild(b);
    if (p[0] === "frontier") frontierIcons(lg, f);
  });
  if (impl) legendGlyph(lg, GLYPH.station, STATION, "implement", {kind: "implement"});
  hud.appendChild(lg);
  hud.appendChild(foldButton(hud));
  markCategory();
}

// mapIssueActions adds the map issue's GitHub link and comment counter beside the title.
function mapIssueActions(parent, iss) {
  var gh = el("a", "mgh");
  gh.innerHTML = GH_MARK;
  gh.href = iss.url; gh.target = "_blank"; gh.rel = "noopener";
  gh.title = "View map on GitHub"; gh.setAttribute("aria-label", gh.title);
  gh.onclick = function(ev) { ev.preventDefault(); openExternal(iss.url); };
  parent.appendChild(gh);
  var cnt = el("button", "mcount");
  cnt.type = "button";
  cnt.innerHTML = BUBBLE + "<span>" + iss.commentCount + "</span>";
  cnt.title = commentCountLabel(iss.commentCount); cnt.setAttribute("aria-label", cnt.title);
  cnt.hidden = !iss.commentCount;
  cnt.onclick = function() { openMapPanel(true); };
  parent.appendChild(cnt);
}

// toggleCategory lights cat, or clears the light when cat is already the lit one.
export function toggleCategory(cat) {
  S.category = S.category && catKey(S.category) === catKey(cat) ? null : cat;
  markCategory();
}

export function clearCategory() {
  if (!S.category) return;
  S.category = null;
  markCategory();
}

function markCategory() {
  var key = S.category ? catKey(S.category) : null;
  document.querySelectorAll("#hud [data-cat]").forEach(function(b) {
    var on = b.dataset.cat === key;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
}

// lightable: a category the bar can light. Finished statuses have nothing to light while Focus on unresolved hides them.
function lightable(cat) {
  if (!S.categoryFocus || !countCategory(S.nodes, cat)) return false;
  return !(S.todoOnly && cat.status && isFinished({status: cat.status}));
}

// catEl is always a button, so the bar keeps its geometry: disabled when it cannot light anything.
function catEl(cls, cat) {
  var b = el("button", (cls ? cls + " " : "") + "catbtn");
  b.type = "button";
  if (!cat || !lightable(cat)) { b.disabled = true; return b; }
  b.dataset.cat = catKey(cat);
  b.onclick = function() { toggleCategory(cat); };
  return b;
}

// todoSwitch toggles Focus on unresolved. It stays enabled while on, so it can always be switched off.
function todoSwitch() {
  var b = el("button", "todosw"), hidden = S.nodes.filter(isFinished).length;
  b.type = "button";
  b.setAttribute("role", "switch");
  b.setAttribute("aria-checked", String(S.todoOnly));
  b.classList.toggle("on", S.todoOnly);
  b.disabled = !S.todoOnly && !hidden;
  b.appendChild(el("i", "sw"));
  b.appendChild(el("span", "swtxt", "Focus on unresolved"));
  b.title = S.todoOnly ? "Show finished tickets again" : "Hide the " + hidden + " finished " + (hidden === 1 ? "ticket" : "tickets");
  b.onclick = function() {
    S.todoOnly = !S.todoOnly;
    try { localStorage.setItem(TODO_KEY, S.todoOnly ? "1" : "0"); } catch (e) {}
    if (S.selected && S.todoOnly && isFinished(S.selected)) closePanel();
    buildHud();
  };
  return b;
}

function foldButton(hud) {
  var b = el("button", "hudfold"), ns = "http://www.w3.org/2000/svg";
  var s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "polyline");
  s.setAttribute("viewBox", "0 0 10 6"); p.setAttribute("points", "1,1 5,5 9,1");
  s.appendChild(p); b.appendChild(s);
  function sync() {
    var folded = hud.classList.contains("folded");
    b.setAttribute("aria-expanded", String(!folded));
    b.setAttribute("aria-label", folded ? "Expand status bar" : "Collapse status bar");
    b.title = b.getAttribute("aria-label");
  }
  b.onclick = function() {
    var folded = hud.classList.toggle("folded");
    document.body.classList.toggle("hudfolded", folded);
    try { localStorage.setItem("hudFolded", folded ? "1" : "0"); } catch (e) {}
    sync();
  };
  sync();
  return b;
}

function chip(parent, cls, txt, glyph, color, cat) {
  var s = catEl("c " + cls, cat);
  if (glyph) s.appendChild(glyphSvg(glyph, color));
  s.appendChild(document.createTextNode(txt));
  parent.appendChild(s);
}

function legendGlyph(lg, path, color, txt, cat) {
  var b = catEl("", cat); b.appendChild(glyphSvg(path, color)); b.appendChild(document.createTextNode(txt)); lg.appendChild(b);
}

// frontierIcons adds the agent and needs-you glyphs with their AFK and HITL labels and counts to the legend.
function frontierIcons(lg, f) {
  [[f.afk, GLYPH.afk, AFKCOL, true, f.afk === 1 ? "agent can take" : "agents can take", "AFK"], [f.hitl, GLYPH.hitl, HITLCOL, false, "needs you", "HITL"]].forEach(function(p) {
    if (!p[0]) return;
    var b = catEl("", {status: "frontier", afk: p[3]});
    b.appendChild(glyphSvg(p[1], p[2])); b.appendChild(document.createTextNode(p[5] + " " + p[0]));
    b.title = p[0] + " " + p[4]; b.setAttribute("aria-label", b.title);
    lg.appendChild(b);
  });
}

function kindRow(label, color, glyph, k, kind) {
  var row = el("div", "krow"), lab = el("span", "klabel");
  if (glyph) lab.appendChild(glyphSvg(glyph, color));
  else { var d = el("span", "dot"); d.style.background = color; lab.appendChild(d); }
  lab.appendChild(document.createTextNode(label));
  row.appendChild(lab);
  chip(row, "resolved", k.resolved + "/" + k.total + " resolved", null, null, {kind: kind, status: "resolved"});
  if (k.claimed) chip(row, "claimed", k.claimed + " claimed", null, null, {kind: kind, status: "claimed"});
  chip(row, "blocked", blockedCount(kind) + " blocked", null, null, {kind: kind, status: "blocked"});
  if (k.outOfScope) chip(row, "oos", k.outOfScope + " out of scope", null, null, {kind: kind, status: "out_of_scope"});
  return row;
}

function frontierSplit() {
  var f = {afk: 0, hitl: 0, total: 0};
  S.nodes.forEach(function(x) { if (x.status === "frontier") { f.total++; if (x.afk) f.afk++; else f.hitl++; } });
  return f;
}
function blockedCount(kind) { var n = 0; S.nodes.forEach(function(x) { if (x.status === "blocked" && (!kind || (x.kind || "decision") === kind)) n++; }); return n; }
