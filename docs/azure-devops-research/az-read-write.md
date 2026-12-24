# What `az` can read and write for a map

Research for [#164](https://github.com/RamsesKools/wayfinder-maps/issues/164), part of the [Azure DevOps map](https://github.com/RamsesKools/wayfinder-maps/issues/161), scoped in [#162](https://github.com/RamsesKools/wayfinder-maps/issues/162).

## Verdict

`az` can do everything [`ghpull`](../../internal/ghpull/ghpull.go) needs, but `az boards` alone is not enough: the batch reads and comments go through `az devops invoke` or `az rest`.
The soft spots are GitHub PR links, HTML text and out-of-scope tickets on the Basic process.

## How sure is this

Nothing here ran against a live organization: sign-in ([#163](https://github.com/RamsesKools/wayfinder-maps/issues/163)) was not ready.
Claims come from Microsoft's docs, the source of `azure-devops` extension 1.0.11 (`~/.azure/cliextensions/azure-devops/azext_devops/`, cited as `ext:`), and the anonymous route table (`OPTIONS https://dev.azure.com/{org}/_apis`).
Treat behaviour as unverified, and see [To verify](#to-verify-on-the-test-map) for the risky bits.

## Sign-in

- The extension takes the `az login` token first, then `AZURE_DEVOPS_EXT_PAT`, then a PAT stored by `az devops login` (`ext: dev/common/services.py`, `_get_credentials`).
- Guest users can only use a PAT ([PAT sign-in](https://learn.microsoft.com/en-us/azure/devops/cli/log-in-via-pat)).
- The organization URL comes from `--org`, `az devops configure` or the git remote.

## `az boards` or `invoke`

`az boards` covers single work items: [`show`, `create`, `update`](https://learn.microsoft.com/en-us/cli/azure/boards/work-item) and [`relation add/remove`](https://learn.microsoft.com/en-us/cli/azure/boards/work-item/relation).
It has no batch read and no comment list.
`az boards query` runs flat queries only: a link query returns nothing (`ext: dev/boards/work_item.py`, `query_work_items` reads only `work_items`).

### `az devops invoke` traps

All from `ext: dev/team/invoke.py`:

- Always pass `--api-version`; the default `5.0` is older than the current comments route.
- Write preview versions as `7.1-preview`: `7.1-preview.4` crashes the float parse.
- A request body needs `--in-file`; JSON Patch also needs `--media-type application/json-patch+json`.
- It picks a route by area and resource name only. For `wit workItems` the first of the two routes in the table is create (`/${type}`), so use `az boards work-item show` for single items.
- Paged reads return `continuation_token` in the body.

[`az rest`](https://learn.microsoft.com/en-us/cli/azure/reference-index#az-rest) `--resource 499b84ac-1321-427f-aa17-267ca6975798` takes a full URL and avoids all of these, but does not use a stored PAT.

## Reading a map

| `ghpull` reads | Azure DevOps | Via |
|---|---|---|
| map title, body | `System.Title`, `System.Description` | `az boards work-item show` |
| sub-issues | `System.LinkTypes.Hierarchy-Forward` relations of the map | same, `--expand relations` |
| title, body, type labels | `System.Title`, `System.Description`, `System.Tags` | `invoke wit workItemsBatch` |
| `blockedBy` | `System.LinkTypes.Dependency-Reverse` (Predecessor) relations | same, `"$expand": "relations"` |
| state, `stateReason` | `System.State` mapped to its category | `invoke wit workItemTypes` |
| assignee | `System.AssignedTo` | batch |
| created, updated | `System.CreatedDate`, `System.ChangedDate` | batch |
| comment count | `System.CommentCount` | batch |
| comments | Comments API | `invoke wit comments` |
| linked PRs | `ArtifactLink` and `Hyperlink` relations | batch |

### Children and predecessors

- [Work Items Batch](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/work-items/get-work-items-batch?view=azure-devops-rest-7.1) takes up to 200 IDs per call, with `fields` or `$expand`.
- So a map is one call for the map, then one per 200 children.
- Relation names: `Dependency-Reverse` is Predecessor, `Dependency-Forward` is Successor, `Hierarchy-Forward` is Child ([relation types](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/work-item-relation-types/list?view=azure-devops-rest-7.1)).
- A relation is a `rel` plus a URL ending in the target ID.
- An item holds at most 1,000 links ([limits](https://learn.microsoft.com/en-us/azure/devops/organizations/settings/work/object-limits)).

### Tags, assignee, state

- Tags are one field, `System.Tags`, at most 100 per item ([limits](https://learn.microsoft.com/en-us/azure/devops/organizations/settings/work/object-limits)). Split it on `;`.
- `System.AssignedTo` is an identity object. Its `uniqueName` is usually an email, so write `displayName` into the mirror.
- States are per type and per process; each has a category: `Proposed`, `InProgress`, `Resolved`, `Completed`, `Removed`. [Work Item Types](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/work-item-types/list?view=azure-devops-rest-7.1) returns every type with its states in one call.
- `Removed` is the natural "not planned", but the Basic process has no such state ([state categories](https://learn.microsoft.com/en-us/azure/devops/boards/work-items/workflow-and-state-categories)).
- `Resolved` is not `Completed`: per #162 such a ticket stays open. A GitHub `fixes AB#123` lands there when the type has that state ([GitHub links](https://learn.microsoft.com/en-us/azure/devops/boards/github/link-to-from-github)).

### HTML or Markdown

- Large text fields are HTML by default. Markdown is opt-in per item and field, and one-way ([announcement](https://devblogs.microsoft.com/devops/markdown-support-arrives-for-work-items/)).
- The API returns what is stored: `multilineFieldsFormat` on the item says which.
- Writing Markdown: add `{"op":"add","path":"/multilineFieldsFormat/System.Description","value":"Markdown"}` to the patch. `az boards work-item create/update` cannot, as `--fields` only writes under `/fields/`.
- [Get Comments](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/comments/get-comments?view=azure-devops-rest-7.1) returns `text`, `format` (`markdown` or `html`) and, with `$expand=renderedText`, HTML.
- The viewer's [renderer](../../cmd/wayfinder-maps/web/js/markdown.js) escapes HTML, so pull must convert HTML items to Markdown, including hand-written ones.

### Comments

- `GET {project}/_apis/wit/workItems/{workItemId}/comments`, version `7.1-preview.4`, paged with `continuationToken`, takes `order=asc`.
- One item per call, so only fetch when `System.CommentCount` > 0.
- `az devops invoke --area wit --resource comments --route-parameters project=P workItemId=N --query-parameters order=asc --api-version 7.1-preview`.
- Each comment has `createdBy`, `createdDate` and an API `url`. Build the browser link from the work item URL.

## Linked PRs

| Kind | Relation | Merged state |
|---|---|---|
| Azure Repos | `ArtifactLink` named `Pull Request`, `vstfs:///Git/PullRequestId/{project}%2F{repo}%2F{id}` | [`az repos pr show --id`](https://learn.microsoft.com/en-us/cli/azure/repos/pr), `status` = `completed` |
| GitHub, by Azure Boards | `ArtifactLink` named `GitHub Pull Request`, `vstfs:///GitHub/PullRequest/{repoInternalId}%2F{number}` | ask GitHub |
| plain | `Hyperlink`, any URL | ask the host, if recognized |

- The Azure Repos URL is what the extension itself writes (`ext: dev/repos/pull_request.py`, `add_pull_request_work_items`).
- The GitHub URL is not in Microsoft's docs. Sources: an [unofficial mirror of the web client](https://github.com/azure-devops-extensions/azure-devops-server-controls/blob/cfbda8414392caefa74433f760d21bfcbd23c723/_static/tfs/Dev17.M153.5/_scripts/TFS/debug/WorkItemTracking/Scripts/Utils/GitHubArtifactLink.ts) and a [community action](https://github.com/joshjohanning/azdo_commit_message_validator/blob/753722656430b7ce0e729eb6b63f199b39cd880f/src/main.js).
- `repoInternalId` is a GUID, not `owner/repo`. The same action resolves URL to GUID with the undocumented `ms.vss-work-web.github-link-data-provider`.
- [GitHub connection repos](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/github-connections/get-github-connection-repositories?view=azure-devops-rest-7.2) lists repo URLs without GUIDs, so GUID to repo may mean asking the provider once per connected repo. This is the biggest open risk.
- GitHub links need a connected repo ([link types](https://learn.microsoft.com/en-us/azure/devops/boards/queries/link-type-reference)); a `Hyperlink` works anywhere.

## Cheap change check

GitHub's [probe](../../internal/ghpull/probe.go) hashes timestamps, comments, blockers and PR state.
`System.Rev` alone won't do: the [Updates sample](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/updates/list?view=azure-devops-rest-7.1) shows links added and removed while `rev` stays 2.

Hash instead, without bodies:

1. One [link query](https://learn.microsoft.com/en-us/azure/devops/boards/queries/wiql-syntax) through `invoke wit wiql` for child and predecessor edges.
2. One batch per 200 items with `System.Rev`, `System.ChangedDate`, `System.CommentCount`, `System.RelatedLinkCount`, `System.ExternalLinkCount`, `System.HyperLinkCount` ([link count fields](https://learn.microsoft.com/en-us/azure/devops/boards/queries/linking-attachments)).
3. PR status for open implement tickets: a merge need not touch the work item.

- A simpler option is one batch with `$expand=relations`: fewer calls, but it downloads the bodies.
- The [reporting APIs](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/reporting-work-item-links/get?view=azure-devops-rest-7.1) page changes for a whole project, too much for one map.
- Every `az` call starts a Python process, and `invoke` also looks up routes each time, so keep the call count low.
- Throttling: 200 throughput units per sliding 5 minutes, honour `Retry-After` ([rate limits](https://learn.microsoft.com/en-us/azure/devops/integrate/concepts/rate-limits)).

## Writing, for the adapter

| Action | Command |
|---|---|
| create ticket | `az boards work-item create --type T --title ... --fields "System.Tags=wayfinder:research"` |
| add as child | `az boards work-item relation add --id MAP --relation-type child --target-id N` |
| block on M | `az boards work-item relation add --id N --relation-type predecessor --target-id M` |
| unblock | `az boards work-item relation remove`, same arguments |
| claim, release | `az boards work-item update --id N --assigned-to me@example.com`, or `""` |
| resolve | `az boards work-item update --id N --state S`, with `S` the type's `Completed` state |
| rule out | same with the `Removed` state, where the type has one |
| comment | `az boards work-item update --id N --discussion "..."` (HTML), or `invoke wit comments --http-method POST` |
| edit map body | `invoke` or `az rest` JSON Patch with `multilineFieldsFormat` |
| link Azure Repos PR | `az repos pr work-item add --id PR --work-items N` |
| link any URL | `az boards work-item relation add --relation-type hyperlink --target-url URL` |

- `--fields "System.Tags=a; b"` sets the whole field, so read, then add.
- [Add Comment](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/comments/add-comment?view=azure-devops-rest-7.1) documents only `text`. How to post Markdown is unverified.
- A patch can start with `{"op":"test","path":"/rev","value":N}` to fail on a concurrent edit ([update](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/work-items/update?view=azure-devops-rest-7.1)), which could make claims safe.

## Splash screen

| GitHub | Azure DevOps |
|---|---|
| `gh` installed | `az` and the `azure-devops` extension (`az extension list`) |
| logged-in accounts | `az account show`; a PAT login has no listing command |
| 10 recent repos | [`az devops project list`](https://learn.microsoft.com/en-us/cli/azure/devops/project) (`--top`, `--continuation-token`), per organization |
| maps in a repo | maps in a project, see below |

- The extension has no command to list organizations. The [Accounts API](https://learn.microsoft.com/en-us/rest/api/azure/devops/account/accounts/list?view=azure-devops-rest-7.1) can, given a member ID, or the user types the organization.
- Maps: a link query for `Hierarchy-Forward` where the target's `System.Tags` contains one of the five `wayfinder:<type>` tags; the distinct sources are the maps. A second batch gets titles and progress.
- A link query caps results like any query (20,000, [limits](https://learn.microsoft.com/en-us/azure/devops/organizations/settings/work/object-limits)).
- As on GitHub, a map is only found if at least one child is tagged.

## To verify on the test map

1. Sign-in works, and `invoke` picks the right route for `workItemsBatch`, `comments` and `wiql`.
2. Which changes bump `System.Rev` and `System.ChangedDate`: add or remove a link, add, edit or delete a comment.
3. The raw relations of a GitHub PR link, a hyperlink and an Azure Repos PR link.
4. Whether a batch returns `multilineFieldsFormat`, and what an HTML description looks like.
5. Whether a comment can be posted as Markdown.
6. The link query for maps, including `Contains` on tags with a `:` in them.

## Open questions

- HTML items: convert to Markdown in pull (suggested), or render sanitized HTML in the viewer?
- Basic process: how does a ticket go out of scope without a `Removed` state? A tag such as `wayfinder:out-of-scope` would work.
- `invoke` or `az rest`? `invoke` honours PATs, `az rest` has no route or version traps.
- GitHub PR links: is it fine to depend on an undocumented data provider, or show only hyperlinks and Azure Repos PRs at first?
