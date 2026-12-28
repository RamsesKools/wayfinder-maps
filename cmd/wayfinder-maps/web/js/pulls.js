// Pulls of an open mirrored map, by button or in the background: when a
// background check is due and what each pull may put in the status line. No DOM.
import {readEvents, progressText} from "./sse.js";

// On GitHub a check is one request costing 3 of 5,000 GraphQL points an hour, so
// once a minute spends under 4% of them per open map.
export const PROBE_MS = 60000;

function errText(m) { return (m || "Refresh failed").replace(/^wayfinder-pull: /, ""); }

// createPulls takes fetch, status(kind, text), busy(bool) to hold the button,
// live(effort), refresh(effort) to reload the graph, and later(fn, ms).
export function createPulls(d) {
  var presses = 0, held = new Set(), broken = false, shown = "";
  function status(kind, text) { shown = kind; d.status(kind, text); }

  // run pulls effort. In the background it stays silent unless there is
  // something to pull, and reports a failure once until a pull works again.
  function run(effort, background) {
    if (!background) { presses++; held.add(effort); d.busy(true); status("run", progressText(0, 0)); }
    var mine = presses;
    // A button press takes the status line over from a background pull.
    var owns = function() { return d.live(effort) && mine === presses && !(background && held.has(effort)); };
    var failed = false, done = null, total = 0;
    function fail(message) {
      failed = true;
      if (!owns()) return;
      if (!(background && broken)) status("err", errText(message));
      broken = true;
    }
    function onEvent(ev) {
      if (ev.event === "error") fail(ev.data.message);
      else if (ev.event === "done") done = ev.data;
      else if (ev.event === "progress") {
        total = ev.data.total;
        // Zero batches is the stream opening; in the background that may end with nothing to pull.
        if (owns() && !(background && (broken || !ev.data.batches))) status("run", progressText(ev.data.batch, ev.data.batches));
      }
    }
    function succeed() {
      broken = false;
      status("done", "Refreshed " + total + " items");
      d.later(function() { if (owns() && shown === "done") status("", ""); }, 5000);
    }
    var url = (background ? "/api/autorefresh" : "/api/pull") + "?effort=" + encodeURIComponent(effort);
    return d.fetch(url, {method: "POST", headers: {"X-Wayfinder": "1"}})
      .then(function(r) {
        if (!r.ok) return r.text().then(function(t) { throw new Error(t.trim()); });
        return readEvents(r, onEvent);
      })
      .then(function() {
        if (failed) return;
        if (!done) throw new Error("Refresh ended without finishing");
        if (background && !done.pulled) {
          if (broken && owns()) { broken = false; status("", ""); }
          return;
        }
        return d.refresh(effort).then(function() { if (owns()) succeed(); });
      })
      .catch(function(e) { fail(e.message); })
      .then(function() {
        if (background) return;
        held.delete(effort);
        if (!Array.from(held).some(d.live)) d.busy(false);
      });
  }

  // reset clears the status line for a newly opened map; pulls still running lose it.
  function reset() { presses++; broken = false; status("", ""); }

  // pulling reports whether a button pull of effort is still running.
  function pulling(effort) { return held.has(effort); }

  return {run: run, reset: reset, pulling: pulling};
}

// schedule returns a tick that runs a check when one is due: at once for a newly
// opened map, then every PROBE_MS. target() is the map to check now, or null.
export function schedule(d) {
  var last = null, at = 0, running = false;
  function free() { running = false; }
  return function() {
    var effort = d.target();
    if (!effort || running || (effort === last && d.now() - at < PROBE_MS)) return;
    last = effort; at = d.now(); running = true;
    d.run(effort).then(free, free);
  };
}
