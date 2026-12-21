# Focus on unresolved

The **Focus on unresolved** switch in the bottom bar hides every finished ticket, so only what is still to do stays on the map.

![The map with Focus on unresolved off: every ticket is shown](../images/focus-todo-off.png)

![The same map with Focus on unresolved on: the resolved and out of scope tickets and their edges are gone](../images/focus-todo-on.png)

It sits in the first column of the status chips, so it adds no row and the bar stays as tall as before.
With implement tickets it stands left of the decisions and implement rows, without them between the resolved and claimed chips.

## What is hidden

- Resolved and out of scope tickets, of both kinds.
- Every edge with a hidden end, including the dotted lines from the start and to the goal.
- Their labels. The remaining labels re-flow into the freed space.

Frontier, claimed and blocked tickets stay.
The layout does not change, so tickets keep their place and nothing jumps when you toggle it.
The start, the goal and the fog stay as they are.

## How it behaves

- Tickets fade out and back in rather than popping.
- Hidden tickets cannot be clicked.
  Turning it on closes the panel of a finished ticket that was open.
- While it is on, the resolved and out of scope chips are disabled, and a lit category that no longer has anything to light clears.
- The switch is disabled when the map has no finished ticket, unless it is already on, so it can always be switched off.
- Hover the switch for how many tickets it hides.
- It is a view toggle like the bottom bar's fold button: the choice is kept in the browser's local storage, so it survives a reload, and it is not a [setting](settings.md).
- It works in the server viewer and in [exported sites](export.md), with no request to a server.
