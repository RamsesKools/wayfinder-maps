---
title: wayfinder-maps
hide:
  - navigation
  - toc
---

<div class="hero" markdown>

# Nothing is too big to plan

Chart work too big for one agent session, then build it, all on one map.
{ .hero__tagline }

<div class="looks">
<p>Pick your look: sci-fi or business, light or dark. The page and the demo follow.</p>
<div class="looks__group" role="group" aria-label="Style">
<button type="button" data-look-style="starmap"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 14.5L8 6.5l5 5 3.5-7.5"/><circle cx="3.5" cy="14.5" r="1.8"/><circle cx="8" cy="6.5" r="1.8"/><circle cx="13" cy="11.5" r="1.8"/><circle cx="16.5" cy="4" r="1.8"/></svg>Star map</button>
<button type="button" data-look-style="flowchart"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="7.5" width="5" height="5" rx="1"/><rect x="13" y="2.5" width="5" height="5" rx="1"/><rect x="13" y="12.5" width="5" height="5" rx="1"/><path d="M7 10h3M13 5h-3v10h3"/></svg>Flowchart</button>
</div>
<div class="looks__group" role="group" aria-label="Theme">
<button type="button" data-look-theme="default"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.5"/><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M15.7 4.3l-1.4 1.4M5.7 14.3l-1.4 1.4"/></svg>Light</button>
<button type="button" data-look-theme="slate"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16.5 12.5A7 7 0 0 1 7.5 3.5a7 7 0 1 0 9 9z"/></svg>Dark</button>
</div>
</div>

<div class="hero__buttons" markdown>
[Try the demo](#try-it){ .md-button .md-button--primary }
[Install](#install){ .md-button }
</div>

</div>

![The wayfinder viewer on a release-notes map, laid out left to right from start to goal, with the status of every ticket and a status bar with decision and implement counts](images/landing/map-{look}.png){ .hero__image }

## Why this tool

<div class="cards" markdown>

- Plan and build work too big for one agent session.
- See the whole effort at a glance: decisions, dependencies, progress, and the fog that is left.
- Carry the map from the first question to the merged PRs.
- A CLI for agents, a star map or a flowchart for humans.

</div>

## Why wayfinder maps

Agents start every session with no memory, and big ideas start foggy: you can name the destination, but not yet the route.
A wayfinder map is the shared memory in between.
It holds one ticket per open question, and each session resolves one, until the route is clear.

The method is [Matt Pocock's](https://github.com/mattpocock), and he and others explain it better than I can:

<div class="sources" markdown>

- [Matt's wayfinder doc](https://github.com/mattpocock/skills/blob/main/docs/engineering/wayfinder.md): "an idea whose destination you can name but whose route you cannot yet see."
- [Matt's video, "/wayfinder: Nothing is too big to plan anymore"](https://www.youtube.com/watch?v=F3lL98Pj90o), the quick way in.
- [Latent Space interview with Matt](https://latent.space/p/wayfinder-skill): "you can't quite decide everything right at the start."
- [Context Studios](https://www.contextstudios.ai/blog/navigating-the-fog-of-war-matt-pocock-s-wayfinder-skill-2): with AFK agents running the execution, planning is the bottleneck.
- [Pasquale Pillitteri](https://pasqualepillitteri.it/en/news/12137/wayfinder-claude-code-skill-plan-big-projects): "Wayfinding means finding the way, not charging toward the goal."
- [Anthropic on long-running agents](https://www.anthropic.com/news/effective-harnesses-for-long-running-agents): "each new session begins with no memory of what came before."

</div>

## See it

Text is not the best format for a human to grasp a complex problem quickly, a picture is.
The viewer draws the state of the work, as a star map or a [flowchart](features/flowchart.md): what depends on what, what is done, and how far it is to the goal.

<div class="storage" markdown>
<div class="storage__text" markdown>

### You and your agents share one map

You talk it through, your agents write it down, and both of you can change it.

- The map lives in local Markdown files, GitHub issues or Azure DevOps, you pick.
- The CLI suits agents and the viewer suits humans, so each side gets the format it reads best.
- Other tools could be a backend too, vote on the [issues](https://github.com/RamsesKools/wayfinder-maps/issues) if you want yours.

[How the map is stored and synced](features/map-storage/index.md)

</div>

![You and your agent talk it through, and both can change the map. It lives in one place: Markdown in .plan/, changed by writing the files directly, GitHub issues, changed on the GitHub website or with the gh CLI, or Azure DevOps work items, changed on the Boards website or with the az CLI. Jira and Linear are on the backlog. The CLI and viewer read Markdown maps directly, and pull GitHub and Azure DevOps maps into a local copy you do not edit.](images/map-storage-light.svg#only-light){ .diagram }
![You and your agent talk it through, and both can change the map. It lives in one place: Markdown in .plan/, changed by writing the files directly, GitHub issues, changed on the GitHub website or with the gh CLI, or Azure DevOps work items, changed on the Boards website or with the az CLI. Jira and Linear are on the backlog. The CLI and viewer read Markdown maps directly, and pull GitHub and Azure DevOps maps into a local copy you do not edit.](images/map-storage-dark.svg#only-dark){ .diagram }

</div>

## Build it

Wayfinding carries on into implementation.

I work in Data and AI, where plans change while you build.
Matt's approach stops once the way is clear, so this fork makes a small adjustment: implementation goes on the map too.
If you are like me and often hit new problems during implementation, and have to go back to the drawing board to restructure or re-plan, this way of working fits much better.
Keeping implementation on the map also allows for much bigger plans and more ambitious goals.

<div class="cards" markdown>

- Big implementations span many sessions, so they deserve the same visual tracking.
- Building a big topic turns up more fog, so research, investigation, grilling and prototyping live on the same map, next to the build tickets.
- Every ready ticket is marked AFK (an agent can take it alone) or HITL (it needs you).
- Maps can get much bigger, including implementations across multiple repos.

</div>

See [fork vs upstream](features/fork-vs-upstream.md) for everything the fork adds.

## How it works

Scroll on and watch a map go from fog to done.

<section class="story" markdown>

<div class="story__chapters" markdown>

<div class="story__chapter" markdown>
### Start with the fog

You know the destination, you cannot see the route.
Questions hide in the fog, and one agent session cannot hold them all.
</div>

<div class="story__chapter" markdown>
### Chart it

Ask your agent to run `/wayfinder-maps` on the big, foggy effort.
It writes a map and one ticket per open question, as Markdown or as GitHub issues, and wires up what depends on what.

```
.plan/release-notes/
  map.md          destination, decisions, fog
  tickets/
    01-audience-and-format.md
    07-parse-prs-into-entries.md
    ...
```
</div>

<div class="story__chapter" markdown>
### Resolve one at a time

Each session claims one ticket from the frontier and resolves it: a decision, some research, a prototype.
Every ready ticket says whether an agent can take it alone (AFK) or needs you (HITL), so you always know who is next.
</div>

<div class="story__chapter" markdown>
### Build on the same map

Implementation tickets join the map once the way is clear.
They carry their acceptance criteria and a link to the PR, and new questions found while building land on the same map.

![A resolved implement ticket in the viewer: its PR chip, the tickets it blocks, the acceptance criteria ticked and the answer](images/landing/ticket-{look}.png)
</div>

<div class="story__chapter" markdown>
### Follow along

Watch the fog clear from the terminal or the viewer.
The status bar counts decisions and implementation apart, and its legend says how many tickets an agent can take and how many need you.

![The viewer status bar of the release notes generator map: 3 agents can take, 2 need you, decisions 6/15 resolved, implement 1/5 resolved, a color legend and a progress bar](images/landing/hud-{look}.png)

```console
$ wayfinder-maps status .plan/release-notes
Release notes generator
Decisions:      6 resolved · 1 claimed · 7 open ...
Implementation: 1 resolved · 1 claimed · 2 open ...
```
</div>

</div>

<div class="story__side" markdown>
<div class="story__pin" markdown>
<div class="story__stage" markdown>

![The wayfinder viewer on a release-notes map](images/landing/map-{look}.png){ .story__fallback }

</div>
</div>
</div>

</section>

## Try it

A release-notes map with every ticket type and status, running in your browser with nothing to install.
Click a star to read its ticket, drag to pan, press +/- to zoom.

<iframe class="demo-frame" src="demo-fullscreen/?zoom=buttons" title="The wayfinder-maps viewer on a demo map" loading="lazy"></iframe>

<div class="buttons-center" markdown>
[Open demo full screen](demo-fullscreen/){ .md-button }
</div>

## Install

The skills, as a Claude Code plugin:

```
/plugin marketplace add RamsesKools/wayfinder-maps
/plugin install wayfinder-maps@wayfinder-maps
```

The binary on macOS or Linux, then the matching skills for your agent:

```sh
curl -fsSL https://raw.githubusercontent.com/RamsesKools/wayfinder-maps/main/scripts/install.sh | bash
wayfinder-maps install-skill
```

Or on macOS with Homebrew:

```sh
brew install RamsesKools/tap/wayfinder-maps
```

Windows has no install script or self-update yet, and it's untested.
You can download the zip from [Releases](https://github.com/RamsesKools/wayfinder-maps/releases/latest).
Want proper support? [Let me know](https://github.com/RamsesKools/wayfinder-maps/issues/24).

Other agents, pinned releases and building from source are on the [install page](install.md).
The [guide](guide/usage.md) covers every command and the map format.
