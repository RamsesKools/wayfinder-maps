// The trackers a mirrored map can come from: what the viewer calls each and draws for it.
const GITHUB = {
  name: "GitHub",
  usesGh: true,
  mark: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>'
};
const AZURE_DEVOPS = {
  name: "Azure DevOps",
  usesGh: false,
  mark: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M15 3.6v8.6l-3.6 3-5.6-2v2L2.6 11l9 .7V4zM11.7 4L6.6.8v2L2 4.2.6 6v4l2 .9V5.8z"/></svg>'
};

// tracker takes the backend a graph, source or recents entry names; a mirror without one is GitHub's.
export function tracker(backend) { return backend === "azure-devops" ? AZURE_DEVOPS : GITHUB; }

// prTracker is the tracker a PR's own URL lives on, whichever one the map is from; null for any other host.
export function prTracker(url) {
  var host;
  try { host = new URL(url).hostname; } catch (e) { return null; }
  if (host === "github.com" || host.endsWith(".ghe.com")) return GITHUB;
  if (host === "dev.azure.com" || host.endsWith(".visualstudio.com")) return AZURE_DEVOPS;
  return null;
}

// mapNumber reads the map's number from its GitHub issue or Azure DevOps work item link; "" if none.
export function mapNumber(url) {
  var m = /\/(?:issues|_workitems\/edit)\/(\d+)$/.exec(url || "");
  return m ? m[1] : "";
}
