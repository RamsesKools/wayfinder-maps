package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

func (d *doc) git(args ...string) {
	d.t.Helper()
	if out, err := exec.Command("git", append([]string{"-C", d.repo}, args...)...).CombinedOutput(); err != nil {
		d.t.Fatalf("git %v: %s", args, out)
	}
}

func (d *doc) gitRepo(remote string) *doc {
	d.git("init", "-q")
	if remote != "" {
		d.git("remote", "add", "origin", remote)
	}
	return d
}

func (d *doc) read(name string) string {
	b, _ := os.ReadFile(filepath.Join(d.repo, name))
	return string(b)
}

func TestDoctorFindsSkillsCopiedByHandWithoutALock(t *testing.T) {
	d := newDoc(t)
	for _, name := range coreSkills {
		writeFile(t, filepath.Join(d.home, ".copilot", "skills", name, "SKILL.md"), "x")
	}
	code, out := d.run("", false)
	if code != 0 {
		t.Errorf("code %d", code)
	}
	want(t, out, "ok    skills in ~/.copilot/skills")
}

func TestDoctorWarnsOnOutdatedSkills(t *testing.T) {
	d := newDoc(t).skills()
	old := testFS["research/SKILL.md"].Data
	testFS["research/SKILL.md"].Data = []byte("---\nname: research\n---\nnewer\n")
	t.Cleanup(func() { testFS["research/SKILL.md"].Data = old })

	code, out := d.run("", false)

	if code != 0 {
		t.Errorf("code %d", code)
	}
	want(t, out, "warn  skills in ~/.claude/skills are outdated", "wayfinder-maps install-skill")
}

func TestDoctorFindsTheClaudeCodePlugin(t *testing.T) {
	d := newDoc(t)
	cfg := filepath.Join(d.home, ".claude")
	install := filepath.Join(cfg, "plugins", "cache", "w")
	for _, name := range coreSkills {
		writeFile(t, filepath.Join(install, "skills", name, "SKILL.md"), "x")
	}
	writeFile(t, filepath.Join(cfg, "plugins", "installed_plugins.json"),
		`{"version":2,"plugins":{"wayfinder-maps@wayfinder-maps":[{"scope":"user","installPath":`+strconv.Quote(install)+`,"version":"0.8.0"}]}}`)

	code, out := d.run("", false)
	if code != 0 {
		t.Errorf("code %d", code)
	}
	want(t, out, "ok    skills from the Claude Code plugin", "warn  the Claude Code plugin is 0.8.0")

	writeFile(t, filepath.Join(cfg, "settings.json"), `{"enabledPlugins":{"wayfinder-maps@wayfinder-maps":false}}`)
	if code, out := d.run("", false); code != 1 {
		t.Errorf("disabled plugin: code %d:\n%s", code, out)
	}
}

func TestDoctorHints(t *testing.T) {
	d := newDoc(t).skills().gitRepo("")
	d.gh = readingGH(nil)

	code, out := d.run("", false, ghMap)

	if code != 0 {
		t.Errorf("code %d", code)
	}
	want(t, out, "hint  no wayfinder section in AGENTS.md", "TRACKER-GITHUB.md", "hint  .plan/ is not in .gitignore",
		`gh label create "wayfinder:$t" -R acme/widgets`, "research prototype grilling task implement afk hitl map", "0 failures, 0 warnings")
	if d.read("AGENTS.md") != "" {
		t.Error("read-only run wrote AGENTS.md")
	}

	writeFile(t, filepath.Join(d.repo, "CLAUDE.md"), "## Wayfinder maps\n\nfollow TRACKER-GITHUB.md\n")
	writeFile(t, filepath.Join(d.repo, ".gitignore"), ".plan/\n")
	d.gh = func(token string, args ...string) ([]byte, error) {
		if strings.Contains(strings.Join(args, " "), "labels") {
			return []byte("wayfinder:research\nwayfinder:prototype\nwayfinder:grilling\nwayfinder:task\nwayfinder:implement\nwayfinder:afk\nwayfinder:hitl\nwayfinder:map\n"), nil
		}
		return readingGH(nil)(token, args...)
	}
	if _, out := d.run("", false, ghMap); strings.Contains(out, "hint") {
		t.Errorf("hints left:\n%s", out)
	}
}

func TestDoctorFixNeedsATerminal(t *testing.T) {
	d := newDoc(t)
	if code, out := d.run("", false, "--fix"); code != 2 || !strings.Contains(out, "terminal") {
		t.Errorf("code %d:\n%s", code, out)
	}
}

func TestDoctorFixAsksFirst(t *testing.T) {
	d := newDoc(t).gitRepo("")

	code, out := d.run("n\nn\nn\nn\n", true, "--fix")

	if code != 1 || d.read("AGENTS.md") != "" || has(d.home, ".claude") {
		t.Errorf("code %d:\n%s", code, out)
	}
}

func TestDoctorFixInstallsSkillsAndWritesTheBlock(t *testing.T) {
	d := newDoc(t).gitRepo("git@github.com:acme/widgets.git")

	// three skill dirs, the block, the backend, the map style
	code, out := d.run("y\ny\ny\ny\n\n\n", true, "--fix")

	if code != 0 || !has(d.home, ".claude", "skills", "wayfinder-maps") {
		t.Fatalf("code %d:\n%s", code, out)
	}
	got := d.read("AGENTS.md")
	want(t, got, "<!-- wayfinder-maps:start -->", "<!-- wayfinder-maps:end -->", "Managed by",
		"Maps are GitHub issues on `acme/widgets`", "TRACKER-GITHUB.md", "`.plan/` is a gitignored cache.")

	if _, out := d.run("", true, "--fix"); strings.Contains(out, "?") {
		t.Errorf("asked again:\n%s", out)
	}
}

func TestDoctorFixBlockGoesInCLAUDEAndKeepsTheRest(t *testing.T) {
	d := newDoc(t).skills().gitRepo("https://org@dev.azure.com/org/My%20Proj/_git/app")
	writeFile(t, filepath.Join(d.repo, "CLAUDE.md"), "# Rules\n")

	d.run("y\n\n\n", true, "--fix")

	got := d.read("CLAUDE.md")
	want(t, got, "# Rules\n\n<!-- wayfinder-maps:start -->", "Azure DevOps work items", "`org/My Proj`", "TRACKER-AZURE-DEVOPS.md")
	if has(d.repo, "AGENTS.md") {
		t.Error("AGENTS.md created")
	}

	// A stale block is rewritten in place.
	writeFile(t, filepath.Join(d.repo, "CLAUDE.md"), strings.Replace(got, "gitignored", "old", 1)+"\n- map list\n")
	d.run("y\n", true, "--fix")
	if now := d.read("CLAUDE.md"); now != got+"\n- map list\n" {
		t.Errorf("block:\n%s", now)
	}
}

func TestDoctorFixBackendCanBeOverridden(t *testing.T) {
	d := newDoc(t).skills().gitRepo("git@github.com:acme/widgets.git")

	d.run("y\nmarkdown\n", true, "--fix")

	want(t, d.read("AGENTS.md"), "TRACKER-MARKDOWN.md", "`.plan/` is committed")
}

func TestDoctorFixKeepsTheBlocksBackend(t *testing.T) {
	d := newDoc(t).skills().gitRepo("git@github.com:acme/widgets.git")
	d.gh = readingGH(nil)
	writeFile(t, filepath.Join(d.repo, "AGENTS.md"), block("github", "acme/widgets", "labels")+"\n")
	mapDir(t, d.repo)

	for _, arg := range []string{".plan/demo", "https://github.com/acme/other/issues/1"} {
		if _, out := d.run("y\n", true, "--fix", arg); strings.Contains(out, "block in AGENTS.md?") {
			t.Errorf("%s: offered to rewrite the block:\n%s", arg, out)
		}
	}
}
