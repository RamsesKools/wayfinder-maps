// The header style toggle and the landing page's look picker. Style and theme live under the viewer's own localStorage keys,
// so the demo (same origin) follows them through the storage event.
(() => {
  const KEY = "wayfinder.style";
  const root = document.documentElement;
  const btn = document.querySelector(".wf-style");
  const press = (attr, value) => document.querySelectorAll(`[${attr}]`).forEach((b) => b.setAttribute("aria-pressed", b.getAttribute(attr) === value));

  function store(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }

  function show(flow) {
    if (flow) root.dataset.wfStyle = "flowchart"; else delete root.dataset.wfStyle;
    press("data-look-style", flow ? "flowchart" : "starmap");
    if (!btn) return;
    btn.title = flow ? "Show as star map" : "Show as flowchart";
    btn.setAttribute("aria-label", btn.title);
  }

  const theme = () => {
    const scheme = document.body.dataset.mdColorScheme;
    press("data-look-theme", scheme);
    store("wayfinder.theme", scheme === "slate" ? "dark" : "light");
  };
  theme();
  new MutationObserver(theme).observe(document.body, { attributes: true, attributeFilter: ["data-md-color-scheme"] });

  const pick = (flow) => { store(KEY, flow ? "flowchart" : "starmap"); show(flow); };
  document.querySelectorAll("[data-look-style]").forEach((b) => { b.onclick = () => pick(b.dataset.lookStyle === "flowchart"); });
  // Through Material's own palette inputs, so the header toggle stays in step.
  document.querySelectorAll("[data-look-theme]").forEach((b) => {
    b.onclick = () => document.querySelector(`[data-md-component="palette"] input[data-md-color-scheme="${b.dataset.lookTheme}"]`)?.click();
  });

  show(root.dataset.wfStyle === "flowchart");
  if (btn) {
    btn.hidden = false;
    btn.onclick = () => pick(root.dataset.wfStyle !== "flowchart");
  }
  addEventListener("storage", (e) => { if (e.key === KEY) show(e.newValue === "flowchart"); });
})();
