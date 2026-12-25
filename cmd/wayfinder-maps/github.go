package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/ghpull"
	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

// Seams for tests: the gh runner and the user cache dir.
var (
	ghRunner     ghpull.Runner = ghpull.GH
	userCacheDir               = os.UserCacheDir
)

// runOpen pulls a map into o.Out in-process, serialised with refresh pulls.
var runOpen = func(o mirror.Options, progress func(mirror.Step)) error {
	pullMu.Lock()
	defer pullMu.Unlock()
	o.Progress = progress
	return newPuller(ghRunner, io.Discard, io.Discard).Pull(o)
}

// isCachedMirror reports whether path is a mirror the viewer pulled into the user cache dir.
func isCachedMirror(path string) bool {
	cache, err := userCacheDir()
	return err == nil && mirror.IsMirror(cache, path)
}

// needsHeader answers 400 unless the request has the method and the custom
// header, which forces a CORS preflight so a foreign page cannot trigger it.
func needsHeader(w http.ResponseWriter, r *http.Request, method string) bool {
	if r.Method != method || r.Header.Get("X-Wayfinder") == "" {
		http.Error(w, method+" with X-Wayfinder required", http.StatusBadRequest)
		return false
	}
	return true
}

func ghError(w http.ResponseWriter, err error, account string) {
	who := ""
	if account != "" {
		who = fmt.Sprintf("gh account '%s'", account)
	}
	err = ghpull.Explain(err, who)
	code := http.StatusBadGateway
	var pe *mirror.Error
	if errors.As(err, &pe) {
		code = http.StatusBadRequest
	}
	http.Error(w, err.Error(), code)
}

// streamSSE runs fn and streams its progress as SSE: "progress" with a
// mirror.Step, then "done" with the data or "error" {message}.
func streamSSE(w http.ResponseWriter, fn func(progress func(mirror.Step)) (any, error)) {
	fl, _ := w.(http.Flusher)
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	send := func(event string, v any) {
		b, _ := json.Marshal(v)
		fmt.Fprintf(w, "event: %s\ndata: %s\n\n", event, b)
		if fl != nil {
			fl.Flush()
		}
	}
	send("progress", mirror.Step{})
	data, err := fn(func(s mirror.Step) { send("progress", s) })
	if err != nil {
		send("error", map[string]string{"message": err.Error()})
		return
	}
	send("done", data)
}

// registerGitHub wires the endpoints that find and open maps kept as GitHub
// issues, and the cleanup of the mirrors they leave in the user cache dir.
func registerGitHub(mux *http.ServeMux, writeJSON func(http.ResponseWriter, any)) {
	mux.HandleFunc("/api/github/status", func(w http.ResponseWriter, r *http.Request) {
		if !needsHeader(w, r, http.MethodGet) {
			return
		}
		writeJSON(w, ghpull.GetStatus(ghRunner))
	})

	// Remembered repos first, then the ones the account was recently active in.
	// Failing to reach GitHub still yields the remembered ones.
	mux.HandleFunc("/api/github/repos", func(w http.ResponseWriter, r *http.Request) {
		if !needsHeader(w, r, http.MethodGet) {
			return
		}
		repos := rememberedRepos(githubRepos)
		seen := map[string]bool{}
		for _, r := range repos {
			seen[strings.ToLower(r)] = true
		}
		if token, err := ghpull.AccountToken(ghRunner, r.URL.Query().Get("account")); err == nil {
			if recent, err := ghpull.ListRepos(ghRunner, token); err == nil {
				for _, name := range recent {
					if !seen[strings.ToLower(name)] {
						repos = append(repos, name)
					}
				}
			}
		}
		if repos == nil {
			repos = []string{}
		}
		writeJSON(w, repos)
	})

	mux.HandleFunc("/api/github/maps", func(w http.ResponseWriter, r *http.Request) {
		if !needsHeader(w, r, http.MethodGet) {
			return
		}
		repo, err := ghpull.ParseRepo(r.URL.Query().Get("repo"))
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		account := r.URL.Query().Get("account")
		token, err := ghpull.AccountToken(ghRunner, account)
		if err != nil {
			ghError(w, err, account)
			return
		}
		// A map's own URL preselects it.
		_, selected, _ := ghpull.ParseMapRef(r.URL.Query().Get("repo"))
		maps, err := ghpull.ListMaps(ghRunner, token, repo)
		if err != nil {
			ghError(w, err, account)
			return
		}
		if maps == nil {
			maps = []mirror.MapInfo{}
		}
		writeJSON(w, map[string]any{"repo": repo, "maps": maps, "selected": selected})
	})

	registerMirrors(mux, writeJSON, mirrorRoutes{
		prefix: "/api/github", backend: mirror.GitHub, reposFile: githubRepos,
		parseRepo: ghpull.ParseRepo, number: "issue number",
	})

	// Delete a cached mirror and forget its recents entry. Unlike
	// /api/recents/remove this touches files, so it only ever accepts a mirror
	// inside the user cache dir.
	mux.HandleFunc("/api/recents/cleanup", func(w http.ResponseWriter, r *http.Request) {
		if !needsHeader(w, r, http.MethodPost) {
			return
		}
		path := r.URL.Query().Get("project")
		cache, err := userCacheDir()
		if err == nil {
			err = mirror.RemoveMirror(cache, path)
		}
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		removeRecent(path)
		writeJSON(w, loadRecents())
	})
}
