// Takes the landing page and README screenshots of the demo map in all four looks.
// Run from a directory with playwright-core installed: node <repo>/scripts/landing-shots.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(`${process.cwd()}/`)("playwright-core");
const repo = fileURLToPath(new URL("..", import.meta.url));
const out = join(repo, "docs/images/landing");
const site = mkdtempSync(join(tmpdir(), "wf-shots-"));
execFileSync("go", ["run", "./cmd/wayfinder-maps", "export", "internal/wayfinder/testdata/implement-demo", site], { cwd: repo, stdio: "inherit" });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  try {
    const body = readFileSync(join(site, path === "/" ? "index.html" : path));
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "text/html" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, done));
const url = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch({ executablePath: process.env.CHROME });
for (const style of ["starmap", "flowchart"]) {
  for (const theme of ["dark", "light"]) {
    const open = async (width, height) => {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
      page.on("pageerror", (e) => { throw e; });
      await page.addInitScript(([s, t]) => {
        localStorage.setItem("wayfinder.style", s);
        localStorage.setItem("wayfinder.theme", t);
      }, [style, theme]);
      await page.goto(url);
      await page.waitForTimeout(4000);
      return page;
    };
    const file = (name) => join(out, `${name}-${style}-${theme}.png`);

    const map = await open(1200, 750);
    await map.screenshot({ path: file("map") });
    await map.evaluate(async () => {
      const { S } = await import("./js/state.js");
      const { openPanel } = await import("./js/panel.js");
      openPanel(S.byNum[7]);
    });
    await map.waitForTimeout(1500);
    const panel = await map.locator("#panel").boundingBox();
    const end = await map.locator("#panel .md > :last-child").boundingBox();
    await map.screenshot({ path: file("ticket"), clip: { ...panel, height: end.y + end.height + 16 - panel.y } });
    await map.close();

    const narrow = await open(520, 750);
    await narrow.locator("#hud").screenshot({ path: file("hud") });
    await narrow.close();
  }
}
await browser.close();
server.close();
rmSync(site, { recursive: true });
