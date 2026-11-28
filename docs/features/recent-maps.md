# Recent maps

Every map you open with `serve`, `app` or the viewer is remembered on this machine, so the `Maps` button and the splash list it next time.

- A map with a `map.md` is one entry, any other folder is a project entry that opens its map list.
- A path that fails to load, or a port that is already taken, records nothing.
- The list holds 20 entries, newest first, without duplicates, and drops folders that no longer exist.
- It lives in `recents.json` in your user config directory, and the `x` on an entry forgets it.

## On the home screen

On a wide window (at least 900px wide, and no taller than it is wide), Recent gets its own column to the right of `Open Folder` and [Open from GitHub](open-from-github.md), with room for more entries.

![The home screen on a wide window: the logo centered above two columns, Open Folder and Open from GitHub on the left and the Recent list on the right](../images/recent-maps-splash.png){ width="720" }

Otherwise it all stacks in a single column, with Recent at the bottom.

![The home screen on a tall window: one column with Open Folder, Open from GitHub and then the Recent list](../images/recent-maps-splash-tall.png){ width="360" }

## Long lists and cleanup

The list scrolls when it is long.
A map cached [from GitHub](open-from-github.md) also has a `clean up` button, which deletes the cached copy and the entry.
The `x` only forgets an entry and never touches files.
