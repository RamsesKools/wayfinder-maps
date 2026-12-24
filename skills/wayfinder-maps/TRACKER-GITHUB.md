# Tracker: GitHub issues

The adapter for [`wayfinder`](SKILL.md) maps kept as GitHub issues.
The map is an issue, its direct sub-issues are the tickets, and GitHub holds type, edges, claims and status natively.

`wayfinder-maps pull` mirrors a map into the [local markdown layout](TRACKER-MARKDOWN.md) to read it.
The mirror is a gitignored cache that each pull wipes: **write to GitHub, never to the mirror**.

## Picking this backend

A repo picks it in its `AGENTS.md` (or `CLAUDE.md`):

```markdown
## Wayfinder maps

Maps are GitHub issues on `<owner>/<repo>`: follow `TRACKER-GITHUB.md` in the wayfinder-maps skill.
`.plan/` is a gitignored cache.

- [<map title>](<map URL>): refresh with `wayfinder-maps pull <owner>/<repo> <map number> .plan/<slug>`.
```

Add a line per map you chart, and `.plan/` to `.gitignore`.

## Setup

You need `gh` 2.94 or later, logged in, and `wayfinder-maps`.
Every command below takes `-R <owner>/<repo>`, left out here for brevity.
If the active `gh` account is the wrong one, prefix each command with `GH_TOKEN="$(gh auth token --user <login>)"`: `gh auth switch` changes the account under every other session.

Create the labels once per repo (an "already exists" error is fine):

```sh
for t in research prototype grilling task implement afk; do gh label create "wayfinder:$t"; done
```

| Fact | On GitHub |
|---|---|
| Ticket number | Issue number |
| Type | `wayfinder:<type>` label, exactly one |
| AFK task | `wayfinder:afk` label as well |
| Blocking | Native "blocked by" |
| Claim | Assignee on an open issue |
| `resolved` | Closed as completed |
| `out_of_scope` | Closed as not planned |
| Answer | Comment on the ticket |

Only direct sub-issues are tickets: keep the map flat.
Never delete an issue, and never close one as duplicate (`pull` reads that as resolved).

## Create the map

The map issue's title is the map's name, and its body is the [map body](SKILL.md#the-map-body) without an H1.
Write all the section headings from the start, empty or not.

```sh
gh issue create --title "<map title>" --body-file map.md
```

Link tickets by name with their full URL, `[<title>](https://github.com/<owner>/<repo>/issues/<n>)`, owner and repo spelled as you pass them to `pull`.
`pull` rewrites only that form, so a `#12` shorthand is invisible to `lint` and the viewer.

A fog patch anchors to an issue number: `<clears-with: 12>`.

## Create tickets

```sh
gh issue create --parent <map> --label wayfinder:<type> --title "<title>" --body-file ticket.md
```

The body is `## Question`, or for an implement ticket `## What to build` with acceptance criteria.
It has no `## Answer` or `## Ruled out` heading: `pull` copies the body into the ticket file, where either one closes the ticket.

To adopt an existing issue: `gh issue edit <map> --add-sub-issue <n>`, then label it.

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

GitHub allocates numbers atomically, so sessions may work one map at once.
Sessions sharing an account look alike though, so any assignee means taken.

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

Assets are committed and pushed to the repo, and linked from the answer.

### Implement tickets

The PR body says `Closes #<n>` (repeat the keyword for each ticket, and use `<owner>/<repo>#<n>` from another repo).
The merge then closes the ticket and `pull` records the PR, so leave it open until then.

- GitHub links a keyword only on a PR into the default branch: a stacked PR links once it is retargeted, so check `gh pr view <pr> --json closingIssuesReferences` before it merges.
- The worker ticks the criteria in the issue body, and comments only what the PR doesn't say.
- Work that ships without a PR is resolved like any other ticket.

## Editing the map

`gh issue edit` replaces the whole body and the last write wins, so fetch it right before each edit:

```sh
gh issue view <map> --json body --jq .body > map.md
# edit map.md
gh issue edit <map> --body-file map.md
```

With a hub, the hub alone edits the map and creates tickets; a worker writes only its own ticket.

## Out of scope

```sh
gh issue close <n> --reason "not planned" --comment "<why>"
```

Then add its line to the map's **Out of scope**.
Rewire or rule out the tickets it blocks: it never unblocks them.

## Undermined decisions

GitHub has no field for it, and the viewer doesn't paint it.
Comment on the undermined ticket, `Undermined by <URL>: <what broke>`, and say the same in its map line.

## Verify

Check your own writes, after the last one:

```sh
wayfinder-maps pull <owner>/<repo> <map> .plan/<slug>
wayfinder-maps lint .plan/<slug>
```

`lint` covers edges, cycles, the index, stale claims and fog anchors.
A `pull` warning about several linked PRs means an implement ticket should name one.
Check the rest by hand:

1. Every ticket you created is in `tickets/` and has one type label (`pull` reads a missing one as grilling).
2. Every ticket you resolved has its answer in `comments/<n>.json`, or a `pr:` in its ticket file.
3. The gist on the map says what the answer says.
4. Every fog title names a question no ticket holds.
5. No progress count is written in the map or the repo.
