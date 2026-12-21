# Focus on unresolved

The **Focus on unresolved** switch in the bottom bar dims every finished ticket, so what is still to do stands out on the map.

It sits in the first column of the status chips, so it adds no row and the bar stays as tall as before.
With implement tickets it stands left of the decisions and implement rows, without them between the resolved and claimed chips.

![The map with Focus on unresolved off: every ticket is shown at full strength](../images/focus-todo-off.png)

![The same map with Focus on unresolved on: the resolved and out of scope tickets, their edges and labels are dimmed](../images/focus-todo-on.png)

## What is dimmed

- Resolved and out of scope tickets, of both kinds.
- Every edge with a dimmed end, including the dotted lines from the start and to the goal.
- Their labels.

They dim to the same level as the rest of the map under [focus on category](focus-on-category.md).
Frontier, claimed and blocked tickets stay at full strength.
The layout does not change, so tickets keep their place and nothing jumps when you toggle it.
The start, the goal and the fog stay as they are.

## How it behaves

- Tickets fade to the dimmed level and back rather than popping.
- Dimmed tickets stay clickable and open their panel as usual.
- Lighting a category with a chip or legend item brings those tickets back to full strength, finished ones included.
- The switch is disabled when the map has no finished ticket, unless it is already on, so it can always be switched off.
- Hover the switch for how many tickets it dims.
- It is a view toggle like the bottom bar's fold button: the choice is kept in the browser's local storage, so it survives a reload, and it is not a [setting](settings.md).
- It works in the server viewer and in [exported sites](export.md), with no request to a server.
