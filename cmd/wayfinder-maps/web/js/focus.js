// The dependency chain around one ticket: everything that transitively blocks it
// and everything it transitively unblocks. DOM-free so the walk is unit-tested.

function walk(next, start) {
  var seen = new Set([start]), stack = [start];
  while (stack.length) {
    var cur = stack.pop();
    (next[cur] || []).forEach(function(m) { if (!seen.has(m)) { seen.add(m); stack.push(m); } });
  }
  return seen;
}

// chain returns the lit nodes (ticket numbers) and edges: an edge is lit only when
// both ends sit in the upstream chain plus the ticket, or both in the downstream one.
export function chain(edges, num) {
  var up = {}, down = {};
  edges.forEach(function(e) {
    (up[e.to] = up[e.to] || []).push(e.from);
    (down[e.from] = down[e.from] || []).push(e.to);
  });
  var u = walk(up, num), d = walk(down, num);
  var nodes = new Set([...u, ...d]), lit = new Set();
  edges.forEach(function(e) {
    if ((u.has(e.from) && u.has(e.to)) || (d.has(e.from) && d.has(e.to))) lit.add(e);
  });
  return {nodes: nodes, edges: lit};
}
