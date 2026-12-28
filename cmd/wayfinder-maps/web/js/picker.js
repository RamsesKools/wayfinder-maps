// The splash's map picker: a GitHub / Azure DevOps switch above a repo (or
// project) combo box, map dropdown and the pull that mirrors the chosen map
// into the user cache dir.
import {el, linkOut} from "./util.js";
import {S} from "./state.js";
import {gateFor, mapLabel, preselect, orgListed, filterRepos, stepIndex, pickAccount, inFolders} from "./pick.js";
import {menu} from "./menu.js";
import {readEvents, progressText} from "./sse.js";
import {tracker} from "./tracker.js";
import {save, onSaved} from "./settings.js";

var H = {headers: {"X-Wayfinder": "1"}};

// What the two trackers differ in. complete matches typed text worth scanning.
var TRACKERS = {
  github: {
    api: "/api/github", cli: "gh", complete: /^\S+\/\S+$|github\.com/,
    placeholder: "owner/repo or GitHub URL", label: "GitHub repository",
    list: "Show recent repositories", none: "No recent repos yet. Paste one above."
  },
  "azure-devops": {
    api: "/api/azure", cli: "az", complete: /(dev\.azure\.com|visualstudio\.com)\/|^[^\/]+\/[^\/]+$/,
    placeholder: "Project or map URL", label: "Azure DevOps project or map URL",
    list: "Show projects", none: "No projects yet. Paste a URL above."
  }
};

// Each tracker keeps what was typed and found, so switching back and forth loses nothing.
function newSide(key) {
  return {key: key, input: "", status: undefined, gate: {ok: false}, account: "", picked: "", maps: [], repos: [], pick: null, repo: "", typed: null, scan: 0, check: 0, listing: 0, stat: ["", ""]};
}
var sides = {github: newSide("github"), "azure-devops": newSide("azure-devops")};
var side = sides.github, busy = false, hi = -1;
var openMap = function() {};
var repoMenu, mapMenu;
var $ = function(id) { return document.getElementById(id); };

function getJSON(url) {
  return fetch(url, H).then(function(r) {
    if (!r.ok) return r.text().then(function(t) { throw new Error(t.trim() || "Request failed"); });
    return r.json();
  });
}

// setStat keeps a side's status line, which shows while that side does.
function setStat(of, kind, text) {
  of.stat = [kind, text || ""];
  if (of === side) renderStat();
}

function renderStat() {
  var s = $("pickstat"), kind = side.stat[0], text = side.stat[1];
  s.hidden = !kind; s.className = kind; s.title = text;
  s.querySelector(".txt").textContent = text;
}

function sync() {
  var ok = side.gate.ok, off = !ok || busy, t = TRACKERS[side.key];
  $("pick").classList.toggle("off", !ok);
  $("pickrepo").disabled = off;
  $("pickrepobtn").disabled = off;
  $("pickmapbtn").disabled = off || !side.maps.length;
  $("pickopen").disabled = off || !side.pick;
  $("pickopen").textContent = "Open from " + tracker(side.key).name;
  $("picktabs").querySelectorAll("button").forEach(function(b) {
    b.disabled = busy; b.setAttribute("aria-pressed", b.dataset.tracker === side.key);
  });
  var repo = $("pickrepo");
  repo.placeholder = t.placeholder; repo.setAttribute("aria-label", t.label);
  $("pickrepobtn").setAttribute("aria-label", t.list);
  var b = $("pickmapbtn");
  b.textContent = side.pick ? mapLabel(side.pick) : (side.maps.length ? "Choose a map…" : "No map to choose yet");
  b.classList.toggle("closed", !!(side.pick && side.pick.closed));
  $("pickfolder").hidden = side.key !== "azure-devops";
}

function renderStatus() {
  var box = $("pickstatus"), s = side.status, gate = side.gate;
  box.innerHTML = "";
  if (s === undefined) { box.className = ""; box.textContent = "Checking " + TRACKERS[side.key].cli + "…"; return; }
  if (!gate.ok) {
    box.className = "hint";
    box.appendChild(document.createTextNode(gate.hint));
    if (gate.link) {
      var a = el("a", null, gate.link); linkOut(a, gate.link);
      box.appendChild(document.createTextNode(" "));
      box.appendChild(a);
      box.appendChild(document.createTextNode(gate.then));
    }
    return;
  }
  box.className = "";
  if (!s.account) { box.textContent = "Signed in."; box.appendChild(accountHelp(side.key, s.configDir)); return; }
  box.appendChild(document.createTextNode("Signed in as "));
  if (side.key === "github" && s.accounts.length > 1) box.appendChild(accountMenu(side));
  else box.appendChild(el("b", null, (side.key === "github" ? "@" : "") + s.account));
  box.appendChild(accountHelp(side.key, s.configDir));
}

// How to add or change an account; a string is prose, a list is a command to copy.
var ACCOUNT_HELP = {
  github: [
    "Add an account:", ["gh auth login"],
    "Change the active one:", ["gh auth switch"],
    "With several accounts, click the name to pick one here, or set gh account in the settings."
  ],
  "azure-devops": [
    "Change the account:", ["az login --allow-no-subscriptions"],
    "Keep a second account apart by signing it in to its own config folder:", ["AZURE_CONFIG_DIR=~/.azure-work az login --allow-no-subscriptions"],
    "Then enter ~/.azure-work as the az config folder below."
  ]
};

function accountHelp(key, configDir) {
  var wrap = el("span", "accthelp");
  var btn = el("button", "help"); btn.type = "button";
  btn.setAttribute("aria-label", "How to add or change the account"); btn.title = btn.getAttribute("aria-label");
  btn.setAttribute("aria-expanded", "false");
  btn.innerHTML = document.querySelector(".help").innerHTML;
  var pop = el("div", "acctpop"); pop.hidden = true;
  ACCOUNT_HELP[key].forEach(function(part, i) {
    // The first az command changes the account of the folder in use.
    var prefix = key === "azure-devops" && i === 1 ? inFolders(configDir) : "";
    pop.appendChild(typeof part === "string" ? el("p", null, part) : el("code", null, prefix + part[0]));
  });
  var m = menu(wrap, btn, pop);
  btn.onclick = m.toggle;
  wrap.appendChild(btn); wrap.appendChild(pop);
  return wrap;
}

function accountMenu(of) {
  var wrap = el("span", null); wrap.id = "ghacctbox";
  var btn = el("button", null, "@" + of.account); btn.id = "ghacct"; btn.type = "button"; btn.title = "Switch gh account";
  btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
  var list = el("div", "picklist"); list.id = "ghacctlist"; list.setAttribute("role", "listbox"); list.hidden = true;
  var m = menu(wrap, btn, list);
  of.status.accounts.forEach(function(a) {
    var row = el("button", "pickopt" + (a === of.account ? " cur" : ""), "@" + a); row.type = "button"; row.setAttribute("role", "option");
    row.onclick = function() {
      m.close();
      if (a === of.account) return;
      of.account = of.picked = a; btn.textContent = "@" + a;
      list.querySelectorAll(".pickopt").forEach(function(r) { r.classList.toggle("cur", r === row); });
      of.repos = []; clearMaps(of); loadRepos(of); if (of.input.trim()) scan(true);
    };
    list.appendChild(row);
  });
  btn.onclick = m.toggle;
  wrap.appendChild(btn); wrap.appendChild(list);
  return wrap;
}

function clearMaps(of) {
  of.maps = []; of.pick = null; of.scan++; of.typed = null; setStat(of, "", "");
  if (of === side) { mapMenu.close(); renderList(); sync(); }
}

function loadRepos(of) {
  if (!of.gate.ok) return;
  var query = of.key === "github" ? "account=" + encodeURIComponent(of.account) : "repo=" + encodeURIComponent(of.repo);
  var n = ++of.listing;
  getJSON(TRACKERS[of.key].api + "/repos?" + query).then(function(repos) {
    if (n !== of.listing) return;
    of.repos = repos; if (of === side && repoMenu.isOpen()) renderRepos($("pickrepo").value);
  }).catch(function() {});
}

// renderRepos fills the repo list with the suggestions matching filter.
function renderRepos(filter) {
  var l = $("pickrepolist"); l.innerHTML = ""; hi = -1;
  var rows = filterRepos(side.repos, filter);
  rows.forEach(function(r) {
    var row = el("button", "pickopt", r); row.type = "button"; row.setAttribute("role", "option");
    row.onclick = function() { pickRepo(r); };
    l.appendChild(row);
  });
  if (!rows.length && !filter.trim()) l.appendChild(el("span", "pickopt none", TRACKERS[side.key].none));
  return rows.length;
}

function setInput(value) { $("pickrepo").value = side.input = value; }

function pickRepo(r) { setInput(r); repoMenu.close(); scan(); }

function highlight(dir) {
  var rows = $("pickrepolist").querySelectorAll("button.pickopt");
  hi = stepIndex(hi, rows.length, dir);
  rows.forEach(function(r, i) { r.classList.toggle("on", i === hi); });
  if (rows[hi]) rows[hi].scrollIntoView({block: "nearest"});
}

// scan lists the maps of the typed repo; a counter drops answers from a repo
// the user has already moved on from.
function scan(force) {
  var of = side, typed = of.input.trim();
  if (force !== true && typed === of.typed) return; // blur and Enter re-fire for text already scanned
  var n = ++of.scan;
  of.typed = typed; of.maps = []; of.pick = null; mapMenu.close(); renderList(); sync();
  if (!typed || !of.gate.ok) { setStat(of, "", ""); return; }
  setStat(of, "run", "Scanning for maps…");
  getJSON(TRACKERS[of.key].api + "/maps?repo=" + encodeURIComponent(typed) + "&account=" + encodeURIComponent(of.account)).then(function(res) {
    if (n !== of.scan) return;
    of.repo = res.repo; of.maps = res.maps; of.pick = preselect(res.maps, res.selected);
    setStat(of, res.maps.length ? "" : "err", res.maps.length ? "" : "No wayfinder maps found in " + res.repo);
    if (of.key === "azure-devops" && !orgListed(of.repos, res.repo)) loadRepos(of);
    if (of === side) { renderList(); sync(); }
  }).catch(function(e) { if (n === of.scan) setStat(of, "err", e.message); });
}

function renderList() {
  var l = $("pickmaplist"); l.innerHTML = "";
  side.maps.forEach(function(m) {
    var row = el("button", "pickm" + (m.closed ? " closed" : "")); row.type = "button"; row.setAttribute("role", "option");
    row.appendChild(el("span", "pickmn", m.title));
    row.appendChild(el("span", "pickmp", m.percent + "%" + (m.closed ? " closed" : "")));
    var bar = el("span", "pickmb"), fill = document.createElement("i"); fill.style.width = m.percent + "%"; bar.appendChild(fill); row.appendChild(bar);
    row.onclick = function() { side.pick = m; mapMenu.close(); sync(); };
    l.appendChild(row);
  });
}

// open shows a map already in the cache at once and has the viewer refresh it
// from its tracker; only a map never opened before is pulled first.
function open() {
  var of = side, m = of.pick; if (!m || busy) return;
  busy = true; sync(); setStat(of, "run", "Opening…");
  var api = TRACKERS[of.key].api, ids = "repo=" + encodeURIComponent(of.repo) + "&map=" + m.number;
  getJSON(api + "/cached?" + ids).catch(function() { return {cached: false}; }).then(function(c) {
    if (c.cached) { setStat(of, "", ""); openMap(c.path, true); return; }
    return pull(of, m, api + "/open?" + ids + "&title=" + encodeURIComponent(m.title) + "&account=" + encodeURIComponent(of.account));
  }).catch(function(e) { setStat(of, "err", e.message); }).then(function() { busy = false; sync(); });
}

function pull(of, m, url) {
  setStat(of, "run", progressText(0, 0));
  var failed = false, path = "";
  return fetch(url, {method: "POST", headers: H.headers}).then(function(r) {
    if (!r.ok) return r.text().then(function(t) { throw new Error(t.trim()); });
    return readEvents(r, function(ev) {
      if (ev.event === "progress") setStat(of, "run", progressText(ev.data.batch, ev.data.batches));
      else if (ev.event === "error") { failed = true; setStat(of, "err", (ev.data.message || "Pull failed")); }
      else if (ev.event === "done") path = ev.data.path;
    });
  }).then(function() {
    if (failed) return;
    if (!path) throw new Error("Pull ended without finishing");
    setStat(of, "", ""); openMap(path, false);
  });
}

// show paints the current side from what it holds, then re-reads its CLI
// status, so logging in or out in a terminal is picked up without a restart.
function show() {
  var of = side;
  repoMenu.close(); mapMenu.close();
  $("pickrepo").value = of.input;
  renderStatus(); renderList(); renderStat(); sync();
  var n = ++of.check;
  getJSON(TRACKERS[of.key].api + "/status").catch(function() { return null; }).then(function(s) {
    if (n !== of.check) return;
    of.status = s; of.gate = gateFor(of.key, s);
    if (of.key === "github" && s && s.loggedIn) {
      var account = pickAccount(s.accounts, of.picked, S.ghAccount, s.account);
      if (account !== of.account) { of.account = account; of.repos = []; clearMaps(of); }
    }
    loadRepos(of);
    if (of !== side) return;
    renderStatus(); sync();
    if (of.gate.ok && of.input.trim() && !of.maps.length) scan(true);
  });
}

export function refreshPicker() {
  side = sides[S.splashTracker] || sides.github;
  if (!busy) setStat(side, "", "");
  show();
}

function choose(key) {
  if (busy || key === side.key) return;
  S.splashTracker = key; save({splashTracker: key});
  side = sides[key];
  show();
}

export function mountPicker(onOpen) {
  openMap = onOpen;
  var repo = $("pickrepo"), timer = null;
  repoMenu = menu($("pickrepobox"), $("pickrepobtn"), $("pickrepolist"));
  mapMenu = menu($("pickmap"), $("pickmapbtn"), $("pickmaplist"));
  // Whatever was found belongs to the old login or extensions.
  onSaved(function(saved) {
    if (saved === "ghAccount") {
      sides.github.picked = "";
      if (side === sides.github && S.screen === "splash") show();
      return;
    }
    var az = sides["azure-devops"];
    clearMaps(az); az.repos = []; az.status = undefined; az.gate = {ok: false}; az.check++; az.listing++;
    if (side === az && S.screen === "splash") show();
  });
  $("picktabs").querySelectorAll("button").forEach(function(b) {
    b.insertAdjacentHTML("afterbegin", tracker(b.dataset.tracker).mark);
    b.onclick = function() { clearTimeout(timer); choose(b.dataset.tracker); };
  });
  $("pickrepobtn").onclick = function() {
    if (repoMenu.isOpen()) return repoMenu.close();
    renderRepos(""); repoMenu.open(); repo.focus();
  };
  $("pickrepolist").onmousedown = function(ev) { ev.preventDefault(); }; // keep focus in the input
  repo.onclick = function() { if (!repo.value.trim() && !repoMenu.isOpen()) { renderRepos(""); repoMenu.open(); } };
  // Blur fires "change"; typing or pasting a full repo scans after a short
  // pause, so no explicit submit is needed.
  repo.onchange = function() { scan(); };
  repo.oninput = function() {
    clearTimeout(timer);
    side.input = repo.value;
    var typed = repo.value.trim().toLowerCase(), n = renderRepos(repo.value);
    // A complete name needs no suggestion, and its list would cover the map box.
    if (n && !(n === 1 && side.repos.some(function(r) { return r.toLowerCase() === typed; }))) repoMenu.open(); else repoMenu.close();
    timer = setTimeout(function() { if (TRACKERS[side.key].complete.test(side.input.trim())) scan(); }, 500);
  };
  repo.onkeydown = function(ev) {
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      if (!repoMenu.isOpen()) { renderRepos(repo.value); repoMenu.open(); }
      highlight(ev.key === "ArrowDown" ? 1 : -1);
    } else if (ev.key === "Enter") {
      clearTimeout(timer);
      var on = $("pickrepolist").querySelector(".pickopt.on");
      if (repoMenu.isOpen() && on) pickRepo(on.textContent); else { repoMenu.close(); scan(true); }
    }
  };
  $("pickmapbtn").onclick = mapMenu.toggle;
  $("pickopen").onclick = open;
  sync();
}
