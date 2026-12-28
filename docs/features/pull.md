# Pull from GitHub

Upstream ships a `wayfinder-pull` script that mirrors a map kept as GitHub issues into `.plan/`.
Here it is a subcommand of the binary, with more on top:

- an issue or repo [URL pasted from the browser](#paste-a-url) works;
- the `wayfinder:implement`, `wayfinder:afk` and `wayfinder:hitl` labels, or a [`Wayfinder:` line](label-free.md), and the linked PRs are imported;
- the open map [refreshes itself](#auto-refresh) when it changes on GitHub or Azure DevOps;
- `--account <gh-user>` pulls as another logged-in `gh` account, stored for later refreshes;
- a progress bar on a terminal, plain `pulled N/M items` lines in CI;
- tickets fetched [50 at a time](#fast-on-large-maps), so large maps pull in seconds.

## Paste a URL

Copy the map issue's address from the browser and pull it, no retyping:

```sh
wayfinder-maps pull https://github.com/acme/widgets/issues/10 [out-dir]
wayfinder-maps pull https://github.com/acme/widgets 10 [out-dir]
wayfinder-maps pull acme/widgets 10 [out-dir]
```

[Maps kept as GitHub issues](../guide/github-issues.md) has the full reference.

## Progress

![The progress bar on a terminal](../images/pull-cli-tty.png)

## Azure DevOps

The same command mirrors a map kept as Azure Boards work items, through `az`:

```sh
wayfinder-maps pull https://dev.azure.com/acme/widgets/_workitems/edit/10
```

![A map pulled from Azure DevOps in the viewer](../images/azure-devops-map.png)

Comments come along.
The viewer treats it like a GitHub map: its icons, links and Refresh button say Azure DevOps, and it [refreshes itself](#auto-refresh).

![An Azure DevOps map after a background refresh](../images/azure-devops-refreshed.png)

[Maps kept as Azure DevOps work items](../guide/azure-devops.md) has the setup and the mapping.

## Fast on large maps

Upstream's script asks GitHub about one ticket at a time.
Here one GraphQL query brings 50 tickets with their comments, blockers, labels and linked PRs.

```
one at a time   map -> list -> #11 comments -> #12 blockers -> #14 blockers -> #15 PRs -> ...
batched         tickets 1-50 -> tickets 51-100 -> tickets 101-120
```

- A list that does not fit in its batch (a very long comment thread, say) is paged through, so nothing is cut off.
- Requests go out one after another, to stay gentle on GitHub's [rate limits](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api).
- Progress advances once per batch, so a map of up to 50 tickets finishes in one step.

## Refresh from the viewer

A Refresh from GitHub (or Refresh from Azure DevOps) button re-pulls the map and streams progress from the server (server-sent events).
Where it sits depends on the [Auto-refresh](settings.md#auto-refresh) setting, and flipping the switch moves it right away.

With auto-refresh on (the default) you rarely need it, so it waits in the gear popover under the switch, with the `repo#map` and, on GitHub, the `gh` account it refreshes with.

![The Refresh from GitHub button in the settings popover, above acme/widgets#10 and @alice](../images/autorefresh-setting.png)

With auto-refresh off it sits in the top bar next to the account, and hovering either one shows the `repo#map`.

![The Refresh from GitHub button in the top bar with the gh account it pulls as](../images/pull-account.png)

Wherever you click it, the status shows in the top bar, even with the popover closed: a spinner and `N/M batches`, then the number of items refreshed, or the error message.
The button is greyed out while that refresh runs.

![Refresh in progress: spinner and 1/3 batches](../images/pull-progress.png)

![Refresh finished](../images/pull-done.png)

![Refresh failed: account not logged in](../images/pull-error.png)

On an Azure DevOps map the button and the popover name Azure DevOps, and the [gh account](settings.md#gh-account) setting is gone.

![The settings popover on an Azure DevOps map, with Refresh from Azure DevOps](../images/azure-devops-settings.png)

Maps that aren't mirrored from a tracker, and static [exports](export.md), have no Refresh button at all.

## Auto-refresh

While a mirrored map is open, the viewer also refreshes it by itself, see the [Auto-refresh](settings.md#auto-refresh) setting.
The pictures below are of a GitHub map, and Azure DevOps works the same.

![The map before: ticket 2 is still open](../images/autorefresh-before.png)

Ticket 2 is then closed and a sub-issue added on GitHub.
Within a minute the same status line shows the pull.
A background pull leaves the Refresh button clickable.

![A background pull in progress](../images/autorefresh-pulling.png)

The map then glides to the new graph, without moving your camera.

![The map after: ticket 2 is resolved and the new ticket 7 is on the map](../images/autorefresh-after.png)

- A check that finds nothing new shows nothing.
- A failing check shows its error once, then keeps trying quietly, and the error clears when a check works again.

  ![A failed background check, reported in the status line](../images/autorefresh-error.png)

- It never runs beside a Refresh you clicked: the server does one pull at a time.
- Each pull, the CLI's too, saves a `stamp` of what the tracker looked like just before it in `.source.json`, which the next check compares against.
  So a change that lands during a pull is picked up by the next check, and a map pulled by an older version is pulled once to get its stamp.

To open a GitHub map without a `pull` first, see [Open a map from GitHub](open-from-github.md).
