# AFK or HITL frontier

Every frontier ticket says whether an agent can take it alone (AFK, away from keyboard) or it needs you (HITL, human in the loop).
A hub session can then hand the AFK ones to parallel workers while you grill through the rest.

- A ticket is AFK only with `afk: true`, or the `wayfinder:afk` label or tag on GitHub and Azure DevOps (`afk` in the [`Wayfinder:` line](label-free.md) of a label-free map).
- Every other ticket is HITL, whatever its type.
- Grilling is always HITL.
- To call a ticket out as yours, mark it `afk: false`, or label or tag it `wayfinder:hitl`.
- The `wayfinder:hitl` label or tag wins over `wayfinder:afk`, so remove it to make a ticket AFK.

The skill steers tickets towards AFK and marks one only when you agree.
An AFK agent takes the work to completion, such as a PR ready to merge, and links it from the ticket, which stays AFK.

Maps charted before 0.61.0 show research and implement tickets as HITL until you mark them: add `afk: true` to the ticket file, or the `wayfinder:afk` label or tag to the issue.

`status` marks every frontier row and counts both kinds:

```
Frontier — ready to claim, first by number wins (1 AFK, 0 HITL):
  14  Add the empty-day card                          implement  AFK
```

In the viewer, open AFK tickets carry an agent badge and open tickets explicitly marked HITL carry a person badge.
Other HITL tickets, and resolved or out of scope ones, carry none.
The bottom bar legend counts how many agents can take (AFK, agent icon) and how many need you (HITL, person icon), marked or not.

![The star-map with agent badges on open AFK tickets and person badges on marked HITL ones](../images/demo.png)
