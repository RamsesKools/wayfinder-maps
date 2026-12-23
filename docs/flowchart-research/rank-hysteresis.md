# Rank hysteresis: prototype report

Part of [the flowchart layout research](flowchart-layout-research.md), answering [#136](https://github.com/RamsesKools/wayfinder-maps/issues/136).

Should a ticket keep its previous rank (column) on a live update, unless a blocker pushes it further?
The prototype is a [small patch](../../prototypes/rank-hysteresis/README.md) on the shipped layout.
Both sides below watch the same synthetic "Docs site search" map through the five steps of [the morph report](morph-report.md#morph-steps), with the tween slowed 5x.

![Without and with rank hysteresis](rank-hysteresis.gif)

## Box movement

Distance moved by the tickets present before and after a step, in pixels at zoom 1 (one column is 288 px).

| Step | Mean without | Mean with | Worst without | Worst with | Tickets changing column, without / with |
|---|---|---|---|---|---|
| 1, add two tickets | 133 | 133 | 166 | 166 | 0 / 0 |
| 2, add three links | 120 | 120 | 2898 | 2898 | 5 / 5 |
| 3, remove links | 405 | 64 | 2930 | 289 | 7 / 0 |
| 4, delete #42 | 263 | 96 | 2313 | 594 | 4 / 0 |
| 5, delete a leaf, add #92 | 133 | 94 | 387 | 347 | 1 / 1 |

- Additions move exactly the same: depth can only grow, so there is nothing to hold on to.
- Removals get much calmer: steps 3 and 4 move 4x and 3x less on average, and no ticket changes column.

## Drift

After step 5, compared with a fresh load of the same map:

| | Without | With |
|---|---|---|
| Tickets off their true depth (of 45 linked) | 0 | 10 |
| Columns off, worst ticket | 0 | 10 |
| Columns in the map | 9 | 15 |

![Step 5, without and with](img/hysteresis-step5.png)

- #58 and #63 have no blockers left, yet stay far from Start on long edges, so the frontier no longer reads from the left.
- The drifted tickets are #58 to #67, #75 and #92, mostly the chain behind the deleted #42.

## Reset

Previous ranks only live in the open page, so the patch already resets on reload.
Keeping them across reloads would need extra storage, and the drift would then only grow.

## Options

- Drop: the map always shows true depth, removals keep sliding subtrees.
- Adopt with reset (the patch as is): calm removals, drift until reload.
- Adopt without reset: not worth it, see above.

## Decision

Adopt behind a setting, with a reset:

- A "Sticky columns" switch in the gear popover, off by default.
- A "Reset layout" button under it, which morphs the map to its fresh layout.
- Columns are only kept while the map is open, nothing is saved.
