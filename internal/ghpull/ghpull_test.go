package ghpull

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

// fakeGH serves canned gh responses from testdata/<scenario>/gh, the same
// files the old bash script was run against (via a fake gh on PATH) to
// produce the golden trees.
type fakeGH struct {
	t     *testing.T
	dir   string
	calls []call
	// accounts are the logged-in gh accounts; "" means gh api user fails.
	accounts map[string]bool
	login    string
}

type call struct {
	token string
	args  []string
}

func newFakeGH(t *testing.T, scenario string) *fakeGH {
	t.Helper()
	dir, err := filepath.Abs(filepath.Join("testdata", scenario, "gh"))
	if err != nil {
		t.Fatal(err)
	}
	login, _ := os.ReadFile(filepath.Join(dir, "user.txt"))
	return &fakeGH{t: t, dir: dir, login: strings.TrimSpace(string(login)), accounts: map[string]bool{"alice": true}}
}

func (f *fakeGH) run(token string, args ...string) ([]byte, error) {
	f.calls = append(f.calls, call{token, args})
	if len(args) >= 4 && args[0] == "auth" && args[1] == "token" {
		if !f.accounts[args[3]] {
			return nil, errors.New("no token found for " + args[3])
		}
		return []byte("tok-" + args[3] + "\n"), nil
	}
	vars := map[string]string{}
	endpoint := ""
	for i := 1; i < len(args); i++ {
		switch a := args[i]; {
		case a == "--jq":
			i++
		case a == "-f" || a == "-F":
			i++
			k, v, _ := strings.Cut(args[i], "=")
			vars[k] = v
		case !strings.HasPrefix(a, "-"):
			endpoint = a
		}
	}
	switch endpoint {
	case "user":
		if f.login == "" {
			return nil, errors.New("not logged in")
		}
		return []byte(f.login + "\n"), nil
	case "graphql":
		b, err := os.ReadFile(filepath.Join(f.dir, fixtureName(f.t, vars)))
		if err != nil {
			return nil, classify(args, errors.New("exit status 1"), "gh: Could not resolve to a node.")
		}
		return b, nil
	}
	if m := restCommentsRE.FindStringSubmatch(endpoint); m != nil {
		b, err := os.ReadFile(filepath.Join(f.dir, "comments__"+m[1]+".json"))
		if err != nil {
			return nil, classify(args, errors.New("exit status 1"), "gh: Not Found (HTTP 404)")
		}
		return b, nil
	}
	return nil, classify(args, errors.New("exit status 1"), "gh: Not Found (HTTP 404)")
}

var restCommentsRE = regexp.MustCompile(`^repos/acme/widgets/issues/(\d+)/comments\?per_page=100$`)

var operationRE = regexp.MustCompile(`^query Wayfinder(Map|Probe|More_(\w+))\(`)

// fixtureName maps a query to map__ or probe__<number>[__<cursor>].json, or
// more__<connection>__<issue id>__<cursor>.json.
func fixtureName(t *testing.T, vars map[string]string) string {
	m := operationRE.FindStringSubmatch(vars["query"])
	if m == nil {
		t.Fatalf("unknown query: %s", vars["query"])
	}
	if strings.HasPrefix(m[1], "More_") {
		return "more__" + m[2] + "__" + vars["id"] + "__" + vars["after"] + ".json"
	}
	if vars["owner"] != "acme" || vars["name"] != "widgets" {
		t.Errorf("wrong repo: %s/%s", vars["owner"], vars["name"])
	}
	name := strings.ToLower(m[1]) + "__" + vars["number"]
	if vars["after"] != "" {
		name += "__" + vars["after"]
	}
	return name + ".json"
}

func (f *fakeGH) puller(env map[string]string) (*testPuller, *bytes.Buffer, *bytes.Buffer) {
	var out, errw bytes.Buffer
	return &testPuller{Config{GH: f.run, Getenv: func(k string) string { return env[k] }, Stderr: &errw}, &out}, &out, &errw
}

// testPuller is a mirror.Puller on the GitHub backend.
type testPuller struct {
	Config
	stdout io.Writer
}

type Options struct {
	Repo     string
	Map      int
	Out      string
	Refresh  bool
	Account  string
	Progress func(Step)
}

type (
	Step   = mirror.Step
	Source = mirror.Source
	Error  = mirror.Error
)

var ReadSource = mirror.ReadSource

func (p *testPuller) mirrored(o Options) (*mirror.Puller, mirror.Options) {
	return &mirror.Puller{Connect: p.Connect, Stdout: p.stdout}, mirror.Options{
		Source: mirror.Source{Repo: o.Repo, Map: o.Map}, Out: o.Out, Refresh: o.Refresh, Account: o.Account, Progress: o.Progress,
	}
}

func (p *testPuller) Pull(o Options) error {
	m, mo := p.mirrored(o)
	return m.Pull(mo)
}

func (p *testPuller) PullIfChanged(o Options) (bool, error) {
	m, mo := p.mirrored(o)
	return m.PullIfChanged(mo)
}

func readTree(t *testing.T, root string) map[string]string {
	t.Helper()
	tree := map[string]string{}
	err := filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		b, err := os.ReadFile(p)
		rel, _ := filepath.Rel(root, p)
		tree[filepath.ToSlash(rel)] = string(b)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return tree
}

func assertTree(t *testing.T, got, want string) {
	t.Helper()
	g, w := readTree(t, got), readTree(t, want)
	for name, wb := range w {
		gb, ok := g[name]
		if !ok {
			t.Errorf("missing %s", name)
		} else if gb != wb {
			t.Errorf("%s differs\n--- got\n%s\n--- want\n%s", name, gb, wb)
		}
	}
	for name := range g {
		if _, ok := w[name]; !ok {
			t.Errorf("unexpected %s", name)
		}
	}
}

func golden(t *testing.T, scenario, name string) string {
	t.Helper()
	b, err := os.ReadFile(filepath.Join("testdata", scenario, name))
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func TestPullMatchesBashGolden(t *testing.T) {
	for _, tc := range []struct {
		scenario string
		mapNum   int
	}{{"full", 10}, {"sections", 30}} {
		t.Run(tc.scenario, func(t *testing.T) {
			f := newFakeGH(t, tc.scenario)
			p, stdout, stderr := f.puller(nil)
			out := filepath.Join(t.TempDir(), "out")
			if err := p.Pull(Options{Repo: "acme/widgets", Map: tc.mapNum, Out: out}); err != nil {
				t.Fatal(err)
			}
			assertTree(t, out, filepath.Join("testdata", tc.scenario, "golden"))
			if got, want := strings.ReplaceAll(stdout.String(), out, "OUT"), golden(t, tc.scenario, "stdout.golden"); got != want {
				t.Errorf("stdout\n--- got\n%s\n--- want\n%s", got, want)
			}
			if got, want := stderr.String(), golden(t, tc.scenario, "stderr.golden"); got != want {
				t.Errorf("stderr\n--- got\n%s\n--- want\n%s", got, want)
			}
		})
	}
}

func TestRefreshUsesRecordedAccount(t *testing.T) {
	f := newFakeGH(t, "full")
	p, _, _ := f.puller(nil)
	out := filepath.Join(t.TempDir(), "out")
	if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
		t.Fatal(err)
	}
	for _, c := range f.calls {
		if c.token != "" {
			t.Fatalf("first pull passed a token: %v", c)
		}
	}

	f.calls = nil
	if err := p.Pull(Options{Out: out, Refresh: true}); err != nil {
		t.Fatal(err)
	}
	if len(f.calls) < 2 || strings.Join(f.calls[0].args, " ") != "auth token --user alice" {
		t.Fatalf("refresh should look up alice's token first: %v", f.calls)
	}
	for _, c := range f.calls[1:] {
		if c.token != "tok-alice" {
			t.Errorf("call without alice's token: %v", c)
		}
	}
	assertTree(t, out, filepath.Join("testdata", "full", "golden"))
}

func TestRefreshAccountNotLoggedIn(t *testing.T) {
	f := newFakeGH(t, "full")
	p, _, _ := f.puller(nil)
	out := filepath.Join(t.TempDir(), "out")
	if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
		t.Fatal(err)
	}
	f.accounts = map[string]bool{}
	f.calls = nil
	err := p.Pull(Options{Out: out, Refresh: true})
	var pe *Error
	if !errors.As(err, &pe) || pe.Code != 2 || pe.Msg != "gh account 'alice' is not logged in. Run: gh auth login" {
		t.Fatalf("got %v", err)
	}
	if len(f.calls) != 1 {
		t.Errorf("should stop before touching GitHub: %v", f.calls)
	}
	if _, err := os.Stat(filepath.Join(out, "map.md")); err != nil {
		t.Errorf("mirror was touched: %v", err)
	}
}

func TestAuthKind(t *testing.T) {
	read := func(t *testing.T, env map[string]string) Source {
		f := newFakeGH(t, "full")
		p, _, _ := f.puller(env)
		out := filepath.Join(t.TempDir(), "out")
		if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
			t.Fatal(err)
		}
		src, ok := ReadSource(out)
		if !ok {
			t.Fatal("no source")
		}
		return src
	}
	if s := read(t, map[string]string{"GITHUB_TOKEN": "x"}); s.Auth != "env" || s.Account != "" {
		t.Errorf("env token: %+v", s)
	}
	if s := read(t, nil); s.Auth != "gh" || s.Account != "alice" {
		t.Errorf("gh login: %+v", s)
	}
}

func TestUsageAndEmptyMap(t *testing.T) {
	f := newFakeGH(t, "full")
	p, _, _ := f.puller(nil)
	var pe *Error
	if err := p.Pull(Options{}); !errors.As(err, &pe) || pe.Code != 2 {
		t.Errorf("usage: %v", err)
	}
	if len(f.calls) != 0 {
		t.Errorf("usage error should not call gh: %v", f.calls)
	}

	empty := newFakeGH(t, "full")
	empty.dir = t.TempDir()
	empty.save("map__9.json", json.RawMessage(
		`{"data":{"repository":{"issue":{"title":"Empty","body":"","subIssues":{"totalCount":0,"nodes":[]}}}}}`))
	p, _, _ = empty.puller(nil)
	out := filepath.Join(t.TempDir(), "out")
	err := p.Pull(Options{Repo: "acme/widgets", Map: 9, Out: out})
	if !errors.As(err, &pe) || pe.Code != 2 || !strings.Contains(pe.Msg, "no sub-issues") {
		t.Errorf("empty map: %v", err)
	}
	if _, err := os.Stat(out); err == nil {
		t.Error("out dir created for an empty map")
	}
}

func TestAccountFlagEnvAndStorage(t *testing.T) {
	read := func(t *testing.T, out string) Source {
		t.Helper()
		src, ok := ReadSource(out)
		if !ok {
			t.Fatal("no .source.json")
		}
		return src
	}
	t.Run("flag", func(t *testing.T) {
		f := newFakeGH(t, "full")
		p, _, _ := f.puller(nil)
		out := filepath.Join(t.TempDir(), "out")
		if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out, Account: "alice"}); err != nil {
			t.Fatal(err)
		}
		if src := read(t, out); src.Auth != "gh" || src.Account != "alice" {
			t.Errorf("source = %+v", src)
		}
		if strings.Join(f.calls[0].args, " ") != "auth token --user alice" {
			t.Errorf("token lookup first: %v", f.calls[0])
		}
		for _, c := range f.calls[1:] {
			if c.token != "tok-alice" {
				t.Errorf("call without alice's token: %v", c)
			}
		}
		f.calls = nil
		if err := p.Pull(Options{Out: out, Refresh: true}); err != nil {
			t.Fatal(err)
		}
		if strings.Join(f.calls[0].args, " ") != "auth token --user alice" {
			t.Errorf("refresh reuses the stored account: %v", f.calls[0])
		}
	})
	t.Run("env", func(t *testing.T) {
		f := newFakeGH(t, "full")
		p, _, _ := f.puller(map[string]string{"WAYFINDER_GH_ACCOUNT": "alice", "GH_TOKEN": "ambient"})
		out := filepath.Join(t.TempDir(), "out")
		if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
			t.Fatal(err)
		}
		if src := read(t, out); src.Auth != "gh" || src.Account != "alice" {
			t.Errorf("env var should win over an ambient token: %+v", src)
		}
	})
	t.Run("default account", func(t *testing.T) {
		f := newFakeGH(t, "full")
		p, _, _ := f.puller(map[string]string{"GH_TOKEN": "ambient"})
		p.DefaultAccount = "alice"
		out := filepath.Join(t.TempDir(), "out")
		if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
			t.Fatal(err)
		}
		if src := read(t, out); src.Auth != "gh" || src.Account != "alice" {
			t.Errorf("default account should win over an ambient token: %+v", src)
		}
	})
	t.Run("env beats the default account", func(t *testing.T) {
		f := newFakeGH(t, "full")
		f.accounts["bob"] = true
		p, _, _ := f.puller(map[string]string{"WAYFINDER_GH_ACCOUNT": "bob"})
		p.DefaultAccount = "alice"
		out := filepath.Join(t.TempDir(), "out")
		if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
			t.Fatal(err)
		}
		if src := read(t, out); src.Account != "bob" {
			t.Errorf("source = %+v", src)
		}
	})
	t.Run("flag switches a stored account", func(t *testing.T) {
		f := newFakeGH(t, "full")
		f.accounts["bob"] = true
		p, _, _ := f.puller(nil)
		out := filepath.Join(t.TempDir(), "out")
		if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out, Account: "alice"}); err != nil {
			t.Fatal(err)
		}
		if err := p.Pull(Options{Out: out, Refresh: true, Account: "bob"}); err != nil {
			t.Fatal(err)
		}
		if src := read(t, out); src.Account != "bob" {
			t.Errorf("source = %+v", src)
		}
	})
	t.Run("not logged in", func(t *testing.T) {
		f := newFakeGH(t, "full")
		p, _, _ := f.puller(nil)
		out := filepath.Join(t.TempDir(), "out")
		err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out, Account: "ghost"})
		var pe *Error
		if !errors.As(err, &pe) || pe.Code != 2 || pe.Msg != "gh account 'ghost' is not logged in. Run: gh auth login" {
			t.Fatalf("got %v", err)
		}
		if len(f.calls) != 1 {
			t.Errorf("should stop before touching GitHub: %v", f.calls)
		}
	})
}

func TestProgressSingleBatch(t *testing.T) {
	f := newFakeGH(t, "full")
	p, _, _ := f.puller(nil)
	var got []Step
	out := filepath.Join(t.TempDir(), "out")
	err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out, Progress: func(s Step) { got = append(got, s) }})
	if err != nil {
		t.Fatal(err)
	}
	if want := []Step{{Done: 0, Total: 1, Batch: 0, Batches: 1}, {Done: 11, Total: 11, Batch: 1, Batches: 1}}; !slices.Equal(got, want) {
		t.Errorf("progress = %v, want %v", got, want)
	}
}

func TestTicketTypeAFK(t *testing.T) {
	for _, tc := range []struct {
		labels []string
		typ    string
		afk    bool
		hitl   bool
	}{
		{[]string{"wayfinder:implement"}, "implement", false, false},
		{[]string{"wayfinder:afk", "wayfinder:implement"}, "implement", true, false},
		{[]string{"wayfinder:research", "wayfinder:afk"}, "research", true, false},
		{[]string{"wayfinder:hitl", "wayfinder:task"}, "task", false, true},
	} {
		var i issue
		for _, name := range tc.labels {
			i.Labels.Nodes = append(i.Labels.Nodes, label{Name: name})
		}
		if got := read(i); got.TicketType() != tc.typ || got.AFK != tc.afk || got.HITL != tc.hitl {
			t.Errorf("%v: type %q afk %v hitl %v, want %q %v %v", tc.labels, got.TicketType(), got.AFK, got.HITL, tc.typ, tc.afk, tc.hitl)
		}
	}
}
