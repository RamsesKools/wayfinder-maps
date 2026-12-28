# Open a map from GitHub

A map kept as [GitHub issues](../guide/github-issues.md) opens straight from the splash, with no `pull` first.
It needs the [GitHub CLI](https://cli.github.com), logged in.

1. The splash has a `GitHub | Azure DevOps` switch ([the other side](open-from-azure-devops.md)) and remembers the last choice.
   On `GitHub` it shows the `gh` account in use, with a dropdown (the viewer's own, so it looks the same everywhere) to switch when several are logged in.
   The `?` next to it shows how to add or change an account.
   Without `gh`, or without a login, it shows a hint (install it, or run `gh auth login`) and dims and disables the controls.
2. Paste `owner/repo` or a GitHub URL into the repo box (a map's issue URL preselects that map), or pick from its dropdown: the 10 repos you were most recently active in (pushes, PRs, issues, comments; stars do not count), plus repos you opened from GitHub before.
3. The repo is scanned for maps, which are issues with sub-issues where the issue or a child is [marked](label-free.md#marking-a-map), by label or line.
   Each map shows its percent completed, and closed maps are dimmed.
   The scan reads the 100 most recently updated issues of the repo.
4. `Open from GitHub` pulls the map with the usual progress into `<user cache dir>/wayfinder-maps/github/<owner>-<repo>/<slug>`, then opens it and lists it under [Recent](recent-maps.md).
   A map already in the cache opens at once instead, and the viewer starts the same refresh as the [`Refresh from GitHub` button](pull.md#refresh-from-the-viewer), so you see the spinner and `N/M batches` in the top bar while it updates.

![The repo box with its list of recently active repos open, and a chevron on the right of the box](../images/github-open-repos.png){ width="420" }

![A map opened from the cache straight away, with a spinner at 1/3 batches and the repo name in the top bar while the refresh runs](../images/github-open-cached-refresh.png){ width="720" }

![The picker with the gh account, a pasted map URL and the map dropdown showing three maps with their percent completed, the closed one dimmed](../images/github-open-pick-map.png){ width="420" }

![The picker without a gh login: a hint to run gh auth login, and the repo box, map dropdown and Open from GitHub button dimmed](../images/github-open-not-logged-in.png){ width="420" }

The copy is a read-only mirror: nothing is written back to GitHub, and the `Refresh from GitHub` button or [auto-refresh](pull.md#auto-refresh) refreshes it.
Cached maps carry a `clean up` button in Recent, next to the `x` that only forgets the entry.

![The map opened from GitHub, with the repo name in the top bar](../images/github-open-map.png)
