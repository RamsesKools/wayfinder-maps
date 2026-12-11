// A category is a set of tickets picked by kind, status and, for frontier, the agent/human split.
// Null fields match anything. DOM-free so it is unit-tested.

export function matchesCategory(n, c) {
  if (c.kind && (n.kind || "decision") !== c.kind) return false;
  if (c.status && n.status !== c.status) return false;
  if (c.afk != null && !!n.afk !== c.afk) return false;
  return true;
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
