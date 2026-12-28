// How a live update folds a ticket's fresh data into the node already on screen. No DOM.

// Everything a ticket can change; the rest of a node is where and how it is drawn.
const FIELDS = ["status", "undermined", "claimedBy", "kind", "pr", "afk", "hitlMarked", "title", "type", "body", "rank", "created", "blockers", "issueUrl", "commentCount", "comments"];

// mergeNode updates old in place and marks a flare when its status changed.
export function mergeNode(old, nn) {
  if (old.status !== nn.status || old.undermined !== nn.undermined) old.flare = 1;
  FIELDS.forEach(function(k) { old[k] = nn[k]; });
  return old;
}
