# Viewer tests

Unit tests for the viewer's JavaScript in `../web/js/`.
CI runs them in the `frontend` job, after a syntax check of every module.

```sh
node --test cmd/wayfinder-maps/webtests/*.test.mjs
```

## Setup

- Only Node's built-in `node:test` and `node:assert/strict`, no npm packages.
- Tests import the modules the browser loads, so there is no build step.
- `../package.json` marks those modules as ES modules for Node.
- Keep tests out of `web/`: `//go:embed web` ships everything in there.

## Structure

- One `<module>.test.mjs` per module or feature.
- Test names are sentences that state the behaviour, for example `a lone ticket lights only itself`.
- Test through what a module exports, not its internals.
- Fixtures used by one file are small builders inside it, like `node(num, blockers)`.
- Shared map fixtures go in `testdata/`.

## Making code testable

Prefer them in this order:

1. A pure module: data in, data out (`columns.js`, `flowlayout.js`).
2. Pass in what touches the outside world: `pulls.test.mjs` injects `fetch` and timers, `static.test.mjs` injects storage.
3. Stub the DOM, then `await import` the module, as in `layout.test.mjs`. Stub as little as possible.

## Test data

`testdata/*.json` holds maps trimmed from `/api/graph`: `name`, `nodes` and `fog`.

- Only public or synthetic maps, never a work map.
- `implement-demo.json` comes from `internal/wayfinder/testdata/implement-demo`.
- `docs-site-search.json` is a synthetic 46 ticket map with no source in the repo, so edit the JSON itself.
- They are snapshots: if the graph JSON changes a field the viewer uses, refresh them.

To build one, serve any map and trim the response:

```sh
go run ./cmd/wayfinder-maps serve   # in another terminal
curl -sfG http://localhost:7777/api/graph --data-urlencode "effort=<absolute map dir>" |
  jq '{name, nodes: [.nodes[] | {num, title, type, kind, status, afk, blockers: (.blockers // [])}], fog: (.fog // [])}'
```

Use the port in the server's output if you set `PORT`.

The server sends `null` for empty lists, and the command above turns those into `[]`.
So test `null` input by hand in the test itself.

## What to test

| Change | Test |
|---|---|
| New or changed logic in a module | its behaviour, in that module's test file |
| Bug fix | a test that fails without the fix |
| Viewer setting | defaults and round-trip in `static.test.mjs`, plus `TestSettingsEndpoint` in Go (see [AGENTS.md](../../../AGENTS.md)) |
| Element that needs the server | its `data-server-only` mark in `index.test.mjs` |
| Layout | properties that hold for any map, see below |

### Layouts

Don't pin coordinates, assert what must always be true.
Run it over `testdata/`, seeded random DAGs and the edge cases (empty, nothing linked, cycles, unknown blockers), in every direction.

`flowlayout.test.mjs` checks:

- all numbers are finite and no boxes overlap
- tickets sit at their dependency depth
- routes are orthogonal, connect the right boxes and cross none
- unrelated routes never share a line
- `bbox` is tight
- the same input gives the same output
- relayout from the previous result keeps the order

Seed every random input, so a failure repeats.
After writing a test, break the code on purpose once and check that it fails.

## Not covered here

Painting, clicks, camera and how things look.
Check those in a headless browser with the [`verify` skill](../../../.claude/skills/verify/SKILL.md) and put screenshots in the PR, no pixel diffs.
