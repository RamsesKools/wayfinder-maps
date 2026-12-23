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

export function catKey(c) {
  return [c.kind || "", c.status || "", c.afk == null ? "" : String(c.afk)].join("|");
}

export function countCategory(nodes, c) {
  return nodes.filter((n) => matchesCategory(n, c)).length;
}

export function frontierSplit(nodes) {
  var f = {afk: 0, hitl: 0, total: 0};
  nodes.forEach(function(x) { if (x.status === "frontier") { f.total++; if (x.afk) f.afk++; else f.hitl++; } });
  return f;
}

export function blockedCount(nodes, kind) {
  return nodes.filter((n) => n.status === "blocked" && (!kind || (n.kind || "decision") === kind)).length;
}

// litCategory returns the lit nodes (ticket numbers) and edges: an edge lights only when both ends do.
export function litCategory(nodes, edges, c) {
  var lit = new Set(nodes.filter((n) => matchesCategory(n, c)).map((n) => n.num));
  var es = new Set(edges.filter((e) => lit.has(e.from) && lit.has(e.to)));
  return {nodes: lit, edges: es};
}
