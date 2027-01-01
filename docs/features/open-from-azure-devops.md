# Open a map from Azure DevOps

A map kept as [Azure Boards work items](../guide/azure-devops.md) opens straight from the splash, with no `pull` first.
It needs the [Azure CLI](https://aka.ms/azure-cli) with its `azure-devops` extension, logged in:

```sh
az extension add --name azure-devops
az login --allow-no-subscriptions
```

1. Switch the splash from `GitHub` to `Azure DevOps`.
   The viewer remembers the last choice.
   Without `az`, the extension or a login, it shows what to run and disables the button.
2. Paste a project or map URL (`dev.azure.com`, `visualstudio.com`, or a board link with `?workitem=`).
   A map URL preselects its map.
3. After that, the box's dropdown offers the projects you opened maps from, then the other projects of their organizations.
   `az` cannot list organizations, so paste a URL once per new one.
   Up to 500 projects are listed per organization.
4. Maps are work items where the item or a child is [marked](label-free.md#marking-a-map), by tag or line.
   Each shows its percent completed, and closed maps are dimmed.
5. `Open from Azure DevOps` pulls the map into `<user cache dir>/wayfinder-maps/azure-devops/<org>-<project>/<slug>`, then opens it and lists it under [Recent](recent-maps.md).
   A map already in the cache opens at once and [refreshes](pull.md#refresh-from-the-viewer) in the background.

![The splash switched to Azure DevOps, with a pasted map URL and the map dropdown showing three maps with their percent completed](../images/azure-open-pick-map.png){ width="420" }

![The project dropdown listing the projects of the pasted URL's organization](../images/azure-open-projects.png){ width="420" }

![The splash without an az login: a hint to run az login, an az config folder field, and the controls below dimmed](../images/azure-open-not-logged-in.png){ width="420" }

## Another account or folder

The `?` next to `Signed in as` shows how to change the account, or keep a second one in its own config folder.

![The account help open under Signed in as](../images/splash-account-help.png){ width="420" }

The `az config folder` field is the [Azure config folder](settings.md#azure-config-folder) setting, right on the splash.
An app started outside a shell does not see your `AZURE_CONFIG_DIR`, so fill it in here or in the gear popover.

The copy is a read-only mirror, as with [GitHub maps](open-from-github.md): nothing is written back.
