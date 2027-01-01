// Draws the hand-placed sketches from demo.jsonl: node sketches.mjs <demo.jsonl> <out-dir>
import { readFileSync, writeFileSync } from "node:fs";

const [src, out] = process.argv.slice(2);
const beads = new Map(
  readFileSync(src, "utf8").trim().split("\n").map(JSON.parse)
    .filter(b => b._type === "issue").map(b => [b.id.replace("pantry-", ""), b]),
);
const C = {
  ready: ["#d5eaf8", "#1b72bd"], claimed: ["#fbeccb", "#a96b00"], blocked: ["#f6eeec", "#9a5a55"],
  done: ["#e9f2ed", "#3c7d5c"], off: ["#f4f4f4", "#999999"], plain: ["#ffffff", "#8a8a92"],
};
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const text = (x, y, s, o = "") => `<text x="${x}" y="${y}" ${o}>${esc(s)}</text>`;
const rect = (x, y, w, h, o) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${o}/>`;
const line = (d, dash = "", arrow = true) =>
  `<path d="${d}" fill="none" stroke="#7b8790" stroke-width="1.4" ${dash && `stroke-dasharray="${dash}"`} ${arrow ? 'marker-end="url(#a)"' : ""}/>`;
const curve = (x1, y1, x2, y2) => `M${x1} ${y1}C${x1 + 24} ${y1} ${x2 - 24} ${y2} ${x2} ${y2}`;

function node(id, x, y, state, w = 150) {
  const [fill, stroke] = C[state], title = beads.get(id).title;
  return rect(x, y, w, 40, `rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${state === "ready" ? 3 : 1.5}"`)
    + text(x + w / 2, y + 15, id, `text-anchor="middle" font-size="10" fill="${stroke}"`)
    + text(x + w / 2, y + 30, title.length > 25 ? title.slice(0, 23) + "..." : title, 'text-anchor="middle"');
}
function bar(x, y, w, done, total) {
  return rect(x, y, w, 6, 'rx="3" fill="#e4e4e4"') + rect(x, y, (w * done) / total, 6, 'rx="3" fill="#3c7d5c"');
}
const closed = ids => ids.filter(i => beads.get(i).status === "closed").length;
const kids = root => [...beads.keys()].filter(i => i.startsWith(root + "."));
const steps = [...beads].filter(([, b]) => b.dependencies?.some(d => d.type === "parent-child" && d.depends_on_id === "pantry-mol-0s2")).map(([i]) => i);

function save(name, w, h, body, bg = "#fbfaf7", ink = "#1d1d1f") {
  writeFileSync(`${out}/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="system-ui,sans-serif" font-size="12" fill="${ink}">
<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#7b8790"/></marker></defs>
${rect(0, 0, w, h, `fill="${bg}"`)}${body}</svg>\n`);
}
const title = s => text(16, 24, "Sketch: " + s, 'font-size="14" font-weight="600"');
const group = (x, y, w, h, id, note) =>
  rect(x, y, w, h, 'rx="12" fill="#2558d9" fill-opacity=".04" stroke="#2558d9" stroke-opacity=".5" stroke-dasharray="6 4"')
  + text(x + 12, y + 18, `${id}  ${beads.get(id).title}`, 'font-weight="600" fill="#2558d9"')
  + text(x + w - 12, y + 18, note, 'text-anchor="end" font-size="11" fill="#63636b"');

{ const all = kids("8bg");
  save("sketch-containers", 960, 370, title("parents as boxes around their children")
    + group(16, 40, 760, 312, "8bg", `${closed(all)} of ${all.length} closed`) + bar(30, 68, 200, closed(all), all.length)
    + group(396, 184, 364, 154, "8bg.4", "blocked by 8bg.3")
    + node("8bg.1", 30, 100, "done") + node("8bg.2", 214, 100, "done") + node("8bg.3", 214, 226, "claimed")
    + node("8bg.4.1", 412, 226, "blocked") + node("8bg.4.2", 594, 226, "blocked") + node("8bg.5", 594, 100, "blocked")
    + node("zof", 800, 226, "blocked", 140)
    + line(curve(180, 120, 214, 120)) + line("M105 140V246H214") + line(curve(364, 246, 396, 246))
    + line(curve(562, 246, 594, 246)) + line("M669 184V140") + line(curve(776, 246, 800, 246))
    + text(488, 292, "blocked only because its parent is", 'text-anchor="middle" font-size="11" fill="#9a5a55"')
    + line("M488 280V268", "2 3")); }

{ const all = kids("8bg");
  const card = (x, y, id, state, done, total, sub) => {
    const [fill, stroke] = C[state];
    return rect(x + 6, y - 6, 240, 82, `rx="10" fill="#fff" stroke="${stroke}" opacity=".5"`)
      + rect(x, y, 240, 82, `rx="10" fill="${fill}" stroke="${stroke}" stroke-width="1.5"`)
      + text(x + 12, y + 20, `+ ${beads.get(id).title}`, 'font-weight="600"')
      + bar(x + 12, y + 32, 216, done, total) + text(x + 12, y + 56, `${done} of ${total} closed`, 'font-size="11"')
      + text(x + 12, y + 72, sub, `font-size="11" fill="${stroke}"`);
  };
  save("sketch-collapsed", 760, 330, title("parents collapsed to one card, click to open")
    + card(30, 56, "8bg", "claimed", closed(all), all.length, "1 in progress, 0 ready steps inside")
    + card(30, 176, "mol-0s2", "ready", closed(steps), steps.length, "1 ready, 1 in progress, 1 open gate")
    + node("zof", 340, 77, "blocked") + line(curve(276, 97, 340, 97))
    + node("6yl", 560, 60, "ready", 180) + node("9vu", 560, 112, "ready", 180) + node("dg0", 560, 164, "claimed", 180)
    + node("66w", 560, 216, "off", 180) + node("3ss", 560, 268, "off", 180)
    + text(30, 310, "Nothing is ready inside the epic: 8bg.4.1 has no blocker of its own, but its parent 8bg.4 is blocked.", 'font-size="11" fill="#63636b"')); }

{ const p = { "8bg.1": [150, 170], "8bg.2": [250, 90], "8bg.3": [300, 200], "8bg.4": [450, 190], "8bg.4.1": [500, 110], "8bg.4.2": [560, 150], "8bg.5": [590, 250], zof: [740, 200] };
  const col = { done: "#6fd6a0", claimed: "#f0b84c", blocked: "#d98a82" };
  const state = i => (beads.get(i).status === "closed" ? "done" : beads.get(i).status === "in_progress" ? "claimed" : "blocked");
  const edge = (a, b) => line(`M${p[a]}L${p[b]}`, beads.get(a).status === "closed" ? "" : "5 4", false);
  save("sketch-starmap", 860, 340, text(16, 24, "Sketch: parents as constellation outlines", 'font-size="14" font-weight="600"')
    + `<path d="M120 170Q140 50 260 60Q420 40 520 80Q640 100 630 260Q610 320 450 270Q300 270 190 240Q110 230 120 170Z" fill="#7ba2ff" fill-opacity=".07" stroke="#7ba2ff" stroke-opacity=".35"/>`
    + `<ellipse cx="505" cy="152" rx="94" ry="66" fill="#7ba2ff" fill-opacity=".1" stroke="#7ba2ff" stroke-opacity=".5"/>`
    + text(200, 300, "Shopping list from recipes (2/7)", 'fill="#9db8ff"') + text(420, 78, "Merge duplicates (0/2)", 'fill="#9db8ff"')
    + edge("8bg.1", "8bg.2") + edge("8bg.1", "8bg.3") + edge("8bg.3", "8bg.4") + edge("8bg.4", "8bg.5") + edge("8bg.4.1", "8bg.4.2") + edge("8bg.5", "zof")
    + Object.entries(p).map(([i, [x, y]]) => `<circle cx="${x}" cy="${y}" r="16" fill="${col[state(i)]}" opacity=".18"/><circle cx="${x}" cy="${y}" r="6" fill="${col[state(i)]}"/>`
      + text(x, y + 28, i, `text-anchor="middle" font-size="11" fill="${col[state(i)]}"`)).join(""),
    "#101018", "#ececf0"); }

{ const gate = (x, y, id, open) => {
    const [fill, stroke] = open ? C.claimed : C.done;
    return `<path d="M${x + 20} ${y}H${x + 90}L${x + 110} ${y + 20}L${x + 90} ${y + 40}H${x + 20}L${x} ${y + 20}Z" fill="${fill}" stroke="${stroke}" stroke-width="1.5" ${open ? 'stroke-dasharray="4 3"' : ""}/>`
      + text(x + 55, y + 18, open ? "waiting: PR" : "approved", 'text-anchor="middle"')
      + text(x + 55, y + 32, id, `text-anchor="middle" font-size="10" fill="${stroke}"`);
  };
  save("sketch-molecule", 1180, 250, title("a molecule with gates drawn as waits, not work")
    + text(16, 48, `ship-feature: ${closed(steps)} of ${steps.length} closed`) + bar(16, 58, 300, closed(steps), steps.length)
    + node("mol-gtd", 16, 110, "done") + node("mol-wtz", 192, 110, "done") + gate(368, 110, "mol-rz7", false)
    + node("mol-26i", 508, 80, "ready") + node("mol-c45", 508, 150, "claimed") + node("mol-tms", 700, 110, "blocked")
    + node("mol-4p8", 1010, 110, "blocked") + gate(880, 190, "mol-a8w", true)
    + line("M166 130H192") + line("M342 130H368") + line(curve(478, 130, 508, 100)) + line(curve(478, 130, 508, 170))
    + line(curve(658, 100, 700, 130), "5 4") + line(curve(658, 170, 700, 130), "5 4") + line("M850 130H1010", "5 4") + line(curve(990, 210, 1010, 140), "5 4")
    + text(583, 212, "agent-1, you are here", 'text-anchor="middle" font-size="11" fill="#a96b00"')); }

{ const rows = [
    ["8bg", 0, "claimed", "2 of 7 closed"], ["8bg.1", 1, "done", "closed: own lookup table"], ["8bg.2", 1, "done", "closed"],
    ["8bg.3", 1, "claimed", "ben"], ["8bg.4", 1, "blocked", "waits on 8bg.3"], ["8bg.4.1", 2, "blocked", "waits on parent 8bg.4"],
    ["8bg.4.2", 2, "blocked", "waits on 8bg.4.1"], ["8bg.5", 1, "blocked", "waits on 8bg.4"]];
  save("sketch-outline", 760, 290, title("outline with rollups and the reason for each state")
    + rows.map(([id, depth, state, why], n) => {
      const y = 44 + n * 30, x = 20 + depth * 28, [fill, stroke] = C[state];
      return rect(x, y, 740 - x, 25, `rx="5" fill="${fill}"`) + text(x + 10, y + 17, id, `font-size="11" fill="${stroke}"`)
        + text(x + 76, y + 17, beads.get(id).title) + text(728, y + 17, why, `text-anchor="end" font-size="11" fill="${stroke}"`);
    }).join("")); }
