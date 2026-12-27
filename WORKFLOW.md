# Feature workflow

How to take a feature from branch to "ready for you".
Checks, PR rules and versioning live in [AGENTS.md](AGENTS.md).

## 1. Build on a feature branch

Never on `main`.
Run the [checks](AGENTS.md#checks) before committing.
`go test` needs an empty `HOME`, or your saved settings break tests:

```sh
export GOCACHE=$(go env GOCACHE) GOMODCACHE=$(go env GOMODCACHE) GOPATH=$(go env GOPATH)
HOME=$(mktemp -d) go test ./...
```

## 2. Check it visually

Start from the [verify skill](.claude/skills/verify/SKILL.md): fixture map, headless browser, gotchas.
What works well on top of it:

- Work in a temp dir with a temp `HOME`, a copy of `internal/wayfinder/testdata/implement-demo` and a fresh `PORT`.
- Write one `playwright-core` script that takes every screenshot and prints page and console errors, so you can rerun it after each tweak.
- Look at the screenshots yourself before showing them.
- Show before and after (or both themes) side by side, from the same camera position: reload between shots, since selecting a ticket pans the map.
- Cover all statuses, focus dimming, an open panel, the gear popover and switching back to the star map.
- For load-time flashes, delay `/api/settings` or `graph.json` with `page.route` and screenshot during the gap.
- Check the [static export](AGENTS.md#static-export) too: `wayfinder-maps export <map-dir> <out-dir>`, served by `python3 -m http.server`.

## 3. Open a PR and get it green

Open it against `main` on the fork, then watch CI (it is fast) and fix what fails until it is green:

```sh
gh pr checks <pr> --repo RamsesKools/wayfinder-maps --watch
```

## 4. Add proof

Attach screenshots or a GIF to the PR body (`gh` `--attach`).
Only public or synthetic maps.

## 5. Compact and review

In an Orca chat, compact before the review: run these as your last action, in order, then end your turn.

```sh
orca="${ORCA_CLI_COMMAND:-orca}"
"$orca" agent send "orca_session_id:$ORCA_AGENT_SESSION_ID" "/compact"
"$orca" agent send "orca_session_id:$ORCA_AGENT_SESSION_ID" "Compaction is done. Do the review in WORKFLOW.md step 5 for PR #<pr>, then report. Hub: <hub-id or none>."
```

Without `$ORCA_AGENT_SESSION_ID`, skip the compaction.

Then start an Opus subagent to review the PR with fresh eyes and report back.
Fix its findings yourself and get CI green again.

## 6. Report

Tell the user, or the hub that started you, that a new version is ready: PR link, version, what changed and what was not checked.
Say whether it needs their visual inspection, and if so give the preview URL from step 7.

## 7. Visual changes: leave a preview running

The user tries it on their own maps, so it needs their regular `gh` login.
A plain temp `HOME` hides that login, because macOS finds the Keychain through `HOME`.
This keeps a copy of their viewer settings and recents, and links the Keychain back in (macOS only):

```sh
REAL=$HOME
P=$(mktemp -d)
mkdir -p "$P/Library/Application Support"
cp -R "$REAL/Library/Application Support/wayfinder-maps" "$P/Library/Application Support/"
ln -s "$REAL/Library/Keychains" "$P/Library/Keychains"
go build -o "$P/wm" ./cmd/wayfinder-maps
HOME="$P" GH_CONFIG_DIR="$REAL/.config/gh" gh auth status
HOME="$P" GH_CONFIG_DIR="$REAL/.config/gh" PORT=7832 "$P/wm" serve
```

- A browser reload reopens whatever `serve` was given, so without a map dir it lands on the map picker: add the dir when the user is looking at one map.
- Check that `gh auth status` shows the accounts logged in before handing over the URL.
- Run the server in the background, give the user the URL and stop it when they are done.
- Never screenshot this instance: it shows private maps.
- Recent maps point at the real cache, so refreshing or cleaning one up changes the real copy.
