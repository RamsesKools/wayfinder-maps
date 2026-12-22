# PROTOTYPE: flowchart custom layout (throwaway)

Question: how does a hand-written layered layout (no dependencies) look and cost, as an alternative to the star map?

Run from the repo root: `PORT=8118 go run ./cmd/wayfinder-maps serve`, then open `http://localhost:8118/prototype/flowchart/`.
The page uses the viewer's `/api` endpoints, so the Maps button lists recents and opens real maps.
Query params: `dir=E|S`, `theme=light|dark`, `effort=<map dir>`.

Findings are in the comment on RamsesKools/wayfinder-maps#118. Delete this directory and the `/prototype/flowchart/` route in `server.go` once decided.
