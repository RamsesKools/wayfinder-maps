# AFK or HITL frontier

Every frontier ticket says whether an agent can take it alone (AFK, away from keyboard) or it needs you (HITL, human in the loop).
A hub session can then hand the AFK ones to parallel workers while you grill through the rest.

- A ticket is AFK only with `afk: true`, or the `wayfinder:afk` label or tag on GitHub and Azure DevOps.
- Every other ticket is HITL, whatever its type.
- Grilling is always HITL.

The skill steers tickets towards AFK and marks one only when you agree.
An AFK agent takes the work to completion, such as a PR ready to merge, and links it from the ticket, which stays AFK.

Maps charted before 0.61.0 show research and implement tickets as HITL until you mark them.

`status` marks every frontier row and counts both kinds:

```
Frontier — ready to claim, first by number wins (1 AFK, 0 HITL):
  14  Add the empty-day card                          implement  AFK
```

In the viewer, every AFK ticket carries an agent badge and frontier HITL tickets a person badge, and the bottom bar legend counts how many agents can take (AFK, agent icon) and how many need you (HITL, person icon).

![The star-map with an agent badge on every AFK ticket and a person badge on frontier tickets that need you](../images/demo.png)
