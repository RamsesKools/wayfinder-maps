# Maps kept as GitHub issues

The wayfinder skill is tracker-agnostic: the same method can leave its map in an issue tracker rather than in `.plan/`.
`wayfinder-maps pull` mirrors such a map back into the local layout, so `status`, `lint` and the viewer read it like any other map.
The viewer can also [open a map from GitHub](../features/open-from-github.md) straight from the splash.

Agents create and update the map by following the skill's [GitHub adapter](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/wayfinder-maps/TRACKER-GITHUB.md).

```
wayfinder-maps pull [--account <gh-user>] [-q] <owner/repo> <map-issue-number> [out-dir]
wayfinder-maps pull [--account <gh-user>] [-q] <issue-url> [out-dir]
wayfinder-maps pull [--account <gh-user>] [-q] --refresh <out-dir>
```

You can paste what you copy from the browser.
These pull the same map:

```sh
wayfinder-maps pull https://github.com/acme/widgets/issues/10
wayfinder-maps pull https://github.com/acme/widgets 10
wayfinder-maps pull acme/widgets 10
```

- With an issue URL, the next argument is the out-dir.
- A trailing slash, query or `#issuecomment-...` on a URL is ignored.
- Other URLs, such as a pull request, are refused with the accepted forms.

It is built into the binary, so a [release install](../install.md) can pull right away.
The default out-dir is `.plan/<slug of the map's title>`, wiped and rewritten on each run.
It is a cache, so don't edit it by hand, and add the directory to the host repo's `.gitignore`.
A pull that fails part way leaves the previous mirror untouched.

## Prerequisites

`pull` needs the [GitHub CLI](https://cli.github.com) (`gh`) installed and logged in.
There is no token to configure and no `jq` or `bash`.
The rest of wayfinder-maps works without `gh`.

```
gh auth login      # once
gh auth status     # which account is active, and whether it is logged in
```

The account must be able to read the repo and its issues.
If not, `pull` stops before touching anything and says what to do:

```
$ wayfinder-maps pull acme/widgets 10      # gh not installed
wayfinder-maps pull: gh is not installed or not on PATH. Install it from https://cli.github.com, then run: gh auth login
$ wayfinder-maps pull acme/widgets 10      # gh not logged in
wayfinder-maps pull: gh is not logged in. Run: gh auth login (or set GH_TOKEN)
$ wayfinder-maps pull acme/secret 10       # no access to the repo or issue
wayfinder-maps pull: cannot read acme/secret#10 as gh account 'alice': Could not resolve to a Repository with the name 'acme/secret'. Check the repo name and issue number, and that this account can see the repo; check with: gh auth status
```

A GitHub [rate limit](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api) is reported as such, with GitHub's own message; wait and pull again.

These exit with code 2.
In the viewer the same message shows when a refresh fails.

```
$ wayfinder-maps pull acme/widgets 10
  #11  grilling  closed
  #12  research  open  @alice
  #13  prototype  closed
  #14  task  open
wayfinder-maps pull: #15 links more than one PR; using https://github.com/acme/widgets/pull/51
  #15  implement  closed
  #16  implement  open  @bob
  #17  grilling  closed
  #18  implement  closed
  #19  grilling  open
  #20  implement  closed
wayfinder-maps pull: acme/widgets#10 -> .plan/billing-rewrite-phase-1 (10 tickets)
$ cat .plan/billing-rewrite-phase-1/.source.json
{
  "repo": "acme/widgets",
  "map": 10,
  "auth": "gh",
  "account": "alice",
  "stamp": "370c1874475f418a8f048c565e0c66363498e55c917888beb038c9d0f02f0b36"
}
$ wayfinder-maps pull --refresh .plan/billing-rewrite-phase-1 | tail -1
wayfinder-maps pull: acme/widgets#10 -> .plan/billing-rewrite-phase-1 (10 tickets)
```

## Choosing the gh account

By default a pull runs as the active `gh` account.
`--account <gh-user>` pulls as another logged-in account, using that account's token (`gh auth token --user`), even if the active one has no access to the repo.
To make an account the default, set `WAYFINDER_GH_ACCOUNT` or `ghAccount` in `settings.json`, or fill in gh account in the viewer's [settings menu](../features/settings.md#gh-account).
An account that is not logged in stops the pull before it touches GitHub or the mirror (exit 2).

Each pull writes `<out-dir>/.source.json` (repo, map issue, `gh` auth kind and account, plus the `stamp` the viewer's [auto-refresh](../features/pull.md#auto-refresh) compares against).
`wayfinder-maps pull --refresh <out-dir>` re-pulls from it with the stored account, even if the active `gh` account has changed since; `--account` on a refresh switches the stored account.
An explicit `--account` beats the stored one, which beats `WAYFINDER_GH_ACCOUNT`, which beats the `ghAccount` [setting](../configuration.md), the default for everything you pull.
Maps pulled before `.source.json` existed need one manual pull to get the file.

```
$ gh auth status | grep -E "account|Active"      # bob is active, alice has access
$ wayfinder-maps pull acme/secret 10
wayfinder-maps pull: cannot read acme/secret#10 as gh account 'bob': Could not resolve to a Repository with the name 'acme/secret'. ...
$ wayfinder-maps pull --account ghost acme/secret 10
wayfinder-maps pull: gh account 'ghost' is not logged in. Run: gh auth login
$ wayfinder-maps pull --account alice acme/secret 10
```

## Progress

On a terminal, `pull` draws a progress bar with `N/M items` below the per-ticket log.
Off a terminal (CI, pipes), it prints plain `pulled N/M items` lines instead.
Tickets are [fetched in batches of 50](../features/pull.md#fast-on-large-maps), and both the per-ticket log and the progress advance a batch at a time.
The total moves: it is 1 until the first batch is in, then the ticket count plus the map issue.
`-q`/`--quiet` silences the bar and the lines (the per-ticket log stays).

![The progress bar on a terminal](../images/pull-cli-tty.png)

```
$ wayfinder-maps pull --account alice acme/widgets 100 | cat    # 120 tickets
  #101  grilling  closed
  ...
  #150  implement  closed
pulled 51/121 items
  ...
pulled 101/121 items
  ...
pulled 121/121 items
wayfinder-maps pull: acme/widgets#100 -> .plan/billing-rewrite (120 tickets)
```

The viewer counts batches instead (`1/3 batches`), see [Pull from GitHub](../features/pull.md).

## Comments

Every comment, on open and closed tickets alike, is saved as its own Markdown file, numbered oldest first:

```text
.plan/billing-rewrite/comments/
  map/0001.md      the map issue's comments
  101/0001.md      ticket #101, first comment
  101/0002.md
```

```markdown
---
author: alice
created_at: 2026-04-05T10:00:00Z
html_url: https://github.com/acme/widgets/issues/101#issuecomment-1
---

Invoices are immutable.
```

A comment whose author has been deleted reads as `ghost`, as on GitHub.
Only tickets GitHub counts comments on are read, one request each, and a folder exists only where there were comments.
A mirror pulled before v0.52 holds `comments/<n>.json` instead: the viewer still reads it, and the next pull replaces it.

A closed ticket with comments gets `_Closed on GitHub; see its comments._` as its `## Answer` or `## Ruled out`, so its status still derives from the ticket file.
The viewer shows the comments in the [ticket panel](../features/ticket-comments.md).

## How issues map to tickets

`pull` reads issues the way the adapter writes them, with one adjustment:

- The map body's ticket references (issue URLs) are rewritten to `./tickets/NN-<slug>.md`, which is the only form Decisions-so-far is scanned for.
  `## Decisions so far`, `## Implemented so far` and `## Out of scope` are generated only when the map body carries no section of that name.

Without labels, a [`Wayfinder:` line](../features/label-free.md) ending the description says the same, and a ticket with neither is a task.
The label `wayfinder:implement` makes a ticket `type: implement`, and `wayfinder:afk` writes `afk: true`; without it a ticket is HITL.
`wayfinder:hitl` writes `afk: false`, which badges the ticket in the viewer while it is open, and wins over `wayfinder:afk`.
A ticket with no type label is read as grilling, which is always HITL, so give an AFK ticket its type label too.
For an implement issue `pull` reads its linked pull requests and writes `pr: <url>`, preferring a merged one; more than one linked PR prints a warning, since an implement ticket usually ships one PR.
A closed implement issue gets `Shipped in <PR url>.` when a PR was found.
Otherwise a closed issue gets `_Closed on GitHub; see its comments._` when it has comments, else `_Closed on GitHub with no answer comment._`.
Either way an implement issue is listed under Implemented so far rather than Decisions so far.

The mirror is a one-way snapshot: claiming or resolving in the viewer changes nothing in the tracker, and a change made there shows up on the next pull.
`undermined_by` has no GitHub representation, so a mirrored map never paints an undermined node.
