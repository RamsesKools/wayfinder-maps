// Which map a tab opens on load: sessionStorage holds the tab's own place,
// localStorage the last-opened map. A place is {effort, project}, both "" on the picker.
var TAB = "wayfinder.tabMap", LAST = "wayfinder.lastMap", RUN = "wayfinder.run";

export function sessionStore() {
  try { return sessionStorage; } catch (e) { return null; }
}

// Storage can throw (sandboxed iframes, blocked cookies); nothing is then remembered.
function read(store, key) {
  try { return store.getItem(key); } catch (e) { return null; }
}

function write(store, key, value) {
  try { store.setItem(key, value); } catch (e) {}
}

function readPlace(store, key) {
  try {
    var p = JSON.parse(read(store, key));
    if (typeof p.effort === "string" && typeof p.project === "string") return p;
  } catch (e) {}
  return null;
}

export function createResume(tabStore, sharedStore) {
  // remember records where the tab is; only a map becomes last-opened.
  function remember(place) {
    var p = JSON.stringify({effort: place.effort, project: place.project});
    write(tabStore, TAB, p);
    if (place.effort) write(sharedStore, LAST, p);
  }

  // boot picks the place for a loading page from /api/initial's {effort, project, run}.
  // The path serve was given goes to the first new tab of each run.
  function boot(initial) {
    var own = readPlace(tabStore, TAB);
    if (own) return own;
    var given = {effort: initial.effort, project: initial.project};
    var fresh = (given.effort || given.project) && read(sharedStore, RUN) !== initial.run;
    var place = (!fresh && readPlace(sharedStore, LAST)) || given;
    write(sharedStore, RUN, initial.run);
    // Pinned at once, so a reload before the map has loaded does not move on.
    write(tabStore, TAB, JSON.stringify(place));
    return place;
  }

  return {boot: boot, remember: remember};
}

// watchRun reloads the tab once another serve run answers, such as after an update.
export function watchRun(run, d) {
  var busy = false;
  d.every(function() {
    if (busy) return;
    busy = true;
    d.fetch("/api/initial").then(function(r) { return r.json(); }).then(function(i) {
      busy = false;
      if (i.run && i.run !== run) d.reload();
    }, function() { busy = false; });
  }, 2000);
}
