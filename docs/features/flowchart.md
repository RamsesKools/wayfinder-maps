# Flowchart mode

The same map as a dark flowchart, left to right, for when you want to read the dependencies more than watch the stars.

![The release notes generator map as a flowchart, from a start pill with the map's title on the left through ticket boxes to a goal box on the right](../images/flowchart.png)

## Switch styles

The round button next to the [compass](compass.md) flips between the star map and the flowchart.
Its icon shows the style you switch to.

![The style button next to the compass](../images/flowchart-toggle.png)

The choice is saved as the `style` [setting](settings.md#style), and an exported site keeps it in the browser.

## What you see

- Decision tickets are rounded rectangles, [implement tickets](implement-tickets.md) are hexagons.
- Status colors match the star map, and frontier boxes carry the [AFK or HITL](afk-hitl.md) badge.
- Solid arrows come from resolved tickets, dashed ones are still waiting.
- The goal is one box listing everything not yet specified, with the ticket that will clear each item.
- Tickets without any blocking link sit in a row of their own at the bottom.

Zoomed out, boxes show only their ticket number.

## Same controls

Click a box to open its ticket, as you would a star.
[Focus mode](focus-mode.md), [Focus on category](focus-on-category.md) and [Focus on unresolved](focus-on-todo.md) work the same.

![A selected implement ticket with its panel open, its chain lit and the rest of the flowchart dimmed](../images/flowchart-select.png)

The legend swaps the star and the station for the two box shapes.

![The legend in flowchart mode: status colors, the two box shapes, and the AFK and HITL icons](../images/flowchart-legend.png)

The flowchart always flows left to right, so the compass offers only that direction.
