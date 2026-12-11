# Focus mode

Click a ticket and the map dims everything outside its dependency chain.
By default the chain is everything that blocks the ticket, directly or through other tickets, and everything it unblocks, so you can see what is in the way of a ticket and what it leads to.

![A ticket selected in the viewer: its chain is lit, the other tickets are dimmed](../images/focus-mode-on.png)

Focus follows the ticket panel:

- Clicking a star opens its panel and focuses its chain.
- Jumping to another ticket from the panel's `blocked by` or `blocks` links moves the focus with it.
- Closing the panel, with the close button, Esc or a click on the background, lights the whole map again.

An edge stays lit only when it is part of the chain.
An edge that skips over the selected ticket, from one of its blockers straight to something it unblocks, dims.

![The same map with nothing selected: every ticket and edge at full brightness](../images/focus-mode-off.png)

## Fold the panel

The tab on the panel's left edge folds it away to the right.
The ticket stays selected and its chain stays lit, and the map gets the full width with the star re-centred in it.
Click the tab again to bring the panel back.

![The ticket panel folded to a tab on the right edge, with the chain still lit](../images/focus-panel-folded.png)

Opening another ticket unfolds the panel, and closing it (close button, Esc or a click on the background) clears the selection as before.

## Choose what stays lit

The [Focus on Select setting](settings.md#focus-on-select) in the gear popover picks the chain:

- Full chain (the default): blockers and dependents, transitively.
- Direct links: only the immediate blockers and dependents, and the links to them.
- Upstream: only what blocks the ticket, transitively.
- Downstream: only what the ticket unblocks, transitively.
- Off: nothing dims.

![Direct links: only the ticket's immediate blockers and dependents stay lit](../images/focus-mode-direct.png)

The start and the goal always stay lit, and only the fog dims with the rest.

The status bar can light a whole category instead of a chain, see [focus on category](focus-on-category.md).
The dimming fades in and out over about half a second.
Focus works in the server viewer and in [exported sites](export.md).
