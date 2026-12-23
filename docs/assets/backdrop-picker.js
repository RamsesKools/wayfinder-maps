// TEMPORARY: picks between the backdrop candidates, remove with the losers.
(() => {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:100;display:flex;gap:4px;padding:6px;border:1px solid var(--c-border-strong);border-radius:8px;background:var(--c-surface);font-size:13px";
  const now = () => { try { return localStorage.getItem("wayfinder.backdrop") || "mini"; } catch (e) { return "mini"; } };
  for (const [key, label] of [["grid", "A grid"], ["packets", "B packets"], ["ghost", "C ghosts"], ["mini", "C2 small"]]) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.dataset.key = key;
    b.style.cssText = "padding:4px 8px;border:0;border-radius:4px;cursor:pointer;font:inherit;color:inherit";
    b.onclick = () => { localStorage.setItem("wayfinder.backdrop", key); paint(); dispatchEvent(new Event("wf-backdrop")); };
    box.appendChild(b);
  }
  const paint = () => {
    box.style.display = document.documentElement.dataset.wfStyle === "flowchart" ? "flex" : "none";
    for (const b of box.children) b.style.background = b.dataset.key === now() ? "var(--c-blue-light)" : "transparent";
  };
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-wf-style"] });
  document.body.appendChild(box);
  paint();
})();
