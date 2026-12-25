# Comments in the ticket panel

A map [pulled from GitHub](pull.md) keeps each ticket's comments.
An [Azure DevOps map](../guide/azure-devops.md#comments) does too, with the Azure DevOps icon and labels in place of the GitHub ones.
Open a ticket and they sit under its body: author, date, and the comment rendered as markdown, oldest first, all expanded.

![A ticket panel with its GitHub chips and comment list](../images/ticket-comments-panel.png)

## The panel

- **View on GitHub** links to the ticket's issue, or **View on Azure DevOps** to its work item.
- **N comments** appears when the ticket has comments and scrolls down to the list.
- Each comment has its tracker's icon: on GitHub it opens that comment, on Azure DevOps the comment's work item.
- Each comment's header stays at the top of the list while you read it, and its chevron collapses the text, so long comments can be skipped.

Both chips are only on mirrored maps, and the count is hidden at zero.
The map itself shows no comment counts or badges.

## The map issue

On a mirrored map the bottom bar shows the tracker's icon and a comment counter next to the map's title.
Clicking the title, or the start node, opens the map's panel: its body, with the map issue's comments below, as in a ticket.
Clicking the counter opens the same panel at its comments.

![The map panel with its GitHub link and the map issue's comments](../images/map-issue-panel.png)

The counter is hidden at zero.
Local `.plan/` maps have no tracker icon or counter, but the title and start node still open their body.

## Keeping them up to date

`pull`, and the viewer's Refresh or auto-refresh, save the map issue's comments and every ticket's comments, open or closed.
Each comment is a [Markdown file with front matter](../guide/github-issues.md#comments), so your agent reads them like any other file in `.plan/`.
Closed tickets no longer paste the comments into their `## Answer` or `## Ruled out` section.
They get a short note saying to see the comments, so the status is unchanged.

## Export

A [static export](export.md) includes the comments.
`wayfinder-maps export --no-comments` leaves the comment text out and keeps the counts.
