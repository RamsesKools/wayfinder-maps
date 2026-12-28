package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

var openURL = openBrowser

// settingsMu keeps two settings posts from losing each other's change.
var settingsMu sync.Mutex

// serve runs the map viewer as a local web server, blocking until interrupted.
// The GUI requires a working folder dialog (only Linux can lack one), checked
// up front so the splash's Open Folder button is never silently dead.
func serve(dir string) int {
	if err := dialogToolErr(); err != nil {
		fmt.Fprintf(os.Stderr, "wayfinder-maps: %v\n", err)
		return 2
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "7777"
	}
	addr := "localhost:" + port
	if dir == "" {
		fmt.Printf("wayfinder-maps: serving at http://%s\n", addr)
	} else {
		fmt.Printf("wayfinder-maps: serving %s at http://%s\n", dir, addr)
	}
	ln, err := listenAndRecord(addr, dir)
	if err != nil {
		fmt.Fprintf(os.Stderr, "wayfinder-maps: %v\n", err)
		return 2
	}
	w := currentWatcher()
	restartsItself = w != nil
	if err := serveUntilUpdated(ln, newServer(dir), w); err != nil {
		fmt.Fprintf(os.Stderr, "wayfinder-maps: %v\n", err)
		return 2
	}
	return 0
}

// listenAndRecord binds addr and only then records the CLI path as recent, so a
// busy port never leaves a recents entry behind.
func listenAndRecord(addr, dir string) (net.Listener, error) {
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return nil, err
	}
	addRecent(dir)
	return ln, nil
}

// serveBootLook serves index.html marked with a flowchart's or a light look, so a
// map opened at start never paints another one first. It reports whether it did.
func serveBootLook(w http.ResponseWriter) bool {
	s := loadSettings()
	attrs := ""
	if s.Style == "flowchart" {
		attrs = ` data-boot="flowchart"`
	}
	if s.Theme == "light" {
		attrs += ` class="light"`
	}
	if attrs == "" {
		return false
	}
	b, err := fs.ReadFile(webContent(), "index.html")
	if err != nil {
		return false
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(bytes.Replace(b, []byte("<html>"), []byte("<html"+attrs+">"), 1))
	return true
}

// newServer serves the app: a single-page shell at "/" (splash, map list, and
// the star-map), plus a small JSON API. `initial` is the optional CLI path — an
// effort opens straight into its map, a project into its list, "" the splash.
// The viewer remembers its open map, and reads "run" to tell a new serve apart.
// Every effort is re-read on request, so a saved edit shows on the next poll.
func newServer(initial string) http.Handler {
	mux := http.NewServeMux()
	run := rand.Text()
	if initial != "" {
		if abs, err := filepath.Abs(initial); err == nil {
			initial = abs
		}
	}
	writeJSON := func(w http.ResponseWriter, v any) {
		w.Header().Set("Content-Type", "application/json")
		if err := json.NewEncoder(w).Encode(v); err != nil {
			fmt.Fprintf(os.Stderr, "wayfinder-maps: encode: %v\n", err)
		}
	}

	// The static app: index.html at "/", plus style.css and the JS modules.
	// In dev mode (WAYFINDER_DEV, see webContent) caching is disabled so an
	// edited module shows on plain reload.
	files := http.FileServerFS(webContent())
	dev := os.Getenv("WAYFINDER_DEV") != ""
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if dev {
			w.Header().Set("Cache-Control", "no-store")
		}
		if effort, _ := initialKind(initial); r.URL.Path == "/" && effort != "" && serveBootLook(w) {
			return
		}
		files.ServeHTTP(w, r)
	})

	// Where the app should open: {effort} jumps to a map, {project} to a list.
	mux.HandleFunc("/api/initial", func(w http.ResponseWriter, r *http.Request) {
		effort, project := initialKind(initial)
		writeJSON(w, map[string]string{"effort": effort, "project": project, "run": run})
	})

	// The native macOS folder picker; returns {path:""} when cancelled.
	mux.HandleFunc("/api/pick", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, map[string]string{"path": pickFolder()})
	})

	mux.HandleFunc("/api/export", saveImage)

	// Open an http(s) link in the default browser: the native window cannot
	// follow target=_blank. The custom header forces a CORS preflight, so a
	// foreign page cannot trigger this by a plain cross-site POST.
	mux.HandleFunc("/api/open", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.Header.Get("X-Wayfinder") == "" {
			http.Error(w, "POST with X-Wayfinder required", http.StatusBadRequest)
			return
		}
		body, err := io.ReadAll(io.LimitReader(r.Body, 2048))
		raw := strings.TrimSpace(string(body))
		u, perr := url.Parse(raw)
		if err != nil || perr != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
			http.Error(w, "an http(s) URL is required", http.StatusBadRequest)
			return
		}
		if err := openURL(u.String()); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})

	mux.HandleFunc("/api/recents", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, loadRecents())
	})

	// Forget a recent project, and hand back the trimmed list so the client can
	// re-render from the truth on disk. POST, because it writes. Only the recents
	// entry is dropped; the project folder is never touched.
	mux.HandleFunc("/api/recents/remove", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST required", http.StatusMethodNotAllowed)
			return
		}
		removeRecent(r.URL.Query().Get("project"))
		writeJSON(w, loadRecents())
	})

	// Viewer preferences (map flow direction, frozen nodes, update check, ...); POSTs merge into the stored ones. POST with a custom header, like
	// the other writes, so a foreign page cannot change them.
	mux.HandleFunc("/api/settings", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			writeJSON(w, loadSettings())
			return
		}
		if r.Method != http.MethodPost || r.Header.Get("X-Wayfinder") == "" {
			http.Error(w, "POST with X-Wayfinder required", http.StatusBadRequest)
			return
		}
		var p settingsPatch
		settingsMu.Lock()
		defer settingsMu.Unlock()
		s := loadSettings()
		oldAzureDir := s.AzureConfigDir
		if err := json.NewDecoder(io.LimitReader(r.Body, 2048)).Decode(&p); err != nil || !p.apply(&s) {
			if p.ExportDir != nil || p.AzureConfigDir != nil {
				http.Error(w, "No such folder. Use a full path or one starting with ~/", http.StatusBadRequest)
				return
			}
			http.Error(w, "a valid direction (N, NE, E, SE, S, SW, W, NW or none), freezeNodes, updateCheck, ghAccount, zoomButtons, autoRefresh, stableLayout, style or splashTracker is required", http.StatusBadRequest)
			return
		}
		// az runs code from this folder, so a DNS-rebound page must not name it.
		if s.AzureConfigDir != "" && s.AzureConfigDir != oldAzureDir && !localHost(r.Host) {
			http.Error(w, "only requests addressed to localhost may set the Azure config folder", http.StatusForbidden)
			return
		}
		if err := saveSettings(s); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})

	// The running version and the latest release, from the cache shared with the CLI.
	mux.HandleFunc("/api/update", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, currentUpdateInfo())
	})
	// A check on request. POST with a custom header, so a foreign page cannot make the server call out.
	mux.HandleFunc("/api/update/check", func(w http.ResponseWriter, r *http.Request) {
		if !needsHeader(w, r, http.MethodPost) {
			return
		}
		writeJSON(w, checkUpdateNow(r.Context()))
	})
	// Replaces the installed binary, so a DNS-rebound page must not get through either. It takes no
	// version: only the latest release. Closing the tab does not cancel a started install.
	mux.HandleFunc("/api/update/install", func(w http.ResponseWriter, r *http.Request) {
		if !localHost(r.Host) {
			http.Error(w, "only requests addressed to localhost may install", http.StatusForbidden)
			return
		}
		if !needsHeader(w, r, http.MethodPost) {
			return
		}
		writeJSON(w, installUpdate(context.WithoutCancel(r.Context())))
	})

	// Maps in a chosen project; opening one records it in recents.
	mux.HandleFunc("/api/maps", func(w http.ResponseWriter, r *http.Request) {
		project := r.URL.Query().Get("project")
		addRecent(project)
		writeJSON(w, listMaps(project))
	})

	mux.HandleFunc("/api/graph", func(w http.ResponseWriter, r *http.Request) {
		e, err := wayfinder.Load(r.URL.Query().Get("effort"))
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		// open=1 marks a user opening the map; the poller's refetches omit it.
		if r.URL.Query().Get("open") != "" {
			addRecent(e.Dir)
		}
		writeJSON(w, buildGraph(e))
	})

	registerGitHub(mux, writeJSON)
	registerAzure(mux, writeJSON)

	// Whether the effort is a mirror, so the client can offer a pull.
	mux.HandleFunc("/api/source", func(w http.ResponseWriter, r *http.Request) {
		src, ok := mirror.ReadSource(r.URL.Query().Get("effort"))
		writeJSON(w, map[string]any{"pullable": ok, "backend": src.Backend, "repo": src.Repo, "map": src.Map, "account": src.Account})
	})

	// pullStream runs a pull of a mirrored effort and streams it as SSE
	// ("progress" {done,total,batch,batches}, then "done" or "error" {message}).
	// POST with a custom header (forces a CORS preflight), since it pulls from
	// the tracker and writes files.
	pullStream := func(path string, run func(effort string, progress func(mirror.Step)) (any, error)) {
		mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
			if !needsHeader(w, r, http.MethodPost) {
				return
			}
			effort := r.URL.Query().Get("effort")
			if _, ok := mirror.ReadSource(effort); !ok {
				http.Error(w, "not a pulled map (no .source.json); run wayfinder-maps pull once", http.StatusBadRequest)
				return
			}
			streamSSE(w, func(progress func(mirror.Step)) (any, error) { return run(effort, progress) })
		})
	}
	pullStream("/api/pull", func(effort string, progress func(mirror.Step)) (any, error) {
		return map[string]string{}, runPull(effort, progress)
	})
	// The viewer's periodic refresh: "done" says whether anything was pulled.
	pullStream("/api/autorefresh", func(effort string, progress func(mirror.Step)) (any, error) {
		pulled, err := autoRefresh(effort, progress)
		return map[string]bool{"pulled": pulled}, err
	})

	// A cheap change token the client polls: the newest mtime across map.md +
	// tickets/ plus the file count, so an edit, add or delete all move it.
	mux.HandleFunc("/api/version", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		fmt.Fprint(w, effortVersion(r.URL.Query().Get("effort")))
	})

	return localOnly("/api/azure/", mux)
}

// localOnly refuses requests under prefix that name another host: they run az.
func localOnly(prefix string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, prefix) && !localHost(r.Host) {
			http.Error(w, "only requests addressed to localhost are allowed", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// localHost reports whether a Host header names this machine. A page that rebinds its own
// DNS name to 127.0.0.1 passes the same-origin checks but still sends that name.
func localHost(hostport string) bool {
	host, _, err := net.SplitHostPort(hostport)
	if err != nil {
		host = strings.Trim(hostport, "[]")
	}
	return host == "localhost" || host == "127.0.0.1" || host == "::1"
}

// effortVersion is the newest mtime across map.md and tickets/*.md, plus the
// ticket count — enough to detect edits, additions and deletions cheaply.
func effortVersion(dir string) string {
	var newest int64
	var count int
	if fi, err := os.Stat(filepath.Join(dir, "map.md")); err == nil {
		newest = fi.ModTime().UnixNano()
	}
	if entries, err := os.ReadDir(filepath.Join(dir, "tickets")); err == nil {
		for _, e := range entries {
			if e.IsDir() || filepath.Ext(e.Name()) != ".md" {
				continue
			}
			count++
			if fi, err := e.Info(); err == nil {
				if m := fi.ModTime().UnixNano(); m > newest {
					newest = m
				}
			}
		}
	}
	return fmt.Sprintf("%d-%d", newest, count)
}

// --- the graph document served to the client ------------------------------

type graphDoc struct {
	Name        string    `json:"name"`
	Destination string    `json:"destination"`
	Body        string    `json:"body"`              // the map's prose, for the panel
	Issue       *issueDoc `json:"issue,omitempty"`   // mirrors only; the URL is empty if unknown
	Backend     string    `json:"backend,omitempty"` // mirrors only
	Counts      countsDoc `json:"counts"`
	Nodes       []nodeDoc `json:"nodes"`
	Edges       []edgeDoc `json:"edges"`
	Fog         []fogDoc  `json:"fog"`
}

type issueDoc struct {
	URL          string       `json:"url"`
	CommentCount int          `json:"commentCount"`
	Comments     []commentDoc `json:"comments,omitempty"`
}

type countsDoc struct {
	Resolved   int `json:"resolved"`
	Claimed    int `json:"claimed"`
	Open       int `json:"open"`
	OutOfScope int `json:"outOfScope"`
	Total      int `json:"total"`

	Decisions kindCountsDoc `json:"decisions"`
	Implement kindCountsDoc `json:"implement"`
	Frontier  frontierDoc   `json:"frontier"`
}

type kindCountsDoc struct {
	Resolved   int `json:"resolved"`
	Claimed    int `json:"claimed"`
	Open       int `json:"open"`
	OutOfScope int `json:"outOfScope"`
	Total      int `json:"total"`
}

type frontierDoc struct {
	AFK   int `json:"afk"`
	HITL  int `json:"hitl"`
	Total int `json:"total"`
}

type nodeDoc struct {
	Num          int          `json:"num"`
	Title        string       `json:"title"`
	Type         string       `json:"type"`
	Kind         string       `json:"kind"` // decision|implement
	PR           string       `json:"pr,omitempty"`
	AFK          bool         `json:"afk"`
	HITLMarked   bool         `json:"hitlMarked"`
	Status       string       `json:"status"` // resolved|claimed|frontier|blocked|out_of_scope
	Rank         int          `json:"rank"`
	Created      int64        `json:"created,omitempty"` // unix seconds
	Undermined   bool         `json:"undermined"`
	ClaimedBy    string       `json:"claimedBy,omitempty"`
	Blockers     []int        `json:"blockers"`
	Body         string       `json:"body"`
	IssueURL     string       `json:"issueUrl,omitempty"` // mirrors only
	CommentCount int          `json:"commentCount"`
	Comments     []commentDoc `json:"comments,omitempty"`
}

type commentDoc struct {
	Author    string `json:"author"`
	CreatedAt string `json:"createdAt"`
	URL       string `json:"url"`
	Body      string `json:"body"`
}

type edgeDoc struct {
	From      int  `json:"from"`
	To        int  `json:"to"`
	Satisfied bool `json:"satisfied"`
}

type fogDoc struct {
	Title      string `json:"title"`
	ClearsWith int    `json:"clearsWith"`
}

// displayStatus folds the frontier — a subset of open tickets — into a flat set
// of visual categories the client draws directly.
func displayStatus(t *wayfinder.Ticket, frontier map[int]bool) string {
	switch t.Status {
	case wayfinder.StatusResolved:
		return "resolved"
	case wayfinder.StatusClaimed:
		return "claimed"
	case wayfinder.StatusOutOfScope:
		return "out_of_scope"
	default:
		if frontier[t.Num] {
			return "frontier"
		}
		return "blocked"
	}
}

func kindOf(t *wayfinder.Ticket) string {
	if t.Type == wayfinder.TypeImplement {
		return "implement"
	}
	return "decision"
}

func (c *kindCountsDoc) add(s wayfinder.Status) {
	c.Total++
	switch s {
	case wayfinder.StatusResolved:
		c.Resolved++
	case wayfinder.StatusClaimed:
		c.Claimed++
	case wayfinder.StatusOpen:
		c.Open++
	case wayfinder.StatusOutOfScope:
		c.OutOfScope++
	}
}

func buildGraph(e *wayfinder.Effort) graphDoc {
	name := e.Map.Name
	if name == "" {
		name = e.Name
	}

	frontier := map[int]bool{}
	var fc frontierDoc
	for _, t := range e.Frontier() {
		frontier[t.Num] = true
		fc.Total++
		if t.AFK() {
			fc.AFK++
		} else {
			fc.HITL++
		}
	}

	rank := map[int]int{}
	for ri, layer := range e.Layers() {
		for _, t := range layer {
			rank[t.Num] = ri
		}
	}

	g := graphDoc{
		Name:        name,
		Destination: e.Map.Destination,
		Counts: countsDoc{
			Resolved:   e.Count(wayfinder.StatusResolved),
			Claimed:    e.Count(wayfinder.StatusClaimed),
			Open:       e.Count(wayfinder.StatusOpen),
			OutOfScope: e.Count(wayfinder.StatusOutOfScope),
			Total:      len(e.Tickets),
			Frontier:   fc,
		},
	}
	for _, t := range e.Tickets {
		if t.Type == wayfinder.TypeImplement {
			g.Counts.Implement.add(t.Status)
		} else {
			g.Counts.Decisions.add(t.Status)
		}
	}

	created := e.CreatedTimes()
	src, mirrored := mirror.ReadSource(e.Dir)
	g.Backend = src.Backend
	g.Body = ticketBody(filepath.Join(e.Dir, "map.md"))
	if url := browserURL(src, src.Map); mirrored && (url != "" || len(e.MapComments) > 0) {
		g.Issue = &issueDoc{URL: url, CommentCount: len(e.MapComments), Comments: commentDocs(e.MapComments)}
	}
	for _, t := range e.Tickets {
		var at int64
		if c, ok := created[t.Num]; ok {
			at = c.Unix()
		}
		var issueURL string
		if mirrored {
			issueURL = browserURL(src, t.Num)
		}
		g.Nodes = append(g.Nodes, nodeDoc{
			Num:          t.Num,
			Title:        t.Title,
			Type:         string(t.Type),
			Kind:         kindOf(t),
			PR:           t.PR,
			AFK:          t.AFK(),
			HITLMarked:   t.HITLMarked(),
			Status:       displayStatus(t, frontier),
			Rank:         rank[t.Num],
			Created:      at,
			Undermined:   len(t.UnderminedBy) > 0,
			ClaimedBy:    t.ClaimedBy,
			Blockers:     t.BlockedBy,
			Body:         ticketBody(t.Path),
			IssueURL:     issueURL,
			CommentCount: len(t.Comments),
			Comments:     commentDocs(t.Comments),
		})
		for _, b := range t.BlockedBy {
			satisfied := false
			if dep := e.ByNum(b); dep != nil {
				satisfied = dep.Status == wayfinder.StatusResolved
			}
			g.Edges = append(g.Edges, edgeDoc{From: b, To: t.Num, Satisfied: satisfied})
		}
	}

	for _, f := range e.Map.Fog {
		g.Fog = append(g.Fog, fogDoc{Title: f.Title, ClearsWith: f.ClearsWith})
	}
	return g
}

func commentDocs(cs []wayfinder.Comment) []commentDoc {
	var out []commentDoc
	for _, c := range cs {
		out = append(out, commentDoc{Author: c.Author, CreatedAt: c.CreatedAt, URL: c.HTMLURL, Body: c.Body})
	}
	return out
}

// ticketBody returns a ticket's prose with the YAML frontmatter stripped, for
// the detail panel. Reading fails soft: a missing file yields an empty body
// rather than a failed request.
func ticketBody(path string) string {
	b, err := os.ReadFile(path)
	if err != nil {
		return ""
	}
	lines := strings.Split(string(b), "\n")
	if len(lines) > 0 && strings.TrimSpace(lines[0]) == "---" {
		for i := 1; i < len(lines); i++ {
			if strings.TrimSpace(lines[i]) == "---" {
				lines = lines[i+1:]
				break
			}
		}
	}
	// Drop the leading H1 title — the panel header already shows it.
	for len(lines) > 0 && strings.TrimSpace(lines[0]) == "" {
		lines = lines[1:]
	}
	if len(lines) > 0 && strings.HasPrefix(strings.TrimSpace(lines[0]), "# ") {
		lines = lines[1:]
	}
	return strings.TrimSpace(strings.Join(lines, "\n"))
}
