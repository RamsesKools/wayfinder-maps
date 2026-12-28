# Usage

## The method in short

A wayfinder map charts an effort too big and foggy for one session.
The agent writes it under `.plan/<effort>/`: a `map.md` with the destination, the decisions so far and the fog still ahead, plus one file per ticket in `tickets/`.
Each session claims one ticket from the _frontier_ (open, unclaimed, every blocker resolved), resolves it and updates the map, so the next session can orient before choosing work.

Start a map by asking your agent to run `/wayfinder-maps` on the effort.
The [skill](https://github.com/RamsesKools/wayfinder-maps/blob/main/skills/wayfinder-maps/SKILL.md) holds the full method, and [Map format](map-format.md) the files it writes.

The binary is read-only: it shows you where the map stands and never edits it.

## Commands

```
wayfinder-maps status <effort-dir>   print the frontier and the state of the map
wayfinder-maps lint   [--hints] <effort-dir>   check the map's format invariants
wayfinder-maps serve  [path]         open in a browser (local web server)
wayfinder-maps app    [path]         open in a native window
wayfinder-maps pull [flags] <owner/repo> <map-issue> [out-dir]
wayfinder-maps pull [flags] <issue-url> [out-dir]
wayfinder-maps export [--no-comments] <map-dir> <out-dir>   write a static site of a map
wayfinder-maps self-update           upgrade a release install in place
wayfinder-maps install-skill         write the matching skills into your agent skills dirs
wayfinder-maps doctor [--fix] [map URL | dir]   check that a session works here
wayfinder-maps --version             print the version
```

`wayfinder-maps --help` prints every flag.
`status` and `lint` default to the working dir.

### status

What is resolved, what is in flight, and what is ready to claim, each frontier ticket marked AFK (an agent can take it) or HITL (needs you).

```
$ wayfinder-maps status ../expensif/.plan/daily-timeline
Daily Timeline — continuous days, empty days included
6 resolved · 0 claimed · 4 open · 0 out of scope

Frontier — ready to claim, first by number wins (0 AFK, 4 HITL):
  05  Should HandleDaily's two branches converge      grilling   HITL
  06  Contain the day-card chrome drift               grilling   HITL
  07  The infinite-scroll island's contract           grilling   HITL
  10  Test strategy for the date-indexed timeline     grilling   HITL

Undermined — resolved on a premise that later changed:
  02  Window size and how older days load             broken by 08

Fog: 5 patches, 1 anchored to a ticket
```

A map with [implement tickets](../features/implement-tickets.md) splits the counts and adds the implementation part:

```
$ wayfinder-maps status .plan/daily-timeline
Daily Timeline — continuous days, empty days included
Decisions:      9 resolved · 0 claimed · 0 open · 0 out of scope
Implementation: 1 resolved · 1 claimed · 2 open · 0 out of scope

Frontier — ready to claim, first by number wins (1 AFK, 0 HITL):
  14  Add the empty-day card                          implement  AFK

Implementation — in flight and shipped:
  11  Date-indexed timeline query                     https://github.com/owner/repo/pull/12
  12  Infinite-scroll island                          by worker-1

Blocked:
  15  Wire the island to the query                    waits on 12

Fog: 0 patches, 0 anchored to a ticket
```

### lint

Checks that the map is still consistent.

Sessions read the map before choosing work, so a map that has drifted misleads them without anyone noticing.
The skill's format rules out most drift, and each session checks its own changes, with no tool needed.
That check misses edits made outside the protocol, and two parallel sessions taking the same ticket number.
`lint` catches those by checking the whole map after the fact, like `fsck`, so the next session starts from a sound one.

The [checks](map-format.md#checks) list what it reports.
Exit `0` clean, `1` errors found, `2` no map at that path or bad usage.
[`doctor`](../features/doctor.md) exits `1` on any failure, a missing map included.

### serve and app

The map as a star-map, in a browser (`serve`) or a native window (`app`).

- `[path]` is optional: an effort opens straight into its map, a project (a folder with a `.plan/`) into its map list.
- No path shows a splash with an Open Folder button, [recent maps](../features/recent-maps.md) and a picker to open a map from [GitHub](../features/open-from-github.md) or [Azure DevOps](../features/open-from-azure-devops.md).
- `serve` listens on `:7777` (override with `PORT`) and re-reads the map on each request, so the viewer follows along live.
- `app` wraps the same server in a native window.

![The star-map viewer](../images/demo.png)

### pull

Mirrors a map kept as GitHub issues into `.plan/`, so the commands above read it unchanged.
See [Maps kept as GitHub issues](github-issues.md).

### export

Writes a map as a static site, the viewer plus a `graph.json` snapshot, that any file server can host.
See [Export to a static site](../features/export.md), also for embedding it in a page or slides.

### self-update and install-skill

Keep the binary and the skills current, see [Install](../install.md#updating-the-binary).
