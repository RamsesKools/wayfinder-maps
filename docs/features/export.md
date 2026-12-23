# Export

`wayfinder-maps export` takes a snapshot of a map, in one of two formats:

| Format | You get | Good for |
|---|---|---|
| [`web`](#static-site) | A small website, still interactive | A website, a docs page, a link you send someone |
| [`svg`](#svg-picture) | One still picture | A slide, a document, a README, an issue |

`--format` is required.
Before v0.48.0 `export <map-dir> <out-dir>` wrote the site: add `--format web` to keep that.

`<map-dir>` is a map (a folder with `map.md` and `tickets/`), like the one `status` and `serve` take.
For a map kept as GitHub issues, [`pull`](pull.md) it first and export the folder it wrote.

## SVG picture

```sh
wayfinder-maps export --format svg [--style starmap|flowchart] [--theme dark|light]
                      [--compass <point>] [--status-bar] <map-dir> <out.svg>
```

| Flag | Values | Default |
|---|---|---|
| `--style` | `starmap`, `flowchart` | `starmap` |
| `--theme` | `dark`, `light` | `dark` |
| `--compass` | star map: `N NE E SE S SW W NW none`, [flowchart](flowchart.md): `E S W N` (see [compass](compass.md)) | `E` |
| `--status-bar` | adds the bottom bar: title, destination, counts, progress and legend | off |

The star map, dark and light, with and without the status bar:

![The dark star map as an SVG, with a status bar](../images/export-starmap-dark.svg)

![The light star map as an SVG](../images/export-starmap-light.svg)

The flowchart:

![The dark flowchart as an SVG, with a status bar](../images/export-flowchart-dark.svg)

![The light flowchart as an SVG](../images/export-flowchart-light.svg)

The picture is drawn by the viewer's own layout and painters, run inside the binary, so it needs no browser and shows what the viewer shows.

- The whole map is in the picture at full size, with nothing selected.
- Your saved [settings](settings.md) are ignored, so the same command gives the same picture on any machine, also in CI.
- Text is drawn with the fonts of whatever opens the file.
  Widths are estimated when the file is made, so a long title can wrap or cut off a little differently than in the viewer.
- It shows ticket titles, the destination and the open questions, never ticket bodies or comments.

## Static site

The same interactive map as in the viewer: click a star, read its ticket, pan, zoom, turn the compass.
But it needs no binary and no server of yours.

![A map exported to a static site, embedded in a web page](../images/demo-page.png)

The [demo](../demo.md) on this site is exactly that: an export of the test fixture map, embedded in this page.

### Export the site

```sh
wayfinder-maps export --format web [--no-comments] <map-dir> <out-dir>
```

`--no-comments` leaves out the text of GitHub comments on tickets, but keeps their counts.

```
site/
  index.html    the viewer page, flagged as static
  style.css
  js/           the viewer modules
  favicon.*
  graph.json    the snapshot of your map
```

### How it works

1. The export reads the map like `serve` does and builds the same graph the viewer normally fetches from the server, ticket text included.
   It writes that to `graph.json`.
2. It copies the viewer files baked into the binary and adds a `<meta name="wayfinder-static">` flag to `index.html`.
3. When the page opens and sees the flag, the viewer loads `graph.json` instead of asking a server, and never polls for changes.
   It hides what needs a server: Open Folder, recent maps, Open from GitHub, Refresh from GitHub, auto-refresh and the back to Maps button.
   The [compass](compass.md) direction, the [flowchart](flowchart.md) style and theme, Freeze nodes and Zoom with buttons are kept in the browser's `localStorage`, and the gh account and update check rows of the [settings menu](settings.md) are hidden.

The `serve` and `app` viewer is unchanged.

### Put it somewhere

#### Host it

Copy the output folder to any static host: GitHub Pages, Netlify, S3, a plain web server.
Link to the folder with a trailing slash (`https://example.com/my-map/`), since the page finds its files by relative path.

Open it over http(s), not by double-clicking `index.html`.
The page loads `graph.json` and ES modules, and browsers block both on `file://`.
For a quick local look, or to share on your network:

```sh
python3 -m http.server -d site
```

#### Embed it in a page

Put the output folder next to your page, or host it separately, and point an iframe at it:

```html
<iframe src="my-map/" style="width:100%;height:600px;border:0" title="My wayfinder map"></iframe>
```

- Add `?zoom=buttons` to the iframe address (`my-map/?zoom=buttons`) to stop scroll-zoom: the wheel then scrolls your page, and zoom goes through the +/- buttons in the bottom right corner, so a reader scrolling past the embed does not zoom the map by accident.
  It overrides the reader's own [Zoom with buttons](settings.md#zoom-with-buttons) setting for that page load without changing it, and `?zoom=wheel` forces scroll-zoom.
- `?freeze=on` and `?compass=S` set Freeze nodes and the compass direction the same way, see [Overrides from the address](settings.md#overrides-from-the-address).
- It works from the same site or a different one.
- A `sandbox` attribute needs `allow-scripts allow-same-origin`, or the viewer cannot load its modules.
- A host that forbids framing (an `X-Frame-Options` or `frame-ancestors` header) blocks it.

#### Presentations and other places

Anything that can show a web page can show the map, by iframe or by link.
For slides, documents and other places that cannot run a web page, export [a picture](#svg-picture).

### Good to know

- The export is a snapshot.
  Re-run it to pick up edits to the map, for example in CI to keep a published copy fresh. This site does that for the demo on every `mkdocs build` (`docs_hooks.py`, which needs Go on the PATH).
- It includes every ticket's text, so only export maps you are happy to publish.
- `<out-dir>` is created if needed and files in it are overwritten.
  It cannot sit inside the map folder.
