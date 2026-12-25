# Where the map lives

A map lives in one place, its backend: Markdown files in your repo, GitHub issues, or Azure DevOps work items.
You and your agent can both change it there, and the CLI and viewer show where it stands.

![You and your agent talk it through, and both can change the map. It lives in one place: Markdown in .plan/, changed by writing the files directly, GitHub issues, changed on the GitHub website or with the gh CLI, or Azure DevOps work items, changed on the Boards website or with the az CLI. Jira and Linear are on the backlog. The CLI and viewer read Markdown maps directly, and pull GitHub and Azure DevOps maps into a local copy you do not edit.](../../images/map-storage-light.svg#only-light){ .diagram }
![You and your agent talk it through, and both can change the map. It lives in one place: Markdown in .plan/, changed by writing the files directly, GitHub issues, changed on the GitHub website or with the gh CLI, or Azure DevOps work items, changed on the Boards website or with the az CLI. Jira and Linear are on the backlog. The CLI and viewer read Markdown maps directly, and pull GitHub and Azure DevOps maps into a local copy you do not edit.](../../images/map-storage-dark.svg#only-dark){ .diagram }

## Choose a backend

| | Markdown | GitHub issues | Azure DevOps |
| --- | --- | --- | --- |
| Lives in | `.plan/`, committed to your repo | A map issue with one sub-issue per ticket | A map work item with one child per ticket |
| You need | Nothing extra | The [GitHub CLI](https://cli.github.com), logged in | The [Azure CLI](https://aka.ms/azure-cli) with its `azure-devops` extension, and `jq` |
| Change it with | Any editor, or your agent | The GitHub website, or `gh` | The Boards website, or `az` |
| Works offline | Yes | Reading the last pull does, changing the map does not | Reading the last pull does, changing the map does not |
| Several sessions at once | [One at a time](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/wayfinder-maps/TRACKER-MARKDOWN.md#one-session-at-a-time), or a hub with workers | Yes, GitHub hands out the ticket numbers | Yes, Azure DevOps hands out the work item numbers |
| Discussion | In the ticket file | Comments on each ticket | Comments on each work item |

Start with Markdown if you work alone or want the map versioned next to the code.
Pick GitHub issues or Azure DevOps if several people or agents work on the map: take the one your team already uses.

The [bundled skill](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/wayfinder-maps/SKILL.md) writes Markdown by default.
For GitHub issues, add [this snippet](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/wayfinder-maps/TRACKER-GITHUB.md#picking-this-backend) to your repo's `AGENTS.md` or `CLAUDE.md`.
It points your agent to the skill's GitHub adapter, which covers charting and resolving the map with `gh`.

For Azure DevOps, there is [a snippet](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/wayfinder-maps/TRACKER-AZURE-DEVOPS.md#picking-this-backend) and an adapter too, with [some gaps left](../../guide/azure-devops.md#not-there-yet).

## Work with a Markdown map

You or your agent edit the files in `.plan/` directly, and the viewer follows along.
[Map format](../../guide/map-format.md) describes the files, and `wayfinder-maps lint` checks them after an edit by hand.

## Work with a GitHub map

Change the map on GitHub, never in the local copy: the next pull overwrites that.

| To | On the website or with `gh` |
| --- | --- |
| Claim a ticket | Assign it: `gh issue edit 12 --add-assignee @me` |
| Answer it | Comment, then close it: `gh issue close 12 --comment "We go with SQLite"` |
| Rule it out | Close it as not planned: `gh issue close 12 --reason "not planned"` |
| Add a ticket | Add a sub-issue to the map issue, with a `wayfinder:<type>` label |
| Make it wait on another | Mark it as blocked by that issue |

[How issues map to tickets](../../guide/github-issues.md#how-issues-map-to-tickets) has the details.

### Keep the local copy current

The CLI and viewer read files, so a GitHub map is first pulled to your machine.
That goes one way, from GitHub to you, and nothing is written back.

- **From the CLI:** `wayfinder-maps pull <owner/repo> <map-issue>` writes the copy to `.plan/`, and `pull --refresh <dir>` updates it.
  Add that folder to `.gitignore`.
- **From the viewer:** [open the map from GitHub](../open-from-github.md), which keeps its copy in your user cache folder instead.
  An open map then [refreshes itself](../pull.md#auto-refresh) within a minute of a change, or right away with the [Refresh button](../pull.md#refresh-from-the-viewer).

## Other tools

These are on the backlog and don't work yet:

- [Jira](https://github.com/RamsesKools/wayfinder-maps/issues/17)
- [Linear](https://github.com/RamsesKools/wayfinder-maps/issues/27)

Give the one you use a thumbs-up, or [open an issue](https://github.com/RamsesKools/wayfinder-maps/issues/new) if yours is missing.

## Read more

- [Map format](../../guide/map-format.md): the Markdown files, and what `lint` checks.
- [Maps kept as GitHub issues](../../guide/github-issues.md): the full `pull` reference, with accounts and errors.
- [Maps kept as Azure DevOps work items](../../guide/azure-devops.md): chart and pull one with `az`.
- [Pull from GitHub](../pull.md): batches, the Refresh button and auto-refresh.
- [Open a map from GitHub](../open-from-github.md): straight from the splash, with no pull first.
- [Open a map from Azure DevOps](../open-from-azure-devops.md): the same, for Azure Boards maps.
- [Comments](../ticket-comments.md): read a ticket's comments in the viewer.
