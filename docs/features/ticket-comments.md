# GitHub comments in the ticket panel

A map [pulled from GitHub](pull.md) keeps each ticket's comments.
Open a ticket and they sit under its body: author, date, and the comment rendered as markdown, oldest first, all expanded.

![A ticket panel with its GitHub chips and comment list](../images/ticket-comments-panel.png)

## The panel

- **View on GitHub** links to the ticket's issue.
- **N comments** appears when the ticket has comments and scrolls down to the list.
- Each comment has a GitHub icon that opens that comment on GitHub.
- Each comment's header stays at the top of the list while you read it, and its chevron collapses the text, so long comments can be skipped.

Both chips are only on GitHub-backed maps, and the count is hidden at zero.
The map itself shows no comment counts or badges.

## Keeping them up to date

`pull`, and the viewer's Refresh or auto-refresh, save every ticket's comments, open or closed.
Closed tickets no longer paste the comments into their `## Answer` or `## Ruled out` section.
They get a short note saying to see the comments, so the status is unchanged.
See [Maps kept as GitHub issues](../guide/github-issues.md#comments).

## Export

A [static export](export.md) includes the comments.
`wayfinder-maps export --no-comments` leaves the comment text out and keeps the counts.
