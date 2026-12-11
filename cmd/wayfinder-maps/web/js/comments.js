// Text helpers for the ticket panel's GitHub comments.
export function commentCountLabel(n) {
  if (!n) return "";
  return n + (n === 1 ? " comment" : " comments");
}

export function commentDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", {timeZone: "UTC", year: "numeric", month: "short", day: "numeric"});
}
