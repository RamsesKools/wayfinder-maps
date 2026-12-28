// The tabs row scrolls away, and comes back while the mouse or keyboard focus is at the top of the window.
(() => {
  const header = document.querySelector(".md-header");
  const tabs = document.querySelector(".md-tabs");
  if (!header || !tabs) return;
  let shown = false;

  const show = (on) => {
    // Only once the row is out of view, so it never jumps while still in place.
    on = on && tabs.offsetHeight > 0 && scrollY >= tabs.offsetHeight;
    if (on === shown) return;
    shown = on;
    tabs.classList.toggle("wf-peek", on);
    tabs.classList.toggle("wf-peek-out", !on && scrollY >= tabs.offsetHeight);
  };
  const focused = () => {
    const el = document.activeElement;
    return (header.contains(el) || tabs.contains(el)) && el.matches(":focus-visible:not(.md-search__input)");
  };

  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const reach = header.offsetHeight + (shown ? tabs.offsetHeight : 0);
    show(e.clientY < reach || focused());
  }, { passive: true });
  // A mouse press focuses the link before the click, so hiding then would swallow it.
  addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) show(focused()); });
  addEventListener("scroll", () => {
    if (scrollY >= tabs.offsetHeight) return;
    show(false);
    tabs.classList.remove("wf-peek-out");
  }, { passive: true });
  tabs.addEventListener("animationend", () => tabs.classList.remove("wf-peek-out"));
})();
