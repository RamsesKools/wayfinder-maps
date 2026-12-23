// Renders a map to one static SVG with the viewer's own layout and painters.
// `wayfinder-maps export --format svg` runs it outside a browser (see svg.go).
import {S, setContext} from "./state.js";
import {layout} from "./layout.js";
import {setupEndpoints} from "./endpoints.js";
import {setupFog} from "./fog.js";
import {arrangeFlow} from "./drawflow.js";
import {initStars} from "./drawstarmap.js";
import {painter} from "./draw.js";
import {SvgCanvas, escapeXml} from "./svgcanvas.js";
import {statusBar} from "./svgstatus.js";

var MARGIN = 28;

// renderSVG takes the graph of /api/graph and {style, theme, compass, statusBar}.
export function renderSVG(graph, opts) {
  var flow = opts.style === "flowchart", light = opts.theme === "light";
  var nodes = (graph.nodes || []).map(function(n) { return Object.assign({}, n); }).sort(function(a, b) { return a.num - b.num; });
  Object.assign(S, {graph: graph, nodes: nodes, edges: (graph.edges || []).map(function(e) { return Object.assign({}, e); }), byNum: {},
    style: opts.style, drawn: opts.style, theme: opts.theme, light: light, freeze: true, stableLayout: false, selected: null, category: null,
    clock: 0, mapAlpha: 1, flow: null, shown: null, morph: null, startPt: null, goalPt: null, fogPts: [],
    cam: {x: 0, y: 0, s: 1}, ec: {x: 0, y: 0, s: 1}});
  nodes.forEach(function(n) { S.byNum[n.num] = n; });

  var map = new SvgCanvas("m");
  setContext(map);
  if (flow) {
    S.flowDir = opts.compass;
    arrangeFlow(false);
  } else {
    S.dir = opts.compass;
    layout(); setupEndpoints(); setupFog(); initStars();
  }
  var paint = painter();
  paint.place();
  nodes.forEach(function(n) { n.fa = n.ha = 1; });
  S.edges.forEach(function(e) { e.fa = 1; });
  paint.world(1);
  paint.labels(1);

  var box = map.bounds || {x0: 0, y0: 0, x1: 0, y1: 0};
  var x0 = Math.floor(box.x0) - MARGIN, y0 = Math.floor(box.y0) - MARGIN;
  var mapW = Math.ceil(box.x1) + MARGIN - x0, H = Math.ceil(box.y1) + MARGIN - y0, W = mapW;

  var chrome = new SvgCanvas("s"), bar = null;
  if (opts.statusBar) {
    setContext(chrome);
    bar = statusBar(chrome, graph, nodes, opts.style, light);
    W = Math.max(W, bar.minWidth);
  }
  var back = new SvgCanvas("b");
  setContext(back);
  var height = H + (bar ? bar.height : 0);
  paint.backdrop(W, height);
  if (bar) bar.draw(H, W);

  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + height + '" viewBox="0 0 ' + W + " " + height + '" xml:space="preserve">\n' +
    "<title>" + escapeXml(graph.name || "wayfinder map") + "</title>\n" +
    "<defs>" + map.defs.concat(back.defs, chrome.defs).join("\n") + "</defs>\n" +
    back.body() + "\n" +
    '<g transform="translate(' + (Math.round((W - mapW) / 2) - x0) + " " + -y0 + ')">\n' + map.body() + "\n</g>\n" +
    chrome.body() + (bar ? "\n" : "") + "</svg>\n";
}

export function renderJSON(graphJSON, optsJSON) { return renderSVG(JSON.parse(graphJSON), JSON.parse(optsJSON)); }
