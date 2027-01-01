# Configuration

wayfinder-maps keeps its preferences in one settings file, and reads a few environment variables for overrides and tooling.

## settings.json

`settings.json` lives in the `wayfinder-maps` folder of your user config directory (on macOS, `~/Library/Application Support/wayfinder-maps/`), next to `recents.json` and `github-repos.json`.
The viewer's [settings menu](features/settings.md) edits it, and you can edit it by hand: a file with just one key is fine, missing keys keep their defaults.
A file that is not valid JSON, or holds an invalid value, falls back to the defaults.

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

| Key | Default | What it does |
| --- | --- | --- |
| `direction` | `"E"` | Flow direction of the map: a [compass](features/compass.md) point (`N`, `NE`, `E`, `SE`, `S`, `SW`, `W`, `NW`) or `"none"` for the radial layout. |
| `style` | `"starmap"` | `"starmap"` or `"flowchart"`, set with the button by the compass, see [Flowchart mode](features/flowchart.md). |
| `theme` | `"dark"` | `"dark"` or `"light"`, set with the sun and moon button in flowchart mode, see [Dark or light](features/flowchart.md#dark-or-light). |
| `stableLayout` | `false` | Keeps flowchart tickets in their column on live updates, see [Stable layout](features/settings.md#stable-layout). |
| `exportDir` | `""` | The folder last chosen in the native window's [image export](features/image-export.md) menu. Empty is `~/Downloads`. |
| `flowDir` | `"E"` | `"E"`, `"S"`, `"W"` or `"N"`, the flowchart's direction, set with the compass in flowchart mode, see [Directions](features/flowchart.md#directions). |
| `freezeNodes` | `false` | Stops the idle drift of the stars, see [Freeze nodes](features/settings.md#freeze-nodes). |
| `zoomButtons` | `false` | Zooms with +/- buttons instead of the wheel, see [Zoom with buttons](features/settings.md#zoom-with-buttons). |
| `autoRefresh` | `true` | Re-pulls an open mirrored map when it changes on GitHub or Azure DevOps, see [Auto-refresh](features/settings.md#auto-refresh). |
| `updateCheck` | `true` | Looks for a newer release and prints the [outdated notice](features/update-notice.md). `false` turns off both. |
| `azureConfigDir` | `""` | Where `az` keeps its login, when not the default folder, see [Azure config folder](features/settings.md#azure-config-folder) for what overrides it. |
| `azureExtensionDir` | `""` | Where `az` keeps its extensions, see [Azure extensions folder](features/settings.md#azure-extensions-folder). |
| `splashTracker` | `"github"` | The tracker last chosen on the splash: `"github"` or `"azure-devops"`. |
| `ghAccount` | `""` | The `gh` account `pull` and Open from GitHub use by default. Empty means the active `gh` account. A GitHub login, see [Choosing the gh account](guide/github-issues.md#choosing-the-gh-account). |

## Environment variables

| Variable | What it does | Also a setting |
| --- | --- | --- |
| `WAYFINDER_GH_ACCOUNT` | Default `gh` account for `pull` and Open from GitHub. | `ghAccount`, the env var wins |
| `AZURE_CONFIG_DIR` | Where `az` keeps its login, read by `az` as well. | `azureConfigDir`, the env var wins |
| `AZURE_EXTENSION_DIR` | Where `az` keeps its extensions, read by `az` as well. | `azureExtensionDir`, the env var wins |
| `GH_TOKEN`, `GITHUB_TOKEN` | Token `pull` uses when no `gh` account is chosen, read by `gh` as well. | No, it is a secret |
| `PORT` | Port `serve` listens on, `7777` by default. | No |
| `WAYFINDER_RELEASES_URL` | Release host for `install.sh`, `self-update` and the update check, for mirrors and tests. | No |
| `WAYFINDER_API_URL` | GitHub API host used by `install.sh` and `self-update` to look up the release commit. | No |
| `WAYFINDER_DEV` | Path to `cmd/wayfinder-maps/web`, to serve the viewer from disk with no caching while developing it. | No |
| `CI` | When set, the outdated notice is not printed. | No |

Where both exist, a more specific choice beats a broader one.
For the `gh` account that is `--account`, then the account stored in the map's `.source.json`, then `WAYFINDER_GH_ACCOUNT`, then `ghAccount`, then the active `gh` account.

## Other files

| File | Where | What it holds |
| --- | --- | --- |
| `recents.json`, `github-repos.json`, `azure-projects.json` | config dir, `wayfinder-maps` folder | [Recent maps](features/recent-maps.md) and the repos or projects offered when opening from [GitHub](features/open-from-github.md) or [Azure DevOps](features/open-from-azure-devops.md). |
| `latest-release.json` | cache dir, `wayfinder-maps` folder | The cached latest release for the [outdated notice](features/update-notice.md). Safe to delete. |
| `.install.json` | next to the binary | What `install.sh` installed, read by [`self-update`](features/self-update.md). |
| `.source.json` | in a pulled map | Where a [pulled map](features/pull.md) came from, including its `gh` account, and the stamp [auto-refresh](features/pull.md#auto-refresh) compares against. |
