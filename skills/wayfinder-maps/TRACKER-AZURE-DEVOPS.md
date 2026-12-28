# Tracker: Azure DevOps work items

The adapter for [`wayfinder-maps`](SKILL.md) maps kept in Azure Boards: the map is a work item, and its direct child work items are the tickets.

`wayfinder-maps pull` mirrors a map into the [local markdown layout](TRACKER-MARKDOWN.md) to read it.
The mirror is a gitignored cache that each pull wipes: **write to Azure DevOps, never to the mirror**.

## Picking this backend

A repo picks it in its `AGENTS.md` (or `CLAUDE.md`):

```markdown
## Wayfinder maps

Maps are Azure DevOps work items: follow `TRACKER-AZURE-DEVOPS.md` in the wayfinder-maps skill.
`.plan/` is a gitignored cache.
New maps are of type `Epic`, new tickets of type `Issue`.
Map style for new maps: labels. A map's own mark overrides this.

- [<map title>](https://dev.azure.com/<org>/<project>/_workitems/edit/<id>): refresh with `wayfinder-maps pull <map URL> .plan/<slug>`.
```

Ask the user for the [map style](SKILL.md#map-style), `labels` or `no-labels`, and write it in that line.
Add a line per map you chart, and `.plan/` to `.gitignore`.
If `doctor --fix` wrote the section, keep your lines below its `<!-- wayfinder-maps:end -->` marker.
In these URLs, write a space in the project name as `%20`.

Take the two types from that snippet.
Without them, check the process: on Basic use `Epic` and `Issue`, on any other ask the user.

```sh
az devops project show --org "$ORG" --project "$PROJECT" --query capabilities.processTemplate.templateName -o tsv
```

## Setup

You need `az` with the `azure-devops` extension, `jq` and `wayfinder-maps` 0.62 or later.
Sign in with `az login --allow-no-subscriptions`: no PAT and no MCP.
`az` and `pull` both inherit your environment, so `AZURE_CONFIG_DIR` and `AZURE_EXTENSION_DIR` work.
If the login expired, ask the user to sign in again.
If a tool, a sign-in or reading the map fails, run `wayfinder-maps doctor <map URL>` to find the cause.

Agent shells often forget functions and variables between calls, so save this as a file outside the repo and source it (`. <file>`) in every shell that runs these commands:

```sh
ORG=https://dev.azure.com/<org>
PROJECT='<project>'
# Only if your az folders are not the default ones:
# export AZURE_CONFIG_DIR=<dir> AZURE_EXTENSION_DIR=<dir>

uri() { printf %s "$1" | jq -sRr @uri; }

# ado <method> <path> [az rest arguments]
ado() {
  method=$1 route=$2; shift 2
  case $route in */comments*) type=application/json ;; *) type=application/json-patch+json ;; esac
  az rest --resource 499b84ac-1321-427f-aa17-267ca6975798 --method "$method" --uri "$ORG/$route" \
    --headers X-VSS-ForceMsaPassThrough=true "Content-Type=$type" "$@"
}

# patch_item <id> <patch file>
patch_item() { ado patch "_apis/wit/workitems/$1?api-version=7.1" --body "@$2" --query id -o tsv; }

# show <id> <JMESPath>
show() { az boards work-item show --org "$ORG" --id "$1" --query "$2" -o json; }

# create <type> <title> <tags> <body file> [parent id]
create() {
  file=$(mktemp)
  jq -n --arg title "$2" --arg tags "$3" --rawfile body "$4" --arg parent "${5:+$ORG/_apis/wit/workItems/$5}" '
    [ {op: "add", path: "/fields/System.Title", value: $title},
      {op: "add", path: "/fields/System.Description", value: ($body | gsub("<"; "&lt;"))},
      {op: "add", path: "/multilineFieldsFormat/System.Description", value: "Markdown"} ]
    + if $tags == "" then [] else [{op: "add", path: "/fields/System.Tags", value: $tags}] end
    + if $parent == "" then [] else [{op: "add", path: "/relations/-",
        value: {rel: "System.LinkTypes.Hierarchy-Reverse", url: $parent}}] end' > "$file"
  ado post "$(uri "$PROJECT")/_apis/wit/workitems/%24$(uri "$1")?api-version=7.1" --body "@$file" --query id -o tsv
}

# claim <id> <rev>
claim() {
  file=$(mktemp)
  jq -n --argjson rev "$2" --arg me "$(az account show --query user.name -o tsv)" '
    [ {op: "test", path: "/rev", value: $rev},
      {op: "add", path: "/fields/System.AssignedTo", value: $me} ]' > "$file"
  patch_item "$1" "$file"
}

# untag <id> <tag>
untag() {
  file=$(mktemp)
  show "$1" '{rev: rev, tags: fields."System.Tags"}' | jq --arg drop "$2" '
    [ {op: "test", path: "/rev", value: .rev},
      {op: "replace", path: "/fields/System.Tags",
       value: ((.tags // "") | split("; ") | map(select(. != $drop)) | join("; "))} ]' > "$file"
  patch_item "$1" "$file"
}

# comment <id> <markdown file>
comment() {
  file=$(mktemp)
  jq -n --rawfile text "$2" '{text: ($text | gsub("<"; "&lt;"))}' > "$file"
  ado post "$(uri "$PROJECT")/_apis/wit/workItems/$1/comments?format=markdown&api-version=7.1-preview.4" --body "@$file" --query id -o tsv
}

# save_body <id> <rev> <markdown file>
save_body() {
  file=$(mktemp)
  jq -n --argjson rev "$2" --rawfile body "$3" '
    [ {op: "test", path: "/rev", value: $rev},
      {op: "add", path: "/fields/System.Description", value: ($body | gsub("<"; "&lt;"))},
      {op: "add", path: "/multilineFieldsFormat/System.Description", value: "Markdown"} ]' > "$file"
  patch_item "$1" "$file"
}
```

`az boards` can neither create a Markdown body nor remove a tag, which is what `ado` is for.
That header is the one the `azure-devops` extension sends, and without it `az rest` can be refused.

Work item output holds email addresses, so always pass `--query` or `-o none`.

| Fact | On Azure DevOps |
|---|---|
| Map | `wayfinder:map` tag |
| Ticket number | Work item ID |
| Type | `wayfinder:<type>` tag, exactly one |
| AFK | `wayfinder:afk` tag as well; without it the ticket is HITL |
| Explicit HITL | `wayfinder:hitl` tag, only when the user asks; it wins over AFK |
| Blocking | Predecessor link |
| Claim | Assigned To on an open ticket |
| `resolved` | A state in the `Completed` category |
| `out_of_scope` | `wayfinder:out-of-scope` tag plus a `Completed` state |
| Answer | Comment on the ticket |

The tags in this table are for a `labels` map; a [label-free map](#label-free-maps) says the same in a line.
Keep the map flat: grandchildren are not tickets.
Never delete a work item.

State names differ per process and type, so look them up once per type.
On Basic the `Proposed` one is `To Do` and the `Completed` one is `Done`.

```sh
ado get "$(uri "$PROJECT")/_apis/wit/workitemtypes/$(uri Issue)/states?api-version=7.1" --query 'value[].[name,category]' -o tsv
```

## Label-free maps

A `no-labels` map adds no `wayfinder:*` tag: the last line of each description carries the info.

- Map: `Wayfinder: map, no-labels`
- Ticket: `Wayfinder: <type>`, plus `, afk` or `, hitl` as the table says, e.g. `Wayfinder: task, afk`. Every ticket has one, with a type.
- Out of scope: add `out-of-scope` to the line.
- To change the type or the AFK mark, [edit the body](#editing-a-body).
- The line stays the last line of the description: add map index lines and ticked criteria above it.

`pull` reads the line on every map and strips it from the mirror, but any `wayfinder:*` tag wins over it, except that `out-of-scope` counts from either.

## Markdown

Azure DevOps cleans up saved text as if it were HTML, also inside code:

- A raw `<` can silently swallow text: `<owner>`, `x<y` and `<https://...>` are lost.
- So is a fog anchor, which must be stored as `&lt;clears-with: 12&gt;`.

Write `<` as `&lt;`.
The commands here do that for you with `jq`, so run text through them rather than `--description`, `--discussion` or the `--fields` of a large text field.

Other characters come back as entities (`&gt;`, `&amp;`, `&quot;`).
Saving such text again changes nothing.
`pull` turns them back in comments, but not in bodies (except fog anchors), where `<` also stays `&lt;`.
So in bodies, avoid quote blocks and keep `<`, `>`, `&` and `"` out of code.

## Create the map

The map's title is the map's name, and its body is the [map body](SKILL.md#the-map-body) without an H1.
Include every section heading, even when it is empty.

```sh
create Epic "<map title>" "wayfinder:map" map.md
# label-free: create Epic "<map title>" "" map.md, with the Wayfinder line ending map.md
```

Link tickets by name with their full URL, `[<title>](https://dev.azure.com/<org>/_workitems/edit/<id>)`, which needs no project name.
`pull` rewrites that form, so a `#12` or `AB#12` shorthand is invisible to `lint` and the viewer.
Put one ticket link in each index line: `lint` counts every link as an entry.

A fog patch is one bullet, with the anchor only if you know which open ticket clears it:

```markdown
- **<Patch title>.** <prose> <clears-with: 12>
```

## Create tickets

```sh
create Issue "<title>" "wayfinder:research" ticket.md <map>
create Issue "<title>" "wayfinder:task; wayfinder:afk" ticket.md <map>
# label-free: no tags, and ticket.md ends with the Wayfinder line
create Issue "<title>" "" ticket.md <map>
```

The body is `## Question`, or for an implement ticket `## What to build` with acceptance criteria.
Never put `## Answer` or `## Ruled out` in the body: with text under it, `pull` reads the ticket as closed.

`create` is not idempotent: after an unclear failure, look for the item among the map's children before retrying.
Unlink a duplicate, don't delete it:

```sh
az boards work-item relation remove --org "$ORG" --id <n> --relation-type parent --target-id <map> --yes -o none
```

To adopt an existing work item, add the link, then the tag or the line.
If it already has a parent, ask the user before moving it.

```sh
az boards work-item relation add --org "$ORG" --id <map> --relation-type child --target-id <n> -o none
```

## Tags

An update **adds** the tags you pass and keeps the others:

```sh
az boards work-item update --org "$ORG" --id <n> --fields "System.Tags=wayfinder:afk" -o none
```

`wayfinder:hitl` wins over `wayfinder:afk`, so to make a HITL ticket AFK, remove it as well.
An update can't remove a tag, so replace the whole field:

```sh
untag <id> <tag>
```

To change a ticket's type, `untag` the old one and add the new one.

## Wire blocking

In a second pass, once the tickets have numbers, make `<n>` wait on `<m>` (comma separated for more):

```sh
az boards work-item relation add --org "$ORG" --id <n> --relation-type predecessor --target-id <m>,<k> -o none
az boards work-item relation remove --org "$ORG" --id <n> --relation-type predecessor --target-id <m> --yes -o none
```

Both ends are tickets of the same map.
A Related link blocks nothing.

## Frontier

```sh
wayfinder-maps pull <map URL> .plan/<slug>
wayfinder-maps status .plan/<slug>
```

## Claims

Before any work, check the ticket is unclaimed (`who` is null):

```sh
show <n> '{rev: rev, state: fields."System.State", who: fields."System.AssignedTo".displayName, changed: fields."System.ChangedDate"}'
```

Then claim it at that `rev`.
It fails if the ticket changed in between: look again before retrying.

```sh
claim <n> <rev>
```

Several sessions can work one map, since Azure DevOps hands out the numbers.
They may share an account, so any assignee means taken, even your own.

**A claim is stale after 72 hours without an update to the work item.**
Say so out loud when you find one.
Release a claim you abandon with the command below; on a closed ticket the assignee stays.

```sh
az boards work-item update --org "$ORG" --id <n> --assigned-to "" -o none
```

## Resolve

1. Post the answer as a comment, then close:

   ```sh
   comment <n> answer.md
   az boards work-item update --org "$ORG" --id <n> --state Done -o none
   ```

2. Add the gist line to the map's Decisions so far, or Implemented so far.

Commit and push assets outside `.plan/` (it is gitignored, and `pull` wipes the map's folder), and link them from the answer.

### Implement tickets

Link the PR to the ticket as soon as it is open, and `pull` mirrors it as the ticket's `pr:`.
A GitHub PR is a hyperlink:

```sh
az boards work-item relation add --org "$ORG" --id <n> --relation-type hyperlink --target-url <PR URL> -o none
```

An Azure Repos PR:

```sh
az repos pr work-item add --org "$ORG" --id <pr> --work-items <n> -o none
```

That link holds only ids, so also add the PR's URL as a hyperlink to get a readable `pr:`.
[PR links](https://github.com/RamsesKools/wayfinder-maps/blob/main/docs/guide/azure-devops.md#pr-links) has what else `pull` reads, and which PR wins when there are several.

- Leave the ticket open until the PR merges. Then comment what shipped, close it, and add its line to Implemented so far.
- The worker ticks the criteria by [editing the ticket body](#editing-a-body), and comments only what the PR doesn't say.
- Work that ships without a PR is resolved like any other ticket.

## Editing a body

Saving replaces the whole body, so fetch it right before each edit and save it at the same `rev`:

```sh
show <id> '{rev: rev, format: multilineFieldsFormat."System.Description", body: fields."System.Description"}' > item.json
jq -j '.body // ""' item.json > body.md
# edit body.md
save_body <id> "$(jq .rev item.json)" body.md
```

A failed save means the item changed: fetch and edit again.

If there is a body and `format` is not `markdown`, it is HTML: rewrite `body.md` as Markdown before saving, since `save_body` switches the item to Markdown for good.

With a hub, the hub alone edits the map and creates tickets; a worker writes only its own ticket.

## Out of scope

```sh
comment <n> why.md
az boards work-item update --org "$ORG" --id <n> --fields "System.Tags=wayfinder:out-of-scope" --state Done -o none
```

On a label-free map, add `out-of-scope` to the ticket's line instead (`Wayfinder: research, out-of-scope`), [save the body](#editing-a-body), and set the state:

```sh
az boards work-item update --org "$ORG" --id <n> --state Done -o none
```

Then add its line to the map's **Out of scope**.
Rewire or rule out the tickets it blocks: a ruled-out blocker never unblocks them.

To bring one back, `untag <n> wayfinder:out-of-scope` (or remove the word from the line) and set its `Proposed` state.

## Undermined decisions

Azure DevOps has no field for it, and the viewer doesn't paint it.
Comment `Undermined by <URL>: <what broke>` on the undermined ticket, and add the same to its map line with the other ticket's name, unlinked.

## Verify

Check your own writes, after the last one:

```sh
wayfinder-maps pull <map URL> .plan/<slug>
wayfinder-maps lint .plan/<slug>
```

`lint` covers edges, cycles, the index, stale claims and fog anchors.
Check the rest by hand:

1. Every ticket you created is in `tickets/`, with its type in the map's style (`lint` warns about an unmarked one, which reads as a task).
2. Every ticket you resolved has its answer in `comments/<n>/`.
3. The gist on the map says what the answer says.
4. Every fog title names a question no ticket holds.
5. No body you wrote lost text: compare `map.md` and the ticket files with what you sent.
6. Every implement ticket with a PR has that PR in `pr:`, and `pull` warned about no PR link.
7. No progress count is written in the map or the repo.
