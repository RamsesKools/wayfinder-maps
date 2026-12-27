# What `az` can read and write for a map

Research for [#164](https://github.com/RamsesKools/wayfinder-maps/issues/164), part of the [Azure DevOps map](https://github.com/RamsesKools/wayfinder-maps/issues/161), scoped in [#162](https://github.com/RamsesKools/wayfinder-maps/issues/162).

## Verdict

`az` can do everything [`ghpull`](../../internal/ghpull/ghpull.go) needs, but `az boards` alone is not enough: the batch reads and comments go through `az devops invoke`.
The soft spots are GitHub PR links, HTML text and out-of-scope tickets on the Basic process.
`az rest` is no substitute: it was refused for the test account.

## How sure is this

Checked read-only against [test map 18](https://dev.azure.com/ramseskools/wayfinder-maps/_workitems/edit/18) (Basic process), set up in [#163](https://github.com/RamsesKools/wayfinder-maps/issues/163).
"Live" below means seen there.
The rest comes from Microsoft's docs and the source of `azure-devops` extension 1.0.11 (`~/.azure/cliextensions/azure-devops/azext_devops/`, cited as `ext:`).
Writes were not tested here, and GitHub PR links could not be: see [Still unverified](#still-unverified).

## Sign-in

- The extension takes the `az login` token first, then `AZURE_DEVOPS_EXT_PAT`, then a PAT stored by `az devops login` (`ext: dev/common/services.py`, `_get_credentials`).
- Guest users can only use a PAT ([PAT sign-in](https://learn.microsoft.com/en-us/azure/devops/cli/log-in-via-pat)).
- Live: `az login --allow-no-subscriptions` in a separate `AZURE_CONFIG_DIR` works, no PAT ([#163 notes](https://github.com/RamsesKools/wayfinder-maps/issues/163#issuecomment-8032294915)).
- The organization URL comes from `--org`, `az devops configure` or the git remote.

## `az boards` or `invoke`

`az boards` covers single work items: [`show`, `create`, `update`](https://learn.microsoft.com/en-us/cli/azure/boards/work-item) and [`relation add/remove`](https://learn.microsoft.com/en-us/cli/azure/boards/work-item/relation).
It has no batch read and no comment list.
`az boards query` runs flat queries only.
Live: a link query exits 0 and prints nothing.
A flat `[System.Parent]=18` query does list the direct children.

### `az devops invoke` traps

Live, with causes in `ext: dev/team/invoke.py`:

- Always pass `--api-version`: the default fails on comments with a traceback.
- Write preview versions as `7.1-preview`: `7.1-preview.4` crashes with `could not convert string to float`.
- A request body needs `--in-file`; per the source, JSON Patch also needs `--media-type application/json-patch+json`.
- It picks a route by area and resource name only.
  `wit workItems` by `id` crashes (it picks create), so use `az boards work-item show`.
  `wit githubConnections` returns 404 (it picks the repos route).
- A call took about 0.7 to 1 s.

[`az rest`](https://learn.microsoft.com/en-us/cli/azure/reference-index#az-rest) with an Azure DevOps token would avoid the route traps, but live it is refused: "Identity ... has not been materialized".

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
- Live: `fields` and `$expand` cannot be combined, and `$expand=relations` returns all standard fields.
- Relation names: `Dependency-Reverse` is Predecessor, `Dependency-Forward` is Successor, `Hierarchy-Forward` is Child ([relation types](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/work-item-relation-types/list?view=azure-devops-rest-7.1)).
- A relation is a `rel` plus a URL ending in the target ID.
- Live: the map has six `Hierarchy-Forward` relations; its grandchild and a `Related` link are told apart by `rel`.
- An item holds at most 1,000 links ([limits](https://learn.microsoft.com/en-us/azure/devops/organizations/settings/work/object-limits)).

### Tags, assignee, state

- Tags are one field, `System.Tags`, at most 100 per item ([limits](https://learn.microsoft.com/en-us/azure/devops/organizations/settings/work/object-limits)).
  Live: `greenhouse; wayfinder:prototype`, so split on `;` and trim.
- `System.AssignedTo` is an identity object.
  Its `uniqueName` is usually an email, so write `displayName` into the mirror.
  Live: absent when unassigned.
- States are per type and per process; each has a category: `Proposed`, `InProgress`, `Resolved`, `Completed`, `Removed`.
  [Work Item Types](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/work-item-types/list?view=azure-devops-rest-7.1) returns every type with its states in one call.
  Live on Basic: `To Do` (`Proposed`), `Doing` (`InProgress`), `Done` (`Completed`).
- `Removed` is the natural "not planned", but the Basic process has no such state ([state categories](https://learn.microsoft.com/en-us/azure/devops/boards/work-items/workflow-and-state-categories)).
- `Resolved` is not `Completed`: per #162 such a ticket stays open.
  A GitHub `fixes AB#123` lands there when the type has that state ([GitHub links](https://learn.microsoft.com/en-us/azure/devops/boards/github/link-to-from-github)).

### HTML or Markdown

- Large text fields are HTML by default.
  Markdown is opt-in per item and field, and one-way ([announcement](https://devblogs.microsoft.com/devops/markdown-support-arrives-for-work-items/)).
- The API returns what is stored: `multilineFieldsFormat` on the item says which.
  Live: `markdown` or `html`, in both `show` and batch.
- Writing Markdown: add `{"op":"add","path":"/multilineFieldsFormat/System.Description","value":"Markdown"}` to the patch.
  `az boards work-item create/update` cannot, as `--fields` only writes under `/fields/`.
- [Get Comments](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/comments/get-comments?view=azure-devops-rest-7.1) returns `text`, `format` (`markdown` or `html`) and, with `$expand=renderedText`, HTML.
- The viewer's [renderer](../../cmd/wayfinder-maps/web/js/markdown.js) escapes HTML, so pull must convert HTML items to Markdown, including hand-written ones.

### Comments

- `GET {project}/_apis/wit/workItems/{workItemId}/comments`, version `7.1-preview.4`, paged with `continuationToken`, takes `order=asc`.
- Live: the body holds `continuationToken` and `nextPage`.
  `invoke` adds its own `continuation_token`, which stays empty here.
- One item per call, so only fetch when `System.CommentCount` > 0.
- `az devops invoke --area wit --resource comments --route-parameters project=P workItemId=N --query-parameters order=asc '$expand=renderedText' --api-version 7.1-preview`.
- Live: each comment has `format`, `createdBy`, `createdDate` and an API `url`.
  Build the browser link from the work item URL.

## Linked PRs

| Kind | Relation | Merged state |
|---|---|---|
| Azure Repos | `ArtifactLink` named `Pull Request`, `vstfs:///Git/PullRequestId/{project}%2F{repo}%2F{id}` | [`az repos pr show --id`](https://learn.microsoft.com/en-us/cli/azure/repos/pr), `status` = `completed` |
| GitHub, by Azure Boards | `ArtifactLink` named `GitHub Pull Request`, `vstfs:///GitHub/PullRequest/{repoInternalId}%2F{number}` | ask GitHub |
| plain | `Hyperlink`, any URL | ask the host, if recognized |

- Live: the Azure Repos relation on item 21 has that shape (with `%2f`), and `az repos pr show` gives `status: active`.
- The Azure Repos URL is what the extension itself writes (`ext: dev/repos/pull_request.py`, `add_pull_request_work_items`).
- The GitHub URL is not in Microsoft's docs.
  Sources: an [unofficial mirror of the web client](https://github.com/azure-devops-extensions/azure-devops-server-controls/blob/cfbda8414392caefa74433f760d21bfcbd23c723/_static/tfs/Dev17.M153.5/_scripts/TFS/debug/WorkItemTracking/Scripts/Utils/GitHubArtifactLink.ts) and a [community action](https://github.com/joshjohanning/azdo_commit_message_validator/blob/753722656430b7ce0e729eb6b63f199b39cd880f/src/main.js).
- `repoInternalId` is a GUID, not `owner/repo`.
  The same action resolves URL to GUID with the undocumented `ms.vss-work-web.github-link-data-provider`.
- [GitHub connection repos](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/github-connections/get-github-connection-repositories?view=azure-devops-rest-7.2) lists repo URLs without GUIDs, so GUID to repo may mean asking the provider once per connected repo.
  This is the biggest open risk.
- Live: listing connections failed both ways (`invoke` 404, `az rest` refused), so it may need a PAT or direct HTTP.
- GitHub links need a connected repo ([link types](https://learn.microsoft.com/en-us/azure/devops/boards/queries/link-type-reference)); a `Hyperlink` works anywhere.

## Cheap change check

GitHub's [probe](../../internal/ghpull/probe.go) hashes timestamps, comments, blockers and PR state.
`System.Rev` and `System.ChangedDate` miss work item links.
Live, from each item's [updates](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/updates/list?view=azure-devops-rest-7.1):

| Change | Bumps `Rev` and `ChangedDate` |
|---|---|
| add Child, Parent, Predecessor, Successor or Related link | no |
| add comment, change state or assignee | yes |
| add Azure Repos PR link | yes |

Item 22 is at `Rev` 1 with three links added after creation.

Hash instead, without bodies:

1. [Link queries](https://learn.microsoft.com/en-us/azure/devops/boards/queries/wiql-syntax) through `invoke wit wiql` for the edges (both live): children with `[Source].[System.Id]=MAP`, predecessors with `[Source].[System.Parent]=MAP`.
2. One batch per 200 items with `System.Rev`, `System.ChangedDate`, `System.CommentCount`, `System.RelatedLinkCount`, `System.ExternalLinkCount`, `System.HyperLinkCount` ([link count fields](https://learn.microsoft.com/en-us/azure/devops/boards/queries/linking-attachments)).
   Live: the link counts come back only when named in `fields`.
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
| edit map body | `az boards work-item update --id MAP --description ...` |
| create with a Markdown body | `invoke wit workItems --route-parameters project=P type=T --http-method POST`, JSON Patch with `multilineFieldsFormat` |
| link Azure Repos PR | `az repos pr work-item add --id PR --work-items N` |
| link any URL | `az boards work-item relation add --relation-type hyperlink --target-url URL` |

- Live: an update keeps a Markdown item Markdown.
- Turning an HTML item into Markdown needs a PATCH by `id`, which `invoke` cannot reach.
- `--fields "System.Tags=a; b"` sets the whole field, so read, then add.
- [Add Comment](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/comments/add-comment?view=azure-devops-rest-7.1) documents only `text`, but `--query-parameters format=markdown` on the POST works ([#163 notes](https://github.com/RamsesKools/wayfinder-maps/issues/163#issuecomment-8032294915)).
- A patch can start with `{"op":"test","path":"/rev","value":N}` to fail on a concurrent edit ([update](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/work-items/update?view=azure-devops-rest-7.1)), which could make claims safe.

## Splash screen

| GitHub | Azure DevOps |
|---|---|
| `gh` installed | `az` and the `azure-devops` extension (`az extension list`) |
| logged-in accounts | `az account show`; a PAT login has no listing command |
| 10 recent repos | [`az devops project list`](https://learn.microsoft.com/en-us/cli/azure/devops/project) (`--top`, `--continuation-token`), per organization |
| maps in a repo | maps in a project, see below |

- The extension has no command to list organizations.
  Live: `project list` works.
  The [Accounts API](https://learn.microsoft.com/en-us/rest/api/azure/devops/account/accounts/list?view=azure-devops-rest-7.1) can, given a member ID, or the user types the organization.
- Maps: a link query for `Hierarchy-Forward` where the target's `System.Tags` contains one of the five `wayfinder:<type>` tags; the distinct sources are the maps.
  Live: this finds map 18, and `Contains` matches whole tags only (`wayfinder` finds nothing).
  A second batch gets titles and progress.
- A link query caps results like any query (20,000, [limits](https://learn.microsoft.com/en-us/azure/devops/organizations/settings/work/object-limits)).
- As on GitHub, a map is only found if at least one child is tagged.

## Fog anchors

Live, on a Markdown description saved with `az boards work-item update --description`: `<clears-with: 22>` is silently removed, `&lt;clears-with: 22&gt;` is stored as written, and the item stays Markdown.

## Still unverified

- All writes in the table above, except what [#163](https://github.com/RamsesKools/wayfinder-maps/issues/163) did.
- Whether removing a link, or editing or deleting a comment, bumps `System.Rev`.
  The [Updates sample](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/updates/list?view=azure-devops-rest-7.1) shows a removed link leaving it alone.
- GitHub PR links: the project has no GitHub connection.
- Hyperlink relations: the test map has none.
- Paging past one batch, and throttling.

## Decided

- The `.plan/` mirror is Markdown where possible, with extra fields in front matter; other formats only when really needed.
  So pull converts HTML to Markdown.
- Out of scope is a tag, `wayfinder:out-of-scope`, on a ticket in a `Completed` state.
  It works on every process.
- The alternative, a custom state through an [inherited process](https://learn.microsoft.com/en-us/azure/devops/organizations/settings/work/customize-process-workflow), changes the process for every project using it, and `Completed` allows only one state.
- Comments move from `comments/<n>.json` to Markdown for both backends: [#170](https://github.com/RamsesKools/wayfinder-maps/issues/170).

## Open questions

- GitHub PR links: depend on an undocumented data provider, or show only hyperlinks and Azure Repos PRs at first?
