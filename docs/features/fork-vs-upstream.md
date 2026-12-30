# Fork vs upstream

[rengwu/wayfinder-maps](https://github.com/rengwu/wayfinder-maps) stops where the decisions stop: a map is done when the way is clear, and the build happens somewhere else.
This fork lets a map carry on into implementation, so the whole journey lives in one graph.
A map with no implement tickets reads exactly as it does upstream.

![The same map in the upstream viewer (v0.2.3) and in this fork (v0.12.0), with callouts for implement stations, frontier badges, the start and goal, the split HUD, the ticket panel with its PR chip, the compass and the Pull from GitHub refresh button](../images/compare.png)

## What this fork adds

| Addition | What it gives you |
| --- | --- |
| [`implement` tickets](implement-tickets.md) | Shipped work lives on the map, with an optional PR link |
| [Grilling in batches](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/grill-me/SKILL.md) | Known questions on one topic come 3 to 5 at a time, each with a recommendation |
| [AFK or HITL frontier](afk-hitl.md) | Mark a ticket AFK and an agent can take it alone; the rest need you. Open marked tickets get a badge |
| [Split `status`, lint, graph JSON](implement-tickets.md#status-lint-and-graph-json) | Decisions and implementation counted apart |
| [Start and goal in the viewer](start-and-goal.md) | A virtual start and a goal cloud holding the fog, where an item [clicks through](start-and-goal.md#click-through-the-fog) to the ticket that clears it |
| [Flowchart mode](flowchart.md) | A button by the compass switches the star map to a flowchart, in four directions, dark or light, with tickets without dependencies boxed together, that morphs on live updates, also in exports; Stable layout keeps tickets in place on an update |
| [Light map](settings.md#theme) | A sun and moon button turns the star map or flowchart light, also in exports |
| [Focus mode](focus-mode.md) | Click a ticket to light its dependency chain and dim the rest, with a setting for full chain, direct links, upstream or downstream |
| [Focus on category](focus-on-category.md) | Click a status chip or legend item in the bottom bar to light its tickets and dim the rest |
| [Focus on unresolved](focus-on-todo.md) | A bottom bar switch that dims resolved and out of scope tickets and the edges touching them |
| [Compass](compass.md) | The map flows in any of 8 directions or radially, picked in the top right beside the style, theme, `?` help and settings buttons |
| [Tickets placed by age](ticket-placement.md#age-nudges-it-forward) | Later tickets drift toward the goal without stretching the map |
| [Narrower columns on deep maps](ticket-placement.md#columns-narrow-with-depth) | Column gaps shrink with depth, so long chains fit the screen at a larger zoom |
| [Settings menu](settings.md) | A gear popover for viewer toggles with hover notes, saved across restarts; Freeze nodes stops the idle drift of the stars, Zoom with buttons swaps scroll-zoom for +/- buttons (handy in embeds), `?zoom=`, `?freeze=` and `?compass=` override the settings per embed, Update check turns the outdated notice on or off and has a Check now button, gh account sets the default account for pulls, Azure config and extensions folders; in foldable groups, also on the splash |
| [`export` to a static site](export.md) | A map as a static, still interactive website to host, share, or embed in a page or presentation, no install needed to view it; the [demo](../demo.md) is one |
| [Export as an image](image-export.md) | The whole map as a PNG or JPG at 1x, 2x or 4x, in the look on screen |
| [Narrow-screen layout](narrow-screens.md) | Wrapping top bar and a status bar that collapses to a corner |
| [Custom scrollbars](narrow-screens.md#scrollbars) | Slim scrollbars in the viewer's palette instead of the browser's default ones; long text in the ticket panel wraps |
| [`pull` in the binary](pull.md) | GitHub-issue maps mirrored into `.plan/` from `owner/repo` or [a pasted URL](pull.md#paste-a-url), with account choice and progress. It uses GraphQL to [fetch 50 tickets per query](pull.md#fast-on-large-maps) where upstream's script goes one ticket at a time, which speeds up pulls a lot |
| [Azure DevOps maps](pull.md#azure-devops) | `pull` also mirrors a map kept as Azure Boards work items, with [its comments](../guide/azure-devops.md#comments) and [PR links](../guide/azure-devops.md#pr-links), using your `az` login |
| [Azure DevOps adapter](../guide/azure-devops.md) | The `wayfinder-maps` skill charts and resolves a map on Azure Boards with `az` |
| [Refresh button](pull.md#refresh-from-the-viewer) | The same pull from the viewer, in the gear popover with auto-refresh on and in the top bar with it off |
| [Auto-refresh](pull.md#auto-refresh) | An open GitHub or Azure DevOps map updates itself within a minute of a change, pulling only when something changed |
| [Open from GitHub](open-from-github.md) | Find a map in a repo and open it from the splash, with account choice, no `pull` first |
| [Open from Azure DevOps](open-from-azure-devops.md) | Find a map in an Azure DevOps project and open it from the splash, with no `pull` first |
| [Label-free ticket info](label-free.md) | A `Wayfinder:` line in the description can replace the labels or tags, for shared projects |
| [Comments in the ticket panel](ticket-comments.md) | A mirrored ticket shows its comments under the body, with links to GitHub or Azure DevOps; the map's body and comments open from the bottom bar; `export --no-comments` leaves the text out |
| [Light splash and map list](settings.md#theme) | The theme and style buttons are on the splash too, and a `?` explains how to change accounts |
| [Recent maps](recent-maps.md) | Maps opened from the CLI or the viewer are listed on the splash, in a second column on wide screens; a [reload or new tab](recent-maps.md#reloads-and-new-tabs) keeps the open map |
| [GitHub adapter in the skill](map-storage/index.md#choose-a-backend) | Agents chart, claim and resolve a map kept as GitHub issues, using `gh` |
| [`doctor`](doctor.md) | Checks `gh`, `az`, `jq`, the skills and a map, and hints at missing repo setup; `--fix` asks first, then installs skills and writes the `AGENTS.md` block |
| [`install-skill`](install-skill.md) | Skills embedded in the binary, installed per harness |
| [Homebrew](../install.md#homebrew) | `brew install` and `brew upgrade` from a tap, with the binary aware of it |
| [`self-update`](self-update.md) | The binary upgrades itself, except under Homebrew, which hides and refuses it. The viewer has an [Update button](settings.md#update-from-the-viewer) for it, and a running `serve` [restarts itself](self-update.md#a-running-serve-restarts-itself) after an update |
| [Outdated notice](update-notice.md) | A short stderr notice with the right update command when a newer release exists, and the latest version in the settings menu, where [Check now](settings.md#update-check) asks on the spot; cached for a day and easy to silence |
| [Logo](logo.md) | A small constellation as the favicon, the splash logo and the mark on the map |
| [Compass logo](compass-logo.md) | A compass in the docs header that turns the logo and the favicon to any of 8 directions or a radial one, remembered across pages and visits |
| [Light and dark mode](dark-mode.md) | A light star chart or a dark night sky behind a header toggle and behind the viewer's splash, with constellations and the odd shooting star |
| [`--version`](../install.md#check-the-version) | On `wayfinder-maps` and the Linux webview helper; the CLI adds how it was installed and where |

The [design record](https://github.com/RamsesKools/wayfinder-maps/blob/main/docs/implement-phase-design.md) has the full plan for the implement phase.

## Why these additions

Wayfinder exists because planning and deciding don't always fit in one session.
I think the same holds for implementation:

1. Some of the fog only clears once you start building.
   An implementation regularly turns up new questions that need a grilling, research or a prototype, and those belong on the same map rather than in a fresh plan.
2. I like tracking progress on the visual map, and an implementation too big for one session deserves that view as well.

So one map now tracks the decisions and the implementation, all the way until the work is done.
