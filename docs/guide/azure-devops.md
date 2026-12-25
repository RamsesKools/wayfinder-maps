# Maps kept as Azure DevOps work items

`wayfinder-maps pull` mirrors a map kept in Azure Boards into `.plan/`, so `status`, `lint` and the viewer read it like any other map.
It only reads: nothing in Azure DevOps changes.

Agents create and update the map by following the skill's [Azure DevOps adapter](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/wayfinder-maps/TRACKER-AZURE-DEVOPS.md), with `az` and `jq`.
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
The saved path usually holds your home folder name, so check it before committing `.plan/`.

## What maps to what

Any work item can be the map, and its direct children of any type are the tickets.
Grandchildren are not tickets.

| Mirror | Azure DevOps |
| --- | --- |
| ticket type and `afk` | `wayfinder:<type>` and `wayfinder:afk` tags, grilling without a type tag |
| body | Description |
| `blocked_by` | Predecessor links only, so a Related link blocks nothing |
| resolved | a state in the `Completed` category |
| out of scope | `Completed` with the `wayfinder:out-of-scope` tag, or a `Removed` state |
| open | every other state, `Resolved` included |
| claim | Assigned To on an open ticket, by display name, never the email |

A child you cannot read is left out with a warning.
A Predecessor that is not a child of the map stays in `blocked_by`, so `lint` reports it and its ticket stays blocked.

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

## Not there yet

- PR links are not mirrored.
- No auto-refresh: use the Refresh button, which still says GitHub, or `--refresh`.
- The only links from the viewer to work items are on comments, and they still carry a GitHub icon.
- The splash opens maps from GitHub only.

[Map #161](https://github.com/RamsesKools/wayfinder-maps/issues/161) tracks these.
