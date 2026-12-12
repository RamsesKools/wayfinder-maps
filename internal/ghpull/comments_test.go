package ghpull

import (
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

// setCommentCount sets the count GraphQL reports for a ticket's comments.
func (f *fakeGH) setCommentCount(number, count int) {
	f.t.Helper()
	doc := f.load("map__10.json")
	for _, n := range at(doc, "data", "repository", "issue", "subIssues")["nodes"].([]any) {
		if ticket := n.(object); ticket["number"] == float64(number) {
			ticket["comments"] = object{"totalCount": count}
			f.save("map__10.json", doc)
			return
		}
	}
	f.t.Fatalf("no ticket #%d", number)
}

// pullOne pulls the full scenario and reads one ticket back as the viewer would.
func pullOne(t *testing.T, f *fakeGH, name string) (*wayfinder.Ticket, string) {
	t.Helper()
	p, _, _ := f.puller(nil)
	out := filepath.Join(t.TempDir(), "out")
	if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(filepath.Join(out, "tickets", name))
	if err != nil {
		t.Fatal(err)
	}
	ticket, err := wayfinder.ParseTicket(name, name, string(b))
	if err != nil {
		t.Fatal(err)
	}
	return ticket, string(b)
}

// commentEndpoints lists the REST comment reads the pull made, by issue number.
func commentEndpoints(f *fakeGH) []string {
	var got []string
	for _, c := range f.calls {
		for _, a := range c.args {
			if strings.HasPrefix(a, "repos/") && strings.Contains(a, "/comments") {
				got = append(got, a)
			}
		}
	}
	return got
}

func TestCommentsAreReadOnlyForTicketsThatHaveSome(t *testing.T) {
	f := fixtures(t)
	pullFull(t, f)
	want := []string{
		"repos/acme/widgets/issues/11/comments?per_page=100",
		"repos/acme/widgets/issues/13/comments?per_page=100",
		"repos/acme/widgets/issues/20/comments?per_page=100",
	}
	if got := commentEndpoints(f); !slices.Equal(got, want) {
		t.Errorf("comment reads = %v, want %v", got, want)
	}
}

func TestEveryPageOfCommentsIsSaved(t *testing.T) {
	f := fixtures(t)
	p, _, _ := f.puller(nil)
	out := filepath.Join(t.TempDir(), "out")
	if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(filepath.Join(out, "comments", "11.json"))
	if err != nil {
		t.Fatal(err)
	}
	var saved []object
	if err := json.Unmarshal(b, &saved); err != nil {
		t.Fatal(err)
	}
	if len(saved) != 2 || saved[1]["author"] != "ghost" {
		t.Errorf("saved comments = %v", saved)
	}
}

func TestClosedTicketWithCommentsStillCloses(t *testing.T) {
	f := fixtures(t)
	ticket, text := pullOne(t, f, "11-should-invoices-be-immutable.md")
	if ticket.Status != wayfinder.StatusResolved {
		t.Errorf("status = %s, want resolved:\n%s", ticket.Status, text)
	}
	if strings.Contains(text, "Invoices are immutable.") || strings.Contains(text, "comments/11.json") {
		t.Errorf("comments leaked into the ticket:\n%s", text)
	}
	if !strings.Contains(text, "## Answer\n\n_Closed on GitHub; see its comments._\n") {
		t.Errorf("placeholder missing:\n%s", text)
	}
}

func TestClosedTicketWithoutCommentsKeepsItsFallback(t *testing.T) {
	f := fixtures(t)
	f.setCommentCount(20, 0)
	_, text := pullOne(t, f, "20-implement-tax-lines.md")
	if !strings.Contains(text, "## Answer\n\nShipped in https://github.com/acme/widgets/pull/70.\n") {
		t.Errorf("fallback missing:\n%s", text)
	}
}

func TestFailedCommentReadFailsThePull(t *testing.T) {
	f := fixtures(t)
	if err := os.Remove(filepath.Join(f.dir, "comments__11.json")); err != nil {
		t.Fatal(err)
	}
	p, _, _ := f.puller(nil)
	if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: filepath.Join(t.TempDir(), "out")}); err == nil {
		t.Error("pull succeeded without the comments of #11")
	}
}

// setMapCommentCount sets the count GraphQL reports for the map issue's comments.
func (f *fakeGH) setMapCommentCount(count int) {
	f.t.Helper()
	doc := f.load("map__10.json")
	at(doc, "data", "repository", "issue")["comments"] = object{"totalCount": count}
	f.save("map__10.json", doc)
}

func TestMapIssueCommentsAreSaved(t *testing.T) {
	f := fixtures(t)
	f.setMapCommentCount(1)
	if err := os.WriteFile(filepath.Join(f.dir, "comments__10.json"), []byte(`[{"user": {"login": "alice"}, "created_at": "2026-04-05T10:00:00Z", "html_url": "https://github.com/acme/widgets/issues/10#issuecomment-1", "body": "Map note."}]`), 0o644); err != nil {
		t.Fatal(err)
	}
	p, _, _ := f.puller(nil)
	out := filepath.Join(t.TempDir(), "out")
	if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(filepath.Join(out, "comments", "map.json"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(b), `"body": "Map note."`) || !strings.Contains(string(b), `"author": "alice"`) {
		t.Errorf("map comments = %s", b)
	}
	if !slices.Contains(commentEndpoints(f), "repos/acme/widgets/issues/10/comments?per_page=100") {
		t.Errorf("map comments were not read: %v", commentEndpoints(f))
	}
}

func TestMapIssueWithoutCommentsWritesNoFile(t *testing.T) {
	f := fixtures(t)
	p, _, _ := f.puller(nil)
	out := filepath.Join(t.TempDir(), "out")
	if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(out, "comments", "map.json")); !os.IsNotExist(err) {
		t.Errorf("map.json written for a map with no comments: %v", err)
	}
}
