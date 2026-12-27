# self-update

A binary installed from a release by `install.sh` upgrades itself in place, with a sha256 check, `--check` and version pinning.

```sh
wayfinder-maps self-update                    # latest release
wayfinder-maps self-update --version v0.5.1   # pin or downgrade
wayfinder-maps self-update --check            # report only, exit 1 if behind
```

![self-update --check, update, pin and refusal](../images/self-update.png)

The viewer can do the same with a click, see [Update from the viewer](settings.md#update-from-the-viewer).

## A running serve restarts itself

Update while `serve` is running, and it moves to the new version on its own.

![The serve terminal: serving, a new version is installed, restarting, serving again](../images/serve-restart.png)

- It looks at the installed files every 5 seconds, locally, so it also notices an update made from a terminal, with the [Update check](settings.md#update-check) on or off.
- Requests in flight, such as a pull or an install, finish first.
- Same arguments, port, process and terminal.
- Open tabs reload and [stay on their own map](recent-maps.md#reloads-and-new-tabs).
- A new binary that does not run is left alone, and the old one keeps serving.

| Install | Restarts when |
| --- | --- |
| [`install.sh`](../install.md#install-script) | the installed version changes, downgrades included |
| [Homebrew](../install.md#homebrew) | `brew upgrade` links another version |
| `go install` | the binary changes |
| Windows, manual download, `dev` build, `app` window | never, restart it yourself |

A `serve` started before v0.60.0 needs one last restart by hand.

A Homebrew install is [upgraded by Homebrew](../install.md#homebrew): `self-update` is hidden from `--help` there and refuses with `brew update && brew upgrade wayfinder-maps`.

Behind a release, other commands point here with an [outdated notice](update-notice.md).

[Install](../install.md#updating-the-binary) has the details, including which builds it refuses.
