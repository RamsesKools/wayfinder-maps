// Pure helpers for the splash's map picker.
export const GH_INSTALL_URL = "https://cli.github.com";
export const AZ_INSTALL_URL = "https://aka.ms/azure-cli";

const AZ_EXTENSION = "az extension add --name azure-devops";
const AZ_LOGIN = "az login --allow-no-subscriptions";

// gateFor says whether a tracker's maps can be opened, given its /status
// answer (null when it could not be read), and otherwise what to tell the
// user: a hint, and for a missing CLI its install link and what to do after.
export function gateFor(tracker, st) {
  const az = tracker === "azure-devops", cli = az ? "az" : "gh";
  if (!st) return blocked("Could not check the " + cli + " CLI.");
  if (!st.installed) {
    return blocked("The " + cli + " CLI is not installed. Install it from", az ? AZ_INSTALL_URL : GH_INSTALL_URL,
      az ? ", then run `" + AZ_EXTENSION + "` and `" + AZ_LOGIN + "`." : ", then run `gh auth login`.");
  }
  if (az && !st.extension) return blocked("az has no azure-devops extension. Run `" + inFolders(st.configDir, st.extensionDir) + AZ_EXTENSION + "` in a terminal.");
  if (!st.loggedIn) return blocked(cli + " is not logged in. Run `" + (az ? inFolders(st.configDir) + AZ_LOGIN : "gh auth login") + "` in a terminal.");
  return {ok: true, hint: ""};
}

// inFolders prefixes a command with the az folders the viewer uses.
export function inFolders(configDir, extensionDir) {
  return [["AZURE_CONFIG_DIR", configDir], ["AZURE_EXTENSION_DIR", extensionDir]]
    .map(function(v) { return v[1] ? v[0] + "=\"" + v[1] + "\" " : ""; }).join("");
}

function blocked(hint, link, then) { return {ok: false, hint: hint, link: link, then: then}; }

// pickAccount is the gh account the splash acts as: the one picked there,
// else the gh account setting, else the active one.
export function pickAccount(accounts, picked, setting, active) {
  function listed(a) { return a && accounts.find(function(b) { return b.toLowerCase() === a.toLowerCase(); }); }
  return listed(picked) || listed(setting) || active;
}

// mapLabel is a map's dropdown text: name and percent completed.
export function mapLabel(m) {
  return m.title + " (" + m.percent + "%" + (m.closed ? ", closed" : "") + ")";
}

// preselect is the map named by a pasted map URL, else the only one found.
export function preselect(maps, selected) {
  if (selected) return maps.find(function(m) { return m.number === selected; }) || null;
  return maps.length === 1 ? maps[0] : null;
}

// orgListed reports whether any of the projects is in the organization of repo.
export function orgListed(repos, repo) {
  var org = repo.split("/")[0].toLowerCase() + "/";
  return repos.some(function(r) { return r.toLowerCase().startsWith(org); });
}

// filterRepos narrows the repo suggestions to those containing what was typed.
export function filterRepos(repos, typed) {
  var q = typed.trim().toLowerCase();
  return q ? repos.filter(function(r) { return r.toLowerCase().includes(q); }) : repos;
}

// stepIndex moves the highlighted row by dir (+1 or -1), wrapping; -1 means none yet.
export function stepIndex(i, n, dir) {
  if (!n) return -1;
  if (i < 0) return dir > 0 ? 0 : n - 1;
  return (i + dir + n) % n;
}
