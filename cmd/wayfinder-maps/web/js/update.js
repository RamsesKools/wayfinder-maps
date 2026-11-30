// What the settings popover says about updates. No DOM.

// describeUpdate takes the server's update info; asked marks a check made by hand,
// which always answers, even with the automatic check off.
export function describeUpdate(u, asked) {
  var cur = u.current === "dev" ? "dev" : "v" + u.current;
  var known = !!((asked || u.enabled) && u.latest);
  var old = known && !!u.outdated;
  // A check by hand on the latest release needs no version number twice.
  var d = {version: known && !(asked && !old) ? cur + " (latest " + u.latest + ")" : cur, old: old, note: "", failed: false, hint: ""};
  if (old && u.hint) d.hint = "Update: " + u.hint;
  if (!asked) return d;
  d.failed = !!u.error;
  if (u.error) d.note = "Could not check: " + u.error;
  else d.note = old ? "A newer version is available." : "You're on the latest version.";
  return d;
}
