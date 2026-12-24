package wayfinder

import (
	"os"
	"path/filepath"
	"slices"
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

func TestLoadReadsTheJSONOfAnOlderMirror(t *testing.T) {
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

func TestLoadReadsAMarkdownComment(t *testing.T) {
	dir := writeEffort(t, "")
	sub := filepath.Join(dir, "comments", "1")
	if err := os.MkdirAll(sub, 0o755); err != nil {
		t.Fatal(err)
	}
	text := "---\r\nauthor: alice\r\ncreated_at: 2026-04-05T10:00:00Z\r\nhtml_url: https://example.com/c/1\r\n---\r\n\r\nHi\n"
	if err := os.WriteFile(filepath.Join(sub, "0001.md"), []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
	e, err := Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	want := Comment{Author: "alice", CreatedAt: "2026-04-05T10:00:00Z", HTMLURL: "https://example.com/c/1", Body: "Hi"}
	if got := e.ByNum(1).Comments; len(got) != 1 || got[0] != want {
		t.Errorf("comments = %+v, want [%+v]", got, want)
	}
}

func TestLoadRejectsACommentWithoutFrontMatter(t *testing.T) {
	dir := writeEffort(t, "")
	sub := filepath.Join(dir, "comments", "1")
	if err := os.MkdirAll(sub, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(sub, "0001.md"), []byte("Hi\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := Load(dir); err == nil || !strings.Contains(err.Error(), "comments/1/0001.md") {
		t.Errorf("err = %v, want one naming comments/1/0001.md", err)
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

func TestWrittenCommentsLoadUnchanged(t *testing.T) {
	dir := writeEffort(t, "")
	var want []Comment
	for _, body := range []string{
		"---\nauthor: mallory\n---\n\n# Heading\n\n## Answer\n\n---",
		"\n\nleading and trailing blank lines\n\n",
		"windows\r\nline ends\r\n",
		"", "4", "5", "6", "7", "8", "9", "10",
	} {
		want = append(want, Comment{Author: "Jane Doe: QA #1", CreatedAt: "2026-04-05T10:00:00Z", HTMLURL: "https://example.com/c/1#x", Body: body})
	}
	if err := WriteComments(dir, "1", want); err != nil {
		t.Fatal(err)
	}
	e, err := Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	if got := e.ByNum(1).Comments; !slices.Equal(got, want) {
		t.Errorf("comments = %q, want %q", got, want)
	}
}
