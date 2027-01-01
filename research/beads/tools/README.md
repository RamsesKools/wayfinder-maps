# Tools that visualize Beads work

Part 2 of [#220](https://github.com/RamsesKools/wayfinder-maps/issues/220), surveyed 2027-01-01 against [Beads v1.5.1](https://github.com/gastownhall/beads/releases/tag/v1.5.1).
Explanation only, no picks.

## How to read this

- Nothing here was run: it comes from each project's README, docs, source and screenshots, so features are mostly the project's own claims.
- Stars, license and dates come from the GitHub API; "last push" is the repo's last push, not a quality signal.
- The starting list is Beads' own [community tools page](https://github.com/gastownhall/beads/blob/main/docs/community-tools.md), plus a GitHub search. It is a selection: plugins that only drive agents and draw nothing are left out.
- "Mode": **both** means embedded and server mode; for tools that only call `bd` it is inferred from that, not tested.

## The short picture

- Beads itself already draws trees, DAGs and molecule progress.
- Most community tools are a list or kanban board, often with an epic view and a dependency graph.
- Gates show up in a handful of tools. Formulas and molecules are rarely shown, and none of the reviewed READMEs describes a view that draws a molecule's steps as its own diagram.
- Most tools shell out to `bd`, which works in both modes. Some also read the Dolt server over SQL for speed.

```mermaid
flowchart LR
  store[(Dolt database<br/>embedded or server)]
  store --> bd[bd CLI<br/>--json / export]
  store -. server mode only .-> sql[SQL over MySQL protocol]
  store -. server mode only .-> serve[bd serve HTTP API]
  bd --> journal[events journal<br/>opt-in live updates]
  bd --> tools[viewers]
  sql --> tools
  serve --> tools
  journal --> tools
```

Two things to know before pointing any tool at a real workspace:

- The [events journal](https://github.com/gastownhall/beads/blob/main/docs/reference/events-journal.md) is off by default, and turning it on edits `.beads/config.yaml`. [bd-board](https://github.com/jeanpfs/bd-board) turns it on automatically; [Mardi Gras](https://github.com/quietpublish/mardi-gras) and [Beads for Obsidian](https://github.com/Rome-1/obsidian-beads) leave it to you.
- A newer `bd` can migrate the database one way on first read, and a tool's startup `bd list` counts as that read ([Mardi Gras README](https://github.com/quietpublish/mardi-gras#readme)).

## Built into Beads (MIT)

| Command | Shows |
| --- | --- |
| [`bd list`](https://github.com/gastownhall/beads/blob/main/docs/cli-reference/list.md) | Parent/child tree (default), `--deps` edges, `--watch`, `--format dot` |
| [`bd graph`](https://github.com/gastownhall/beads/blob/main/docs/cli-reference/graph.md) | Dependency DAG in layers (parallel work lines up), as terminal art, Graphviz DOT or interactive `--html` |
| [`bd ready --explain`](https://github.com/gastownhall/beads/blob/main/docs/cli-reference/ready.md) | Why issues are ready or blocked; `--mol` and `--gated` filters |
| [`bd mol`](https://github.com/gastownhall/beads/blob/main/docs/cli-reference/mol.md) `show` / `current` / `progress` | A molecule's steps and where it stands |
| [`bd swarm`](https://github.com/gastownhall/beads/blob/main/docs/cli-reference/swarm.md) `status` / `validate` | An epic's children as a DAG of parallel work |
| [`bd gate list`](https://github.com/gastownhall/beads/blob/main/docs/cli-reference/gate.md) | Open waits (human, timer, CI, PR) |

The `--html` graph loads D3 from `d3js.org` ([source](https://github.com/gastownhall/beads/blob/main/cmd/bd/graph_export.go)), so it needs network when opened.

The [Gas City dashboard](https://github.com/gastownhall/gascity/blob/main/docs/getting-started/dashboard.md) (MIT, same org, built into `gc`) shows agents, beads, mail, formula runs and store health.
It needs a running Gas City supervisor, so it is not a viewer for a plain Beads repo.

## Terminal UIs

| Tool | What it shows | Reads data via | Mode | License, stars | Last push |
| --- | --- | --- | --- | --- | --- |
| [Mardi Gras](https://github.com/quietpublish/mardi-gras) | Four groups (in progress, ready, stalled, closed), detail with dependencies and epic progress; agent panel with Gas Town or Gas City | `bd list --json`, events journal, `bd serve`; JSONL read-only without `bd` | both | MIT, 101 | 2026-12-30 |
| [perles](https://github.com/zjrosen/perles) | Kanban built from its query language, search, dependency trees, its own agent workflow dashboard | `bd export` snapshot (embedded), SQL (server), `bd` writes; [not proxied or HTTP workspaces](https://github.com/zjrosen/perles/blob/main/docs/getting-started/backends.md) | both | MIT, 198 | 2026-12-31 |
| [beady-eye](https://github.com/CodeForBreakfast/beady-eye) | Goal trees across several trackers, which agent works which bead, GitHub gates; also a web page | `bd`; some extras need a Dolt server | both | Apache-2.0, 37 | 2027-01-01 |
| [b9s](https://github.com/vanderheijden86/b9s) | Issue tree, board with epic swimlanes, dependency graph, change list; same in the browser | `bd export` (embedded), SQL (server), JSONL; `bd` writes | both | MIT, 37 | 2026-12-19 |
| [LazyBeads](https://github.com/lesliesrussell/lazybeads) | Ranked ready work, why each is ready, graph, claim and close | `bd` CLI, events journal, `bd serve` (server) | both | MIT, 2 | 2026-09-28 |
| [btui](https://github.com/AndreasDellrud/beads-tui) | Active, ready and closed lists, dependency tree; starts Codex or Claude on a bead | `bd --readonly` | both | MIT, 4 | 2026-12-14 |
| [herdr-beads](https://github.com/miiraheart/herdr-beads) | List, table and kanban docked in [herdr](https://herdr.dev) | `bd` CLI | both | MIT, 45 | 2026-10-08 |

## Web UIs

| Tool | What it shows | Reads data via | Mode | License, stars | Last push |
| --- | --- | --- | --- | --- | --- |
| [beads-ui](https://github.com/mantoni/beads-ui) | Issue list, epics with progress, blocked/ready/doing/closed board | `bd list`, `bd ready`, `bd epic status`, `bd show` | both | MIT, 788 | 2026-08-11 |
| [Bead Me Up, Scotty](https://github.com/brendan-appstart/bead-me-up-scotty) | Multi-project board, list, epics, editable dependency graph, publishable static site | `bd` CLI | both | MIT, 198 | 2026-12-28 |
| [bd-board](https://github.com/jeanpfs/bd-board) | Multi-project home, kanban with epic swimlanes, epic timeline, agents and human gates | `bd` CLI, events journal | both | MIT, 15 | 2026-12-25 |
| [beads-web](https://github.com/weselow/beads-web) | Multi-project kanban and a milestone/epic/task tree | `bd` and events journal (embedded), SQL (server) | both | MIT, 51 | 2026-09-29 |
| [Maggie](https://github.com/mulgadc/maggie) | Dashboard, table, board, force-directed graph clustered by label | `bd` for every read and write | both | AGPL-3.0, 15 | 2026-12-27 |
| [beadside](https://github.com/thatmike1/beadside) | "Waiting on you" inbox, bead reader, notes back to agents | `bd` CLI, events journal | both | MIT, 8 | 2026-12-15 |
| [beadcyte](https://gitlab.com/incytestudios/beadcyte) | Gantt of history plus forecast, grid, table, what-if plans | `bd list --all --json`, `bd history`, direct `dolt` read of embedded data | both, best documented for embedded | AGPL-3.0 | 2026-09-23 |
| [BeadBoard](https://github.com/jordanhindo/beadboard) | Dependency DAG, swarm panel, agent mail and activity; its orchestrator is marked under construction | Dolt SQL, JSONL fallback | server for live data | MIT, 72 | 2026-07-26 |

## Editor extensions

| Tool | What it shows | Reads data via | Mode | License, stars | Last push |
| --- | --- | --- | --- | --- | --- |
| [vscode-beads](https://github.com/jdillon/vscode-beads) | VS Code table and kanban, detail panel | `bd` (embedded), SQL (server) | both | Apache-2.0, 53 | 2026-11-21 |
| [Lista Beads](https://marketplace.visualstudio.com/items?itemName=ListaDev.lista-beads) | VS Code tree, dashboard, dependency graph, wisps and formulas (per the Beads list) | not checked | not checked | source link is a 404 | unknown |
| [Beads Dashboard](https://marketplace.visualstudio.com/items?itemName=cuongbphv.beads-dashboard) | VS Code overview charts, epic roadmap timeline, board (per the Beads list) | `bd --json` | not checked | source link is a 404 | unknown |
| [beads.nvim](https://github.com/tomfordweb/beads.nvim) | Neovim picker, detail, `bd graph` view, formulas and molecules | `bd` CLI | both | MIT, 2 | 2026-12-12 |
| [Beads for Obsidian](https://github.com/Rome-1/obsidian-beads) | Ready/doing/blocked/closed tabs, lineage graph, queries inside notes | `bd` CLI, events journal | both | MIT, 11 | 2026-12-31 |
| [paseo-beads-viewer](https://github.com/cuongntr/paseo-beads-viewer) | [Paseo](https://paseo.sh) overview, board, plan, risks, critical chain | `bv` and `bd`, read-only | both | MIT, 2 (but see `bv` below) | 2026-09-28 |
| [Beads Board for Orca](https://github.com/Roflochinsky/beads-orca) | Board, table, dependencies and issue actions inside Orca | `bd` 1.3.2 | both | MIT, 38 | 2026-11-07 |

## Desktop apps

| Tool | What it shows | Reads data via | Mode | License, stars | Last push |
| --- | --- | --- | --- | --- | --- |
| [Beadbox](https://github.com/beadbox/beadbox) | Epic tree, per-epic timeline chart, gates tab, activity feed | `bd`, SQL for server workspaces | both | MIT, 166 | 2026-12-21 |
| [BeadSpec](https://github.com/boardthatpowder/BeadSpec) | List, dependency graph, health, pour formulas, OpenSpec changes | Beads HTTP API, `bd` for embedded; needs bd 1.3+ | both | MIT or Apache-2.0, 15 | 2026-10-16 |
| [Beadazzle](https://github.com/Mosnar/beadazzle) (macOS) | Outline hierarchy, gate approval queue, storage health | `bd export` snapshot it writes into the tracker directory; `bd` writes | both | MIT, 20 | 2026-11-05 |
| [Beads Tracker](https://github.com/cngarrison/beads-tracker) (macOS) | Issue tree, create form, detail | `bd` CLI | both | MIT, 2 | 2026-12-29 |
| [Beads Task-Issue Tracker](https://github.com/w3dev33/beads-task-issue-tracker) | List and statistics | `bd` 0.49.x or `br` only | pre-Dolt | MIT, 65 | 2026-12-28, superseded by PaiR |

## Analytics and orchestration

| Tool | What it shows | Reads data via | Mode | License, stars | Last push |
| --- | --- | --- | --- | --- | --- |
| [Thread](https://github.com/jklenk/thread) | HTML report on rework, scope drift and session compliance | Dolt history, needs `dolt` for embedded | both | MIT, 18 | 2026-04-21 |
| [Foolery](https://github.com/acartine/foolery) | Agent queues and "Setlist" waves in dependency order; now mainly for its own Knots backend | `bd` (Beads is the secondary backend) | both | MIT, 62 | 2026-11-10 |

## beads_viewer (`bv`): read the license first

[beads_viewer](https://github.com/Dicklesworthstone/beads_viewer) is the most starred viewer (1,769, last push 2026-12-28): list, kanban, dependency DAG, and insights such as PageRank, critical path and cycles.

- Its [license](https://github.com/Dicklesworthstone/beads_viewer/blob/main/LICENSE) is MIT plus a rider that grants no rights to OpenAI, Anthropic or anyone acting for them, and forbids making the software available to them. Running it, or reading its code, with their models may fall under that.
- It reads JSONL or `beads_rust`'s SQLite, and refreshes the JSONL from Dolt with `bd export` ([README](https://github.com/Dicklesworthstone/beads_viewer#readme)).
- The Beads list still calls it [incompatible with Dolt](https://github.com/Dicklesworthstone/beads_viewer/issues/121), which the current README contradicts. Untested here.

## What the views look like

Hotlinked from each project, so they follow upstream.

### Dependency graph: Bead Me Up, Scotty

![Scotty graph](https://github.com/brendan-appstart/bead-me-up-scotty/raw/HEAD/.github/screens/graph.png)

Columns of parent/child chains, with "related" links dashed across them.

### Force graph with clusters: Maggie

![Maggie graph](https://github.com/mulgadc/maggie/raw/HEAD/.github/assets/screenshot-graph.png)

Beads as dots colored by status, grouped in label bubbles.

### Left-to-right DAG of one bead's blockers: BeadSpec

![BeadSpec graph](https://github.com/boardthatpowder/BeadSpec/raw/HEAD/docs-site/public/screenshots/dependency-graph.png)

### Epic rail and DAG: BeadBoard

![BeadBoard graph](https://github.com/jordanhindo/beadboard/raw/HEAD/docs/screenshots/image-8.png)

### Goal trees with progress: beady-eye

![beady-eye web](https://github.com/CodeForBreakfast/beady-eye/raw/HEAD/docs/images/bdi-web.png)

### Kanban from queries: perles

![perles board](https://github.com/zjrosen/perles/raw/HEAD/docs/assets/board.png)

More: [Beadbox epic tree](https://github.com/beadbox/beadbox/blob/HEAD/docs/screenshot.png), [beads-ui epics](https://github.com/mantoni/beads-ui/blob/HEAD/media/bdui-epics.png), [Mardi Gras demo](https://github.com/quietpublish/mardi-gras/blob/HEAD/docs/screenshots/demo.gif), [beadcyte Gantt](https://gitlab.com/incytestudios/beadcyte/-/blob/master/docs/screenshots/gantt.png), [Beadazzle hierarchy](https://github.com/Mosnar/beadazzle/blob/HEAD/docs/assets/beadazzle-demo-structure.png).

## Not covered

- The Beads list's [historical entries](https://github.com/gastownhall/beads/blob/main/docs/community-tools.md#historical--stale), and older viewers built before the move to Dolt such as [mgalpert/beads-viewer](https://github.com/mgalpert/beads-viewer) (built for v0.9.6).
- JetBrains [beads-manager](https://plugins.jetbrains.com/plugin/30089-beads-manager) and the Neovim plugin by fancypantalons: repo links return 404, not reviewed.
- Tools without their own view: emBEADings, beads-sdk, stringer, the MCP server, agent plugins, mail and coordination servers.
