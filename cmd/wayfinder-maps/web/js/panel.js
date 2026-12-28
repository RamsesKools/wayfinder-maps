// The slide-in ticket detail panel: header, status chips, rendered markdown
// body, and cross-ticket links that jump the star-map to another node.
import {badgeOf} from "./category.js";
import {S} from "./state.js";
import {el, pad2, glyphSvg, isWebURL, linkOut, prLabel} from "./util.js";
import {GLYPH} from "./theme.js";
import {mdToHtml} from "./markdown.js";
import {tracker, prTracker} from "./tracker.js";
import {commentCountLabel, commentDate, commentPreview, commentToggleLabel} from "./comments.js";

const CHEVRON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// edgeRow builds one "blocked by" / "blocks" line: a plain label, then one
// pill per ticket number, coloured by that ticket's status, titled with its
// name, and clicking through to it. A number whose ticket is missing from the
// graph (a dangling edge) renders as a red, inert pill.
function edgeRow(label, nums) {
  var row = el("div", "erow");
  row.appendChild(el("span", "elabel", label));
  nums.forEach(function(num) {
    var t = S.byNum[num];
    var cls = t ? (t.status === "out_of_scope" ? "oos" : t.status) : "blocked";
    var a = el("span", "c " + cls + (t ? " tl" : ""), pad2(num));
    if (t) {
      a.title = t.title;
      a.onclick = function() { openPanel(t); };
    }
    row.appendChild(a);
  });
  return row;
}

// issueChip links to the map or a ticket in its tracker; what is "View" or "View map".
function issueChip(url, what) {
  var t = tracker(S.graph.backend), a = el("a", "c ghlink");
  a.innerHTML = t.mark + "<span>" + what + " on " + t.name + "</span>";
  linkOut(a, url); a.title = url;
  return a;
}

function commentChip(n) {
  var clickable = (n.comments || []).length > 0;
  var c = el("span", "c ccount" + (clickable ? " tl" : ""), commentCountLabel(n.commentCount));
  if (clickable) c.onclick = scrollToComments;
  return c;
}

// commentsList is the read-only list under the body: author, date, a link to
// the comment in its tracker, and the body rendered as markdown.
function commentsList(comments) {
  var sec = el("section", "clist");
  sec.appendChild(el("div", "ctitle", commentCountLabel(comments.length)));
  comments.forEach(function(c) {
    var item = el("div", "comment"), head = el("div", "chead");
    var gh = el("a", "cgh");
    var t = tracker(S.graph.backend);
    gh.innerHTML = t.mark;
    linkOut(gh, c.url);
    gh.title = "View comment on " + t.name;
    gh.setAttribute("aria-label", gh.title);
    head.appendChild(gh);
    head.appendChild(el("span", "cauthor", c.author));
    head.appendChild(el("span", "cdate", commentDate(c.createdAt)));
    var toggle = el("button", "ctoggle");
    toggle.type = "button";
    toggle.innerHTML = CHEVRON;
    head.appendChild(toggle);
    head.appendChild(el("div", "cpreview", commentPreview(c.body)));
    item.appendChild(head);
    var body = el("div", "cbody");
    body.innerHTML = mdToHtml(c.body);
    item.appendChild(body);
    setExpanded(item, toggle, true);
    toggle.onclick = function() {
      var expanded = item.classList.contains("collapsed");
      setExpanded(item, toggle, expanded);
      if (!expanded) alignToTop(item);
    };
    sec.appendChild(item);
  });
  return sec;
}

function setExpanded(item, toggle, expanded) {
  item.classList.toggle("collapsed", !expanded);
  toggle.setAttribute("aria-expanded", String(expanded));
  toggle.setAttribute("aria-label", commentToggleLabel(expanded));
  toggle.title = commentToggleLabel(expanded);
}

// alignToTop scrolls the list back so a comment that was read past starts at the top.
function alignToTop(item) {
  var md = document.querySelector("#panel .md");
  var top = item.getBoundingClientRect().top - md.getBoundingClientRect().top;
  if (top < 0) md.scrollTop += top;
}

function scrollToComments() {
  var md = document.querySelector("#panel .md"), sec = md.querySelector(".clist");
  if (!sec) return;
  md.scrollTo({top: sec.getBoundingClientRect().top - md.getBoundingClientRect().top + md.scrollTop, behavior: "smooth"});
}

function prChip(url) {
  var a = el("a", "c pr"), t = prTracker(url);
  if (t) a.innerHTML = t.mark;
  a.appendChild(el("span", null, prLabel(url)));
  linkOut(a, url); a.title = url;
  return a;
}

// fillMapPanel shows the map's prose, with the map issue's link and comments when it is a mirror.
export function fillMapPanel() {
  var g = S.graph, p = document.getElementById("panel");
  var h = p.querySelector("h2"); h.innerHTML = ""; h.textContent = g.name;
  var meta = p.querySelector(".meta"); meta.innerHTML = "";
  if (g.issue) {
    if (g.issue.url) meta.appendChild(issueChip(g.issue.url, "View map"));
    if (g.issue.commentCount) meta.appendChild(commentChip(g.issue));
  }
  var md = p.querySelector(".md");
  md.innerHTML = mdToHtml(g.body || "");
  if (g.issue && (g.issue.comments || []).length) md.appendChild(commentsList(g.issue.comments));
}

export function fillPanel(n) {
  var p = document.getElementById("panel");
  var h = p.querySelector("h2"); h.innerHTML = ""; h.appendChild(el("span", "num", pad2(n.num))); h.appendChild(document.createTextNode(n.title));
  var meta = p.querySelector(".meta"); meta.innerHTML = "";
  meta.appendChild(el("span", "c " + (n.status === "out_of_scope" ? "oos" : n.status), n.status.replace(/_/g, " ")));
  if (n.type) meta.appendChild(el("span", "c type" + (n.kind === "implement" ? " impl" : ""), n.type));
  var badge = badgeOf(n);
  if (n.status === "frontier" || badge) {
    var who = el("span", n.afk ? "c who afk" : "c who");
    if (badge) who.appendChild(glyphSvg(GLYPH[badge], "currentColor"));
    who.appendChild(document.createTextNode(n.status !== "frontier" ? badge.toUpperCase() : n.afk ? "agent can take" : "needs you"));
    meta.appendChild(who);
  }
  if (n.pr) meta.appendChild(prChip(n.pr));
  if (n.issueUrl) meta.appendChild(issueChip(n.issueUrl, "View"));
  if (n.commentCount) meta.appendChild(commentChip(n));
  if (n.undermined) meta.appendChild(el("span", "c undermined", "undermined"));
  if ((n.blockers || []).length) meta.appendChild(edgeRow("blocked by", n.blockers));
  var blocks = S.nodes.filter(function(o) { return (o.blockers || []).indexOf(n.num) >= 0; })
                      .map(function(o) { return o.num; });
  if (blocks.length) meta.appendChild(edgeRow("blocks", blocks));
  var md = p.querySelector(".md");
  md.innerHTML = mdToHtml(n.body);
  if ((n.comments || []).length) md.appendChild(commentsList(n.comments));
}

var panel = document.getElementById("panel"), pfold = document.getElementById("pfold");
var folded = false;

// place eases the camera so the star sits centred in the space the panel leaves free.
function place(n) {
  var pw = folded ? 0 : (panel.offsetWidth || 0), vx = (innerWidth - pw) / 2, vy = innerHeight / 2;
  S.goal.x = vx - n.x * S.goal.s; S.goal.y = vy - n.y * S.goal.s;
}

// A folded panel keeps the ticket selected and its chain lit, but leaves only its tab on screen.
function setFolded(f) {
  folded = f;
  panel.classList.toggle("folded", f);
  document.body.classList.toggle("panelopen", !f && panelShown());
  pfold.setAttribute("aria-expanded", String(!f));
  pfold.setAttribute("aria-label", f ? "Unfold ticket panel" : "Fold ticket panel");
}

function panelShown() { return !!(S.selected || S.mapOpen); }

export function openPanel(n) {
  S.selected = n; S.mapOpen = false;
  fillPanel(n); panel.classList.add("open"); setFolded(false); place(n);
}

// openMapPanel shows the map's panel; toComments then scrolls to its comments.
export function openMapPanel(toComments) {
  S.selected = null; S.mapOpen = true;
  fillMapPanel(); panel.classList.add("open"); setFolded(false);
  if (toComments) scrollToComments();
}

export function closePanel() {
  S.selected = null; S.mapOpen = false;
  setFolded(false);
  panel.classList.remove("open");
}

document.querySelector("#panel .x").onclick = closePanel;
pfold.onclick = function() { if (!panelShown()) return; setFolded(!folded); if (S.selected) place(S.selected); };

// The native window drops target=_blank navigations (window.open yields null),
// so hand the URL to the server, which opens the default browser.
export function openExternal(url) {
  if (!isWebURL(url)) return;
  var w = window.open(url, "_blank");
  if (w) { w.opener = null; return; }
  fetch("/api/open", {method: "POST", headers: {"X-Wayfinder": "1"}, body: url}).catch(function() {});
}
document.getElementById("panel").addEventListener("click", function(ev) {
  var a = ev.target.closest ? ev.target.closest("a[target='_blank']") : null;
  if (a && isWebURL(a.href)) { ev.preventDefault(); openExternal(a.href); }
});
// Cross-ticket links in the rendered body jump the star-map to that node.
document.querySelector("#panel .md").addEventListener("click", function(ev) {
  var a = ev.target.closest ? ev.target.closest("[data-goto]") : null;
  if (a) { ev.preventDefault(); var n = S.byNum[parseInt(a.getAttribute("data-goto"), 10)]; if (n) openPanel(n); }
});
