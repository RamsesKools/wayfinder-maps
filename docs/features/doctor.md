# doctor

Check that a wayfinder session works here, before you start or when something goes wrong.

```sh
wayfinder-maps doctor                # this machine and repo
wayfinder-maps doctor <map URL|dir>  # and this map
```

![doctor on a GitHub map: tool checks, hints and one failure](../images/doctor.png)

Without `--fix` it only reads.
Exit `0` is good to go (warnings included), `1` is a failure, `2` is bad usage.

## What fails

Only what the run needs can fail, the rest warns.

| Run | Fails on |
| --- | --- |
| No map | missing skills |
| GitHub map URL | plus `gh` missing, older than 2.94, signed out, or the map unreadable |
| Azure DevOps map URL | plus `az`, its `azure-devops` extension or `jq` missing, signed out, or the map unreadable |
| Local map dir | plus an invalid or unreadable dir |
| Mirrored dir | the local dir and tracker checks, or an unusable `.source.json` |

- It checks the sign-in saved with the map (`gh` account, `az` folders).
- Skills count when `wayfinder-maps`, `grill-me`, `research`, `prototype` and `domain-modeling` are together in one [install-skill](install-skill.md) dir or in the Claude Code plugin.
- Outdated, newer or locally edited skills only warn.
- It does not check write access.

## Hints

These never fail a run:

- no wayfinder section in `AGENTS.md` or `CLAUDE.md`
- a wayfinder start marker without an end marker
- `.plan/` missing from `.gitignore` (tracker maps)
- missing `wayfinder:*` labels on a GitHub map, with the command that creates them (not for a [label-free](label-free.md) map)
- a map whose style differs from the repo's default for new maps

## --fix

`--fix` asks before each fix, so it needs a terminal.
It installs or updates skills, and writes the `AGENTS.md` block (`CLAUDE.md` if that is the only one):

```markdown
<!-- wayfinder-maps:start -->
<!-- Managed by `wayfinder-maps doctor --fix`: keep your own lines below the end marker. -->
## Wayfinder maps

Maps are GitHub issues on `acme/widgets`: follow `TRACKER-GITHUB.md` in the wayfinder-maps skill.
`.plan/` is a gitignored cache.
Map style for new maps: labels. A map's own mark overrides this.
<!-- wayfinder-maps:end -->
```

It guesses the backend from the map, or else from the `origin` remote, and you confirm it.
For a tracker it also asks for the [map style](label-free.md), also once for an older block that has none.
List your maps below the block: an update moves list lines there and rewrites the rest.
A `## Wayfinder maps` section you wrote yourself stays as it is.
For missing tools and sign-ins it prints the command or install link.

![doctor --fix installing skills and writing the block](../images/doctor-fix.png)
