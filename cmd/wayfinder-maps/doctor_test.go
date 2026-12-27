package main

import (
	"bytes"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/RamsesKools/wayfinder-maps/internal/azpull"
	"github.com/RamsesKools/wayfinder-maps/internal/ghpull"
)

// doc is a doctor run against fake tools and a temp home.
type doc struct {
	t          *testing.T
	home, repo string
	gh         ghpull.Runner
	noJQ       bool
}

func newDoc(t *testing.T) *doc {
	t.Helper()
	isolateConfig(t)
	for _, v := range []string{"GH_TOKEN", "GITHUB_TOKEN", "WAYFINDER_GH_ACCOUNT", "CLAUDE_CONFIG_DIR", "AZURE_CONFIG_DIR", "AZURE_EXTENSION_DIR", "AZURE_DEVOPS_EXT_PAT"} {
		t.Setenv(v, "")
	}
	d := &doc{t: t, home: t.TempDir(), repo: t.TempDir(), gh: fakeGH("2.94.0")}
	useAZ(t, signedInAZ)
	return d
}

func useAZ(t *testing.T, az azpull.Runner) {
	t.Helper()
	old := azRunner
	azRunner = az
	t.Cleanup(func() { azRunner = old })
}

// fakeGH is a signed-in gh of the given version.
func fakeGH(version string) ghpull.Runner {
	return func(_ string, args ...string) ([]byte, error) {
		switch cmd := strings.Join(args, " "); {
		case cmd == "--version":
			return []byte("gh version " + version + " (2026-01-01)\n"), nil
		case strings.HasPrefix(cmd, "auth status"):
			return []byte(`{"hosts":{"github.com":[{"state":"success","active":true,"login":"alice"}]}}`), nil
		}
		return nil, errBoom
	}
}

func signedInAZ(_ []string, args ...string) ([]byte, error) {
	switch args[0] {
	case "extension":
		return []byte("1.0.0\n"), nil
	case "account":
		return []byte("alice@example.com\n"), nil
	}
	return nil, errBoom
}

var missingGH ghpull.Runner = func(string, ...string) ([]byte, error) {
	return nil, &ghpull.GHError{Kind: ghpull.KindMissing}
}

var missingAZ azpull.Runner = func([]string, ...string) ([]byte, error) {
	return nil, azpull.Classify(azpull.ErrNotInstalled, "")
}

// run returns the exit code and everything printed.
func (d *doc) run(stdin string, tty bool, args ...string) (int, string) {
	d.t.Helper()
	var out bytes.Buffer
	code := doctor(args, doctorDeps{
		installDeps: installDeps{FS: testFS, Home: d.home, Stdin: strings.NewReader(stdin), Interactive: tty, Version: "v0.9.0", Now: time.Now},
		GH:          d.gh,
		Dir:         d.repo,
		LookPath: func(name string) (string, error) {
			if d.noJQ && name == "jq" {
				return "", exec.ErrNotFound
			}
			return name, nil
		},
	}, &out, &out)
	return code, out.String()
}

func (d *doc) installSkills(dir string) {
	d.t.Helper()
	if r := do(d.t, d.home, "", false, "--dir", dir); r.rc != 0 {
		d.t.Fatal(r.err)
	}
}

func want(t *testing.T, out string, parts ...string) {
	t.Helper()
	for _, p := range parts {
		if !strings.Contains(out, p) {
			t.Errorf("output lacks %q:\n%s", p, out)
		}
	}
}

func TestDoctorFailsOnMissingSkillsOnly(t *testing.T) {
	d := newDoc(t)
	d.gh, d.noJQ = missingGH, true
	useAZ(t, missingAZ)

	code, out := d.run("", false)

	if code != 1 {
		t.Errorf("code %d", code)
	}
	want(t, out, "fail  skills", "wayfinder-maps install-skill", "warn  gh is not installed", "warn  az is not installed", "warn  jq is not installed", "https://cli.github.com", "1 failure")
	if entries, _ := os.ReadDir(d.home); len(entries) != 0 {
		t.Errorf("home written: %v", entries)
	}
}

func TestDoctorPassesWithInstalledSkills(t *testing.T) {
	d := newDoc(t)
	d.installSkills(d.home + "/.agents/skills")

	code, out := d.run("", false)

	if code != 0 {
		t.Fatalf("code %d:\n%s", code, out)
	}
	want(t, out, "ok    skills in ~/.agents/skills", "ok    gh 2.94.0", "ok    gh signed in as alice", "ok    az", "ok    jq", "0 failures")
}

const ghMap = "https://github.com/acme/widgets/issues/10"
const azMap = "https://dev.azure.com/acme/widgets/_workitems/edit/10"

// readingGH is a signed-in gh that can read the map.
func readingGH(tokens *[]string) ghpull.Runner {
	base := fakeGH("2.94.0")
	return func(token string, args ...string) ([]byte, error) {
		switch cmd := strings.Join(args, " "); {
		case cmd == "api user --jq .login":
			return []byte("alice\n"), nil
		case strings.Contains(cmd, "/labels?"):
			return nil, nil
		case strings.HasPrefix(cmd, "auth token --user bob"):
			return []byte("tok-bob\n"), nil
		case strings.HasPrefix(cmd, "api graphql"):
			if tokens != nil {
				*tokens = append(*tokens, token)
			}
			return []byte(`{"data":{"repository":{"issue":{"updatedAt":"x","subIssues":{"nodes":[]}}}}}`), nil
		}
		return base(token, args...)
	}
}

func readingAZ(env []string, args ...string) ([]byte, error) {
	if args[0] == "devops" {
		return []byte(`{"value":[{"id":10,"rev":1,"fields":{"System.TeamProject":"widgets"}}]}`), nil
	}
	return signedInAZ(env, args...)
}

func (d *doc) skills() *doc {
	d.installSkills(d.home + "/.claude/skills")
	return d
}

func TestDoctorGitHubMap(t *testing.T) {
	for _, tc := range []struct {
		name string
		gh   ghpull.Runner
		code int
		msg  string
	}{
		{"readable", readingGH(nil), 0, "ok    map readable"},
		{"gh missing", missingGH, 1, "fail  gh is not installed"},
		{"gh old", func(tok string, args ...string) ([]byte, error) {
			if args[0] == "--version" {
				return []byte("gh version 2.93.1 (x)\n"), nil
			}
			return readingGH(nil)(tok, args...)
		}, 1, "fail  gh 2.93.1 is older than 2.94"},
		{"signed out", func(_ string, args ...string) ([]byte, error) {
			switch args[0] {
			case "--version":
				return []byte("gh version 2.94.0 (x)\n"), nil
			case "auth":
				return []byte(`{"hosts":{}}`), nil
			}
			return nil, &ghpull.GHError{Kind: ghpull.KindNoAuth}
		}, 1, "fail  gh is signed out"},
		{"unreadable", fakeGH("2.94.0"), 1, "fail  cannot read the map"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			d := newDoc(t).skills()
			d.gh, d.noJQ = tc.gh, true
			useAZ(t, missingAZ)
			code, out := d.run("", false, ghMap)
			if code != tc.code {
				t.Errorf("code %d, want %d", code, tc.code)
			}
			want(t, out, tc.msg, "warn  az is not installed", "warn  jq")
		})
	}
}

func TestDoctorAzureMap(t *testing.T) {
	for _, tc := range []struct {
		name string
		az   azpull.Runner
		noJQ bool
		code int
		msg  string
	}{
		{"readable", readingAZ, false, 0, "ok    map readable"},
		{"az missing", missingAZ, false, 1, "fail  az is not installed"},
		{"jq missing", readingAZ, true, 1, "fail  jq is not installed"},
		{"no extension", func(env []string, args ...string) ([]byte, error) {
			if args[0] == "extension" {
				return nil, nil
			}
			return readingAZ(env, args...)
		}, false, 1, "az extension add --name azure-devops"},
		{"signed out", func(env []string, args ...string) ([]byte, error) {
			if args[0] == "account" {
				return nil, errBoom
			}
			return readingAZ(env, args...)
		}, false, 1, "fail  az is signed out"},
		{"unreadable", signedInAZ, false, 1, "fail  cannot read the map"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			d := newDoc(t).skills()
			d.gh, d.noJQ = missingGH, tc.noJQ
			useAZ(t, tc.az)
			code, out := d.run("", false, azMap)
			if code != tc.code {
				t.Errorf("code %d, want %d", code, tc.code)
			}
			want(t, out, tc.msg, "warn  gh is not installed")
		})
	}
}

func writeFile(t *testing.T, path, body string) {
	t.Helper()
	os.MkdirAll(filepath.Dir(path), 0o755)
	if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
}

func mapDir(t *testing.T, root string) string {
	t.Helper()
	dir := filepath.Join(root, ".plan", "demo")
	writeFile(t, filepath.Join(dir, "map.md"), "# Demo\n")
	os.MkdirAll(filepath.Join(dir, "tickets"), 0o755)
	return dir
}

func TestDoctorLocalDir(t *testing.T) {
	d := newDoc(t).skills()
	d.gh = missingGH
	mapDir(t, d.repo)

	code, out := d.run("", false, ".plan/demo")
	if code != 0 {
		t.Errorf("code %d", code)
	}
	want(t, out, "ok    map dir", "warn  gh is not installed")

	code, out = d.run("", false, "nowhere")
	if code != 1 {
		t.Errorf("code %d", code)
	}
	want(t, out, "fail  invalid map dir")
}

func TestDoctorMirroredDirChecksTheTrackerWithItsSignIn(t *testing.T) {
	d := newDoc(t).skills()
	var tokens []string
	d.gh = readingGH(&tokens)
	dir := mapDir(t, d.repo)
	writeFile(t, filepath.Join(dir, ".source.json"), `{"repo":"acme/widgets","map":10,"auth":"gh","account":"bob"}`)

	code, out := d.run("", false, dir)

	if code != 0 {
		t.Errorf("code %d", code)
	}
	want(t, out, "agents write there", "ok    gh signed in as bob", "ok    map readable")
	if len(tokens) == 0 || tokens[0] != "tok-bob" {
		t.Errorf("tokens %q", tokens)
	}

	d.gh = missingGH
	if code, out := d.run("", false, dir); code != 1 {
		t.Errorf("code %d:\n%s", code, out)
	}
}

func TestDoctorChecksTheSavedAzFolders(t *testing.T) {
	d := newDoc(t).skills()
	folder := t.TempDir()
	t.Setenv("AZURE_CONFIG_DIR", folder)
	var seen []string
	useAZ(t, func(env []string, args ...string) ([]byte, error) {
		if args[0] == "account" {
			seen = env
		}
		return readingAZ(env, args...)
	})
	dir := mapDir(t, d.repo)
	writeFile(t, filepath.Join(dir, ".source.json"), `{"backend":"azure-devops","repo":"acme/widgets","map":10,"auth":"az","azureConfigDir":`+strconv.Quote(folder)+`}`)

	code, out := d.run("", false, dir)

	if code != 0 || !slices.Contains(seen, "AZURE_CONFIG_DIR="+folder) {
		t.Errorf("code %d, env %q:\n%s", code, seen, out)
	}
	trust, _ := os.UserConfigDir()
	if has(trust, "wayfinder-maps", "azure-folders.json") {
		t.Error("read-only run remembered the folder")
	}
}

func TestDoctorUsage(t *testing.T) {
	for _, args := range [][]string{
		{"--nope"},
		{"a", "b"},
		{"https://github.com/acme/widgets"},
		{"https://dev.azure.com/acme/widgets"},
	} {
		if code, out := newDoc(t).run("", false, args...); code != 2 {
			t.Errorf("%q: code %d:\n%s", args, code, out)
		}
	}
}

func TestDoctorSavedEnvSignInWithoutATokenIsNotASignIn(t *testing.T) {
	d := newDoc(t).skills()
	d.gh = func(_ string, args ...string) ([]byte, error) {
		switch args[0] {
		case "--version":
			return []byte("gh version 2.94.0 (x)\n"), nil
		case "auth":
			return []byte(`{"hosts":{}}`), nil
		}
		return nil, &ghpull.GHError{Kind: ghpull.KindNoAuth}
	}
	dir := mapDir(t, d.repo)
	writeFile(t, filepath.Join(dir, ".source.json"), `{"repo":"acme/widgets","map":10,"auth":"env"}`)

	code, out := d.run("", false, dir)

	if code != 1 {
		t.Errorf("code %d", code)
	}
	want(t, out, "fail  gh is signed out")
}
