# Flowchart prototypes: morph report

Part of [the flowchart layout research](flowchart-layout-research.md).
Prototype PRs: [#119 Dagre](https://github.com/RamsesKools/wayfinder-maps/pull/119), [#120 ELK](https://github.com/RamsesKools/wayfinder-maps/pull/120), [#121 custom](https://github.com/RamsesKools/wayfinder-maps/pull/121).

How does each layout behave when the map changes while it is open?
Here all three prototypes and today's viewer watch the same live map while we edit it in five steps.

The map is a synthetic "Docs site search" map with 46 tickets, generated for this test.
Each GIF plays the real 600 ms tween slowed down about 5x, with a hold on each step.
The measured numbers in [the research report](flowchart-layout-research.md#live-updates-and-morphing) come from the prototype runs on a 46 ticket map with the same steps.

## Morph steps

Each step builds on the previous one.

| Step | Change |
|---|---|
| 1 | Add #90 (research, after #38) and #91 (task, after #90 and #44) |
| 2 | Add three links: #52 to #55, #59 to #66, #62 to #75 |
| 3 | Remove the #60 to #61 link and clear all of #63's dependencies |
| 4 | Delete #42 and every reference to it |
| 5 | Delete leaf #53 and add #92 (implement, after #67, #84 and #91) |

## Current star map (baseline)

The same five steps on today's viewer, in two ways.

### Map stays open

New tickets appear near a connected neighbour, survivors keep their place, removed tickets vanish.

![Current star map, kept open](current-open.gif)

| Start | Step 5 |
|---|---|
| ![](img/current-open-step0.png) | ![](img/current-open-step5.png) |

### Map reopened after every step

The force layout is solved from scratch each time, so the picture can change a lot between steps.

![Current star map, reopened each step](current-reload.gif)

| Start | Step 5 |
|---|---|
| ![](img/current-reload-step0.png) | ![](img/current-reload-step5.png) |

## Dagre

![Dagre morph](dagre.gif)

| Start | Step 3 | Step 5 |
|---|---|---|
| ![](img/dagre-step0.png) | ![](img/dagre-step3.png) | ![](img/dagre-step5.png) |

## ELK

![ELK morph](elk.gif)

| Start | Step 3 | Step 5 |
|---|---|---|
| ![](img/elk-step0.png) | ![](img/elk-step3.png) | ![](img/elk-step5.png) |

## Custom layout

![Custom layout morph](custom.gif)

| Start | Step 3 | Step 5 |
|---|---|---|
| ![](img/custom-step0.png) | ![](img/custom-step3.png) | ![](img/custom-step5.png) |

## All settled screenshots

| Step | Dagre | ELK | Custom |
|---|---|---|---|
| 1 | ![](img/dagre-step1.png) | ![](img/elk-step1.png) | ![](img/custom-step1.png) |
| 2 | ![](img/dagre-step2.png) | ![](img/elk-step2.png) | ![](img/custom-step2.png) |
| 3 | ![](img/dagre-step3.png) | ![](img/elk-step3.png) | ![](img/custom-step3.png) |
| 4 | ![](img/dagre-step4.png) | ![](img/elk-step4.png) | ![](img/custom-step4.png) |
| 5 | ![](img/dagre-step5.png) | ![](img/elk-step5.png) | ![](img/custom-step5.png) |

## What the runs show

- Dagre: layout takes 8 to 21 ms, but any edit reshuffles slots globally, mean survivor move 55 to 352 px.
- ELK: layout takes 40 to 100 ms, steps 3 and 4 move 41 and 43 of 46 tickets, mean 426 to 438 px.
- Custom: seeding the barycenter order from the previous layout cuts mean movement 1.5x to 3.5x, but rank changes still slide subtrees by one to six columns.
- All three take x from `columns()`, so link and delete edits that change depth shift columns in every engine.

## Reproduce

- Run each prototype from its branch on the Go server (see the PR bodies), with `?effort=<map dir>` pointing at a copy of the test map.
- Apply the steps to the copy one by one and watch the page reload; the viewer polls `/api/version` every 1.5 s.
