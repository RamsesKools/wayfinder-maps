// The slide-in ticket detail panel: header, status chips, rendered markdown
// body, and cross-ticket links that jump the star-map to another node.
import {S} from "./state.js";
import {el, pad2, glyphSvg} from "./util.js";
import {GLYPH, AFKCOL, HITLCOL} from "./theme.js";
import {mdToHtml} from "./markdown.js";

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

function prChip(url) {
  var m = url.match(/\/pull\/(\d+)/);
  var a = el("a", "c pr", m ? "PR #" + m[1] : "PR");
  a.href = url; a.target = "_blank"; a.rel = "noopener"; a.title = url;
  return a;
}

export function fillPanel(n) {
  var p = document.getElementById("panel");
  var h = p.querySelector("h2"); h.innerHTML = ""; h.appendChild(el("span", "num", pad2(n.num))); h.appendChild(document.createTextNode(n.title));
  var meta = p.querySelector(".meta"); meta.innerHTML = "";
  meta.appendChild(el("span", "c " + (n.status === "out_of_scope" ? "oos" : n.status), n.status.replace(/_/g, " ")));
  if (n.type) meta.appendChild(el("span", "c type" + (n.kind === "implement" ? " impl" : ""), n.type));
  if (n.status === "frontier") {
    var who = el("span", "c who");
    who.appendChild(glyphSvg(n.afk ? GLYPH.afk : GLYPH.hitl, n.afk ? AFKCOL : HITLCOL));
    who.appendChild(document.createTextNode(n.afk ? "agent can take" : "needs you"));
    meta.appendChild(who);
  }
  if (n.pr) meta.appendChild(prChip(n.pr));
  if (n.undermined) meta.appendChild(el("span", "c undermined", "undermined"));
  if ((n.blockers || []).length) meta.appendChild(edgeRow("blocked by", n.blockers));
  var blocks = S.nodes.filter(function(o) { return (o.blockers || []).indexOf(n.num) >= 0; })
                      .map(function(o) { return o.num; });
  if (blocks.length) meta.appendChild(edgeRow("blocks", blocks));
  p.querySelector(".md").innerHTML = mdToHtml(n.body);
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
  document.body.classList.toggle("panelopen", !f && !!S.selected);
  pfold.setAttribute("aria-expanded", String(!f));
  pfold.setAttribute("aria-label", f ? "Unfold ticket panel" : "Fold ticket panel");
}

export function openPanel(n) {
  S.selected = n;
  fillPanel(n); panel.classList.add("open"); setFolded(false); place(n);
}

export function closePanel() {
  S.selected = null;
  setFolded(false);
  panel.classList.remove("open");
}

document.querySelector("#panel .x").onclick = closePanel;
pfold.onclick = function() { if (!S.selected) return; setFolded(!folded); place(S.selected); };

// The native window drops target=_blank navigations (window.open yields null),
// so hand the URL to the server, which opens the default browser.
function openExternal(url) {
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
