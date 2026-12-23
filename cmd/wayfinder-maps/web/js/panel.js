// The slide-in ticket detail panel: header, status chips, rendered markdown
// body, and cross-ticket links that jump the star-map to another node.
import {S} from "./state.js";
import {el, pad2, glyphSvg} from "./util.js";
import {GLYPH, palette} from "./theme.js";
import {mdToHtml} from "./markdown.js";
import {commentCountLabel, commentDate, commentPreview, commentToggleLabel} from "./comments.js";

const CHEVRON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const GH_MARK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';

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

function issueChip(url, label) {
  var a = el("a", "c ghlink");
  a.innerHTML = GH_MARK + "<span>" + (label || "View on GitHub") + "</span>";
  a.href = url; a.target = "_blank"; a.rel = "noopener"; a.title = url;
  return a;
}

function commentChip(n) {
  var clickable = (n.comments || []).length > 0;
  var c = el("span", "c ccount" + (clickable ? " tl" : ""), commentCountLabel(n.commentCount));
  if (clickable) c.onclick = scrollToComments;
  return c;
}

// commentsList is the read-only list under the body: author, date, a link to
// the comment on GitHub, and the body rendered as markdown.
function commentsList(comments) {
  var sec = el("section", "clist");
  sec.appendChild(el("div", "ctitle", commentCountLabel(comments.length)));
  comments.forEach(function(c) {
    var item = el("div", "comment"), head = el("div", "chead");
    var gh = el("a", "cgh");
    gh.innerHTML = GH_MARK;
    gh.href = c.url; gh.target = "_blank"; gh.rel = "noopener";
    gh.title = "View comment on GitHub";
    gh.setAttribute("aria-label", "View comment on GitHub");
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
  var m = url.match(/\/pull\/(\d+)/);
  var a = el("a", "c pr", m ? "PR #" + m[1] : "PR");
  a.href = url; a.target = "_blank"; a.rel = "noopener"; a.title = url;
  return a;
}

// fillMapPanel shows the map's prose, with the map issue's link and comments when it is a GitHub mirror.
export function fillMapPanel() {
  var g = S.graph, p = document.getElementById("panel");
  var h = p.querySelector("h2"); h.innerHTML = ""; h.textContent = g.name;
  var meta = p.querySelector(".meta"); meta.innerHTML = "";
  if (g.issue) {
    meta.appendChild(issueChip(g.issue.url, "View map on GitHub"));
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
  if (n.status === "frontier") {
    var who = el("span", "c who");
    who.appendChild(glyphSvg(n.afk ? GLYPH.afk : GLYPH.hitl, n.afk ? palette(S.light).afk : palette(S.light).hitl));
    who.appendChild(document.createTextNode(n.afk ? "agent can take" : "needs you"));
    meta.appendChild(who);
  }
  if (n.pr) meta.appendChild(prChip(n.pr));
  if (n.issueUrl) meta.appendChild(issueChip(n.issueUrl));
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
  var w = window.open(url, "_blank");
  if (w) { w.opener = null; return; }
  fetch("/api/open", {method: "POST", headers: {"X-Wayfinder": "1"}, body: url}).catch(function() {});
}
document.getElementById("panel").addEventListener("click", function(ev) {
  var a = ev.target.closest ? ev.target.closest("a[target='_blank']") : null;
  if (a && /^https?:\/\//.test(a.href)) { ev.preventDefault(); openExternal(a.href); }
});
// Cross-ticket links in the rendered body jump the star-map to that node.
document.querySelector("#panel .md").addEventListener("click", function(ev) {
  var a = ev.target.closest ? ev.target.closest("[data-goto]") : null;
  if (a) { ev.preventDefault(); var n = S.byNum[parseInt(a.getAttribute("data-goto"), 10)]; if (n) openPanel(n); }
});
