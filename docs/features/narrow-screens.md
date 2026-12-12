# Narrow screens

The viewer stays usable in a narrow window or a docked side panel.

## Status bar

The bottom status bar wraps onto extra rows instead of running off the edge, so the title, counts, progress bar and legend all stay visible.

![The status bar at 360px wide: clipped before, wrapped onto several rows after](../images/hud-narrow.png)

## Collapsing the status bar

The small arrow tab on the bar's top edge, right of the compass, collapses the bar into a bottom-left corner holding the compass and the map title (cut off with "..." after 24 characters), so the map gets the full width back.
The tab stays beside the compass, on the top edge of the bar or the corner, on wide and narrow screens alike.
Click it again to expand the bar, and the choice is remembered.

![The status bar at 360px wide, expanded and collapsed into a corner with the title and compass](../images/hud-fold.png)

![The status bar expanded on a wide screen: title, counts, progress bar and legend along the bottom, with the compass above it and the collapse tab on its top edge beside the compass](../images/hud-expanded.png)

![The status bar collapsed on a wide screen: a bottom-left corner with the compass and the map title, and the expand tab on its top edge beside the compass](../images/hud-collapsed.png)

## Top bar

The Maps button, the [Refresh button](pull.md#refresh-from-the-viewer) (when it is up there) and its status, the project name and the hint share a single bar that wraps onto extra rows instead of overlapping. The bar stays put when the detail panel opens. The panel runs from under the top bar down to the status bar's top edge, or to the bottom of the screen when a folded status bar sits clear of it. The gear popover draws over the panel.

![The top bar at 360px wide: overlapping before, wrapped after](../images/topbar-narrow.png)

![The top bar at 720px wide: before and after](../images/topbar-medium.png)

![The top bar at 1280px wide with the ticket panel open: the bar stays where it was and the panel starts underneath it](../images/topbar-panel.png)

![The top bar at 360px wide with the panel and gear popover open: the popover draws over the panel](../images/topbar-settings-narrow.png)

For a tall column, point the [compass](compass.md) south.

## Ticket panel

Long links and unbroken words wrap inside the panel instead of pushing it sideways.
A horizontal bar appears only for content that is still wider than the panel, such as a code block's own bar.

## Scrollbars

Scrollbars across the viewer are slim and dark, matching the palette, instead of the browser's white ones.

![A ticket panel with a thin dark scrollbar on the right and a code block with its own bar at the bottom](../images/custom-scrollbars-live.png)
