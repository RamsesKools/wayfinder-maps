package main

import (
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"unicode"

	"github.com/RamsesKools/wayfinder-maps/internal/azpull"
	"github.com/RamsesKools/wayfinder-maps/internal/ghpull"
	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

type doctorDeps struct {
	installDeps
	GH       ghpull.Runner
	LookPath func(string) (string, error)
	// Dir is the working dir.
	Dir string
}

type report struct {
	w               io.Writer
	fails, warnings int
	// noSkills and outdated are what --fix can install.
	noSkills bool
	outdated []string
}

func (r *report) line(level, msg string, more []string) {
	fmt.Fprintf(r.w, "%-5s %s\n", level, printable(msg))
	for _, m := range more {
		fmt.Fprintf(r.w, "        %s\n", strings.ReplaceAll(printable(m), "\n", "\n        "))
	}
}

// printable drops control characters: messages quote files that came with a repo.
func printable(s string) string {
	return strings.Map(func(c rune) rune {
		if unicode.IsControl(c) && c != '\n' && c != '\t' {
			return -1
		}
		return c
	}, s)
}

func (r *report) ok(msg string)                   { r.line("ok", msg, nil) }
func (r *report) hint(msg string, more ...string) { r.line("hint", msg, more) }

// problem is a failure when the run needs what broke, else a warning.
func (r *report) problem(needed bool, msg string, more ...string) {
	level := "warn"
	if needed {
		level = "fail"
		r.fails++
	} else {
		r.warnings++
	}
	r.line(level, msg, more)
}

func plural(n int, word string) string {
	if n == 1 {
		return "1 " + word
	}
	return strconv.Itoa(n) + " " + word + "s"
}

func doctorCmd(args []string, stdout, stderr io.Writer) int {
	install, err := systemInstallDeps()
	cwd, werr := os.Getwd()
	if err = errors.Join(err, werr); err != nil {
		fmt.Fprintf(stderr, "wayfinder-maps doctor: %v\n", err)
		return 2
	}
	return doctor(args, doctorDeps{installDeps: install, GH: ghpull.GH, LookPath: exec.LookPath, Dir: cwd}, stdout, stderr)
}

const doctorUsage = "usage: wayfinder-maps doctor [--fix] [map URL | dir]"

// checkup is what one run is about: a tracker map, a map dir, both or neither.
type checkup struct {
	src      *mirror.Source
	dir      string
	mirrored bool
	// bad says why a .source.json cannot be used.
	bad string
}

// validRepo reports whether repo is exactly a name of that tracker.
func validRepo(backend, repo string) bool {
	switch backend {
	case mirror.GitHub:
		r, err := ghpull.ParseRepo(repo)
		return err == nil && r == repo
	case mirror.AzureDevOps:
		r, _, err := azpull.ParseProject(repo)
		return err == nil && r == repo && !strings.Contains(repo, "`")
	}
	return false
}

func (c checkup) backend() string {
	if c.src == nil {
		return ""
	}
	return c.src.Backend
}

func parseCheckup(arg, cwd string) (checkup, error) {
	var c checkup
	if arg == "" {
		return c, nil
	}
	src, azure, err := azpull.ParseMapRef(arg)
	switch {
	case azure:
		if err == nil && src.Map == 0 {
			err = fmt.Errorf("%q is a project, not a map work item", arg)
		}
		c.src = &src
		return c, err
	case strings.Contains(arg, "://") || strings.HasPrefix(arg, "github.com/") || strings.HasPrefix(arg, "www.github.com/"):
		repo, num, err := ghpull.ParseMapRef(arg)
		if err == nil && num == 0 {
			err = fmt.Errorf("%q is a repo, not a map issue", arg)
		}
		c.src = &mirror.Source{Backend: mirror.GitHub, Repo: repo, Map: num}
		return c, err
	}
	c.dir = arg
	if !filepath.IsAbs(arg) {
		c.dir = filepath.Join(cwd, arg)
	}
	if isFile(filepath.Join(c.dir, ".source.json")) {
		c.mirrored = true
		saved, ok := mirror.ReadSource(c.dir)
		switch {
		case !ok:
			c.bad = "unreadable .source.json. Pull the map again"
		case adapters[saved.Backend] == "" || saved.Backend == markdownMaps:
			c.bad = fmt.Sprintf("this map was pulled from %q, which this version cannot read. %s", saved.Backend, updateAdvice())
		case !validRepo(saved.Backend, saved.Repo):
			c.bad = fmt.Sprintf("bad repo %q in .source.json. Pull the map again", saved.Repo)
		default:
			c.src = &saved
		}
	}
	return c, nil
}

func doctor(args []string, d doctorDeps, stdout, stderr io.Writer) int {
	arg, fix := "", false
	for _, a := range args {
		if a == "--fix" {
			fix = true
			continue
		}
		if strings.HasPrefix(a, "-") || arg != "" {
			fmt.Fprintln(stderr, doctorUsage)
			return 2
		}
		arg = a
	}
	c, err := parseCheckup(arg, d.Dir)
	if err != nil {
		fmt.Fprintf(stderr, "wayfinder-maps doctor: %v\n%s\n", err, doctorUsage)
		return 2
	}
	if fix && !d.Interactive {
		fmt.Fprintln(stderr, "wayfinder-maps doctor: --fix asks before each fix, so it needs a terminal")
		return 2
	}
	found := d.diagnose(c, stdout)
	if fix && d.fix(c, found, stdout, stderr) {
		fmt.Fprintln(stdout, "\nChecking again.")
		found = d.diagnose(c, stdout)
	}
	if found.fails > 0 {
		return 1
	}
	return 0
}

// diagnose prints the report.
func (d *doctorDeps) diagnose(c checkup, w io.Writer) *report {
	r := &report{w: w}
	d.checkDir(r, c)
	gh, ghReady := d.checkGH(r, c)
	az, azReady := d.checkAZ(r, c)
	switch {
	case c.backend() == mirror.GitHub && ghReady:
		if checkReadable(r, gh) {
			d.styleHints(r, c, gh)
		}
	case c.backend() == mirror.AzureDevOps && azReady:
		if checkReadable(r, az) {
			d.styleHints(r, c, az)
		}
	}
	d.checkSkills(r, c)
	d.repoHints(r, c)
	fmt.Fprintf(w, "\n%s, %s\n", plural(r.fails, "failure"), plural(r.warnings, "warning"))
	return r
}

func (d *doctorDeps) checkDir(r *report, c checkup) {
	if c.dir == "" {
		return
	}
	if _, err := wayfinder.Load(c.dir); err != nil {
		r.problem(true, "invalid map dir", err.Error())
	} else {
		r.ok("map dir " + tilde(c.dir, d.Home))
	}
	switch {
	case c.bad != "":
		r.problem(true, c.bad)
	case c.mirrored:
		r.line("note", "mirrored dir: also checking the tracker, because agents write there", nil)
	}
}

func checkReadable(r *report, b mirror.Backend) bool {
	if _, err := b.Stamp(); err != nil {
		r.problem(true, "cannot read the map", err.Error())
		return false
	}
	r.ok("map readable")
	return true
}

const (
	ghInstall = "Install it from https://cli.github.com"
	azInstall = "Install it from https://learn.microsoft.com/cli/azure/install-azure-cli"
	jqInstall = "Install it from https://jqlang.org/download"
	ghMinimum = 94
)

// checkGH returns the signed-in backend of a GitHub map, when it can be read.
func (d *doctorDeps) checkGH(r *report, c checkup) (mirror.Backend, bool) {
	needed := c.backend() == mirror.GitHub
	st := ghpull.GetStatus(d.GH)
	if !st.Installed {
		r.problem(needed, "gh is not installed", ghInstall)
		return nil, false
	}
	d.checkGHVersion(r, needed)
	var b mirror.Backend
	signedIn, account := st.LoggedIn, st.Account
	if needed {
		var err error
		if b, err = connector(d.GH, io.Discard, false)(*c.src, ""); err != nil {
			r.problem(true, "gh is signed out", err.Error())
			return nil, false
		}
		if src := b.Source(); src.Auth == "env" && os.Getenv("GH_TOKEN")+os.Getenv("GITHUB_TOKEN") != "" {
			signedIn, account = true, ""
		} else if src.Auth == "gh" && src.Account != "" {
			signedIn, account = true, src.Account
		}
	}
	if !signedIn {
		r.problem(needed, "gh is signed out", "Run: gh auth login")
		return nil, false
	}
	if account == "" {
		r.ok("gh uses the GH_TOKEN/GITHUB_TOKEN token")
	} else {
		r.ok("gh signed in as " + account)
	}
	return b, b != nil
}

func (d *doctorDeps) checkGHVersion(r *report, needed bool) {
	out, _ := d.GH("", "--version")
	m := ghVersionRE.FindStringSubmatch(string(out))
	if m == nil {
		r.problem(false, "cannot tell the gh version")
		return
	}
	major, _ := strconv.Atoi(m[2])
	minor, _ := strconv.Atoi(m[3])
	if major < 2 || major == 2 && minor < ghMinimum {
		r.problem(needed, fmt.Sprintf("gh %s is older than 2.%d", m[1], ghMinimum), "Upgrade it: https://cli.github.com")
		return
	}
	r.ok("gh " + m[1])
}

var ghVersionRE = regexp.MustCompile(`gh version ((\d+)\.(\d+)[^ \n]*)`)

// shellQuote keeps a pasted command from expanding s.
func shellQuote(s string) string { return "'" + strings.ReplaceAll(s, "'", `'\''`) + "'" }

// checkAZ returns the backend of an Azure DevOps map, when it can be read.
func (d *doctorDeps) checkAZ(r *report, c checkup) (mirror.Backend, bool) {
	needed := c.backend() == mirror.AzureDevOps
	var b mirror.Backend
	var env []string
	var connectErr error
	if needed {
		b, connectErr = connector(d.GH, io.Discard, false)(*c.src, "")
	}
	if e, ok := b.(interface{ Env() []string }); ok {
		env = e.Env()
	} else {
		env = azureEnv()
	}
	// Only az extension needs the extensions folder; a login needs the config folder alone.
	folders, login := "", ""
	for _, kv := range env {
		name, dir, _ := strings.Cut(kv, "=")
		set := name + "=" + shellQuote(dir) + " "
		folders += set
		if name == azpull.ConfigDirVar {
			login += set
		}
	}
	// Connect fails on the map itself, and then env is not the one it would use.
	if connectErr != nil {
		r.problem(true, "cannot read the map", connectErr.Error())
	}
	st := azpull.GetStatus(azRunner, env, os.Getenv)
	ready := st.Installed && st.Extension && st.LoggedIn
	switch {
	case !st.Installed:
		r.problem(needed, "az is not installed", azInstall)
	case connectErr != nil:
		r.ok("az")
	default:
		r.ok("az")
		if st.Extension {
			r.ok("az extension azure-devops")
		} else {
			r.problem(needed, "the az extension azure-devops is missing", "Run: "+folders+"az extension add --name azure-devops")
		}
		if st.LoggedIn {
			r.ok(strings.TrimSpace("az signed in " + st.Account))
		} else {
			r.problem(needed, "az is signed out", "Run: "+login+"az login --allow-no-subscriptions")
		}
	}
	if _, err := d.LookPath("jq"); err != nil {
		r.problem(needed, "jq is not installed", jqInstall)
	} else {
		r.ok("jq")
	}
	return b, b != nil && ready
}
