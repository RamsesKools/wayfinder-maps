# Flowchart layout for the viewer: research and decision

Research and decision for a flowchart mode next to the star map, from [#122](https://github.com/RamsesKools/wayfinder-maps/issues/122).
The live-update comparison with GIFs is in [the morph report](morph-report.md).

## Why

The star map places tickets with a physics simulation.
It looks great, but the picture is a bit random: the same dependency chain can land anywhere, and you cannot follow the flow from start to goal at a glance.
So we want a second layout, a swimlane-style flowchart that reads left to right (or top to bottom) like a process diagram.
A flowchart is a bit more boring to look at than the star map, but it can be clearer and easier to read, and that is the point.

## What we want from the flowchart

- A second layout mode, switched with a button next to the compass.
  The star map stays.
- Flow direction follows the compass: east by default, south at least.
- The column (rank) comes from the existing depth logic in `columns.js`, so both layouts agree on how deep a ticket is.
- Shapes by ticket type: grilling is a diamond, research a parallelogram, prototype a rounded rectangle, task and implement a rectangle.
- Start and goal are pills, and the goal is a box that holds the fog items.
- Flat fill by status, a ring on the frontier, a red border for undermined tickets.
- Orthogonal edges with rounded corners: satisfied edges solid, unsatisfied dashed.
- Tickets without any dependency sit in their own unconnected row.
- Light and dark mode that mirror the Wayfinder docs site.
- Decision and implement tickets share one layout for now.
  Lanes ("Decide" and "Implement") are agreed in principle and deferred.

## What we tried

Three throwaway prototypes, one per layout technique, each on its own branch and PR.
All three read the same graph JSON as the viewer, run on the Go server with the map picker and recents, support pan and zoom, and live-reload with a 600 ms tween.

| Technique | Issue | PR | Branch |
|---|---|---|---|
| Dagre | [#116](https://github.com/RamsesKools/wayfinder-maps/issues/116) | [#119](https://github.com/RamsesKools/wayfinder-maps/pull/119) | `ramsespostnl/flowchart-dagre` |
| ELK (elkjs) | [#117](https://github.com/RamsesKools/wayfinder-maps/issues/117) | [#120](https://github.com/RamsesKools/wayfinder-maps/pull/120) | `ramsespostnl/flowchart-elk` |
| Custom layout | [#118](https://github.com/RamsesKools/wayfinder-maps/issues/118) | [#121](https://github.com/RamsesKools/wayfinder-maps/pull/121) | `ramsespostnl/flowchart-custom` |

The PRs are not merged, but their branches stay.
`ramsespostnl/flowchart-custom` (`prototypes/flowchart-custom/layout.js` and `index.html`) is the reference for the implementation.

- Dagre: layered layout from a vendored library, with orthogonal routing added by us.
- ELK: elkjs, strong layered layout and orthogonal edge routing, but a heavy dependency.
- Custom: vanilla JS, no dependencies.
  Ranks from `columns.js`, barycenter sweeps to order tickets inside a column, chains stacked as sub-rows, our own orthogonal routing.

### Cost

Line counts are for the final prototype branches, sizes are raw and gzipped.

| | Prototype code | Dependency | Layout time, 46 tickets |
|---|---|---|---|
| Dagre | `index.html` 363 lines | `@dagrejs/dagre` 3.1.5, 51 KB (18 KB gz), one vendored file | 8 to 21 ms |
| ELK | `index.html` 557 lines, ELK part about 40 | `elkjs` 0.12.2, 1.6 MB (470 KB gz) | 40 to 100 ms |
| Custom | `layout.js` 245 lines plus `index.html` 292 lines | none | 2 to 8 ms |

All three are fast enough to re-layout on every poll, so speed does not decide anything here.

## What we found

### Look and routing

- Dagre: clean on the 20 ticket demo, ranks match `columns()` exactly (fed as `minlen`).
  It only returns polylines, so the orthogonal routes are ours, long edges hug unrelated tickets and fan-in stacks arrows on one port.
- ELK: the best routing out of the box, with partitions keeping our ranks.
  Arrows stop short of diamonds and parallelograms because ELK ends edges on the bounding box.
- Custom: readable and calm, long edges use dummy slots so they never cross a ticket.
  Weak spots are the greedy track assignment in gaps, no edge bundling, and diamonds that fit only two short lines of title.
  Crossings climb on bigger maps (6 on the 20 ticket demo, 26 on a 46 ticket map).
- In all three the unconnected row is laid out by hand below the graph, and Start and Goal fans add a lot of long edges, so they are drawn muted.
- Rotation to south flow was cheap in all three.
  Diagonal compass directions do not suit orthogonal routing, so this view sticks to the four axes.

### Bottom to top

The prototypes only did left to right (E) and top to bottom (S), but bottom to top (N) makes sense too: the goal sits on top and the map reads as a climb towards it.
It was fine to leave it out of the prototypes, because it adds no layout work.
The custom layout computes everything in a local frame (rank along one axis, slots along the other) and maps it to the screen at the end, so N is a mirror of S, and W a mirror of E.
So the implementation can offer all four axes that the compass already has, for the price of one transform and a check that labels stay upright.

### Fractional ranks

`columns()` can return fractional columns (the wave step is 0.5).
In the custom prototype this gave NaN positions and a frozen camera, in Dagre it stretched the ranks (33 tickets in the wrong rank on a 46 ticket map).
All three now round the ranks, which keeps every blocker gap at 1 or more, and guard the fit against NaN and empty graphs.
The implementation must do the same.

### Live updates and morphing

We wanted to know what happens when a map changes while it is open.
So we took a 46 ticket map and ran five cumulative edits: add two tickets, add three links, remove two links, delete a ticket with dependents, delete a leaf and add a late ticket.
The numbers below come from the prototype findings ([#116](https://github.com/RamsesKools/wayfinder-maps/issues/116), [#117](https://github.com/RamsesKools/wayfinder-maps/issues/117), [#118](https://github.com/RamsesKools/wayfinder-maps/issues/118)), the visuals in [the morph report](morph-report.md) replay the same steps on a public synthetic map.

- Current star map, kept open: survivors do not move, new tickets appear near a connected neighbour.
  Positions drift away from true depth until the map is reopened.
- Current star map, reopened: the whole layout is solved again and can look very different from the previous picture.
- Flowchart layouts are a function of the whole graph, so any edit can change ranks and slide whole columns, whatever the engine.

| | Stability lever | Mean survivor movement, steps 1 to 5 (E flow) | Worst single move |
|---|---|---|---|
| Dagre | insertion order hint, flip, median shift | 55 to 352 px, global slot reshuffles | 1548 px |
| ELK | model order plus position hints | 75 to 438 px, steps 3 and 4 move 41 and 43 of 46 tickets | 1495 px |
| Custom | barycenter order seeded from the previous layout | 125 to 473 px with seeding, 126 to 623 px without (1.5x to 3.5x less from step 2 on) | 1758 px |

The large moves are rank moves, not reordering.
X comes from `columns()` in all three, so one long-range link or one removed blocker slides whole subtrees by one to six columns.
Only a change to the rank logic (rank hysteresis: keep a ticket's previous rank unless a blocker forces it) would reduce that, not a different engine.
It is now the [Stable layout](../features/flowchart.md#stable-layout) setting: over these five steps it halves the mean movement, and the map ends 15 columns wide instead of 9 (#136).
Inside a stable rank, the custom seeding keeps the order calm and the morph reads as sliding rather than scrambling.

## Decision

Use the custom layout.

The main reasons, from the user:

- Fewer dependencies is better.
- We can more easily customize and build exactly what we need, and optimize the code to be more efficient.

Backing that up:

- It is the most controllable: we own the ordering step, so we can seed it from the previous layout and keep survivors in place after an edit.
- It has no dependency: no bundle size, no vendoring and no upgrade chores, which fits a viewer that has none today.
- Ranks come straight from `columns.js`, so both layouts agree on depth.
- Lanes, rotation and the unconnected row are our own code and easy to change later.
- Its look was the favourite of the three (see the side by side stills in the morph report).

What we accept: we maintain crossing reduction and routing ourselves, and edits that change ranks still slide whole subtrees.

## Implementation plan

The work continues as a Wayfinder map: [Flowchart mode for the viewer](https://github.com/RamsesKools/wayfinder-maps/issues/126).
The full decisions are in its planning ticket, [Plan the flowchart mode implementation](https://github.com/RamsesKools/wayfinder-maps/issues/127).
In short:

- Controls: a style toggle (star map or flowchart, two new icons) and a sun and moon button for the flowchart, next to the compass.
  Stored as `style` and `theme`, with a separate `flowDir` (E, S or N); the compass hides the other arrows in flowchart mode.
- Rendering: on the existing canvas, with a pure layout module and its own painter.
  The star painting moves out of `draw.js` first.
- Ranks: pure dependency depth (`columns()` without waves), so no rounding and `columns.js` stays as is.
- Live updates: ordering seeded from the previous layout and a 600 ms tween.
  Rank hysteresis gets its own prototype with side by side GIFs.
- Look: star map colours, two shapes (rounded rectangle for decisions, elongated hexagon for implement tickets), the same glyphs, claimed glow, panel, top bar and bottom bar.
- Docs site: the same toggle in the header, the demo follows it live, and a flowchart backdrop is fine-tuned with the user.
- Tests: layout properties and a stability test, no pixel diffs.
- Slicing: implement tickets, one PR each, stacked where needed.
  The look, light palette, directions, unconnected row and docs site backdrop are fine-tuned live with the user.
- Out of scope for now: lanes.
  Separate ideas: export formats ([#124](https://github.com/RamsesKools/wayfinder-maps/issues/124)) and AFK or HITL on more ticket types ([#125](https://github.com/RamsesKools/wayfinder-maps/issues/125)).
