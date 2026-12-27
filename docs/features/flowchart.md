# Flowchart mode

The same map as a flowchart, in four directions, dark or light, for when you want to read the dependencies more than watch the stars.

![The release notes generator map as a flowchart, from a start pill with the map's title on the left through ticket boxes to a goal box on the right](../images/flowchart.png)

## Switch styles

The round button next to the [compass](compass.md) flips between the star map and the flowchart.
Its icon shows the style you switch to.

![The map controls in the top right, the style button next to the compass](../images/flowchart-toggle.png)

The choice is saved as the `style` [setting](settings.md#style), and an exported site keeps it in the browser.

## Dark or light

A sun or moon button next to the style button switches the theme.
The sun switches to light, the moon back to dark, just like on this site.

Behind the boxes sits the same faint dot grid as the docs site, in dark and light, drifting slightly as you pan.

![The same flowchart in the light theme](../images/flowchart-light.png)

![A selected ticket in the light theme, its chain lit and the rest dimmed](../images/flowchart-light-select.png)

The choice is saved as the `theme` [setting](settings.md#theme), and an exported site keeps it in the browser.
The same button switches the [star map](settings.md#theme) too.

## What you see

- Decision tickets are rounded rectangles, [implement tickets](implement-tickets.md) are hexagons.
- Status colors match the star map, and frontier boxes carry the [AFK or HITL](afk-hitl.md) badge.
- Solid arrows come from resolved tickets, dashed ones are still waiting.
- The goal is one box listing everything not yet specified, with the ticket that will clear each item, which you can [click through to](start-and-goal.md#click-through-the-fog).
- Tickets without any blocking link sit together in a dashed [box of their own](#tickets-without-dependencies).

Below 75% zoom, boxes show only their ticket number, and the start and goal boxes just say START and GOAL.

## Directions

The [compass](compass.md) offers four: left to right (the default), right to left, top to bottom and bottom to top.
Right to left mirrors left to right, and bottom to top mirrors top to bottom.

![The same flowchart flowing east, west, south and north](../images/flowchart-directions.png)

The flowchart keeps its own direction, the `flowDir` [setting](settings.md#where-settings-are-saved), so switching back finds the star map as you left it.

## Tickets without dependencies

Tickets that block nothing and wait on nothing share a dashed box, with one arrow from the start and one to the goal.
Next to dependency chains, the box sits below them, or to their right when the flow is vertical.
On a map without any dependencies it sits right between the start and the goal.
Its arrow to the goal turns solid once all of them are resolved.
As it fills up the tickets first move closer together, and only then start another line.

## Live updates

Edit the map on disk or on GitHub and the flowchart morphs to its new layout over 600 ms, no reload needed.

![A flowchart taking four edits in turn: two tickets added, one resolved, one new dependency and one ticket removed, shown at half speed](../images/flowchart-live.gif)

- Tickets and arrows glide to their new places, new ones fade in and removed ones fade out.
- Tickets that stay together in a column keep their order, so the map does not reshuffle under you.
- A link that joins two separate groups can move a whole group past another.
- A new or dropped dependency can still move a ticket, and everything behind it, to another column.
- Your pan and zoom stay put.
- Switching to the star map and back lays the flowchart out afresh, handy after many edits.

## Stable layout

Removing a ticket or a dependency pulls everything behind it back towards the start.
Turn on Stable layout in the [settings menu](settings.md#stable-layout) and a live update keeps tickets in their column, unless a blocker pushes them further.
It is off by default.

![After four edits: on the left the stable layout holds the tickets in place, on the right the same map after Reset layout](../images/stable-reset.png)

The price is that a ticket can end up further along than its dependencies ask for.
Reset layout, next to the switch, morphs the map back to its true depth.
Nothing is saved: reopening the map or switching styles resets it too.

## Same controls

Click a box to open its ticket, as you would a star.
[Focus mode](focus-mode.md), [Focus on category](focus-on-category.md) and [Focus on unresolved](focus-on-todo.md) work the same.

![A selected implement ticket with its panel open, its chain lit and the rest of the flowchart dimmed](../images/flowchart-select.png)

The legend swaps the star and the station for the two box shapes.

![The legend in flowchart mode: status colors, the two box shapes, and the AFK and HITL icons](../images/flowchart-legend.png)
