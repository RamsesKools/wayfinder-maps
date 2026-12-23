// Status palette: star core/glow colours, core radius and glow radius.
export const COL = {
  resolved:     {core: "#b9d6c4", glow: "#5b9077", r: 5.4, gr: 24},
  frontier:     {core: "#8ad8ff", glow: "#2f9be0", r: 8.1, gr: 49},
  claimed:      {core: "#ffd873", glow: "#ffb020", r: 7.2, gr: 36},
  blocked:      {core: "#e2c3c3", glow: "#9a6f6f", r: 4.5, gr: 20},
  out_of_scope: {core: "#7d7789", glow: "#4a4550", r: 4.5, gr: 18}
};

// Implement tickets share the status colours, so colour means status and shape means type.
// Stations are only drawn a little larger.
export const COL_IMPL = {
  resolved:     sized(COL.resolved, 6.2, 25),
  frontier:     sized(COL.frontier, 9.2, 50),
  claimed:      sized(COL.claimed, 8.2, 37),
  blocked:      sized(COL.blocked, 5.2, 21),
  out_of_scope: sized(COL.out_of_scope, 5.2, 19)
};
function sized(c, r, gr) { return {core: c.core, glow: c.glow, r: r, gr: gr}; }

export const LABELCOL = {
  resolved: "#a2c1ac", frontier: "#b3e5ff", claimed: "#ffe6a0",
  blocked: "#d0b3b3", out_of_scope: "#8a8496"
};

export const STATION = "#5fd1c0";

// Who can take a frontier ticket, as 10x10 SVG paths shared by the canvas
// (Path2D) and the HUD legend (inline SVG). Filled with the evenodd rule.
export const AFKCOL = "#8fe0cf", HITLCOL = "#e6dcc8";
export const DECISIONCOL = "#9fb4d6";
export const GLYPH = {
  afk: "M4.5 0.4h1v2.6h-1zM2 3h6a1.4 1.4 0 0 1 1.4 1.4v3.6a1.4 1.4 0 0 1-1.4 1.4h-6a1.4 1.4 0 0 1-1.4-1.4v-3.6a1.4 1.4 0 0 1 1.4-1.4zM3.1 5.2a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0-1.8 0zM5.1 5.2a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0-1.8 0z",
  station: "M5 0.4L9 2.7V7.3L5 9.6L1 7.3V2.7zM5 2.7L7 3.85V6.15L5 7.3L3 6.15V3.85z",
  // Legend shapes: the star map's star, then the flowchart's two boxes.
  star: "M5 .8a4.2 4.2 0 1 0 0 8.4a4.2 4.2 0 1 0 0-8.4zM5 2.1a2.9 2.9 0 1 1 0 5.8a2.9 2.9 0 1 1 0-5.8zM5 3.3a1.7 1.7 0 1 0 0 3.4a1.7 1.7 0 1 0 0-3.4z",
  box: "M2 2h6a1.5 1.5 0 0 1 1.5 1.5v3A1.5 1.5 0 0 1 8 8H2A1.5 1.5 0 0 1 .5 6.5v-3A1.5 1.5 0 0 1 2 2z",
  hex: "M.3 5L2.6 2h4.8L9.7 5L7.4 8H2.6z",
  hitl: "M2.8 2.8a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0zM1 9.6c0-2.8 1.7-4.2 4-4.2s4 1.4 4 4.2z"
};

export function col(n) { return (n.kind === "implement" ? COL_IMPL : COL)[n.status] || COL.blocked; }
