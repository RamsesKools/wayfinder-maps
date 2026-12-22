# Flowchart layout: dagre (PROTOTYPE, throwaway)

Question: does dagre give a good flowchart layout for the map? Refs RamsesKools/wayfinder-maps#116.

Run from the repo root: `WAYFINDER_PROTOTYPES=prototypes PORT=8116 go run ./cmd/wayfinder-maps serve`, then open http://localhost:8116/prototype/flowchart-dagre/ (query: `flow=E|S`, `theme=light|dark`, `effort=<path>`, `fixture=1`).

Camera: drag to pan, wheel or pinch to zoom, +/- keys, `f` or the Fit button to fit.

Verdict: see the findings comment on the issue.
