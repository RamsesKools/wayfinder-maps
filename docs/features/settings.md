# Settings menu

The gear button at the right end of the top bar opens a small popover for viewer toggles.
It unfolds out of the gear, and folds back into it when closed.
Click outside it or press Escape to close it.

![The gear button at the right end of the top bar](../images/freeze-gear.png)

![The View group of the settings popover](../images/freeze-popover.png)

## On the splash too

The splash and the map list have the gear in their top right corner, next to the [style](#style) and [theme](#theme) buttons.
Both screens wear the docs site's [sky or star chart](dark-mode.md), or its little flowcharts in the flowchart style.

## Greyed-out controls

Hover a greyed-out control to see why, e.g. Refresh and Export image wait until a map is open.

![The splash with the settings popover open](../images/splash-settings.png)

## Groups

Settings are grouped as View, Map, GitHub, Azure DevOps and Updates.
Click a heading to fold or unfold its group; the browser remembers it.
Azure DevOps starts folded, and every group is there on any map.

![The Azure DevOps group unfolded](../images/settings-groups.png){ width="420" }

## Text fields

A text field saves by itself shortly after you stop typing, and says `Saved`.
A refused value says why, and how to fix it.

![A folder that does not exist, refused under the field](../images/settings-refused.png){ width="420" }

Each setting has a small `?` next to its name.
Hover or focus it for a note on what the setting does.

![The hover note for Freeze nodes hanging below the popover](../images/freeze-help.png)

## Freeze nodes

Stars drift by a couple of pixels so the map feels alive, which some people find distracting.
This switch stops that drift.

![The Freeze nodes switch on](../images/freeze-on.png)

Freezing only removes the idle drift.
The layout is unchanged, and everything else keeps moving: flow particles on edges, the frontier pulse, claimed rings, the undermined halo, status flares, grow-in and the glide to new positions after a live update.

## Zoom with buttons

Scrolling a page that embeds a map is annoying: when the cursor lands on the map, the wheel zooms the map instead of scrolling the page.
This switch is off by default, so the wheel zooms as usual.

![The Zoom with buttons switch on](../images/zoom-on.png)

Switched on, the wheel stops zooming, and a + and a - button appear in the bottom right corner of the map.
The hint in the top bar changes to "press +/- to zoom".

![The + and - buttons in the bottom right corner](../images/zoom-buttons.png)

- Pinching on a touch screen or a trackpad still zooms, as do the `+` and `-` keys, so neither needs a button.
- The buttons sit beside the ticket panel when it is open, and the keys are ignored while you type in a field.
- It works in the app, `serve` and every [export](export.md), where it is kept in the browser's `localStorage`.

![The hover note for Zoom with buttons](../images/zoom-help.png)

### Overriding it from the address

`?zoom=buttons` on the viewer's address forces the buttons and `?zoom=wheel` forces scroll-zoom, for that page load only.
It never changes the saved setting, so an embed can choose without touching what a reader picked, which is how the [demo](../demo.md) and the home page embed the map.
The switch is greyed out while an override is in force.
Freeze nodes and the compass have the same kind of override, see [Overrides from the address](#overrides-from-the-address).

![The switch greyed out under ?zoom=wheel](../images/zoom-override.png)

## Focus on Select

Selecting a ticket dims the parts of the map outside its chain.
This drop-down picks which part stays lit.

![The Focus drop-down in the settings popover](../images/focus-settings.png)

| Choice | Lit when a ticket is selected |
| --- | --- |
| Off | Everything, nothing dims |
| Full chain | Everything that blocks it or that it unblocks, transitively. The default |
| Direct links | Its immediate blockers and dependents, and only the links to them |
| Upstream | Everything that blocks it, transitively |
| Downstream | Everything it unblocks, transitively |

The start and the goal always stay lit, so the journey still reads.
The choice is saved like the other toggles, and an exported site keeps it in the browser.
See [focus mode](focus-mode.md) for the chain itself.

## Focus on Category

Clicking a status chip or legend item in the bottom bar lights the tickets in that category.
This switch turns that on or off, and it is on by default.
Off makes nothing in the bar clickable and clears any category that is lit.
The choice is saved like the other toggles, and an exported site keeps it in the browser.
See [focus on category](focus-on-category.md) for what each element lights.

## Stable layout

Keeps [flowchart](flowchart.md#stable-layout) tickets in their column on live updates, so the map moves less.
It is off by default.

![The Stable layout switch on, with its Reset layout button](../images/stable-popover.png)

Reset layout brings back the true dependency depth, and is greyed out while there is nothing to reset.
Switching Stable layout off does the same.
An [export](export.md) has no live updates, so it has neither.

## Style

Star map or [flowchart](flowchart.md), picked with the button next to the compass instead of from this menu.
The default is the star map.

## Theme

Dark or light viewer: the star map, the [flowchart](flowchart.md#dark-or-light), the splash and the map list, picked with the sun and moon button instead of from this menu.
The default is dark.
Light turns the night sky into a printed star chart, on the same stone-white as the light flowchart and this site.

![The star map in the light theme: a printed star chart with status-coloured symbols on a stone-white page](../images/starmap-light.png)

![The splash in the light theme](../images/splash-light.png)

## gh account

The default `gh` account for [`pull`](pull.md) and [Open from GitHub](open-from-github.md).
Leave it empty to use the active `gh` account.

![The gh account field filled in](../images/settings-account.png)

A name that is not a GitHub login is [refused](#text-fields).
`--account`, the account stored in a pulled map and the `WAYFINDER_GH_ACCOUNT` environment variable all beat it, see [Configuration](../configuration.md).

## Azure config folder

Where `az` keeps its login, when not in its default folder, as a full path or one starting with `~/`.
It is empty by default.
A map pulled with `AZURE_CONFIG_DIR` set keeps that folder, then the variable counts, then this setting.
[Open from Azure DevOps](open-from-azure-devops.md) and [`pull`](pull.md#azure-devops) use it.
When `AZURE_CONFIG_DIR` overrides it, the menu and the splash say so.
The folder must exist, and a network share is refused, since `az` runs code from it.
Your home folder itself is refused too, since `az` writes its files into the folder.
A value ending in `/` waits for Enter or for you to leave the field.

![The config folder setting overridden by AZURE_CONFIG_DIR, and a saved extensions folder](../images/azure-config-setting.png){ width="420" }

## Azure extensions folder

Where `az` keeps its extensions, such as `azure-devops`.
`AZURE_EXTENSION_DIR` overrides it, and it is guarded like the config folder.
Left empty, `az` looks in the config folder, or in `~/.azure/cliextensions` when a folder set above holds none.
The line under the field shows which folder that is.

## Auto-refresh

Keeps an open [mirrored map](pull.md) current: close a ticket or add a child on GitHub or Azure DevOps, and the stars move without a click.
It is on by default, and one switch covers both.

![The Auto-refresh switch on, with the Refresh from GitHub button under it](../images/autorefresh-setting.png)

On a mirrored map the switch also decides where the [Refresh button](pull.md#refresh-from-the-viewer) lives, and moves it without a reload.

| Auto-refresh | Refresh button |
| --- | --- |
| On | In this popover, under the switch, with the `repo#map` (and `gh` account on GitHub) |
| Off | In the top bar (with the `gh` account on GitHub) |

Once a minute the viewer asks the tracker, "did this map change?", and pulls only when it did.

```
every 60s -> check -> unchanged: nothing happens
                   -> changed:   pull -> the map glides to the new graph
```

- It runs only for a mirrored map, while that map is open and the tab is visible.
  Opening a map checks right away, and so does coming back to a tab after a minute or more.
- A pull replaces the local copy, hand edits included, just like the Refresh button.
  Switch this off to keep them.
- Every open tab checks on its own.

[Auto-refresh](pull.md#auto-refresh) shows what you see while it works.

![The hover note for Auto-refresh](../images/autorefresh-help.png)

### What a check reads

| | GitHub | Azure DevOps |
| --- | --- | --- |
| Looks at | update times of the map issue and sub-issues, plus recent comments, blockers and linked PRs | revision and links of the map item and its children |
| Cost | one request, 3 of 5,000 hourly [GraphQL points](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api) per 100 tickets | one `az` call for the map, plus one per 200 tickets |

On Azure DevOps, adding, editing and deleting a comment each raise the item's revision, so all three are noticed.
Adding or removing a link raises neither the revision nor the changed date, which is why the links are compared too.

## Update check

The switch turns the automatic [outdated notice](update-notice.md) on or off, for the CLI and the viewer alike.
Below it the menu shows the running version and the latest release, plus the update command when you are behind.

The Check now button next to the switch asks for the latest release right away, whether the switch is on or off.
On an outdated install it offers an [Update button](#update-from-the-viewer), or else shows the command that matches [how you installed](update-notice.md#in-the-terminal).

![The settings menu after Check now on an outdated Homebrew install, with the latest version and the brew command](../images/update-outdated.png)

![The same menu after Check now when up to date](../images/update-current.png)

If the lookup fails, the menu says why, and a `dev` build says it has no release to compare with.

With the check off, the menu shows only the running version until you click Check now.

![The Update check switch off](../images/update-off.png)

Opening the menu, flipping the switch or reloading the page reads the server's [cached lookup](update-notice.md#how-it-checks), so none of them makes a new request to GitHub.
Check now skips that cache, and what it finds is saved there for the CLI too.

### Update from the viewer

On an [`install.sh` install](../install.md#install-script) (macOS and Linux), an Update button takes the place of the command.

![The settings menu on an outdated install.sh install, with an Update to v0.29.0 button](../images/update-button.png)

It runs the same update as [`self-update`](self-update.md), sha256 check included.
When it is done, `serve` [restarts itself](self-update.md#a-running-serve-restarts-itself) and the page reloads, also after a `self-update` from a terminal.

![The settings menu after updating: the new version is installed, restarting](../images/update-restart.png)

In the `app` window, the menu asks you to close and reopen it instead, after Check now and reloads too, with the switch on or off.

```
Check now -> Update to vX -> Updating... -> installed, restarting -> the page reloads
                                        -> failed: the reason, a retry button and the command
```

- It only ever installs the latest release, and never downgrades.
- A failed update leaves your install as it was.
- Run `wayfinder-maps install-skill` after the restart to [bring the skills along](../install.md#updating-the-skills).
- Homebrew, `go install` and manual installs get the command or link instead, and a `dev` build has nothing to update.
- The server takes this request only when it is addressed to `localhost`, so a website that points its own domain at your machine cannot trigger it.

## Overrides from the address

An embed can pick how the map starts with query parameters on the viewer's address, without touching what a reader saved.
They work in the app, `serve` and every [export](export.md), and combine with `&`.

| Parameter | Values | Overrides |
| --- | --- | --- |
| `zoom` | `buttons`, `wheel` | [Zoom with buttons](#zoom-with-buttons) |
| `freeze` | `on`, `off` | [Freeze nodes](#freeze-nodes) |
| `compass` | `N`, `NE`, `E`, `SE`, `S`, `SW`, `W`, `NW`, `none` | The [compass](compass.md) direction, `none` being the radial layout. The [flowchart](flowchart.md#directions) takes only `N`, `E`, `S` and `W` |

```html
<iframe src="my-map/?zoom=buttons&freeze=on&compass=S" style="width:100%;height:600px;border:0" title="My wayfinder map"></iframe>
```

- An override lasts for that page load only and is never saved.
- The Freeze nodes and Zoom with buttons switches are greyed out while overridden.
- The compass stays usable, but a direction picked under `?compass=` is not saved either.
- A missing or unknown value is ignored, so the saved setting or the default applies.

## Where settings are saved

Settings live in `settings.json` in the `wayfinder-maps` folder of your user config directory (on macOS, `~/Library/Application Support/wayfinder-maps/`), next to `recents.json`.
They are kept in a file rather than the browser because app mode picks a random port, which would look like a new site every time.
A missing or invalid file falls back to the defaults.
The [compass](compass.md) direction, the [flowchart direction](flowchart.md#directions), the [style](#style) and the [theme](#theme) are saved there too, but have their own controls, not rows in this menu.
In a static [export](export.md) there is no server, so Zoom with buttons, Freeze nodes, the compass and flowchart directions, the style and the theme are kept in the browser's `localStorage` instead.

```json
{
  "direction": "E",
  "freezeNodes": false,
  "updateCheck": true,
  "ghAccount": "",
  "zoomButtons": false,
  "autoRefresh": true,
  "style": "starmap",
  "theme": "dark",
  "stableLayout": false,
  "flowDir": "E",
  "exportDir": "",
  "azureConfigDir": "",
  "azureExtensionDir": "",
  "splashTracker": "github"
}
```

The [Configuration](../configuration.md) page lists every key and environment variable.
