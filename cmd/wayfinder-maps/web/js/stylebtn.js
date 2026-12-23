// The style toggle beside the compass. It shows the icon of the style a click switches to.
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
