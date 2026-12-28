# Maps kept as Azure DevOps work items

`wayfinder-maps pull` mirrors a map kept in Azure Boards into `.plan/`, so `status`, `lint` and the viewer read it like any other map.
It only reads: nothing in Azure DevOps changes.

Agents create and update the map by following the skill's [Azure DevOps adapter](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/wayfinder-maps/TRACKER-AZURE-DEVOPS.md), with `az` and `jq`.
The adapter's shell functions ship as [`azure-devops.sh`](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/wayfinder-maps/azure-devops.sh), ready to source.
To pick it, add [this snippet](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/wayfinder-maps/TRACKER-AZURE-DEVOPS.md#picking-this-backend) to your repo's `AGENTS.md` or `CLAUDE.md`.

```sh
wayfinder-maps pull https://dev.azure.com/<org>/<project>/_workitems/edit/<id> [out-dir]
wayfinder-maps pull https://dev.azure.com/<org>/<project> <id> [out-dir]
wayfinder-maps pull --refresh <out-dir>
```

`<org>.visualstudio.com` addresses and board links with `?workitem=<id>` work too.
Azure DevOps Server is not supported.

![A map pulled from Azure DevOps in the viewer](../images/azure-devops-map.png)

## Set up az

Install the [Azure CLI](https://aka.ms/azure-cli), then:

```sh
az extension add --name azure-devops
az login --allow-no-subscriptions
```

`pull` uses whatever `az` is signed in with, and handles no token or PAT itself.
`--account` is for GitHub only.

If you keep the login or the extensions outside the default folders, set `AZURE_CONFIG_DIR` or `AZURE_EXTENSION_DIR`.
The pull saves them in `.source.json`, so a refresh, also from the viewer, finds them again.
`az` runs code from these folders and a `.source.json` can come with a cloned repo, so `pull` only uses a saved folder you have set yourself on this machine.
To accept one, pull once with the variable set.
The viewer can also take both folders from its [Azure config folder](../features/settings.md#azure-config-folder) and [extensions folder](../features/settings.md#azure-extensions-folder) settings, which are read on every pull and never saved in a map.
The saved path usually holds your home folder name, so check it before committing `.plan/`.

## What maps to what

Any work item can be the map, and its direct children of any type are the tickets.
Grandchildren are not tickets.

| Mirror | Azure DevOps |
| --- | --- |
| ticket type and `afk` | `wayfinder:<type>`, `wayfinder:afk` and `wayfinder:hitl` tags, or a [`Wayfinder:` line](../features/label-free.md); a task without either |
| body | Description |
| `blocked_by` | Predecessor links only, so a Related link blocks nothing |
| resolved | a state in the `Completed` category |
| out of scope | `Completed` with the `wayfinder:out-of-scope` tag or `out-of-scope` in the line, or a `Removed` state |
| open | every other state, `Resolved` included |
| claim | Assigned To on an open ticket, by display name, never the email |

A child you cannot read is left out with a warning.
A Predecessor that is not a child of the map stays in `blocked_by`, so `lint` reports it and its ticket stays blocked.

## PR links

An `implement` ticket gets its `pr:` from the work item's links.

![Two implement tickets of one Azure DevOps map, with an Azure Repos PR chip and a GitHub PR chip](../images/azure-devops-pr.png)

| Link on the work item | Result |
| --- | --- |
| Azure Repos pull request (**Add link > Pull request**, or linked from the PR) | mirrored |
| Hyperlink to an Azure Repos or `github.com` pull request | mirrored |
| GitHub pull request linked by Azure Boards (`AB#123`) | warning only: it names the repository by an internal id, so add the PR's URL as a hyperlink too |
| any other hyperlink | ignored |

- With more than one PR, `pull` takes a completed Azure Repos one, else the first that is not an abandoned one, and warns which it picked.
  "First" is the order Azure DevOps lists the links in, not their age.
- A PR linked both ways counts once.
- A new or removed link [refreshes the open map](../features/pull.md#auto-refresh); a PR that only changes status does not, so use the Refresh button.
- Only a ticket with several PRs costs extra `az` calls, one per Azure Repos PR until it finds a completed one.
- An Azure Repos link holds only ids, so unless you also add its hyperlink, the URL has ids where the project and repository names would be.

To add a hyperlink from the command line:

```sh
az boards work-item relation add --org https://dev.azure.com/<org> --id <id> --relation-type Hyperlink --target-url <pr-url>
```

## In the viewer

The splash [opens a map from Azure DevOps](../features/open-from-azure-devops.md), with no `pull` first.
The open map [refreshes itself](../features/pull.md#auto-refresh) within about a minute of a change, and links back to its work items.
Its icons, labels and tooltips say Azure DevOps, comments and [static export](../features/export.md) included.

## The map body

- Links to tickets, in any of the address forms above, become links to the mirrored files.
- As on GitHub, `pull` adds `## Decisions so far`, `## Implemented so far` and `## Out of scope` only when the body has no heading of that name.
  With the heading there, `lint` expects a link for each closed ticket under it.

## Comments

The comments of the map and its tickets are mirrored as [Markdown files with front matter](github-issues.md#comments), oldest first, and the [viewer shows them](../features/ticket-comments.md).

![A ticket with a mirrored Azure DevOps comment](../images/azure-devops-comments.png)

- The author is the display name, never the email.
- A mention reads as `@Name`, or `@someone` when Azure DevOps gives no name.
- Each comment links to its work item.
- A closed ticket's answer points to its comments.

The map's own comments open from the counter beside its title, here in a static export:

![The map panel of an exported Azure DevOps map with its comment](../images/azure-devops-map-comments.png)

Each item with comments takes its own `az` call.
They run four at a time, and progress moves after each round.

## HTML and Markdown

A Markdown description is kept as it is, an HTML one is converted to Markdown.
Comments are too, and a Markdown comment also has the HTML entities Azure DevOps stores in it (`&lt;`) turned back into characters.
In HTML, use real headings: a typed `##` stays text.

Saving with `az` cleans up Markdown as if it were HTML: a raw `<` can drop the text after it, also inside code.
The adapter writes `&lt;` instead.
Azure DevOps stores `>`, `&` and `"` as entities too.
`pull` does not turn these or `&lt;` back in descriptions, so inside code and quote blocks they show as entities.

### Write fog anchors escaped

Azure DevOps silently drops `<clears-with: 23>` when you save a description from `az`, also in Markdown.
Save it as `&lt;clears-with: 23&gt;` instead: it is kept, and `pull` turns it back into `<clears-with: 23>`.

## When a pull fails

`pull` says what to do next: install `az` or its extension, log in again, use an account the organization accepts, or check the names.
A failed pull leaves the previous mirror as it was.
