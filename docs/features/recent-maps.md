# Recent maps

Every map you open with `serve`, `app` or the viewer is remembered on this machine, so the `Maps` button and the splash list it next time.

- A map with a `map.md` is one entry, any other folder is a project entry that opens its map list.
- A path that fails to load, or a port that is already taken, records nothing.
- The list holds 20 entries, newest first, without duplicates, and drops folders that no longer exist.
- It lives in `recents.json` in your user config directory, and the `x` on an entry forgets it.

![The splash screen after serving a map from the CLI, listing it under Recent as a map](../images/recent-maps-splash.png)

Each entry is tagged `local` for a map on disk, a GitHub logo for a cached GitHub map, or a map count for a project.
The list scrolls when it is long, and a long title is cut off with `...` instead of wrapping.
![Recent entries at rest, with long titles cut off and local, GitHub and project tags](../images/recent-maps-long-titles.png){ width="420" }

![The same list with the GitHub map hovered, its title shrunk to fit clean up and the forget button](../images/recent-maps-long-titles-hover.png){ width="420" }

A map cached [from GitHub](open-from-github.md) also has a `clean up` button, which deletes the cached copy and the entry.
The `?` next to the heading explains both buttons.

![The help bubble next to the Recent heading](../images/recent-maps-help.png){ width="420" }

The `x` only forgets an entry and never touches files.
