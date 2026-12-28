# Viewer tests

Unit tests for the viewer's JavaScript in `../web/js/`, also run by the `frontend` CI job.

```sh
node --test cmd/wayfinder-maps/webtests/*.test.mjs
```

## Setup

- Only `node:test` and `node:assert/strict`: no npm packages, no build step.
- Tests import the same modules the browser loads; `../package.json` marks them as ES modules.
- Keep tests out of `web/`: `//go:embed web` ships everything in there.

## Structure

- One `<module>.test.mjs` per module or feature.
- Name a test after the behaviour, like `a lone ticket lights only itself`.
- Test what a module exports, not its internals.
- Build small fixtures inside the test file, like `node(num, blockers)`.
- Shared maps go in `testdata/`.

## Making code testable

In order of preference:

1. Write a pure module: data in, data out (`columns.js`, `flowlayout.js`).
2. Inject the outside world, like `fetch` and timers in `pulls.test.mjs` or storage in `static.test.mjs`.
3. Stub as little of the DOM as possible, then `await import` the module, as in `layout.test.mjs`.

## Test data

`testdata/*.json` holds snapshots of `/api/graph`, trimmed to `name`, `nodes` and `fog`.
Refresh them when a field the viewer uses changes.

- Only public or synthetic maps, never a work map.
- `implement-demo.json` comes from `internal/wayfinder/testdata/implement-demo`.
- `docs-site-search.json` is a synthetic 46 ticket map with no source in the repo, so edit the JSON itself.

To make one, serve a map and trim the response (match the port if you set `PORT`):

```sh
go run ./cmd/wayfinder-maps serve   # in another terminal
curl -sfG http://localhost:7777/api/graph --data-urlencode "effort=<absolute map dir>" |
  jq '{name, nodes: [.nodes[] | {num, title, type, kind, status, afk, hitlMarked, blockers: (.blockers // [])}], fog: (.fog // [])}'
```

The server sends `null` for empty lists and this turns them into `[]`, so cover `null` in the test itself.

## What to test

| Change | Test |
|---|---|
| Module logic | its behaviour, in that module's test file |
| Bug fix | a test that fails without the fix |
| Viewer setting | defaults and round-trip in `static.test.mjs`, plus `TestSettingsEndpoint` in Go (see [AGENTS.md](../../../AGENTS.md)) |
| Element that needs the server | its `data-server-only` mark in `index.test.mjs` |
| Layout | properties that hold for any map, see below |

After writing a test, break the code once and check that it fails.

### Layouts

Assert what must always be true instead of pinning coordinates.
Cover `testdata/`, random DAGs and edge cases (empty, nothing linked, cycles, unknown blockers), in every direction.
Seed the random input, so a failure repeats.

`flowlayout.test.mjs` checks:

- all numbers are finite and no boxes overlap
- tickets sit at their dependency depth
- routes are orthogonal, connect the right boxes and cross none
- unrelated routes never share a line
- `bbox` is tight
- the same input gives the same output
- relayout from the previous result keeps the order

## Not covered here

Painting, clicks, camera and looks: check those in a headless browser and put screenshots in the PR, no pixel diffs.
