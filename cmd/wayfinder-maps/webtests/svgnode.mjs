// Renders the {graph, opts} on stdin with Node, for TestSVGMatchesNode in svg_test.go.
import "../svghost.js";
import { readFileSync } from "node:fs";

const { renderSVG } = await import("../web/js/svgexport.js");
const { graph, opts } = JSON.parse(readFileSync(0, "utf8"));
process.stdout.write(renderSVG(graph, opts));
