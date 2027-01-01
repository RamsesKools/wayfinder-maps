// A control that is off says why on hover.

// why shows reason while hover (the control, or the label around it) is under the pointer; an empty one clears it.
export function why(control, hover, reason) {
  var row = hover.parentNode, id = control.id + "why", tip = document.getElementById(id);
  if (!tip) {
    if (!reason) return;
    tip = document.createElement("span");
    tip.id = id; tip.className = "tip why"; tip.setAttribute("role", "tooltip");
    row.appendChild(tip);
  }
  // The pull control moves between the top bar and the menu, its tip with it.
  tip.textContent = reason;
  hover.classList.toggle("whyoff", !!reason);
  if (reason) control.setAttribute("aria-describedby", id); else control.removeAttribute("aria-describedby");
}
