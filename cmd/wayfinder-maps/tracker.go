package main

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

// The files remembering each tracker's repos (projects on Azure DevOps).
const (
	githubRepos   = "github-repos.json"
	azureProjects = "azure-projects.json"
)

// maxRememberedRepos caps the repos kept for the picker's dropdown.
const maxRememberedRepos = 10

func reposFile(name string) (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, "wayfinder-maps", name), nil
}

// rememberedRepos are the repos maps were opened from, newest first.
func rememberedRepos(name string) []string {
	f, err := reposFile(name)
	if err != nil {
		return nil
	}
	b, err := os.ReadFile(f)
	if err != nil {
		return nil
	}
	var repos []string
	json.Unmarshal(b, &repos)
	return repos
}

func rememberRepo(name, repo string) {
	f, err := reposFile(name)
	if err != nil {
		return
	}
	out := append([]string{repo}, slices.DeleteFunc(rememberedRepos(name), func(r string) bool { return strings.EqualFold(r, repo) })...)
	if len(out) > maxRememberedRepos {
		out = out[:maxRememberedRepos]
	}
	os.MkdirAll(filepath.Dir(f), 0o755)
	if b, err := json.Marshal(out); err == nil {
		os.WriteFile(f, b, 0o644)
	}
}

// mirrorRoutes is what opening a map differs in between trackers.
type mirrorRoutes struct {
	prefix, backend, reposFile string
	// number names the map's number in errors.
	number    string
	parseRepo func(string) (string, error)
}

// registerMirrors wires <prefix>/cached and <prefix>/open.
func registerMirrors(mux *http.ServeMux, writeJSON func(http.ResponseWriter, any), t mirrorRoutes) {
	// Whether the map already has a cached mirror, which the picker opens
	// straight away and then refreshes.
	mux.HandleFunc(t.prefix+"/cached", func(w http.ResponseWriter, r *http.Request) {
		if !needsHeader(w, r, http.MethodGet) {
			return
		}
		repo, err := t.parseRepo(r.URL.Query().Get("repo"))
		num, nerr := strconv.Atoi(r.URL.Query().Get("map"))
		cache, cerr := userCacheDir()
		if err != nil || nerr != nil || cerr != nil {
			http.Error(w, "repo, map and the user cache dir are required", http.StatusBadRequest)
			return
		}
		path, ok := mirror.FindMirror(cache, t.backend, repo, num)
		writeJSON(w, map[string]any{"cached": ok, "path": path})
	})

	// Pull a map into the user cache dir, streaming progress as SSE. The
	// "done" event carries the mirror's path, which the client then opens.
	mux.HandleFunc(t.prefix+"/open", func(w http.ResponseWriter, r *http.Request) {
		if !needsHeader(w, r, http.MethodPost) {
			return
		}
		q := r.URL.Query()
		repo, err := t.parseRepo(q.Get("repo"))
		num, nerr := strconv.Atoi(q.Get("map"))
		cache, cerr := userCacheDir()
		switch {
		case err != nil:
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		case nerr != nil || num <= 0:
			http.Error(w, "map must be a positive "+t.number, http.StatusBadRequest)
			return
		case cerr != nil:
			http.Error(w, cerr.Error(), http.StatusInternalServerError)
			return
		}
		out := mirror.MirrorDir(cache, t.backend, repo, q.Get("title"), num)
		streamSSE(w, func(progress func(mirror.Step)) (any, error) {
			src := mirror.Source{Backend: t.backend, Repo: repo, Map: num}
			if err := runOpen(mirror.Options{Source: src, Out: out, Account: q.Get("account")}, progress); err != nil {
				return nil, err
			}
			// The tracker may spell the repo otherwise than it was typed.
			if pulled, ok := mirror.ReadSource(out); ok {
				repo = pulled.Repo
			}
			rememberRepo(t.reposFile, repo)
			return map[string]string{"path": out}, nil
		})
	})
}
