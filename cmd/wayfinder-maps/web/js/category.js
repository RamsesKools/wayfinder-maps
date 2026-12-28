// A category is a set of tickets picked by kind, status and, for frontier, the agent/human split.
// Null fields match anything. DOM-free so it is unit-tested.

export function matchesCategory(n, c) {
  if (c.kind && (n.kind || "decision") !== c.kind) return false;
  if (c.status && n.status !== c.status) return false;
  if (c.afk != null && !!n.afk !== c.afk) return false;
  return true;
}

// isFinished is true for tickets with nothing left to do: resolved, or ruled out of scope.
export function isFinished(n) {
  return n.status === "resolved" || n.status === "out_of_scope";
}

// badgeOf names the icon a ticket carries on the map: "afk", "hitl" or null.
export function badgeOf(n) {
  if (isFinished(n)) return null;
  return n.afk ? "afk" : n.hitlMarked ? "hitl" : null;
}

export function catKey(c) {
  return [c.kind || "", c.status || "", c.afk == null ? "" : String(c.afk)].join("|");
}

export function countCategory(nodes, c) {
  return nodes.filter((n) => matchesCategory(n, c)).length;
}

// litCategory returns the lit nodes (ticket numbers) and edges: an edge lights only when both ends do.
export function litCategory(nodes, edges, c) {
  var lit = new Set(nodes.filter((n) => matchesCategory(n, c)).map((n) => n.num));
  var es = new Set(edges.filter((e) => lit.has(e.from) && lit.has(e.to)));
  return {nodes: lit, edges: es};
}
