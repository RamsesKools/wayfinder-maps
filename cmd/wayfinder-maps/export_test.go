package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const demoDir = "../../internal/wayfinder/testdata/implement-demo"

func runExport(t *testing.T, args ...string) (code int, stderr string) {
	t.Helper()
	var out, errw bytes.Buffer
	code = exportCmd(args, &out, &errw)
	return code, errw.String()
}

func TestExportWritesStaticSite(t *testing.T) {
	out := filepath.Join(t.TempDir(), "site")
	if code, stderr := runExport(t, "--format", "web", demoDir, out); code != 0 {
		t.Fatalf("exit %d: %s", code, stderr)
	}

	for _, f := range []string{"index.html", "style.css", "favicon.svg", "js/main.js", "js/static.js", "graph.json"} {
		if _, err := os.Stat(filepath.Join(out, f)); err != nil {
			t.Errorf("missing %s: %v", f, err)
		}
	}

	html, err := os.ReadFile(filepath.Join(out, "index.html"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(html), `<meta name="wayfinder-static"`) {
		t.Error("index.html does not flag static mode")
	}
	if !strings.Contains(string(html), staticBoot) {
		t.Error("export does not mark a flowchart before the first paint")
	}

	raw, err := os.ReadFile(filepath.Join(out, "graph.json"))
	if err != nil {
		t.Fatal(err)
	}
	var g graphDoc
	if err := json.Unmarshal(raw, &g); err != nil {
		t.Fatal(err)
	}
	want := buildGraph(loadImplementDemo(t))
	if g.Name != want.Name || len(g.Nodes) != 20 || len(g.Edges) != len(want.Edges) || len(g.Fog) != 3 || g.Counts != want.Counts {
		t.Errorf("graph.json = %s %d nodes %d edges %d fog %+v", g.Name, len(g.Nodes), len(g.Edges), len(g.Fog), g.Counts)
	}
	if g.Nodes[6].Body == "" {
		t.Error("ticket bodies are missing from graph.json")
	}
}

func TestExportKeepsTheSourceIndexUnflagged(t *testing.T) {
	if strings.Contains(string(mustRead(t, "web/index.html")), "wayfinder-static") {
		t.Error("the served index.html must stay unflagged: server mode is unchanged")
	}
}

func TestExportArgs(t *testing.T) {
	missing := filepath.Join(t.TempDir(), "o")
	for _, tc := range []struct {
		name string
		args []string
		msg  string
	}{
		{"no args", nil, "export needs --format\nformats:\n  web"},
		{"no format", []string{demoDir, "a"}, "export needs --format"},
		{"unknown format", []string{"--format", "pdf", demoDir, "a"}, "unknown format \"pdf\"\nformats:\n  web"},
		{"no value", []string{demoDir, "a", "--format"}, "--format needs a value"},
		{"one arg", []string{"--format", "web", demoDir}, "usage:"},
		{"too many", []string{"--format=svg", demoDir, "a", "b"}, "usage:"},
		{"unknown flag", []string{"--nope", demoDir, "a"}, "unknown option --nope"},
		{"svg flag on web", []string{"--format", "web", "--status-bar", demoDir, "a"}, "--status-bar does not go with --format web"},
		{"web flag on svg", []string{"--format", "svg", "--no-comments", demoDir, "a"}, "--no-comments does not go with --format svg"},
		{"unknown style", []string{"--format", "svg", "--style", "tree", demoDir, "a"}, "unknown style"},
		{"unknown theme", []string{"--format", "svg", "--theme", "blue", demoDir, "a"}, "unknown theme"},
		{"compass the flowchart lacks", []string{"--format", "svg", "--style", "flowchart", "--compass", "NE", demoDir, "a"}, "E, S, W, N"},
		{"not a map", []string{"--format", "web", t.TempDir(), missing}, "wayfinder-maps:"},
		{"not a map for svg", []string{"--format", "svg", t.TempDir(), missing}, "wayfinder-maps:"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if code, stderr := runExport(t, tc.args...); code != 2 || !strings.Contains(stderr, tc.msg) {
				t.Errorf("code %d, stderr %q; want 2 containing %q", code, stderr, tc.msg)
			}
		})
	}
}

func TestExportRefusesToWriteIntoTheMap(t *testing.T) {
	for _, format := range []string{"web", "svg"} {
		if code, stderr := runExport(t, "--format", format, demoDir, filepath.Join(demoDir, "tickets", "x")); code != 2 || !strings.Contains(stderr, "inside the map") {
			t.Errorf("%s: code %d, stderr %q", format, code, stderr)
		}
	}
}

func mustRead(t *testing.T, p string) []byte {
	t.Helper()
	b, err := os.ReadFile(p)
	if err != nil {
		t.Fatal(err)
	}
	return b
}
