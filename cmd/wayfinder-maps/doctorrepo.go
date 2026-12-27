package main

import (
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/azpull"
	"github.com/RamsesKools/wayfinder-maps/internal/ghpull"
	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

const (
	blockStart   = "<!-- wayfinder-maps:start -->"
	blockEnd     = "<!-- wayfinder-maps:end -->"
	markdownMaps = "markdown"
)

var (
	blockRE   = regexp.MustCompile(`(?s)` + blockStart + `.*?` + blockEnd)
	sectionRE = regexp.MustCompile(`(?m)^## Wayfinder maps\s*$`)
	blockOnRE = regexp.MustCompile("on `([^`]+)`")
)

var adapters = map[string]string{
	mirror.GitHub:      "TRACKER-GITHUB.md",
	mirror.AzureDevOps: "TRACKER-AZURE-DEVOPS.md",
	markdownMaps:       "TRACKER-MARKDOWN.md",
}

// workRepo is the git repo a run is about, and its agent instructions.
type workRepo struct {
	root string
	// file is where the block goes: AGENTS.md, or CLAUDE.md if only that exists.
	file string
	// text is AGENTS.md and CLAUDE.md together.
	text string
}

func git(dir string, args ...string) (string, error) {
	out, err := exec.Command("git", append([]string{"-C", dir}, args...)...).Output()
	return strings.TrimSpace(string(out)), err
}

func (d *doctorDeps) workRepo(c checkup) (workRepo, bool) {
	dir := c.dir
	if dir == "" || !isDir(dir) {
		dir = d.Dir
	}
	root, err := git(dir, "rev-parse", "--show-toplevel")
	if err != nil || root == "" {
		return workRepo{}, false
	}
	repo := workRepo{root: root, file: "AGENTS.md"}
	agents, claude := filepath.Join(root, "AGENTS.md"), filepath.Join(root, "CLAUDE.md")
	if !isFile(agents) && isFile(claude) {
		repo.file = "CLAUDE.md"
	}
	for _, p := range []string{agents, claude} {
		b, _ := os.ReadFile(p)
		repo.text += string(b) + "\n"
	}
	return repo, true
}

func (w workRepo) hasSection() bool {
	return strings.Contains(w.text, blockStart) || sectionRE.MatchString(w.text)
}

// declared is the tracker the instructions name, "" for none.
func (w workRepo) declared() string {
	for _, backend := range []string{mirror.GitHub, mirror.AzureDevOps} {
		if strings.Contains(w.text, adapters[backend]) {
			return backend
		}
	}
	return ""
}

func (d *doctorDeps) repoHints(r *report, c checkup) {
	repo, ok := d.workRepo(c)
	if !ok {
		return
	}
	backend := c.backend()
	if backend == "" && c.dir == "" {
		backend = repo.declared()
	}
	if !repo.hasSection() {
		adapter := adapters[backend]
		if adapter == "" {
			adapter = "the TRACKER-*.md of your backend"
		}
		r.hint("no wayfinder section in "+repo.file,
			"Add a `## Wayfinder maps` section naming the backend, as in "+adapter+" of the wayfinder-maps skill,",
			"or run in a terminal: wayfinder-maps doctor --fix")
	}
	if backend == "" {
		return
	}
	if _, err := git(repo.root, "check-ignore", "-q", ".plan/x"); err != nil {
		r.hint(".plan/ is not in .gitignore", "Add a `.plan/` line to .gitignore: it caches the tracker, and each pull wipes it.")
	}
}

var ticketLabels = []string{"research", "prototype", "grilling", "task", "implement", "afk"}

func labelHint(r *report, repo string, b mirror.Backend) {
	l, ok := b.(interface{ Labels() ([]string, error) })
	if !ok {
		return
	}
	have, err := l.Labels()
	if err != nil {
		return
	}
	seen := map[string]bool{}
	for _, name := range have {
		seen[strings.ToLower(name)] = true
	}
	var missing []string
	for _, t := range ticketLabels {
		if !seen["wayfinder:"+t] {
			missing = append(missing, t)
		}
	}
	if len(missing) > 0 {
		r.hint("labels missing on "+repo,
			fmt.Sprintf(`for t in %s; do gh label create "wayfinder:$t" -R %s; done`, strings.Join(missing, " "), repo))
	}
}

var azureRemoteRE = regexp.MustCompile(`(?:dev\.azure\.com/([^/]+)/([^/]+)/_git/|ssh\.dev\.azure\.com:v3/([^/]+)/([^/]+)/|([A-Za-z0-9-]+)\.visualstudio\.com/(?:DefaultCollection/)?([^/]+)/_git/)`)

// guessBackend reads the backend and its repo from the origin remote.
func guessBackend(root string) (backend, repo string) {
	remote, err := git(root, "remote", "get-url", "origin")
	if err != nil {
		return markdownMaps, ""
	}
	if m := azureRemoteRE.FindStringSubmatch(remote); m != nil {
		org, project := m[1]+m[3]+m[5], m[2]+m[4]+m[6]
		if p, err := url.PathUnescape(project); err == nil {
			project = p
		}
		if repo, _, err := azpull.ParseProject(org + "/" + project); err == nil {
			return mirror.AzureDevOps, repo
		}
	}
	if repo, err := ghpull.ParseRepo(strings.TrimPrefix(remote, "ssh://git@")); err == nil {
		return mirror.GitHub, repo
	}
	return markdownMaps, ""
}

func block(backend, repo string) string {
	on := ""
	if repo != "" {
		on = " on `" + repo + "`"
	}
	follow := ": follow `" + adapters[backend] + "` in the wayfinder-maps skill.\n"
	var body string
	switch backend {
	case mirror.GitHub:
		body = "Maps are GitHub issues" + on + follow + "`.plan/` is a gitignored cache."
	case mirror.AzureDevOps:
		body = "Maps are Azure DevOps work items" + on + follow + "`.plan/` is a gitignored cache."
	default:
		body = "Maps are Markdown under `.plan/`" + follow + "`.plan/` is committed to git."
	}
	return blockStart + "\n<!-- Managed by `wayfinder-maps doctor --fix`: edits inside are overwritten. -->\n## Wayfinder maps\n\n" + body + "\n" + blockEnd
}
