# How wayfinder-maps could show Beads work

Part 3 of [#220](https://github.com/RamsesKools/wayfinder-maps/issues/220), checked 2027-01-01 against `bd` 1.5.1.
Explanation only, no picks.
[Part 1](../explainer/index.html) explains Beads, [part 2](../tools/README.md) surveys the existing tools.

## What you are looking at

- Screenshots of today's viewer: the [demo data](../explainer/demo/demo.jsonl) turned into throwaway wayfinder maps by [beads2map.py](mockups/beads2map.py). Wisps are left out.
- Images titled "Sketch": hand-placed drawings of things the viewer cannot draw today ([sketches.mjs](mockups/sketches.mjs)).
- Nothing in wayfinder-maps changed.

## What is worth seeing

| What | The question it answers | In the demo | `bd` shows it with |
| --- | --- | --- | --- |
| Ready work | What can start now? | 4 beads: the epic, a chore, a feature, a photos screen step | `bd ready --explain` |
| Dependencies | Why not this one? | 8 blocked beads (one is a wisp step) | `bd blocked`, `bd dep tree`, `bd graph` |
| Hierarchy | What is this part of, how far along? | epic, feature, 2 tasks (3 levels) | `bd list`, `bd epic status` |
| In progress | Who holds what, is the claim alive? | 3 claims, each with a lease | `bd list`, `bd swarm status` |
| Molecules | Where is this run of a process? | `ship-feature`, 3 of 8 steps closed | `bd mol current`, `bd mol progress` |
| Gates | What waits on the outside world? | 1 open `gh:pr` gate | `bd gate list` |

Quieter things: `discovered-from` (the bug found during the spike), `supersedes`, `related`, deferred work, comments and memories.

Two traps for any view:

- Blocking is inherited: `8bg.4.1` has no blocker of its own, yet is blocked because its parent is. An edge-only graph gets this wrong.
- Rollups differ: `bd epic status` and `bd swarm status` count direct children (2 of 5), all descendants give 2 of 7.

## Which view fits what

| View | Good at | Weak at | Who draws something like it |
| --- | --- | --- | --- |
| Flowchart (layered DAG) | order, blockers, molecules, gates | parents (unless boxed), hundreds of beads | `bd graph`, BeadSpec, Scotty, BeadBoard |
| Starmap | the shape of the whole effort, where the frontier is | reading exact chains, many same-type nodes | Maggie's force graph is the closest |
| Tree or outline | hierarchy, rollups | cross-branch dependencies | `bd list`, b9s, Beadbox, Beadazzle, beads-web |
| Board by status | ready, doing, blocked at a glance | why something is blocked | most tools in the survey |
| Stepper or pipeline | one molecule, "you are here" | anything wider than one run | none found drawing molecule steps as a diagram |
| Timeline | history, forecast | what to do next | Beadbox, bd-board, beadcyte |

Tool claims come from [part 2](../tools/README.md), which did not run them.

### What `bd graph --html` draws today

Built in, run on the demo. Epic:

![bd graph HTML of the epic: a force layout, blocks edges solid, parent-child dashed](images/bd-graph-epic.png)

Molecule:

![bd graph HTML of the molecule: nodes overlap around the molecule root](images/bd-graph-molecule.png)

- Force layout, so order does not read left to right.
- The blocked beads show in the "Open" color here.
- The terminal `bd graph` does layer by order.

## Today's viewer on the demo data

Beads concepts mapped onto wayfinder tickets for these screenshots:

| Beads | Wayfinder | Fit |
| --- | --- | --- |
| `blocks` | `blocked_by` | direct |
| `bd ready` | frontier | close, see below |
| claim with a lease (5 minutes in the demo) | `claimed_by`, flagged stale by `lint` after 72h | partial |
| closed, `close_reason` | `## Answer` | direct |
| `decision`, `spike` | grilling, research | close |
| `task`, `bug`, `feature`, `chore`, `story` | implement | close |
| `epic`, `milestone`, molecule root | none, drawn as implement | missing |
| `gate` | none, drawn as task | missing |
| `parent-child` | none | missing |
| deferred, superseded | out of scope | loses "comes back later" |
| priority, other links, comments, memories, wisps | dropped in these mockups | |

### A molecule: close to a natural fit

![Flowchart of the ship-feature molecule in the wayfinder viewer](images/wf-mol-0s2-flowchart.png)

Fan-out, fan-in and progress read well.
But the open `gh:pr` gate glows as frontier, ready to claim, while it is a wait nobody can claim (`bd mol current` also tags it `[ready]`, `bd ready` leaves it out).

![Starmap of the same molecule](images/wf-mol-0s2-starmap.png)

### One epic as one map

![Flowchart of the epic's children in the wayfinder viewer](images/wf-8bg-flowchart.png)

"Normalize ingredient names" glows as ready: with parents dropped, the inherited block is gone.

![Starmap of the same epic](images/wf-8bg-starmap.png)

### The whole project, flat

![Flowchart of every permanent bead](images/wf-flat-flowchart.png)

7 frontier tickets against 4 in `bd ready`: the extras are `8bg.4.1`, the `gh:pr` gate and the molecule root.
The epic and its children are no longer visibly related.

![Starmap of every permanent bead](images/wf-flat-starmap.png)

The starmap gets crowded, since most beads land as the same ticket type.

## Showing parent tasks

Wayfinder has one level: a map and its tickets.
Beads has up to 3 levels of children, plus cross-branch links (`Public beta` is blocked by the whole epic).

| Option | Gains | Costs |
| --- | --- | --- |
| Parent as its own map | works with today's views | cross-map links vanish, nesting needs a way down and back |
| Box around children | structure and order in one picture | layout gets hard with nesting and crossing edges |
| Collapsed card | scales, rollup at a glance | hides which child is blocking |
| Constellation outline | fits the starmap look | outlines overlap when families interleave |
| Ordinary node blocked by its children | no new shapes | reads as extra work, mixes "contains" with "waits on" |
| Outline beside the map | exact hierarchy, reasons in words | a second view to keep in step |

### Boxes (flowchart)

![Sketch of nested boxes around the epic's children](images/sketch-containers.svg)

### Collapsed cards

![Sketch of the epic and molecule collapsed into cards with progress bars](images/sketch-collapsed.svg)

### Constellation outlines (starmap)

![Sketch of outlines around parent groups in the starmap](images/sketch-starmap.svg)

### Outline

![Sketch of an indented tree with rollups and reasons](images/sketch-outline.svg)

## Molecules and gates

![Sketch of the molecule with gates as hexagonal waits and a you-are-here marker](images/sketch-molecule.svg)

- A gate needs to look unlike work, and say what it waits for (`human`, `timer`, `gh:run`, `gh:pr`, `bead`).
- A `human` gate is the nearest thing to wayfinder's "needs you" ([HITL](../../../docs/features/afk-hitl.md)) mark.
- Molecule step IDs are random (`pantry-mol-c45`), so order has to come from the links.

## Getting the data in

- A pulled mirror, as for GitHub and Azure DevOps maps: `bd export --all` into `.plan/`. A snapshot, so it goes stale.
- Reading `bd ... --json` live: needs `bd` on the viewer's machine, and a newer `bd` can [migrate the database on first read](../tools/README.md#the-short-picture).
- SQL or `bd serve`: server mode only.
- For "ready", a viewer can ask `bd ready --json` or copy its rules (inheritance, excluded types, deferral).

## Do wayfinder maps exist in Beads workflows?

Yes, as a community setup, not as a Beads feature.

- [Matt Pocock's wayfinder](https://github.com/mattpocock/skills/blob/main/docs/engineering/wayfinder.md) ships GitHub, GitLab and local Markdown trackers. A request to add Beads was [declined as first-class](https://github.com/mattpocock/skills/issues/980); it can be described under "Other".
- A [community Beads tracker template](https://github.com/LeonidShamis/mattpocock-skills/blob/beads-tracker/skills/engineering/setup-matt-pocock-skills/issue-tracker-beads.md) does that: the map is an epic labelled `wayfinder:map`, tickets are its children, and the frontier is `bd list --ready --parent <map> --no-assignee`. At least [one public repo](https://github.com/civ2boss/wic-scanning-app/pull/67) merged a similar adapter. Neither was run here.
- This repo's skill has adapters for Markdown, GitHub and Azure DevOps, not Beads.

Near relatives inside the Beads world:

- The `decision` and `spike` types, `bd human` and `human` gates cover "a question for someone".
- Gas Town's [`mol-idea-to-plan`](https://github.com/gastownhall/gastown/blob/main/internal/formula/formulas/mol-idea-to-plan.formula.toml) formula turns an idea into a reviewed plan and then beads. It is a fixed pipeline with one human gate and the plan in Markdown files, where a wayfinder map grows as questions get answered.
- Beads has no built-in destination, fog or decisions index; an epic's description can hold them by convention, as the template above does.
- None of the tools in [part 2](../tools/README.md) mentions drawing a wayfinder map.

## Not checked

- Anything at real scale: the demo has 23 beads.
- The community wayfinder setups and all community viewers (not run).
- Live reload from Beads, and server mode for these mockups (they use the exported JSONL).

## Redo the images

```sh
python3 mockups/beads2map.py ../explainer/demo/demo.jsonl <tmp>/maps   # then: wayfinder-maps serve <tmp>/maps/<name>
node mockups/sketches.mjs ../explainer/demo/demo.jsonl images
```
