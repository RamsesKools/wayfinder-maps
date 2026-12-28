// The native window drops target=_blank navigations, so there the server opens
// the link in the default browser. A browser keeps its own click behaviour.
import {S} from "./state.js";
import {isWebURL} from "./util.js";

export function mountLinks(doc) {
  doc.addEventListener("click", function(ev) {
    if (!S.nativeWindow) return;
    var a = ev.target.closest ? ev.target.closest("a[target='_blank']") : null;
    if (!a || !isWebURL(a.href)) return;
    ev.preventDefault();
    fetch("/api/open", {method: "POST", headers: {"X-Wayfinder": "1"}, body: a.href}).catch(function() {});
  });
}
