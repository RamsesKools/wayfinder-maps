package mirror_test

import (
	"bytes"
	"errors"
	"fmt"
	"io/fs"
	"iter"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
	"github.com/RamsesKools/wayfinder-maps/internal/version"
	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

// fake is a backend serving a map from memory, one slice of tickets per batch.
type fake struct {
	src      mirror.Source
	title    string
	body     string
	comments []wayfinder.Comment
	batches  [][]mirror.Ticket
	stamp    string
	stampErr error
	fetchErr error
	// failAt fails the fetch of this ticket number.
	failAt  int
	fetches int
}

func (f *fake) Source() mirror.Source  { return f.src }
func (f *fake) Stamp() (string, error) { return f.stamp, f.stampErr }

func (f *fake) Fetch() (*mirror.Map, error) {
	f.fetches++
	if f.fetchErr != nil {
		return nil, f.fetchErr
	}
	total := 0
	for _, b := range f.batches {
		total += len(b)
	}
	var batch func(i int) *mirror.Batch
	batch = func(i int) *mirror.Batch {
		b := &mirror.Batch{Total: total, Batches: len(f.batches), Tickets: f.tickets(f.batches[i])}
		if i+1 < len(f.batches) {
			b.Next = func() (*mirror.Batch, error) { return batch(i + 1), nil }
		}
		return b
	}
	return &mirror.Map{Tracker: "Fake", Title: f.title, Body: f.body, Comments: f.comments, First: batch(0)}, nil
}

func (f *fake) tickets(ts []mirror.Ticket) iter.Seq2[mirror.Ticket, error] {
	return func(yield func(mirror.Ticket, error) bool) {
		for _, t := range ts {
			if t.Num == f.failAt {
				yield(mirror.Ticket{}, errors.New("fake lost the ticket. Run: fake login"))
				return
			}
			if !yield(t, nil) {
				return
			}
		}
	}
}

func ticket(num int, title string) mirror.Ticket {
	return mirror.Ticket{Num: num, URL: fmt.Sprintf("https://fake.test/item/%02d", num), Title: title, Body: "Body.", Type: "grilling"}
}

func newFake() *fake {
	return &fake{
		src:     mirror.Source{Backend: "fake", Repo: "acme/widgets", Map: 90},
		title:   "Live Map",
		body:    "## Destination\nD.",
		batches: [][]mirror.Ticket{{ticket(11, "Pick a store")}},
		stamp:   "s1",
	}
}

// puller records what Connect was asked for.
func puller(f *fake, asked *[]mirror.Source) (*mirror.Puller, *bytes.Buffer) {
	var out bytes.Buffer
	return &mirror.Puller{Stdout: &out, Connect: func(src mirror.Source, account string) (mirror.Backend, error) {
		if asked != nil {
			*asked = append(*asked, src)
		}
		return f, nil
	}}, &out
}

func pull(t *testing.T, f *fake) string {
	t.Helper()
	p, _ := puller(f, nil)
	out := filepath.Join(t.TempDir(), "out")
	if err := p.Pull(mirror.Options{Source: f.src, Out: out}); err != nil {
		t.Fatal(err)
	}
	return out
}

func read(t *testing.T, path ...string) string {
	t.Helper()
	b, err := os.ReadFile(filepath.Join(path...))
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func tree(t *testing.T, root string) []string {
	t.Helper()
	var names []string
	filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			rel, _ := filepath.Rel(root, p)
			names = append(names, filepath.ToSlash(rel))
		}
		return err
	})
	return names
}

func TestPullWritesTicketAndCommentFiles(t *testing.T) {
	f := newFake()
	note := wayfinder.Comment{Author: "alice", CreatedAt: "2026-01-02T00:00:00Z", HTMLURL: "https://fake.test/c/1", Body: "Note."}
	f.comments = []wayfinder.Comment{note}
	tk := ticket(11, "Pick a store")
	tk.Type, tk.AFK, tk.BlockedBy, tk.Assignee = "task", true, []int{7, 8}, "bob"
	tk.Created, tk.Updated, tk.Comments = "2026-01-01T00:00:00Z", "2026-01-03T00:00:00Z", []wayfinder.Comment{note}
	f.batches = [][]mirror.Ticket{{tk}}

	out := pull(t, f)

	want := "---\ntype: task\nblocked_by: [7,8]\ncreated: 2026-01-01T00:00:00Z\nafk: true\nclaimed_by: bob\nclaimed_at: 2026-01-03T00:00:00Z\n---\n\n# Pick a store\n\nBody.\n"
	if got := read(t, out, "tickets", "11-pick-a-store.md"); got != want {
		t.Errorf("ticket = %q, want %q", got, want)
	}
	if got, want := tree(t, out), []string{".source.json", "comments/11/0001.md", "comments/map/0001.md", "map.md", "tickets/11-pick-a-store.md"}; !slices.Equal(got, want) {
		t.Errorf("files = %v, want %v", got, want)
	}
}

func TestPullGeneratesTheMapSectionsTheBodyLacks(t *testing.T) {
	f := newFake()
	decided, shipped, dropped, silent := ticket(1, "Decided"), ticket(2, "Shipped"), ticket(3, "Dropped"), ticket(4, "Silent")
	decided.Closed, decided.Comments = true, []wayfinder.Comment{{Author: "a", Body: "b"}}
	shipped.Closed, shipped.Type, shipped.PR = true, "implement", "https://fake.test/pr/5"
	dropped.Closed, dropped.NotPlanned = true, true
	silent.Closed = true
	f.batches = [][]mirror.Ticket{{decided, shipped, dropped, silent}}
	f.body = "## Destination\nD.\n\n## Decisions so far\n\nHand written.\n"

	out := pull(t, f)

	want := "# Live Map\n\n## Destination\nD.\n\n## Decisions so far\n\nHand written.\n" +
		"\n## Implemented so far\n\n- [Shipped](./tickets/2-shipped.md)\n" +
		"\n## Out of scope\n\n- [Dropped](./tickets/3-dropped.md)\n"
	if got := read(t, out, "map.md"); got != want {
		t.Errorf("map = %q, want %q", got, want)
	}
	for name, answer := range map[string]string{
		"1-decided.md": "## Answer\n\n_Closed on Fake; see its comments._\n",
		"2-shipped.md": "## Answer\n\nShipped in https://fake.test/pr/5.\n",
		"3-dropped.md": "## Ruled out\n\n_Closed on Fake with no answer comment._\n",
		"4-silent.md":  "## Answer\n\n_Closed on Fake with no answer comment._\n",
	} {
		if got := read(t, out, "tickets", name); !strings.HasSuffix(got, answer) {
			t.Errorf("%s = %q, want suffix %q", name, got, answer)
		}
	}
}

func TestPullPointsTicketLinksInTheMapAtTheirFiles(t *testing.T) {
	f := newFake()
	f.batches = [][]mirror.Ticket{{ticket(1, "One")}, {ticket(12, "Twelve")}}
	f.body = "[a](https://fake.test/item/01) https://fake.test/item/12\nhttps://fake.test/item/123"

	got := read(t, pull(t, f), "map.md")

	want := "# Live Map\n\n[a](./tickets/1-one.md) ./tickets/12-twelve.md\nhttps://fake.test/item/123\n"
	if got != want {
		t.Errorf("map = %q, want %q", got, want)
	}
}

func TestPullRecordsTheSourceAndStamp(t *testing.T) {
	f := newFake()
	f.src.Auth, f.src.Account = "gh", "alice"

	out := pull(t, f)

	want := f.src
	want.Stamp, want.Version = "s1", version.Build()
	if got, ok := mirror.ReadSource(out); !ok || got != want {
		t.Errorf("source = %+v, %v; want %+v", got, ok, want)
	}
}

func TestASourceFileWithoutABackendIsGitHub(t *testing.T) {
	dir := t.TempDir()
	os.WriteFile(filepath.Join(dir, ".source.json"), []byte(`{"repo":"acme/widgets","map":10,"auth":"gh","account":"alice"}`), 0o644)

	src, ok := mirror.ReadSource(dir)

	if !ok || src.Backend != mirror.GitHub {
		t.Errorf("source = %+v, %v", src, ok)
	}
}

func TestRefreshAsksForTheBackendOfTheRecordedSource(t *testing.T) {
	f := newFake()
	out := pull(t, f)
	var asked []mirror.Source
	p, _ := puller(f, &asked)

	if err := p.Pull(mirror.Options{Out: out, Refresh: true}); err != nil {
		t.Fatal(err)
	}

	if len(asked) != 1 || asked[0].Backend != "fake" || asked[0].Repo != "acme/widgets" || asked[0].Map != 90 {
		t.Errorf("asked = %+v", asked)
	}
}

func TestRefreshNeedsAMirror(t *testing.T) {
	p, _ := puller(newFake(), nil)
	for _, out := range []string{"", t.TempDir()} {
		var pe *mirror.Error
		if err := p.Pull(mirror.Options{Out: out, Refresh: true}); !errors.As(err, &pe) || pe.Code != 2 || !strings.Contains(pe.Msg, ".source.json") {
			t.Errorf("out=%q: %v", out, err)
		}
	}
}

func TestPullIfChangedOnlyFetchesAMovedMap(t *testing.T) {
	f := newFake()
	out := pull(t, f)
	p, _ := puller(f, nil)

	if pulled, err := p.PullIfChanged(mirror.Options{Out: out}); err != nil || pulled || f.fetches != 1 {
		t.Errorf("unmoved: pulled = %v, err = %v, fetches = %d", pulled, err, f.fetches)
	}
	f.stamp = "s2"
	if pulled, err := p.PullIfChanged(mirror.Options{Out: out}); err != nil || !pulled || f.fetches != 2 {
		t.Errorf("moved: pulled = %v, err = %v, fetches = %d", pulled, err, f.fetches)
	}
	f.stampErr = errors.New("fake is down")
	if pulled, err := p.PullIfChanged(mirror.Options{Out: out}); err != f.stampErr || pulled || f.fetches != 2 {
		t.Errorf("failed stamp: pulled = %v, err = %v, fetches = %d", pulled, err, f.fetches)
	}
}

func TestAFailedPullKeepsThePreviousMirrorAndTheBackendsMessage(t *testing.T) {
	f := newFake()
	out := pull(t, f)
	before := read(t, out, "map.md")
	f.title, f.failAt = "Renamed", 11
	p, _ := puller(f, nil)

	err := p.Pull(mirror.Options{Out: out, Refresh: true})

	if err == nil || err.Error() != "fake lost the ticket. Run: fake login" {
		t.Errorf("err = %v", err)
	}
	if read(t, out, "map.md") != before {
		t.Error("the mirror was touched")
	}
	if left, _ := filepath.Glob(filepath.Join(filepath.Dir(out), ".wayfinder-pull-*")); len(left) != 0 {
		t.Errorf("staging left behind: %v", left)
	}
}

func TestPullDefaultsOutToTheTitle(t *testing.T) {
	t.Chdir(t.TempDir())
	f := newFake()
	p, out := puller(f, nil)

	if err := p.Pull(mirror.Options{Source: f.src}); err != nil {
		t.Fatal(err)
	}

	dir := filepath.Join(".plan", "live-map")
	read(t, dir, "map.md")
	want := "  #11  grilling  open\nwayfinder-maps pull: acme/widgets#90 -> " + dir + " (1 tickets)\n"
	if out.String() != want {
		t.Errorf("stdout = %q, want %q", out.String(), want)
	}
}

func TestProgressAdvancesOncePerBatch(t *testing.T) {
	f := newFake()
	f.batches = [][]mirror.Ticket{{ticket(1, "A"), ticket(2, "B")}, {ticket(3, "C")}}
	p, _ := puller(f, nil)
	var got []mirror.Step

	err := p.Pull(mirror.Options{Source: f.src, Out: filepath.Join(t.TempDir(), "out"), Progress: func(s mirror.Step) { got = append(got, s) }})

	want := []mirror.Step{{Total: 1, Batches: 1}, {Done: 3, Total: 4, Batch: 1, Batches: 2}, {Done: 4, Total: 4, Batch: 2, Batches: 2}}
	if err != nil || !slices.Equal(got, want) {
		t.Errorf("progress = %v, err = %v, want %v", got, err, want)
	}
}

func TestSlugify(t *testing.T) {
	long := "A very long title that keeps going well past the fifty character cap"
	for in, want := range map[string]string{
		"Should invoices be immutable?": "should-invoices-be-immutable",
		"  --Hello,  World!!  ":         "hello-world",
		"Épique & more":                 "pique-more",
		long:                            "a-very-long-title-that-keeps-going-well-past-the-f",
		"":                              "",
		strings.Repeat("ab ", 40):       strings.Repeat("ab-", 16) + "ab",
	} {
		if got := mirror.Slugify(in); got != want {
			t.Errorf("Slugify(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestPullWritesAnExplicitHITLMarkOverAFK(t *testing.T) {
	f := newFake()
	tk := ticket(11, "Pick a store")
	tk.Type, tk.AFK, tk.HITL = "task", true, true
	f.batches = [][]mirror.Ticket{{tk}}

	got := read(t, pull(t, f), "tickets", "11-pick-a-store.md")

	if !strings.Contains(got, "afk: false\n") || strings.Contains(got, "afk: true") {
		t.Errorf("ticket = %q, want only afk: false", got)
	}
}
