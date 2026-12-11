# Focus mode

Click a ticket and the map shows only its dependency chain.
Everything that blocks it, directly or through other tickets, and everything it unblocks stays lit.
The rest dims, so you can see what is in the way of a ticket and what it leads to.

![A ticket selected in the viewer: its chain is lit, the other tickets and the goal cloud are dimmed](../images/focus-mode-on.png)

Focus follows the ticket panel:

- Clicking a star opens its panel and focuses its chain.
- Jumping to another ticket from the panel's `blocked by` or `blocks` links moves the focus with it.
- Closing the panel, with the close button, Esc or a click on the background, lights the whole map again.

An edge stays lit only when it is part of the chain.
An edge that skips over the selected ticket, from one of its blockers straight to something it unblocks, dims.

![The same map with nothing selected: every ticket and edge at full brightness](../images/focus-mode-off.png)

The fog and the start and goal markers dim with the rest, since none of them is part of a chain.
The dimming fades in and out over about half a second.
There is no setting for it: focus mode is on whenever a ticket's panel is open, in the server viewer and in [exported sites](export.md).
