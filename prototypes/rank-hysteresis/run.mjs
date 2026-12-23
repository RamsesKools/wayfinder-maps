// PROTOTYPE (#136): the shipped flowchart (left) and the same with hysteresis.patch (right), on one morphing map.
//   node prototypes/rank-hysteresis/run.mjs           serve both, then type a step number to apply it
//   node prototypes/rank-hysteresis/run.mjs record    write the GIF and the numbers
// record needs ffmpeg, and playwright-core and its Chromium headless shell; start it from a directory that has playwright-core.
import {execFileSync, spawn} from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rank-hysteresis-"));
const map = path.join(tmp, "map");
const record = process.argv[2] === "record";
const PORTS = [Number(process.env.PORT || 7861)];
PORTS.push(PORTS[0] + 1);
const STEPS = ["start", "add #90 and #91", "add three links", "remove #60>#61 and #63's blockers", "delete #42", "delete #53, add #92"];
const run = (cmd, args, opts) => execFileSync(cmd, args, {cwd: ROOT, stdio: "inherit", ...opts});
const py = (script, ...args) => run("python3", ["-I", path.join(HERE, script), ...args]);

py("genmap.py", map);
run("go", ["build", "-o", path.join(tmp, "wm"), "./cmd/wayfinder-maps"]);
// The server serves each variant's frontend from its own copy of web/.
const webs = ["without", "with"].map((name) => {
  const web = path.join(tmp, name);
  fs.cpSync(path.join(ROOT, "cmd/wayfinder-maps/web"), web, {recursive: true});
  if (name === "with") run("patch", ["-s", path.join(web, "js/flowlayout.js"), path.join(HERE, "hysteresis.patch")]);
  if (record) { // the morph plays 5x slower, as in the research report
    const draw = path.join(web, "js/drawflow.js"), src = fs.readFileSync(draw, "utf8");
    fs.writeFileSync(draw, src.replace("var MORPH = 0.6;", "var MORPH = 3;"));
  }
  return web;
});
const servers = webs.map((web, i) => spawn(path.join(tmp, "wm"), ["serve", map], {
  stdio: ["ignore", "ignore", "inherit"],
  env: {...process.env, HOME: fs.mkdtempSync(path.join(tmp, "home-")), PORT: String(PORTS[i]), WAYFINDER_DEV: web},
}));
process.on("exit", () => servers.forEach((s) => s.kill()));
const urls = PORTS.map((p) => `http://localhost:${p}/`);
await new Promise((r) => setTimeout(r, 1500));
if (servers.some((s) => s.exitCode !== null)) throw new Error("a server did not start, set PORT to a free pair");
for (const u of urls) await fetch(u + "api/settings", {method: "POST", headers: {"X-Wayfinder": "1"}, body: JSON.stringify({style: "flowchart", updateCheck: false})});

if (!record) {
  console.log(`without: ${urls[0]}\nwith:    ${urls[1]}\nType 1 to 5 to apply a step, r to reset the map (then reload both pages), q to quit.`);
  for await (const line of readline.createInterface({input: process.stdin})) {
    if (line === "q") break;
    if (line === "r") py("genmap.py", map);
    else if (/^[1-5]$/.test(line)) py("morph.py", map, line);
  }
  process.exit(0);
}

const {chromium} = createRequire(process.cwd() + "/")("playwright-core");
const cache = path.join(os.homedir(), "Library/Caches/ms-playwright");
const shell = fs.readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell")).sort().pop();
const exe = path.join(cache, shell, "chrome-headless-shell-mac-arm64/chrome-headless-shell");
const browser = await chromium.launch({executablePath: exe});
const PANE = {w: 1200, h: 620}, BAR = 48;
const out = path.join(tmp, "out");
fs.mkdirSync(path.join(out, "frames"), {recursive: true});

async function open(dir) {
  py("genmap.py", map);
  const page = await browser.newPage({viewport: {width: PANE.w * 2 + 4, height: PANE.h + BAR}});
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  // Version polls wait at the gate, so both panes see a step at the same moment.
  const gate = {wait: null};
  await page.route("**/api/version*", async (route) => { await gate.wait; await route.continue(); });
  await page.setContent(`<body style="margin:0;background:#000;font:600 20px system-ui;color:#fff;display:grid;grid-template-columns:${PANE.w}px ${PANE.w}px;column-gap:4px">
    <div style="height:${BAR}px;line-height:${BAR}px;padding-left:16px">without hysteresis</div><div style="line-height:${BAR}px;padding-left:16px">with hysteresis <span id="step" style="float:right;margin-right:16px"></span></div>
    ${urls.map((u) => `<iframe src="${u}" style="border:0;width:${PANE.w}px;height:${PANE.h}px"></iframe>`).join("")}</body>`);
  await page.waitForTimeout(5000);
  const panes = urls.map((u) => page.frames().find((f) => f.url().startsWith(u)));
  // Only the map: the viewer's chrome would cover half of each pane.
  for (const f of panes) await f.addStyleTag({content: "body > *:not(canvas) { display: none !important }"});
  return {page, gate, panes};
}

const snapshot = (pane) => pane.evaluate(async () => {
  const {S} = await import("/js/state.js");
  const f = S.flow;
  return {
    boxes: Object.fromEntries(f.nodes.map((b) => [b.num, {x: b.x, y: b.y}])),
    ranks: Object.fromEntries(Object.entries(f.seed).filter(([id]) => /^\d+$/.test(id)).map(([id, s]) => [id, s.l])),
    bbox: f.bbox,
  };
});

async function walk(s, each) {
  const shots = [await Promise.all(s.panes.map(snapshot))];
  for (let step = 1; step <= 5; step++) {
    let release;
    s.gate.wait = new Promise((r) => { release = r; });
    py("morph.py", map, String(step));
    await s.page.waitForTimeout(2000);
    await each(step);
    release();
    await s.page.waitForTimeout(5000);
    shots.push(await Promise.all(s.panes.map(snapshot)));
  }
  return shots;
}

// A first pass finds the one camera that fits every step of both panes.
let s = await open();
const dry = await walk(s, async () => {});
await s.page.close();
const boxes = dry.flat().map((d) => d.bbox);
const x0 = Math.min(...boxes.map((b) => b.x)), x1 = Math.max(...boxes.map((b) => b.x + b.w));
const y0 = Math.min(...boxes.map((b) => b.y)), y1 = Math.max(...boxes.map((b) => b.y + b.h));
const scale = Math.min((PANE.w - 20) / (x1 - x0), (PANE.h - 20) / (y1 - y0));
const cam = {s: scale, x: 10 - x0 * scale, y: (PANE.h - (y0 + y1) * scale) / 2};
console.log("map area", Math.round(x1 - x0), "x", Math.round(y1 - y0), "zoom", scale.toFixed(3));

s = await open();
for (const f of s.panes) await f.evaluate(async (c) => { const {S} = await import("/js/state.js"); S.cam = {...c}; S.goal = {...c}; }, cam);
const label = (step) => s.page.evaluate((t) => { document.getElementById("step").textContent = t; }, step ? `step ${step}: ${STEPS[step]}` : STEPS[0]);
await label(0);
await s.page.waitForTimeout(500);
const cdp = await s.page.context().newCDPSession(s.page);
const frames = [];
cdp.on("Page.screencastFrame", (f) => {
  fs.writeFileSync(path.join(out, "frames", `${frames.length}.jpg`), Buffer.from(f.data, "base64"));
  frames.push(f.metadata.timestamp);
  cdp.send("Page.screencastFrameAck", {sessionId: f.sessionId}).catch(() => {});
});
await cdp.send("Page.startScreencast", {format: "jpeg", quality: 90});
await s.page.screenshot({path: path.join(out, "step0.png")});
await s.page.waitForTimeout(1500);
const shots = await walk(s, async (step) => {
  if (step > 1) await s.page.screenshot({path: path.join(out, `step${step - 1}.png`)});
  await label(step);
});
await s.page.screenshot({path: path.join(out, "step5.png")});
await cdp.send("Page.stopScreencast");

// Fresh load of the final map, to see how far the sticky ranks drifted.
const fresh = [];
for (const url of urls) {
  const page = await browser.newPage({viewport: {width: PANE.w, height: PANE.h}});
  await page.goto(url);
  await page.waitForTimeout(4000);
  fresh.push(await snapshot(page.mainFrame()));
  await page.close();
}
await browser.close();

const stats = ["without", "with"].map((name, v) => {
  const steps = shots.slice(1).map((now, i) => {
    const a = shots[i][v].boxes, b = now[v].boxes;
    const moves = Object.keys(b).filter((n) => a[n]).map((n) => ({num: +n, d: Math.hypot(b[n].x - a[n].x, b[n].y - a[n].y), dx: Math.abs(b[n].x - a[n].x)}));
    const worst = moves.reduce((w, m) => (m.d > w.d ? m : w));
    return {step: i + 1, survivors: moves.length, moved: moves.filter((m) => m.d > 1).length, changedRank: moves.filter((m) => m.dx > 1).length,
      mean: Math.round(moves.reduce((t, m) => t + m.d, 0) / moves.length), worst: Math.round(worst.d), worstTicket: worst.num};
  });
  const end = shots[5][v], truth = fresh[v].ranks;
  const extra = Object.keys(truth).map((n) => ({num: +n, by: end.ranks[n] - truth[n]})).filter((e) => e.by);
  return {name, steps, drift: {tickets: Object.keys(truth).length, drifted: extra.length, total: extra.reduce((t, e) => t + e.by, 0),
    max: Math.max(0, ...extra.map((e) => e.by)), columns: 1 + Math.max(...Object.values(end.ranks)), freshColumns: 1 + Math.max(...Object.values(truth)), extra}};
});
fs.writeFileSync(path.join(out, "stats.json"), JSON.stringify(stats, null, 1));
for (const v of stats) { console.log(v.name); console.table(v.steps); console.log("drift", JSON.stringify(v.drift)); }

const list = frames.map((t, i) => `file 'frames/${i}.jpg'\nduration ${((frames[i + 1] ?? t + 2) - t).toFixed(3)}`);
fs.writeFileSync(path.join(out, "list.txt"), list.join("\n") + `\nfile 'frames/${frames.length - 1}.jpg'\n`);
run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(out, "list.txt"), "-vf",
  "fps=5,scale=1600:-1:flags=lanczos,mpdecimate=hi=1536:lo=640:frac=0.2,split[a][b];[a]palettegen=max_colors=48:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle",
  "-fps_mode", "vfr", "-loop", "0", path.join(out, "rank-hysteresis.gif")]);
console.log("output in", out, (fs.statSync(path.join(out, "rank-hysteresis.gif")).size / 1e6).toFixed(2), "MB");
process.exit(0);
