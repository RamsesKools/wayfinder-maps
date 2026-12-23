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

// The canvas colours of both styles; sky is what only the star map uses.
const DARK = {
  status: COL, label: LABELCOL, text: "#c8ccd6", afk: AFKCOL, hitl: HITLCOL, decision: DECISIONCOL,
  dim: 0.15, bg: "#08090c", grid: "rgba(139,169,255,0.13)", box: "#0b0e15", tint: 0.18, tintLit: 0.28, halo: 1, selected: "rgba(255,255,255,0.85)", undermined: "#e06c75",
  route: "#6f7889", routeDone: "#8fb99a", end: "#3b4252", endDone: "#54705f",
  startFill: "#121a28", startLine: "#a8c8f0", startText: "#c4daf6",
  goalFill: "#11100f", goalLine: "rgba(255,214,150,0.6)", goalText: "#ffd696",
  fogHead: "#8b93a3", fogFill: "rgba(140,112,216,0.12)", fogLine: "rgba(150,132,205,0.55)", fogText: "#c4b4e8",
  badge: "5,7,13",
  sky: {
    done: "rgba(160,192,166,0.62)", pending: "rgba(132,146,168,0.34)", doneWidth: 1.8, pendingWidth: 1.3,
    arrowDone: "#aecdb6", arrow: "#6f7889", end: "rgba(132,146,168,0.22)", halo: "0,0,0",
    start: "#a8c8f0", goal: "#ffd696", fog: "#b8a8dc",
    fogLine: "rgba(150,132,205,0.28)", fogDot: "rgba(196,180,232,0.62)", beacon: "#e6dcff", beaconRing: "rgba(214,198,255,0.9)",
    fogGlow: [["140,112,216", 0.36], ["104,92,186", 0.16], ["92,82,170", 0]],
    goalGlow: [["255,226,150", 0.2], ["230,170,110", 0.08], ["230,170,110", 0]],
    mote: "#bee1c8", moteAlpha: 0.16, startRing: "rgba(168,200,240,0.6)",
    startGlow: [["220,235,255", 0.95], ["150,190,240", 0.35], ["150,190,240", 0]]
  }
};
const LIGHT = {
  status: {
    resolved:     {core: "#3f7a5c", glow: "#5b9077"},
    frontier:     {core: "#1670b8", glow: "#2f9be0"},
    claimed:      {core: "#a86f00", glow: "#e89a00"},
    blocked:      {core: "#8c5a5a", glow: "#a97676"},
    out_of_scope: {core: "#77707f", glow: "#a29cab"}
  },
  label: {resolved: "#2f5a44", frontier: "#0f4f86", claimed: "#6e4a00", blocked: "#6b4444", out_of_scope: "#6f6977"},
  text: "#1b2629", afk: "#146f5e", hitl: "#6e5a2c", decision: "#4a6391",
  dim: 0.28, bg: "#f8f7f6", grid: "rgba(62,119,220,0.2)", box: "#ffffff", tint: 0.12, tintLit: 0.2, halo: 1.5, selected: "rgba(27,38,41,0.85)", undermined: "#c8434f",
  route: "#7a878e", routeDone: "#4f8a63", end: "#bcc4c8", endDone: "#9fc3a8",
  startFill: "#eaf1fd", startLine: "#3e77dc", startText: "#1e4a9c",
  goalFill: "#fff8ec", goalLine: "rgba(176,120,30,0.7)", goalText: "#805410",
  fogHead: "#5f757e", fogFill: "rgba(120,90,190,0.08)", fogLine: "rgba(120,90,190,0.5)", fogText: "#54408f",
  badge: "255,255,255",
  sky: {
    done: "#3f7a5c", pending: "#8a979d", doneWidth: 1.5, pendingWidth: 1.1,
    arrowDone: "#3f7a5c", arrow: "#8a979d", end: "rgba(27,38,41,0.2)", halo: "248,247,246",
    start: "#1e4a9c", goal: "#805410", fog: "#6a4fb0",
    fogLine: "rgba(106,79,176,0.35)", fogDot: "#6a4fb0", beacon: "#6a4fb0", beaconRing: "rgba(106,79,176,0.9)",
    fogGlow: [["140,112,216", 0.3], ["140,112,216", 0.13], ["140,112,216", 0]],
    goalGlow: [["232,160,44", 0.24], ["232,160,44", 0.11], ["232,160,44", 0]],
    mote: "#3f7a5c", moteAlpha: 0.3, startRing: "rgba(62,119,220,0.8)",
    startGlow: [["62,119,220", 0.95], ["62,119,220", 0.3], ["62,119,220", 0]]
  }
};

// The splash and the map list have no light look.
export function isLight(theme, screen) { return theme === "light" && screen === "map"; }

export function palette(light) { return light ? LIGHT : DARK; }


// mapText writes a star map label over a halo: a dark shadow, or a paper outline on the light chart.
export function mapText(ctx, light, text, x, y, a) {
  var halo = "rgba(" + palette(light).sky.halo + "," + (0.85 * a).toFixed(3) + ")";
  if (light) { ctx.lineJoin = "round"; ctx.lineWidth = 3; ctx.strokeStyle = halo; ctx.strokeText(text, x, y); }
  else { ctx.shadowColor = halo; ctx.shadowBlur = 4; }
  ctx.fillText(text, x, y);
}
