# Tracker: GitHub issues

The adapter for [`wayfinder-maps`](SKILL.md) maps kept as GitHub issues: the map is an issue, and its direct sub-issues are the tickets.

`wayfinder-maps pull` mirrors a map into the [local markdown layout](TRACKER-MARKDOWN.md) to read it.
The mirror is a gitignored cache that each pull wipes: **write to GitHub, never to the mirror**.

## Picking this backend

A repo picks it in its `AGENTS.md` (or `CLAUDE.md`):

```markdown
## Wayfinder maps

Maps are GitHub issues on `<owner>/<repo>`: follow `TRACKER-GITHUB.md` in the wayfinder-maps skill.
`.plan/` is a gitignored cache.
Map style for new maps: labels. A map's own mark overrides this.

- [<map title>](<map URL>): refresh with `wayfinder-maps pull <owner>/<repo> <map number> .plan/<slug>`.
```

Ask the user for the [map style](SKILL.md#map-style), `labels` or `no-labels`, and write it in that line.
Add a line per map you chart, and `.plan/` to `.gitignore`.
If `doctor --fix` wrote the section, keep your lines below its `<!-- wayfinder-maps:end -->` marker.

## Setup

You need `gh` 2.94 or later, logged in, and `wayfinder-maps` (0.62 or later for a label-free map).
Every `gh` command below also needs `-R <owner>/<repo>`.
If the active `gh` account is the wrong one, put `GH_TOKEN="$(gh auth token --user <login>)"` before each `gh` (inside the label loop too), and pass `--account <login>` to `pull`.
Don't use `gh auth switch`: it changes the account for every other session.
If a tool, a sign-in or reading the map fails, run `wayfinder-maps doctor <map URL>` to find the cause.

For a `labels` map, create the labels once per repo (an "already exists" error is fine):

```sh
for t in research prototype grilling task implement afk hitl map; do gh label create "wayfinder:$t"; done
```

| Fact | On GitHub |
|---|---|
| Map | `wayfinder:map` label |
| Ticket number | Issue number |
| Type | `wayfinder:<type>` label, exactly one |
| AFK | `wayfinder:afk` label as well; without it the ticket is HITL |
| Explicit HITL | `wayfinder:hitl` label, only when the user asks; it wins over AFK |
| Blocking | Native "blocked by" |
| Claim | Assignee on an open issue |
| `resolved` | Closed as completed |
| `out_of_scope` | Closed as not planned |
| Answer | Comment on the ticket |

The labels in this table are for a `labels` map; a [label-free map](#label-free-maps) says the same in a line.
Keep the map flat: deeper sub-issues are not read.
Never delete an issue, and never close one as duplicate (`pull` reads that as resolved).

## Label-free maps

A `no-labels` map adds no `wayfinder:*` label: the last line of each description carries the info.

- Map: `Wayfinder: map, no-labels`
- Ticket: `Wayfinder: <type>`, plus `, afk` or `, hitl` as the table says, e.g. `Wayfinder: task, afk`. Every ticket has one, with a type.
- To change the type or the AFK mark, edit the line.
- The line stays the last line of the description: add map index lines and ticked criteria above it.

Fetch and save a body as in [Editing the map](#editing-the-map).
`pull` reads the line on every map and strips it from the mirror, but any `wayfinder:*` label wins over it.

## Create the map

The map issue's title is the map's name, and its body is the [map body](SKILL.md#the-map-body) without an H1.
Include every section heading, even when it is empty.

```sh
gh issue create --label wayfinder:map --title "<map title>" --body-file map.md
# label-free: no --label, and map.md ends with the Wayfinder line
```

Link tickets by name with their full URL, `[<title>](https://github.com/<owner>/<repo>/issues/<n>)`, owner and repo spelled as you pass them to `pull`.
`pull` rewrites only that form, so a `#12` shorthand is invisible to `lint` and the viewer.
Put one ticket link in each index line: `lint` counts every link as an entry.

A fog patch is one bullet, with the anchor only if you know which open ticket clears it:

```markdown
- **<Patch title>.** <prose> <clears-with: 12>
```

## Create tickets

```sh
gh issue create --parent <map> --label wayfinder:<type> --title "<title>" --body-file ticket.md
# AFK tickets also get: --label wayfinder:afk
# Tickets the user asks to be called out as theirs: --label wayfinder:hitl
# Label-free: no --label at all, and ticket.md ends with the Wayfinder line.
# Mark an existing ticket AFK; wayfinder:hitl wins, so remove it first if set:
gh issue edit <n> --add-label wayfinder:afk   # --remove-label wayfinder:hitl
```

The body is `## Question`, or for an implement ticket `## What to build` with acceptance criteria.
Never put `## Answer` or `## Ruled out` in the body: with text under it, `pull` reads the ticket as closed.

To adopt an existing issue: `gh issue edit <map> --add-sub-issue <n>`, then label it, or add the line.

## Wire blocking

In a second pass, once the tickets have numbers:

```sh
gh issue edit <n> --add-blocked-by <m>,<k>
gh issue edit <n> --remove-blocked-by <m>
```

Both ends are tickets of the same map.

## Frontier

```sh
wayfinder-maps pull <owner>/<repo> <map> .plan/<slug>
wayfinder-maps status .plan/<slug>
```

Go by `status` rather than GitHub's "Blocked" badge, which clears when a blocker is ruled out.

## Claims

Before any work, check the ticket is still unclaimed, then claim it:

```sh
gh issue view <n> --json state,assignees,updatedAt
gh issue edit <n> --add-assignee @me
```

Several sessions can work one map, since GitHub hands out the numbers.
They may share an account, so any assignee means taken, even your own.

**A claim is stale after 72 hours without an update to the issue.**
Say so out loud when you find one.
Release a claim you abandon with `gh issue edit <n> --remove-assignee @me`; on a closed ticket the assignee stays.

## Resolve

1. Post the answer as a comment, then close:

   ```sh
   gh issue comment <n> --body-file answer.md
   gh issue close <n> --reason completed
   ```

2. Add the gist line to the map's Decisions so far, or Implemented so far.

Commit and push assets outside `.plan/` (it is gitignored, and `pull` wipes the map's folder), and link them from the answer.

### Implement tickets

Put `Closes #<n>` in the PR body: one keyword per ticket, and `<owner>/<repo>#<n>` from another repo.
Leave the ticket open: the merge closes it, and `pull` reads the PR from the link.
After the merge, add its line to Implemented so far.

- The keyword only links on a PR into the default branch. For a stacked PR, check `gh pr view <pr> --json closingIssuesReferences` once it is retargeted, before it merges.
- The worker ticks the criteria in the issue body, and comments only what the PR doesn't say.
- Work that ships without a PR is resolved like any other ticket.

## Editing the map

`gh issue edit` replaces the whole body and the last write wins, so fetch it right before each edit:

```sh
gh issue view <map> --json body --jq .body > /tmp/map-<map>.md
# edit it
gh issue edit <map> --body-file /tmp/map-<map>.md
```

With a hub, the hub alone edits the map and creates tickets; a worker writes only its own ticket.

## Out of scope

```sh
gh issue close <n> --reason "not planned" --comment "<why>"
```

This is the same on a label-free map.
Then add its line to the map's **Out of scope**.
Rewire or rule out the tickets it blocks: a ruled-out blocker never unblocks them.

## Undermined decisions

GitHub has no field for it, and the viewer doesn't paint it.
Comment `Undermined by <URL>: <what broke>` on the undermined ticket, and add the same to its map line with the other ticket's name, unlinked.

## Verify

Check your own writes, after the last one:

```sh
wayfinder-maps pull <owner>/<repo> <map> .plan/<slug>
wayfinder-maps lint .plan/<slug>
```

`lint` covers edges, cycles, the index, stale claims and fog anchors.
If `pull` warns that a ticket links more than one PR, check that it picked the one that shipped.
Check the rest by hand:

1. Every ticket you created is in `tickets/`, with its type in the map's style (`lint` warns about an unmarked one, which reads as a task).
2. Every ticket you resolved has its answer in `comments/<n>/`, or a `pr:` in its ticket file.
3. The gist on the map says what the answer says.
4. Every fog title names a question no ticket holds.
5. No progress count is written in the map or the repo.
