package main

import (
	"io/fs"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/ghpull"
	"github.com/RamsesKools/wayfinder-maps/skills"
)

// styledGH is a readingGH whose map item has the given body.
func styledGH(body string) ghpull.Runner {
	return func(token string, args ...string) ([]byte, error) {
		if strings.Join(args, " ") == "api repos/acme/widgets/issues/10" {
			return []byte(`{"body":"` + body + `","labels":[]}`), nil
		}
		return readingGH(nil)(token, args...)
	}
}

func TestDoctorFixWritesTheMapStyleAndKeepsIt(t *testing.T) {
	d := newDoc(t).skills().gitRepo("git@github.com:acme/widgets.git")

	// the block, the backend, the style
	_, out := d.run("y\n\nno-labels\n", true, "--fix")

	want(t, out, "labels or no-labels?")
	got := d.read("AGENTS.md")
	want(t, got, "Map style for new maps: no-labels. A map's own mark overrides this.\n<!-- wayfinder-maps:end -->")

	// Regenerating the block keeps the style, without asking again.
	writeFile(t, filepath.Join(d.repo, "AGENTS.md"), strings.Replace(got, "gitignored", "old", 1))
	_, out = d.run("y\n", true, "--fix")
	if now := d.read("AGENTS.md"); now != got || strings.Contains(out, "no-labels?") {
		t.Errorf("block:\n%s\n%s", now, out)
	}
}

func TestDoctorFixAsksAStyleForABlockWithout(t *testing.T) {
	d := newDoc(t).skills().gitRepo("git@github.com:acme/widgets.git")
	writeFile(t, filepath.Join(d.repo, "AGENTS.md"), block("github", "acme/widgets", "")+"\n")

	d.run("y\n\n", true, "--fix")

	want(t, d.read("AGENTS.md"), "Map style for new maps: labels.")
}

func TestDoctorFixWritesNothingOnAnUnknownStyle(t *testing.T) {
	d := newDoc(t).skills().gitRepo("git@github.com:acme/widgets.git")
	text := block("github", "acme/widgets", "") + "\n"
	writeFile(t, filepath.Join(d.repo, "AGENTS.md"), text)

	_, out := d.run("y\nnone\n", true, "--fix")

	want(t, out, `unknown map style "none", nothing written`)
	if got := d.read("AGENTS.md"); got != text {
		t.Errorf("AGENTS.md changed:\n%s", got)
	}
}

func TestStyleIsReadWithBackticks(t *testing.T) {
	if got := (workRepo{text: "Map style for new maps: `no-labels`."}).style(); got != "no-labels" {
		t.Errorf("style = %q", got)
	}
}

func TestDoctorHintsAMapThatDiffersFromTheRepo(t *testing.T) {
	d := newDoc(t).skills().gitRepo("")
	writeFile(t, filepath.Join(d.repo, "AGENTS.md"), block("github", "acme/widgets", "no-labels")+"\n")
	writeFile(t, filepath.Join(d.repo, ".gitignore"), ".plan/\n")

	d.gh = styledGH("Wayfinder: map, no-labels")
	if _, out := d.run("", false, ghMap); strings.Contains(out, "hint") {
		t.Errorf("label-free map in a label-free repo:\n%s", out)
	}
	d.gh = styledGH("Wayfinder: map")
	code, out := d.run("", false, ghMap)
	want(t, out, "hint  this map is labels, new maps in this repo are no-labels", `gh label create "wayfinder:$t"`, "implement afk hitl map;", "0 failures, 0 warnings")
	if code != 0 {
		t.Errorf("code %d", code)
	}
}

// The adapter lists what its sourced file defines.
func TestAzureAdapterFunctionsAreInTheFile(t *testing.T) {
	read := func(name string) string {
		b, err := fs.ReadFile(skills.FS, "wayfinder-maps/"+name)
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	defined := regexp.MustCompile(`(?m)^(\w+)\(\)`).FindAllStringSubmatch(read("azure-devops.sh"), -1)
	listed := regexp.MustCompile("(?m)^\\| `(\\w+) <").FindAllStringSubmatch(read("TRACKER-AZURE-DEVOPS.md"), -1)
	if len(defined) == 0 || len(defined) != len(listed) {
		t.Fatalf("%d functions defined, %d listed", len(defined), len(listed))
	}
	for i := range defined {
		if defined[i][1] != listed[i][1] {
			t.Errorf("defined %s, listed %s", defined[i][1], listed[i][1])
		}
	}
}
