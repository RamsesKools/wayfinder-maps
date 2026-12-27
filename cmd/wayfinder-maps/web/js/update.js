// What the settings popover says about updates. No DOM.

// describeUpdate takes the server's update info; asked marks an answer to a button
// (check or update), which always speaks, even with the automatic check off.
export function describeUpdate(u, asked) {
  var cur = u.current === "dev" ? "dev" : "v" + u.current;
  var known = !!((asked || u.enabled) && u.latest);
  var offered = known && !!u.canUpdate;
  // Nothing left to install: a restart is all that stands between here and the latest.
  var waiting = !!u.restart && !u.canUpdate;
  var old = known && !!u.outdated && !waiting;
  // A check by hand on the latest release needs no version number twice.
  var d = {version: known && !(asked && !u.outdated) ? cur + " (latest " + u.latest + ")" : cur, old: old, note: "", failed: false, hint: "",
    install: offered ? "Update to " + u.latest : "",
    restart: u.restart ? u.restart + " is installed. " + (u.auto ? "Restarting\u2026" : "Restart wayfinder-maps to use it.") : ""};
  // The command is the way out when there is no button, or the button failed.
  if (old && u.hint && (!offered || u.error)) d.hint = "Update: " + u.hint;
  if (!asked) return d;
  d.failed = !!u.error;
  // The server offers an update beside an error only when installing it is what failed.
  if (u.error) d.note = (u.canUpdate ? "Update failed: " : "Could not check: ") + u.error;
  else if (!waiting) d.note = old ? "A newer version is available." : "You're on the latest version.";
  return d;
}
