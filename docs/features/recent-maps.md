# Recent maps

Every map you open with `serve`, `app` or the viewer is remembered on this machine, so the `Maps` button and the splash list it next time.

- A map with a `map.md` is one entry, any other folder is a project entry that opens its map list.
- A path that fails to load, or a port that is already taken, records nothing.
- The list holds 20 entries, newest first, without duplicates, and drops folders that no longer exist.
- It lives in `recents.json` in your user config directory, and the `x` on an entry forgets it.

## Reloads and new tabs

The viewer remembers the open map in your browser, so a reload never drops you on the home screen.

- A tab reloads its own map, whatever other tabs do, also after `serve` restarts, by hand or [after an update](self-update.md#a-running-serve-restarts-itself).
- A new tab gets the last-opened map.
- The first new tab after `serve <path>` gets that path instead.
- After `Maps`, a reload stays where the button took you.
- A map that no longer exists lands you on the home screen.

![Three tabs after serve restarts with the Gamma map: the first two reload Alpha and Beta, a new one opens Gamma](../images/reload-tabs.png)

`app` picks a new port on each launch, so nothing carries over between launches.

While a map is loading, the page shows the empty top and bottom bars, and the map then fades in.

![The loading skeleton: top bar, compass and a status bar with placeholder blocks](../images/loading-skeleton.png){ width="720" }

## On the home screen

On a wide window (at least 900px wide, and no taller than it is wide), Recent gets its own column to the right of `Open Folder` and the map picker ([GitHub](open-from-github.md) or [Azure DevOps](open-from-azure-devops.md)), with room for more entries.

![The home screen on a wide window: the logo centered above two columns, Open Folder and the map picker on the left and the Recent list on the right](../images/recent-maps-splash.png){ width="720" }

Otherwise it all stacks in a single column, with Recent at the bottom.

![The home screen on a tall window: one column with Open Folder, the map picker and then the Recent list](../images/recent-maps-splash-tall.png){ width="360" }

## Long lists and cleanup

Each entry is tagged `local` for a map on disk, its tracker's logo (GitHub or Azure DevOps) for a cached map, or a map count for a project.
The list scrolls when it is long, and a long title is cut off with `...` instead of wrapping.
![Recent entries at rest, with long titles cut off and local, GitHub and project tags](../images/recent-maps-long-titles.png){ width="420" }

![The same list with the GitHub map hovered, its title shrunk to fit clean up and the forget button](../images/recent-maps-long-titles-hover.png){ width="420" }

A map cached from [GitHub](open-from-github.md) or [Azure DevOps](open-from-azure-devops.md) also has a `clean up` button, which deletes the cached copy and the entry.
The `?` next to the heading explains both buttons.

![The help bubble next to the Recent heading](../images/recent-maps-help.png){ width="420" }

The `x` only forgets an entry and never touches files.
