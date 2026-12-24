// Fills a folder field from the system's folder dialog, which only the server can open.
export function mountBrowse(button, input) {
  button.onclick = function() {
    fetch("/api/pick").then(function(r) { return r.json(); }).then(function(d) {
      if (!d.path) return;
      input.value = d.path.replace(/([^:\/\\])[\/\\]$/, "$1");
      input.dispatchEvent(new Event("input"));
      input.dispatchEvent(new Event("change"));
    });
  };
}
