# Flowchart layout: dagre (PROTOTYPE, throwaway)

Question: does dagre give a good flowchart layout for the map? Refs RamsesKools/wayfinder-maps#116.

Run from the repo root: `WAYFINDER_PROTOTYPES=prototypes PORT=8116 go run ./cmd/wayfinder-maps serve`, then open http://localhost:8116/prototype/flowchart-dagre/ (query: `flow=E|S`, `theme=light|dark`, `effort=<path>`, `fixture=1`).

Camera: drag to pan, wheel or pinch to zoom, +/- keys, `f` or the Fit button to fit.

Verdict: see the findings comment on the issue.

## Live morph

The page polls `/api/version` every 1.5 s, refetches on change, re-lays out and tweens nodes and edges over 600 ms (fade in and out for new and removed).
Stability levers, each switchable by query: `hint=0` (previous cross-axis order as dagre insertion order), `flip=0` (mirror the cross axis if closer to the last scene), `align=0` (median shift of survivors).
Click a node to select it; camera and selection survive updates.
