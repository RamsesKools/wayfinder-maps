# doctor

Does a wayfinder session work here?
Ask before you start, or when something goes wrong.

```sh
wayfinder-maps doctor                # this machine and repo
wayfinder-maps doctor <map URL|dir>  # and this map
```

![doctor on a GitHub map: tool checks, hints and one failure](../images/doctor.png)

It only reads, and exits 1 on a failure and 0 otherwise, warnings included.

## What fails

Only what the run needs, the rest warns.

| Run | Fails on |
| --- | --- |
| No map | missing skills |
| GitHub map URL | plus `gh` missing, older than 2.94, signed out, or the map unreadable |
| Azure DevOps map URL | plus `az`, its `azure-devops` extension or `jq` missing, signed out, or the map unreadable |
| Local map dir | plus an invalid or unreadable dir |
| Mirrored dir | like its tracker's URL too, because agents write there |

- A map's saved sign-in (`gh` account, `az` folders) is the one checked.
- Skills count when `wayfinder-maps`, `grill-me`, `research`, `prototype` and `domain-modeling` are together in one [install-skill](install-skill.md) dir or in the Claude Code plugin; outdated, newer or locally edited ones only warn.
- Reading a map says nothing about write access.

## Hints

Never failures:

- no wayfinder section in `AGENTS.md` or `CLAUDE.md`,
- `.plan/` missing from `.gitignore` (tracker maps),
- missing `wayfinder:*` labels on a GitHub map, with the command that creates them.

## --fix

`--fix` asks before each fix, so it needs a terminal.
It installs or updates skills, and writes the `AGENTS.md` block (`CLAUDE.md` if that is the only one):

```markdown
<!-- wayfinder-maps:start -->
<!-- Managed by `wayfinder-maps doctor --fix`: keep your own lines below the end marker. -->
## Wayfinder maps

Maps are GitHub issues on `acme/widgets`: follow `TRACKER-GITHUB.md` in the wayfinder-maps skill.
`.plan/` is a gitignored cache.
<!-- wayfinder-maps:end -->
```

The backend is guessed from the `origin` remote or the map, and you confirm it.
List your maps below the block: an update rewrites what is inside, and moves list lines out.
Missing tools and sign-ins only get the command to run.

![doctor --fix installing skills and writing the block](../images/doctor-fix.png)
