# Start and goal

The viewer gives the map a beginning and an end.
A virtual start node sits before every ticket without blockers, and a goal cloud at the far end holds the fog: the parts of the effort not yet specified.
The map reads as a journey from where you are to where you are going, with the tickets in between.
The start carries the map's title, plus the issue or work item number on a mirrored map, and clicking it [opens the map's panel](ticket-comments.md).
Zoomed far out on the star map, that title drops out along with the ticket titles.

![The star-map laid out left to right from a start node to a goal cloud holding the fog](../images/demo.png)

## Click through the fog

A fog item that names the ticket that will clear it (`<clears-with: 18>`) is a shortcut to that ticket.
Click it to select the ticket, open its panel and center it, exactly as if you had clicked the ticket itself.
Items without a ticket, or naming one that is not on the map, stay put.

On the star map, linked patches get a ringed beacon and the ticket number.

![The goal cloud with two linked patches, ringed and numbered, and one plain unlinked patch](../images/fog-click-starmap.png)

In [flowchart mode](flowchart.md), click any item in the goal box that shows a `#NN`.

![The flowchart goal box listing three items, two of them with a ticket number](../images/fog-click-flowchart.png)

The [compass](compass.md) sets which way the journey runs, and [ticket placement](ticket-placement.md) decides where each ticket sits.
