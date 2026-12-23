// The style and theme toggles beside the compass. Each shows the icon of what a click switches to.
import {S} from "./state.js";

// mountStyle wires the button and returns sync(), which follows S.style.
export function mountStyle(btn, onPick) {
  btn.onclick = function() { onPick(S.style === "flowchart" ? "starmap" : "flowchart"); };
  return function sync() {
    var flow = S.style === "flowchart";
    btn.title = flow ? "Show as star map" : "Show as flowchart";
    btn.setAttribute("aria-label", btn.title);
    btn.classList.toggle("flow", flow);
  };
}

// mountTheme wires the button and returns sync(), which follows S.theme and hides it for the star map.
export function mountTheme(btn, onPick) {
  btn.onclick = function() { onPick(S.theme === "light" ? "dark" : "light"); };
  return function sync() {
    var light = S.theme === "light";
    btn.title = light ? "Switch to dark" : "Switch to light";
    btn.setAttribute("aria-label", btn.title);
    btn.classList.toggle("light", light);
    btn.hidden = false; // PROTOTYPE #137
  };
}
