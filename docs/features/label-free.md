# Label-free ticket info

In a shared GitHub repo or Azure DevOps project, `wayfinder:*` labels and tags can be in the way, or you may not be allowed to add them.
A line at the end of the description does the same job.

```markdown
## Question

Which bin fits?

Wayfinder: task, afk
```

![Labels or a Wayfinder line go into pull, which writes a clean mirror](../images/label-free.svg)

## The line

- It is the last non-empty line of the description: `Wayfinder:` and comma-separated words, in any case, bold and backticks ignored.
- Words: `research`, `prototype`, `grilling`, `task`, `implement`, `afk`, `hitl`, `out-of-scope`, `map`, `no-labels`.
- One unknown word makes the whole line ordinary text, and `lint` hints at it.
- `pull` always reads labels and the line, and strips a valid line from the mirrored body.
- Any `wayfinder:*` label wins over the line, except that `out-of-scope` counts from either.
- A ticket with neither is a `task` that needs you (HITL).

## Marking a map

| Style | Mark on the map item |
| --- | --- |
| `labels` | the `wayfinder:map` label or tag |
| `no-labels` | `Wayfinder: map, no-labels` |

Marking is optional: any parent opens by its URL.
The splash lists parents that are marked or have a marked child.

The repo's `AGENTS.md` holds the default style for new maps, which [`doctor --fix`](doctor.md#-fix) asks for.
A map's own mark wins over it.

## Lint

An unmarked map gets one hint, and `lint --hints` lists everything you could improve.
Hints never change the exit code.

```console
$ wayfinder-maps lint .plan/worm-bin
.plan/worm-bin/map.md: hint: this map is not marked: add the wayfinder:map label (tag) to the map item, or end its description with `Wayfinder: map, no-labels`; `lint --hints` lists more

0 error(s), 0 warning(s), 1 hint(s)
```

On a marked map, `lint` warns when a label and a line disagree, when a ticket doesn't match the map's style, and about an unmarked ticket or one whose marks name no type.

```console
$ wayfinder-maps lint .plan/worm-bin
.plan/worm-bin/tickets/66-unmarked-child.md: warn: unmarked ticket, read as a task: end the description with `Wayfinder: <type>`

0 error(s), 1 warning(s)
```
