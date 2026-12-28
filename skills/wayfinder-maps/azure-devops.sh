# Shell functions for the Azure DevOps tracker adapter, see TRACKER-AZURE-DEVOPS.md.
# Set ORG and PROJECT, then source this file, in every shell that calls them:
#   ORG=https://dev.azure.com/<org> PROJECT='<project>'
#   . <skill dir>/azure-devops.sh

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
