package main

import (
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"

	"github.com/RamsesKools/wayfinder-maps/internal/azpull"
	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

// azureGetenv is os.Getenv, with azureSetting standing in for what is unset.
func azureGetenv(name string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return azureSetting(name)
}

// azureSetting is what the "Azure config folder" setting gives a variable;
// AZURE_CONFIG_DIR switches the setting off.
func azureSetting(name string) string {
	if os.Getenv(azpull.ConfigDirVar) != "" {
		return ""
	}
	dir := loadSettings().AzureConfigDir
	if dir == "" {
		return ""
	}
	dir = expandHome(dir)
	switch name {
	case azpull.ConfigDirVar:
		return dir
	case azpull.ExtensionDirVar:
		// az looks for extensions in the config folder; a folder made only for a
		// login has none, so the default folder's are used.
		if home, err := os.UserHomeDir(); err == nil && !isDir(filepath.Join(dir, "cliextensions")) {
			if def := filepath.Join(home, ".azure", "cliextensions"); isDir(def) {
				return def
			}
		}
	}
	return ""
}

func isDir(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}

// azureEnv is what az gets added to its environment outside a pull.
func azureEnv() []string {
	var env []string
	for _, name := range []string{azpull.ConfigDirVar, azpull.ExtensionDirVar} {
		if v := azureGetenv(name); v != "" {
			env = append(env, name+"="+v)
		}
	}
	return env
}

func azureError(w http.ResponseWriter, err error) {
	code := http.StatusBadGateway
	var pe *mirror.Error
	if errors.As(err, &pe) {
		code = http.StatusBadRequest
	}
	http.Error(w, err.Error(), code)
}

func parseAzureProject(s string) (string, error) {
	repo, _, err := azpull.ParseProject(s)
	return repo, err
}

// azureProjectList is the remembered projects, then the other projects of their
// organizations and of current's. az cannot list organizations.
func azureProjectList(current string) []string {
	repos := rememberedRepos(azureProjects)
	seen, orgs := map[string]bool{}, []string{}
	addOrg := func(repo string) {
		org, _, _ := strings.Cut(repo, "/")
		if org != "" && !slices.ContainsFunc(orgs, func(o string) bool { return strings.EqualFold(o, org) }) {
			orgs = append(orgs, org)
		}
	}
	if repo, err := parseAzureProject(current); err == nil {
		addOrg(repo)
	}
	for _, r := range repos {
		seen[strings.ToLower(r)] = true
		addOrg(r)
	}
	env := azureEnv()
	found := make([][]string, len(orgs))
	var wg sync.WaitGroup
	for i, org := range orgs {
		// An unreachable organization still leaves the remembered ones.
		wg.Go(func() { found[i], _ = azpull.ListProjects(azRunner, env, org) })
	}
	wg.Wait()
	for _, r := range slices.Concat(found...) {
		if !seen[strings.ToLower(r)] {
			seen[strings.ToLower(r)] = true
			repos = append(repos, r)
		}
	}
	if repos == nil {
		repos = []string{}
	}
	return repos
}

// registerAzure wires the endpoints that find and open maps kept as Azure
// DevOps work items.
func registerAzure(mux *http.ServeMux, writeJSON func(http.ResponseWriter, any)) {
	mux.HandleFunc("/api/azure/status", func(w http.ResponseWriter, r *http.Request) {
		if !needsHeader(w, r, http.MethodGet) {
			return
		}
		writeJSON(w, azpull.GetStatus(azRunner, azureEnv(), os.Getenv))
	})

	mux.HandleFunc("/api/azure/repos", func(w http.ResponseWriter, r *http.Request) {
		if !needsHeader(w, r, http.MethodGet) {
			return
		}
		writeJSON(w, azureProjectList(r.URL.Query().Get("repo")))
	})

	mux.HandleFunc("/api/azure/maps", func(w http.ResponseWriter, r *http.Request) {
		if !needsHeader(w, r, http.MethodGet) {
			return
		}
		repo, item, err := azpull.ParseProject(r.URL.Query().Get("repo"))
		if err != nil {
			azureError(w, err)
			return
		}
		maps, err := azpull.ListMaps(azRunner, azureEnv(), repo)
		if err != nil {
			azureError(w, err)
			return
		}
		writeJSON(w, map[string]any{"repo": repo, "maps": maps, "selected": item})
	})

	registerMirrors(mux, writeJSON, mirrorRoutes{
		prefix: "/api/azure", backend: mirror.AzureDevOps, reposFile: azureProjects,
		parseRepo: parseAzureProject, number: "work item id",
	})
}
