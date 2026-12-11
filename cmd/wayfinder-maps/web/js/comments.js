// Text helpers for the ticket panel's GitHub comments.
export function commentCountLabel(n) {
  if (!n) return "";
  return n + (n === 1 ? " comment" : " comments");
}

export function commentDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", {timeZone: "UTC", year: "numeric", month: "short", day: "numeric"});
}

export function commentToggleLabel(expanded) {
  return expanded ? "Collapse comment" : "Expand comment";
}

// commentPreview is the body's first non-blank line as plain text.
export function commentPreview(body) {
  var line = (body || "").split("\n").find(function(l) { return l.trim() !== ""; }) || "";
  return line.trim()
    .replace(/^(#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)/, "")
    .replace(/\*\*|`/g, "");
}
