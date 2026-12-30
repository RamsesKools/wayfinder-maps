# Features

Everything this fork adds on top of upstream, one page per feature, most with screenshots.
For the short version side by side, see [Fork vs upstream](fork-vs-upstream.md).

## Planning through to implementation

- [Implement tickets](implement-tickets.md): the build goes on the same map as the decisions.
- [Grilling in batches](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/grill-me/SKILL.md): known questions on one topic come 3 to 5 at a time.
- [AFK or HITL frontier](afk-hitl.md): see which tickets are marked for an agent to take alone.

## Where the map lives

- [Where the map lives](map-storage/index.md): keep it in Markdown or GitHub issues, and let your agent work with either.
- [Map format](../guide/map-format.md): the Markdown files behind a map.
- [Maps kept as GitHub issues](../guide/github-issues.md): the full `pull` reference.
- [Label-free ticket info](label-free.md): keep a GitHub or Azure DevOps map without adding a single label or tag.
- [Pull from GitHub](pull.md): mirror a map kept as GitHub issues into `.plan/` from [a pasted URL](pull.md#paste-a-url) or `owner/repo`, in batches.
  The open map [refreshes itself](pull.md#auto-refresh) when it changes on GitHub or Azure DevOps, and the [Refresh button](pull.md#refresh-from-the-viewer) then moves into the gear popover.
- [Azure DevOps adapter](../guide/azure-devops.md): the skill charts and resolves a map on Azure Boards with `az`.
- [Pull from Azure DevOps](pull.md#azure-devops): mirror a map kept as [Azure Boards work items](../guide/azure-devops.md), with its [comments](../guide/azure-devops.md#comments) and [PR links](../guide/azure-devops.md#pr-links).
- [Open a map from GitHub](open-from-github.md): open one straight from the splash.
- [Open a map from Azure DevOps](open-from-azure-devops.md): the same, for Azure Boards maps.
- [Comments](ticket-comments.md): read a ticket's or the map's comments in the panel, with links to GitHub or Azure DevOps.

## The viewer

- [Flowchart mode](flowchart.md): switch the star map to a flowchart, in four directions, dark or light, that morphs on live updates, with an optional stable layout, and back.
- [Light map](settings.md#theme): a sun and moon button turns the star map, flowchart, splash and map list light.
- [Start and goal](start-and-goal.md): the map reads as a journey, with the fog gathered in the goal, where an item [clicks through](start-and-goal.md#click-through-the-fog) to the ticket that clears it.
- [Focus mode](focus-mode.md): click a ticket to light its dependency chain and dim the rest, with a choice of which part stays lit.
- [Focus on category](focus-on-category.md): click a status chip or legend item in the bottom bar to light every ticket in that category.
- [Focus on unresolved](focus-on-todo.md): a bottom bar switch that dims every finished ticket, so what is still to do stands out.
- [Compass](compass.md): point the map in any of 8 directions, or go radial, from the map controls in the top right.
- [How tickets are placed](ticket-placement.md): depth and age set the column, and physics spreads the rest.
- [Settings menu](settings.md): the gear popover with the viewer's toggles, in foldable groups, on maps and on the splash, and a greyed-out control says why on hover.
- [Export to a static site](export.md): share or embed a map, no install needed to view it.
- [Export as an image](image-export.md): save the whole map as a PNG or JPG from the gear menu.
- [Narrow screens](narrow-screens.md): stays usable in a narrow window or side panel.

## Opening maps

- [Recent maps](recent-maps.md): get back to maps you opened before, in their own column on wide screens, and [keep the open one across reloads and new tabs](recent-maps.md#reloads-and-new-tabs).

## Installing and updating

- [install-skill](install-skill.md): install the skills that match your binary.
- [doctor](doctor.md): check that a wayfinder session works here, and let `--fix` set up the skills and `AGENTS.md`.
- [self-update](self-update.md): the binary upgrades itself, from the terminal or with the [Update button](settings.md#update-from-the-viewer) in the viewer, and a running `serve` restarts into the new version.
- [Outdated notice](update-notice.md): hear about a newer release, with the right update command, or [check right now](settings.md#update-check) from the viewer.

## Look and feel

- [Logo](logo.md): the little constellation.
- [Compass logo](compass-logo.md): turn the logo from the docs header.
- [Light and dark mode](dark-mode.md): a star chart by day, a star sky by night, on the site and behind the viewer's splash.
