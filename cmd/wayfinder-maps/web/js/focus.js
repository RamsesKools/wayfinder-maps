export var FOCUS_MODES = ["off", "full", "direct", "up", "down"];

// The part of the dependency graph lit around one ticket: its blockers and the
// tickets it unblocks, walked transitively or one hop. DOM-free so it is unit-tested.

function walk(next, start) {
  var seen = new Set([start]), stack = [start];
  while (stack.length) {
    var cur = stack.pop();
    (next[cur] || []).forEach(function(m) { if (!seen.has(m)) { seen.add(m); stack.push(m); } });
  }
  return seen;
}

// chain returns the lit nodes (ticket numbers) and edges for mode: full, direct, up or down.
// Full, up and down light an edge only when both ends sit in the same lit side.
export function chain(edges, num, mode) {
  if (mode === "direct") {
    var near = new Set([num]), touch = new Set();
    edges.forEach(function(e) {
      if (e.to === num) { near.add(e.from); touch.add(e); }
      else if (e.from === num) { near.add(e.to); touch.add(e); }
    });
    return {nodes: near, edges: touch};
  }
  var up = {}, down = {};
  edges.forEach(function(e) {
    (up[e.to] = up[e.to] || []).push(e.from);
    (down[e.from] = down[e.from] || []).push(e.to);
  });
  var u = mode === "down" ? new Set([num]) : walk(up, num);
  var d = mode === "up" ? new Set([num]) : walk(down, num);
  var nodes = new Set([...u, ...d]), lit = new Set();
  edges.forEach(function(e) {
    if ((u.has(e.from) && u.has(e.to)) || (d.has(e.from) && d.has(e.to))) lit.add(e);
  });
  return {nodes: nodes, edges: lit};
}
