package wayfinder

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func writeEffort(t *testing.T, comments string) string {
	t.Helper()
	dir := t.TempDir()
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	must(os.WriteFile(filepath.Join(dir, "map.md"), []byte("# Map\n\n## Destination\n\nShip.\n"), 0o644))
	must(os.Mkdir(filepath.Join(dir, "tickets"), 0o755))
	must(os.WriteFile(filepath.Join(dir, "tickets", "01-pick.md"), []byte("---\ntype: grilling\nblocked_by: []\n---\n\n# Pick\n\nQ.\n"), 0o644))
	if comments != "" {
		must(os.Mkdir(filepath.Join(dir, "comments"), 0o755))
		must(os.WriteFile(filepath.Join(dir, "comments", "1.json"), []byte(comments), 0o644))
	}
	return dir
}

func TestLoadReadsTheSavedComments(t *testing.T) {
	dir := writeEffort(t, `[{"author":"alice","created_at":"2026-04-05T10:00:00Z","html_url":"https://example.com/c/1","body":"Hi"}]`)
	e, err := Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	got := e.ByNum(1).Comments
	want := Comment{Author: "alice", CreatedAt: "2026-04-05T10:00:00Z", HTMLURL: "https://example.com/c/1", Body: "Hi"}
	if len(got) != 1 || got[0] != want {
		t.Errorf("comments = %+v, want [%+v]", got, want)
	}
}

func TestLoadWithoutCommentsFileHasNone(t *testing.T) {
	e, err := Load(writeEffort(t, ""))
	if err != nil {
		t.Fatal(err)
	}
	if n := len(e.ByNum(1).Comments); n != 0 {
		t.Errorf("got %d comments, want none", n)
	}
}

func TestLoadRejectsMalformedComments(t *testing.T) {
	_, err := Load(writeEffort(t, `[{"author":`))
	if err == nil || !strings.Contains(err.Error(), "1.json") {
		t.Errorf("err = %v, want one naming comments/1.json", err)
	}
}
