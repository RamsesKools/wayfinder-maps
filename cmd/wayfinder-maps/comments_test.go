package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

// githubDemo is the demo map as a GitHub mirror, with two comments on ticket 07.
func githubDemo(t *testing.T) string {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "map")
	if err := os.CopyFS(dir, os.DirFS(filepath.Join("..", "..", "internal", "wayfinder", "testdata", "implement-demo"))); err != nil {
		t.Fatal(err)
	}
	comments := `[
  {"author": "alice", "created_at": "2026-04-05T10:00:00Z", "html_url": "https://github.com/acme/widgets/issues/7#issuecomment-71", "body": "First."},
  {"author": "ghost", "created_at": "2026-04-06T11:00:00Z", "html_url": "https://github.com/acme/widgets/issues/7#issuecomment-72", "body": "Second."}
]`
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	must(os.Mkdir(filepath.Join(dir, "comments"), 0o755))
	must(os.WriteFile(filepath.Join(dir, "comments", "7.json"), []byte(comments), 0o644))
	must(os.WriteFile(filepath.Join(dir, "comments", "map.json"), []byte(`[
  {"author": "bob", "created_at": "2026-04-07T09:00:00Z", "html_url": "https://github.com/acme/widgets/issues/10#issuecomment-81", "body": "Map note."}
]`), 0o644))
	must(os.WriteFile(filepath.Join(dir, ".source.json"), []byte(`{"repo": "acme/widgets", "map": 10, "auth": "gh", "account": "alice"}`), 0o644))
	return dir
}

func nodeNum(t *testing.T, g graphDoc, num int) nodeDoc {
	t.Helper()
	for _, n := range g.Nodes {
		if n.Num == num {
			return n
		}
	}
	t.Fatalf("no node %d", num)
	return nodeDoc{}
}

func TestGraphCarriesEachTicketsComments(t *testing.T) {
	e, err := wayfinder.Load(githubDemo(t))
	if err != nil {
		t.Fatal(err)
	}
	g := buildGraph(e)

	n := nodeNum(t, g, 7)
	if n.CommentCount != 2 || len(n.Comments) != 2 {
		t.Fatalf("ticket 7 has count %d and %d comments, want 2 and 2", n.CommentCount, len(n.Comments))
	}
	if want := (commentDoc{Author: "alice", CreatedAt: "2026-04-05T10:00:00Z", URL: "https://github.com/acme/widgets/issues/7#issuecomment-71", Body: "First."}); n.Comments[0] != want {
		t.Errorf("first comment = %+v, want %+v", n.Comments[0], want)
	}
	if n.IssueURL != "https://github.com/acme/widgets/issues/7" {
		t.Errorf("issue url = %q", n.IssueURL)
	}

	if other := nodeNum(t, g, 1); other.CommentCount != 0 || other.Comments != nil {
		t.Errorf("ticket 1 has comments: %+v", other)
	}
}

func TestGraphCarriesTheMapIssue(t *testing.T) {
	e, err := wayfinder.Load(githubDemo(t))
	if err != nil {
		t.Fatal(err)
	}
	g := buildGraph(e)
	if g.Issue == nil {
		t.Fatal("no issue on a GitHub map")
	}
	if g.Issue.URL != "https://github.com/acme/widgets/issues/10" || g.Issue.CommentCount != 1 || len(g.Issue.Comments) != 1 {
		t.Errorf("issue = %+v", g.Issue)
	}
	if g.Issue.Comments[0].Author != "bob" || g.Issue.Comments[0].Body != "Map note." {
		t.Errorf("issue comment = %+v", g.Issue.Comments[0])
	}
}

func TestLocalMapHasTheBodyButNoIssue(t *testing.T) {
	g := buildGraph(loadImplementDemo(t))
	if g.Issue != nil {
		t.Errorf("local map has an issue: %+v", g.Issue)
	}
	if !strings.Contains(g.Body, "##") {
		t.Errorf("map body is empty: %q", g.Body)
	}
}

func TestLocalMapHasNoIssueLink(t *testing.T) {
	g := buildGraph(loadImplementDemo(t))
	if n := nodeNum(t, g, 7); n.IssueURL != "" || n.CommentCount != 0 {
		t.Errorf("ticket 7 = %+v", n)
	}
}

func TestExportKeepsCommentsUnlessNoCommentsIsGiven(t *testing.T) {
	dir := githubDemo(t)

	withBodies := filepath.Join(t.TempDir(), "site")
	if code, stderr := runExport(t, "--format", "web", dir, withBodies); code != 0 {
		t.Fatalf("exit %d: %s", code, stderr)
	}
	g := readGraph(t, withBodies)
	if n := nodeNum(t, g, 7); len(n.Comments) != 2 {
		t.Errorf("default export has %d comment bodies, want 2", len(n.Comments))
	}

	noBodies := filepath.Join(t.TempDir(), "site")
	if code, stderr := runExport(t, "--format", "web", "--no-comments", dir, noBodies); code != 0 {
		t.Fatalf("exit %d: %s", code, stderr)
	}
	raw, err := os.ReadFile(filepath.Join(noBodies, "graph.json"))
	if err != nil {
		t.Fatal(err)
	}
	g = readGraph(t, noBodies)
	if n := nodeNum(t, g, 7); n.CommentCount != 2 || len(n.Comments) != 0 {
		t.Errorf("--no-comments ticket 7 = count %d, %d bodies; want 2 and 0", n.CommentCount, len(n.Comments))
	}
	if strings.Contains(string(raw), "Second.") || strings.Contains(string(raw), "Map note.") {
		t.Error("--no-comments still wrote a comment body")
	}
	if g.Issue == nil || g.Issue.CommentCount != 1 || len(g.Issue.Comments) != 0 {
		t.Errorf("--no-comments map issue = %+v, want count 1 and no bodies", g.Issue)
	}
}

func readGraph(t *testing.T, site string) graphDoc {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join(site, "graph.json"))
	if err != nil {
		t.Fatal(err)
	}
	var g graphDoc
	if err := json.Unmarshal(raw, &g); err != nil {
		t.Fatal(err)
	}
	return g
}
