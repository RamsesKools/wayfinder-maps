# Export as an image

Save the whole map as a PNG or JPG, straight from the viewer: open the gear, pick **Export image**, **Save image**.

![The export menu](../images/image-export-menu.png){ width="300" }

![A whole flowchart exported as an image](../images/image-export-flowchart.png)

## What you get

- The whole map, not just the part on screen.
- The look on screen: [style](flowchart.md), [theme](settings.md#theme), [direction](compass.md) and [focus](focus-mode.md), including the selected ticket.
- The map only: no status bar and no ticket panel.

## Options

- **Format**: PNG (sharp) or JPG (no transparency either way, and thin lines blur a bit).
- **Scale**: 1x, 2x or 4x. A huge map is scaled down to what the browser can draw, and the menu shows the final size before you save.
- **Folder** (native window only): where the save dialog starts, for this export. Type a path (`~` works) or press **Browse**. Empty uses the [Export folder](settings.md#export-folder) setting.

## Where the file goes

- Native window (`wayfinder-maps app`): a save dialog, starting in `~/Downloads` unless you say otherwise.
- Browser (`serve` and [static exports](export.md)): a normal download, so your browser decides the folder.
