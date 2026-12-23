// Runs before the first paint: a tab about to reopen a map (see resume.js) draws the empty chrome at once.
(function() {
  if (document.querySelector('meta[name="wayfinder-static"]')) return;
  try {
    var place = JSON.parse(sessionStorage.getItem("wayfinder.tabMap") || localStorage.getItem("wayfinder.lastMap"));
    if (!place || !place.effort) return;
    document.body.classList.add("loading");
    var look = localStorage.getItem("wayfinder.look"); // written by screens.js
    if (look === "light") document.documentElement.classList.add("light");
    if (look === "light" || look === "flow") document.body.classList.add("flowskel");
    // A folded bar sizes itself; the open one keeps the height it last had.
    if (localStorage.getItem("hudFolded") === "1") { document.body.classList.add("hudfolded"); return; }
    var h = parseInt(sessionStorage.getItem("wayfinder.hudh"), 10);
    if (h > 0) ["--hudh", "--skelh"].forEach(function(v) { document.documentElement.style.setProperty(v, h + "px"); });
  } catch (e) {}
})();
