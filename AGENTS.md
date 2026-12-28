# Agent instructions

## Workflow

For any feature work, follow [WORKFLOW.md](WORKFLOW.md): branch, visual check, green PR with proof, report, and a preview for visual changes.

## Checks

- `go build ./... && go vet ./... && go test ./...`
- `node --test cmd/wayfinder-maps/webtests/*.test.mjs` for the viewer; read [its README](cmd/wayfinder-maps/webtests/README.md) before adding tests or test data.
- `uv run mkdocs build --strict` for the docs site.
- Verify viewer changes in a headless browser (see the `verify` skill).

## Wayfinder maps

Maps are GitHub issue maps on the fork: follow [TRACKER-GITHUB.md](skills/wayfinder-maps/TRACKER-GITHUB.md).
`.plan/` is a gitignored cache.

- [Flowchart mode for the viewer](https://github.com/RamsesKools/wayfinder-maps/issues/126): refresh with `wayfinder-maps pull RamsesKools/wayfinder-maps 126 .plan/flowchart-mode`.
- [Azure DevOps as a map backend](https://github.com/RamsesKools/wayfinder-maps/issues/161): refresh with `wayfinder-maps pull RamsesKools/wayfinder-maps 161 .plan/azure-devops-backend`.

## Viewer settings

To add a setting to the gear popover:

- `settings.go`: add the field to `settings` and `settingsPatch`, merge it in `apply`, and copy it in `loadSettings`.
- `server_test.go`: extend `TestSettingsEndpoint` (default, round-trip, restart, partial update, invalid body).
- `index.html`: copy a `.setrow` into its `.setgroup` in `#setpop` (name, `?` button, `.tip` note, switch) with new ids.
- A text setting saves through `mountField` in `js/settings.js`, and `apply` returns why a value is refused.
- `js/state.js`, `js/settings.js`, `js/main.js`: add the `S` field, save it with a partial `POST /api/settings`, and apply it from the boot read.
- Docs: add a section for it to `docs/features/settings.md`.

## Static export

`wayfinder-maps export` (and the docs demo, rebuilt by every `mkdocs build`) has no server behind it, so the viewer runs with `S.static` set.

- Mark every element in `index.html` that needs the server with `data-server-only`: one CSS rule hides it in static mode, so never hide things by id in CSS or JS.
- Make the JS behind it skip its `/api` call when `S.static` is set.
- A setting that still makes sense without a server is kept in `localStorage` via `loadPrefs` and `savePrefs` in `js/static.js`; one that needs the server gets `data-server-only` on its `.setrow`.
- `webtests/index.test.mjs` pins the marked elements: add yours there.
- Check a viewer change against the export too: serve a built `site/demo-fullscreen/` with a plain file server and confirm no `/api` requests, console errors or dead buttons.

## Git and PRs

- On a branch other than `main`, commit and push without asking, unless told otherwise.
- Push to the fork (`origin`, RamsesKools) and open PRs there, not on `rengwu/wayfinder-maps`, until merging back upstream has been discussed.
- Link upstream issues without closing keywords (`Refs rengwu/wayfinder-maps#N`) so merging in the fork does not close them.
- Add visual proof to every PR that touches the viewer: screenshots of the change working, embedded in the PR body.
- Update a PR branch by merging `main` (`gh pr update-branch <pr>`, then `git pull`), never by rebasing; [stacked PRs](#stacked-prs) are the exception.
- Only update a PR when it is about to merge or needs something new from `main`, then check its version bump is still above `main`'s.

### Stacked PRs

A PR that builds on another open PR must be part of a [GitHub stack](https://docs.github.com/en/pull-requests/get-started/about-stacked-prs).
Only setting its base branch is not enough: after the lower PR is squash-merged, the upper one can end up in conflict.

- Base the branch on the lower one, open the PR as usual, then link the two before either merges, bottom first:

  ```sh
  GH_REPO=RamsesKools/wayfinder-maps gh stack link <bottom-pr> <top-pr>
  ```

- Always set `GH_REPO`: without it `gh stack` picks the `upstream` remote over `origin`.
- Pass PR numbers, not branch names: for branches, `gh stack` pushes and opens PRs itself.
- To add a PR to an existing stack, pass the stack number first: `gh stack link <stack> <pr>`.
- It needs the `github/gh-stack` extension: if it is missing, ask the user to install it.
- [Merging the bottom PR](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/merging-stacked-pull-requests) makes GitHub rebase the ones above it, so update your local branch before committing again: `git fetch origin`, then `git reset --keep origin/<branch>` if it had nothing unpushed.

## Docs

The docs site is MkDocs Material (`mkdocs.yml`, pages in `docs/`, images in `docs/images/`), deployed to GitHub Pages by the `release` workflow.
`docs/index.md` is a standalone landing page (pitch, why, the three steps, demo, install) and does not include `README.md`.
The README is a lighter pitch for GitHub, so its links are repo-relative (`docs/...` for docs pages and images) or absolute GitHub URLs.

- A PR that adds or changes a user-facing feature updates its page under `docs/features/` with visuals (screenshots or short diagrams in `docs/images/`), not only prose, its line in the overview `docs/features/index.md`, and the table in `docs/features/fork-vs-upstream.md`.
- Change the README or the landing page only when the overview, install or basic usage changes, and keep the two in step.
- The landing page and README screenshots come from `scripts/landing-shots.mjs`, one per style and theme: rerun it after a visible viewer change. A `{look}` in a docs image path shows the one matching the reader's look.
- The landing page's live drawing takes its colors from the `--sm-*` tokens in `docs/assets/custom.css`: check it in all four looks.
- Design notes (`docs/starmap-design.md`, `docs/implement-phase-design.md`) stay out of the site.

## Releases

- Bump the version in `.claude-plugin/plugin.json` in every PR, the only version source; the `version-bump` CI job fails PRs that do not raise it.
- Every push to `main` runs the `release` workflow, which tags `v<version>` and publishes the GitHub release; it fails on a push whose version is already tagged on another commit, so bump it. Run it by hand with `gh workflow run release --ref main`.
- After merging a PR, confirm the merge and stop: do not watch, poll or check the `release` run unless the user asks (watching PR CI is still expected).
- Re-run a failed release from its existing `vX.Y.Z` tag: `gh workflow run release --ref vX.Y.Z`.
