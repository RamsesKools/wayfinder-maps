// The header style toggle. Style and theme live under the viewer's own localStorage keys,
// so the demo (same origin) follows them through the storage event.
(() => {
  const KEY = "wayfinder.style";
  const root = document.documentElement;
  const btn = document.querySelector(".wf-style");

  function store(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }

  function show(flow) {
    if (flow) root.dataset.wfStyle = "flowchart"; else delete root.dataset.wfStyle;
    if (!btn) return;
    btn.title = flow ? "Show as star map" : "Show as flowchart";
    btn.setAttribute("aria-label", btn.title);
  }

  const theme = () => store("wayfinder.theme", document.body.dataset.mdColorScheme === "slate" ? "dark" : "light");
  theme();
  new MutationObserver(theme).observe(document.body, { attributes: true, attributeFilter: ["data-md-color-scheme"] });

  show(root.dataset.wfStyle === "flowchart");
  if (btn) {
    btn.hidden = false;
    btn.onclick = () => {
      const flow = root.dataset.wfStyle !== "flowchart";
      store(KEY, flow ? "flowchart" : "starmap");
      show(flow);
    };
  }
  addEventListener("storage", (e) => { if (e.key === KEY) show(e.newValue === "flowchart"); });
})();
