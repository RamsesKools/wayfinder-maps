<p align="center">
  <a href="https://wayfinder.ramseskools.nl/"><img src="docs/assets/favicon.svg" width="120" alt="wayfinder-maps"></a>
</p>

<h1 align="center">wayfinder-maps</h1>

<p align="center"><b>Website:</b> <a href="https://wayfinder.ramseskools.nl/">wayfinder.ramseskools.nl</a> &nbsp;&middot;&nbsp; <b>Demo:</b> <a href="https://wayfinder.ramseskools.nl/demo/">try it in your browser</a> &nbsp;&middot;&nbsp; <b>Docs:</b> <a href="docs/guide/usage.md">guide</a></p>

<p align="center">
  <a href="https://github.com/RamsesKools/wayfinder-maps/releases/latest"><img src="https://img.shields.io/github/v/release/RamsesKools/wayfinder-maps" alt="Latest release"></a>
  <a href="https://github.com/RamsesKools/wayfinder-maps/actions/workflows/release.yml"><img src="https://github.com/RamsesKools/wayfinder-maps/actions/workflows/release.yml/badge.svg" alt="Release status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  <a href="https://github.com/RamsesKools/wayfinder-maps/discussions"><img src="https://img.shields.io/badge/GitHub-Discussions-8250df?logo=github&logoColor=white" alt="Discussions"></a>
</p>

<p align="center">
  <b>Nothing is too big to plan.</b><br>
  Chart work too big for one agent session, then build it, all on one map.
</p>

Got a big idea, but no clear route yet?
Ask your agent to run `/wayfinder-maps` on it, and it writes a map: one ticket per open question, linked by what depends on what.
Every later session picks up from there.

- **Memory between sessions.** Each session resolves one ticket and saves the answer, as Markdown in `.plan/` or in GitHub issues.
- **From question to merged PR.** The build tickets go on the same map as the decisions.
- **Agents and humans.** Your agents use the CLI, you use the viewer, and both show which tickets an agent can take alone (AFK) and which need you (HITL).

> [!NOTE]
> Try the [live demo](https://wayfinder.ramseskools.nl/demo/).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/images/landing/map-starmap-light.png">
    <img src="docs/images/landing/map-starmap-dark.png" width="900" alt="The wayfinder star map of a release-notes effort, from a start node to a goal cloud holding the fog, with a status bar counting decisions and implementation">
  </picture>
</p>
<p align="center"><em>An example map, planning a release notes generator: what is done, what is ready, what is blocked, and how far it is to the goal.</em></p>

## Get started

There are two parts: the skills teach your agent to make maps, and the binary gives you the CLI and the viewer.

On Claude Code, get the skills as a plugin:

```
/plugin marketplace add RamsesKools/wayfinder-maps
/plugin install wayfinder-maps@wayfinder-maps
```

Get the binary on macOS or Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/RamsesKools/wayfinder-maps/main/scripts/install.sh | bash
```

Or with Homebrew on macOS:

```sh
brew install RamsesKools/tap/wayfinder-maps
```

No plugin? The binary can install the skills too, for Claude Code, GitHub Copilot or Codex:

```sh
wayfinder-maps install-skill
```

Then run `/wayfinder-maps` in your agent, and it writes the map as plain files:

```text
.plan/release-notes/
  map.md          destination, decisions, fog
  tickets/
    01-audience-and-format.md
    07-parse-prs-into-entries.md
    ...
```

> [!IMPORTANT]
> Windows has no install script or self-update yet, and it's untested.
> You can download the zip from [Releases](https://github.com/RamsesKools/wayfinder-maps/releases/latest).
> Want proper support? [Let me know](https://github.com/RamsesKools/wayfinder-maps/issues/24).

Pinned releases, drop-in skills and updates are on the [install page](docs/install.md).

## Pick your look

Sci-fi or business, light or dark: switch with two buttons in the viewer.

| | Dark | Light |
| --- | --- | --- |
| **Star map** | <img src="docs/images/landing/map-starmap-dark.png" alt="Star map, dark"> | <img src="docs/images/landing/map-starmap-light.png" alt="Star map, light"> |
| **Flowchart** | <img src="docs/images/landing/map-flowchart-dark.png" alt="Flowchart, dark"> | <img src="docs/images/landing/map-flowchart-light.png" alt="Flowchart, light"> |

## See it in action

Back to the example map at the top of this page.
Your agent runs `status` to see which tickets are ready to pick up:

```console
$ wayfinder-maps status .plan/release-notes
...
  09  Add a since flag to select a release range      implement  AFK
  13  Get a publishing token from the platform team   task       HITL
  14  Create the empty releases repository            task       AFK
  16  Decide how breaking changes are flagged         grilling   HITL
  17  Compare hosting options for published notes     research   AFK
...
```

An agent can take the three AFK tickets alone, and the two HITL ones wait for you.

You click a ticket in the viewer to read it.
This one is already built, so it shows what was asked, the answer and the PR:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/images/landing/ticket-starmap-light.png">
    <img src="docs/images/landing/ticket-starmap-dark.png" width="420" alt="A resolved implement ticket: its PR chip, the tickets it blocks, the ticked acceptance criteria and the answer">
  </picture>
</p>

## What it does

| Feature | What you get |
| --- | --- |
| [Implement tickets](docs/features/implement-tickets.md) | Build tickets on the same map as the decisions, linked to their PR |
| [AFK or HITL frontier](docs/features/afk-hitl.md) | Which ready tickets an agent can take alone, and which need you |
| [Flowchart mode](docs/features/flowchart.md) | The same map as boxes and arrows, in four directions |
| [Focus mode](docs/features/focus-mode.md) | Click a ticket to light its dependency chain |
| [GitHub issue maps](docs/guide/github-issues.md) | Open a map from GitHub, comments included, and it [refreshes itself](docs/features/pull.md#auto-refresh) |
| [Export](docs/features/export.md) | A static website to host or embed, or an [image](docs/features/image-export.md) |

The [features overview](docs/features/index.md) has the rest.

## When to reach for it

| Situation | What wayfinder does |
| --- | --- |
| You can name the destination, but not the route | Turns the open questions into tickets, and keeps track of what is still foggy |
| The effort outlasts one agent session | Each session claims one ticket and leaves the answer behind |
| Plans change while you build | New questions land on the same map as the build tickets |
| Several agents can work at once | The map shows which tickets are ready to claim |

## Where the map lives

A map is plain Markdown in `.plan/`, one file per ticket, and the CLI and viewer read just those files.
You can commit that folder, or keep the map in GitHub issues or Azure DevOps and treat `.plan/` as a local cache.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/images/map-storage-light.svg">
    <img src="docs/images/map-storage-dark.svg" width="480" alt="You and your agent talk it through, and both can change the map. It lives in one place: Markdown in .plan/, changed by writing the files directly, GitHub issues, changed on the GitHub website or with the gh CLI, or Azure DevOps work items, changed on the Boards website or with the az CLI. Jira and Linear are on the backlog. The CLI and viewer read Markdown maps directly, and pull GitHub and Azure DevOps maps into a local copy you do not edit.">
  </picture>
</p>

With Markdown, you or your agent edit the files directly.
With GitHub issues, change the map on the GitHub website or with the [`gh` CLI](https://cli.github.com).
With [Azure DevOps](docs/guide/azure-devops.md), use the Boards website or `az`.

The sync goes one way, from the tracker to your machine, so don't edit a pulled map by hand: the next pull overwrites it.
Pull from the CLI or the viewer, which can also [refresh a GitHub or Azure DevOps map for you](docs/features/pull.md#auto-refresh).
More in [where the map lives](docs/features/map-storage/index.md), and every command is in the [guide](docs/guide/usage.md).

Other project management tools are on the backlog: [Jira](https://github.com/RamsesKools/wayfinder-maps/issues/17) and [Linear](https://github.com/RamsesKools/wayfinder-maps/issues/27).
Give the one you use a thumbs-up.

## Where it comes from

Wayfinder, created by [Matt Pocock](https://github.com/mattpocock), charts "an idea whose destination you can name but whose route you cannot yet see", see [his doc](https://github.com/mattpocock/skills/blob/main/docs/engineering/wayfinder.md).
The CLI and viewer are by John Goh, and this fork extends both so a map carries on into implementation, see [fork vs upstream](docs/features/fork-vs-upstream.md).

## Contributing

- Vote on [issues](https://github.com/RamsesKools/wayfinder-maps/issues) with a thumbs-up reaction, the most wanted go first.
- Raise ideas and ask questions in [Discussions](https://github.com/RamsesKools/wayfinder-maps/discussions), under Ideas or Q&A.

## Development

```sh
go build ./... && go vet ./... && go test ./...
node --test cmd/wayfinder-maps/webtests/*.test.mjs   # the viewer
uv run mkdocs build --strict                         # the docs site
```

More on [building from source](docs/install.md#build-from-source).

## License

MIT, see [LICENSE](LICENSE).
The CLI and viewer are by John Goh, the wayfinder method and skills by Matt Pocock (MIT, see [skills/LICENSE](skills/LICENSE)).
This is a fork of [rengwu/wayfinder-maps](https://github.com/rengwu/wayfinder-maps) and is not merged back upstream.
