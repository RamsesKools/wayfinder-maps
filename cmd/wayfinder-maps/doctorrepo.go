package main

import (
	"cmp"
	"errors"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/ghpull"
	"github.com/RamsesKools/wayfinder-maps/internal/marks"
	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

const (
	blockStart   = "<!-- wayfinder-maps:start -->"
	blockEnd     = "<!-- wayfinder-maps:end -->"
	markdownMaps = "markdown"
)

var (
	startRE   = regexp.MustCompile(`(?m)^` + blockStart + `[ \t\r]*$`)
	endRE     = regexp.MustCompile(`(?m)^` + blockEnd + `[ \t\r]*$`)
	sectionRE = regexp.MustCompile(`(?m)^## Wayfinder maps\s*$`)
	styleRE   = regexp.MustCompile("Map style for new maps: `?(no-labels|labels)\\b")
	blockOnRE = regexp.MustCompile("on `([^`]+)`")
)

var adapters = map[string]string{
	mirror.GitHub:      "TRACKER-GITHUB.md",
	mirror.AzureDevOps: "TRACKER-AZURE-DEVOPS.md",
	markdownMaps:       "TRACKER-MARKDOWN.md",
}

// findBlock is the managed block in text, "" for none. Markers count only on
// their own line, so a mention or a stray start never widens the block.
func findBlock(text string) string {
	for _, end := range endRE.FindAllStringIndex(text, -1) {
		if starts := startRE.FindAllStringIndex(text[:end[0]], -1); len(starts) > 0 {
			return text[starts[len(starts)-1][0] : end[0]+len(blockEnd)]
		}
	}
	return ""
}

// workRepo is the git repo a run is about, and its agent instructions.
type workRepo struct {
	root string
	// file is where the block goes: AGENTS.md, or CLAUDE.md if only that exists.
	file string
	// text is AGENTS.md and CLAUDE.md together.
	text string
	// unclosed are the files with a start marker and no whole block.
	unclosed []string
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
		if startRE.Match(b) && findBlock(string(b)) == "" {
			repo.unclosed = append(repo.unclosed, filepath.Base(p))
		}
		repo.text += string(b) + "\n"
	}
	return repo, true
}

func (w workRepo) hasSection() bool {
	return startRE.MatchString(w.text) || sectionRE.MatchString(w.text)
}

// style is the map style the instructions set for new maps, "" for none.
func (w workRepo) style() string {
	if m := styleRE.FindStringSubmatch(w.text); m != nil {
		return m[1]
	}
	return ""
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
	for _, file := range repo.unclosed {
		r.hint(file+" has a wayfinder start marker without an end", "Add "+blockEnd+" after the block.")
	}
	if !repo.hasSection() {
		adapter := adapters[backend]
		if adapter == "" {
			adapter = "your backend's TRACKER-*.md"
		}
		r.hint("no wayfinder section in "+repo.file,
			"Add a `## Wayfinder maps` section naming the backend, as in "+adapter+" of the wayfinder-maps skill,",
			"or run in a terminal: wayfinder-maps doctor --fix")
	}
	if backend == "" {
		return
	}
	if ignored(repo.root) {
		return
	}
	line := "Add a `.plan/` line to .gitignore"
	if info, err := os.Lstat(filepath.Join(repo.root, ".plan")); err == nil && info.Mode()&os.ModeSymlink != 0 {
		line = "Add a `.plan` line to .gitignore (no slash: it is a symlink)"
	}
	r.hint(".plan/ is not in .gitignore", line+": it caches the tracker, and each pull wipes it.")
}

// ignored is false only when git says so: it cannot look beyond a symlinked .plan.
func ignored(root string) bool {
	for _, path := range []string{".plan/x", ".plan"} {
		_, err := git(root, "check-ignore", "-q", path)
		var exit *exec.ExitError
		if !errors.As(err, &exit) || exit.ExitCode() == 1 {
			return err == nil
		}
	}
	return true
}

var wayfinderLabels = []string{"research", "prototype", "grilling", "task", "implement", "afk", "hitl", "map"}

// styleHints compares the map's own mark with the repo's default, and checks
// the labels a labels map needs.
func (d *doctorDeps) styleHints(r *report, c checkup, b mirror.Backend) {
	var mark, def string
	if s, ok := b.(interface{ Style() (string, error) }); ok {
		mark, _ = s.Style()
	}
	if repo, ok := d.workRepo(c); ok && repo.hasSection() {
		if def = repo.style(); def == "" {
			def = marks.Labels
		}
	}
	if mark != "" && def != "" && mark != def {
		r.hint("this map is "+mark+", new maps in this repo are "+def, "Fine if that is intended: a map's own mark wins.")
	}
	if cmp.Or(mark, def) != marks.NoLabels && c.backend() == mirror.GitHub {
		labelHint(r, b.Source().Repo, b)
	}
}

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
	for _, t := range wayfinderLabels {
		if !seen["wayfinder:"+t] {
			missing = append(missing, t)
		}
	}
	if len(missing) > 0 {
		r.hint("labels missing on "+repo,
			fmt.Sprintf(`for t in %s; do gh label create "wayfinder:$t" -R %s; done`, strings.Join(missing, " "), repo))
	}
}

var (
	// Each form captures the organization, then the project.
	azureRemoteREs = []*regexp.Regexp{
		regexp.MustCompile(`dev\.azure\.com/([^/]+)/(?:([^/]+)/)?_git/([^/]+)`),
		regexp.MustCompile(`(?:ssh\.dev\.azure\.com|vs-ssh\.visualstudio\.com):v3/([^/]+)/([^/]+)/([^/]+)`),
		regexp.MustCompile(`([A-Za-z0-9-]+)\.visualstudio\.com/(?:DefaultCollection/)?(?:([^/]+)/)?_git/([^/]+)`),
	}
	remoteUserRE = regexp.MustCompile(`^(https?|ssh)://([^/@]*@)?`)
	githubPortRE = regexp.MustCompile(`^github\.com:\d+/`)
)

// guessBackend reads the backend and its repo from the origin remote.
func guessBackend(root string) (backend, repo string) {
	remote, err := git(root, "remote", "get-url", "origin")
	if err != nil {
		return markdownMaps, ""
	}
	for _, re := range azureRemoteREs {
		m := re.FindStringSubmatch(remote)
		if m == nil {
			continue
		}
		project := m[2]
		// A project's default repo leaves the project out of its URL.
		if project == "" {
			project = m[3]
		}
		if p, err := url.PathUnescape(project); err == nil {
			project = p
		}
		if repo := m[1] + "/" + project; validRepo(mirror.AzureDevOps, repo) {
			return mirror.AzureDevOps, repo
		}
		return markdownMaps, ""
	}
	// A local path would read as owner/repo.
	if strings.HasPrefix(remote, "/") || strings.HasPrefix(remote, ".") {
		return markdownMaps, ""
	}
	bare := githubPortRE.ReplaceAllString(remoteUserRE.ReplaceAllString(remote, ""), "github.com/")
	if repo, err := ghpull.ParseRepo(bare); err == nil {
		return mirror.GitHub, repo
	}
	return markdownMaps, ""
}

func block(backend, repo, style string) string {
	on := ""
	if validRepo(backend, repo) {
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
	if style != "" && backend != markdownMaps {
		body += "\nMap style for new maps: " + style + ". A map's own mark overrides this."
	}
	return blockStart + "\n<!-- Managed by `wayfinder-maps doctor --fix`: keep your own lines below the end marker. -->\n## Wayfinder maps\n\n" + body + "\n" + blockEnd
}
