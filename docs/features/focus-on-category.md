# Focus on category

Click a chip or a legend item in the bottom bar and every ticket in that category lights up.
The rest of the map dims, the same way [focus mode](focus-mode.md) dims the rest of the map around a ticket.

![The bottom bar with the "needs you" legend count active: its two tickets are lit and the rest of the map is dimmed](../images/focus-category.png)

## What lights

| Element | Lights |
| --- | --- |
| Legend: AFK, agent icon and count | Frontier tickets an agent can take |
| Legend: HITL, person icon and count | Frontier tickets that need a person |
| `implement` row: resolved, claimed, blocked, out of scope | Implement tickets with that status |
| `decisions` row: resolved, claimed, blocked, out of scope | Decision tickets with that status |
| Status chips on maps without implement tickets | Tickets with that status |
| Legend: frontier, claimed, blocked, resolved | All tickets with that status, both kinds |
| Legend: decision shape | All decision tickets |
| Legend: implement shape | All implement tickets |

Only elements that match at least one ticket are clickable.

![The legend's implement shape active: the implement tickets are lit and the decisions are dimmed](../images/focus-category-implement.png)

## How it behaves

- An edge stays lit only when both of its ends are lit.
  The start and the goal always stay lit.
- Click the active element again to clear it, or click another one to switch.
- A click on the empty map or Esc clears it.
  Dragging to pan does not.
- Clicking a ticket clears it and selects the ticket as usual.
- A live update re-applies the filter.
  If the category empties, the focus clears.
- The elements are buttons, so the keyboard works too.
- It works whether or not [Focus on Select](settings.md#focus-on-select) is on.

## Turn it off

The [Focus on Category setting](settings.md#focus-on-category) in the gear popover turns it off.
Off makes nothing in the bar clickable and clears any category that is lit.
It works in the server viewer and in [exported sites](export.md).
