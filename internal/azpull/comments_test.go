package azpull_test

import (
	"bytes"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

const guid = "0a1b2c3d-1111-2222-3333-444455556666"

func bodies(cs []wayfinder.Comment) []string {
	var out []string
	for _, c := range cs {
		out = append(out, c.Body)
	}
	return out
}

func TestCommentsOfTheMapAndItsTicketsAreMirrored(t *testing.T) {
	m := mapItem("", 2, 3)
	m.comments = []obj{comment("markdown", "Map note.", "")}
	f := newFake(m,
		item{id: 2, title: "Two", state: "Done", comments: []obj{
			comment("markdown", "First", ""),
			comment("html", "<div>Then <i>this</i>.</div>", ""),
		}},
		item{id: 3, title: "Three", state: "To Do"},
	)

	r := pull(t, f)

	two := r.effort.ByNum(2).Comments
	if got, want := bodies(two), []string{"First", "Then *this*."}; !slices.Equal(got, want) {
		t.Errorf("comments = %q, want %q", got, want)
	}
	want := wayfinder.Comment{Author: "Pat Jones", CreatedAt: "2026-01-03T10:00:00.5Z", HTMLURL: "https://dev.azure.com/acme/_workitems/edit/2", Body: "First"}
	if len(two) > 0 && two[0] != want {
		t.Errorf("comment = %+v, want %+v", two[0], want)
	}
	if got := bodies(r.effort.MapComments); !slices.Equal(got, []string{"Map note."}) {
		t.Errorf("map comments = %q", got)
	}
	if !strings.Contains(r.read(t, "tickets/2-two.md"), "_Closed on Azure DevOps; see its comments._") {
		t.Errorf("answer = %s", r.read(t, "tickets/2-two.md"))
	}
	slices.Sort(f.reads)
	if !slices.Equal(f.reads, []int{1, 2}) {
		t.Errorf("comment reads = %v, want only items with comments", f.reads)
	}
}

func TestEveryPageOfALongThreadIsRead(t *testing.T) {
	var thread []obj
	var want []string
	for i := range 7 {
		thread = append(thread, comment("markdown", "c"+strconv.Itoa(i), ""))
		want = append(want, "c"+strconv.Itoa(i))
	}
	f := newFake(mapItem("", 2), item{id: 2, title: "Two", state: "To Do", comments: thread})
	f.pageSize = 3

	r := pull(t, f)

	if got := bodies(r.effort.ByNum(2).Comments); !slices.Equal(got, want) {
		t.Errorf("comments = %q", got)
	}
}

func TestCommentTextReadsAsAzureDevOpsShowsIt(t *testing.T) {
	mention := `<a href="" data-vss-mention="version:2.0,` + guid + `" class="mention-link ">@Sam Lee</a>`
	for name, tc := range map[string]struct{ format, text, rendered, want string }{
		"stored entities":  {"markdown", "a &lt; b &amp;&amp; `c &gt; d`\r\n&gt; quoted", "", "a < b && `c > d`\n> quoted"},
		"bare ampersands":  {"markdown", "https://x.test/?a=1&copy=2&lt=3 &amp;lt;", "", "https://x.test/?a=1&copy=2&lt=3 &lt;"},
		"markdown mention": {"markdown", "Ask @<" + strings.ToUpper(guid) + ">.", "<p>Ask " + mention + ".</p>", "Ask @Sam Lee."},
		"encoded mention":  {"markdown", "Ask @&lt;" + guid + "&gt;.", "<p>Ask " + mention + ".</p>", "Ask @Sam Lee."},
		"nameless mention": {"markdown", "Ask @<" + guid + ">.", "", "Ask @someone."},
		"html mention":     {"html", "<div>Ask " + mention + ".</div>", "", "Ask @Sam Lee."},
		"email as a name": {"markdown", "Ask @<" + guid + ">.",
			`<a data-vss-mention="version:2.0,` + guid + `">@sam@example.test</a>`, "Ask @someone."},
		"email after the name": {"html", `<p><a href="#" data-vss-mention="version:2.0,` + guid + `">@Sam Lee &lt;sam@example.test&gt;</a></p>`, "", "@Sam Lee"},
		"html fog anchor":      {"html", "<p>see &lt;clears-with: 2&gt;</p>", "", "see <clears-with: 2>"},
	} {
		t.Run(name, func(t *testing.T) {
			f := newFake(mapItem("", 2), item{id: 2, title: "Two", state: "To Do", comments: []obj{comment(tc.format, tc.text, tc.rendered)}})

			got := bodies(pull(t, f).effort.ByNum(2).Comments)

			if !slices.Equal(got, []string{tc.want}) {
				t.Errorf("body = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestAnAuthorIsNeverAnEmail(t *testing.T) {
	c := comment("markdown", "hi", "")
	c["createdBy"] = obj{"displayName": "pat@example.test"}
	gone := comment("markdown", "bye", "")
	delete(gone, "createdBy")
	f := newFake(mapItem("", 2), item{id: 2, title: "Two", state: "To Do", comments: []obj{c, gone}})

	for _, c := range pull(t, f).effort.ByNum(2).Comments {
		if c.Author != "someone" {
			t.Errorf("author = %q", c.Author)
		}
	}
}

// tickets are n items, each with one comment.
func commented(n int) (ids []int, items []item) {
	for id := 2; id < 2+n; id++ {
		ids = append(ids, id)
		items = append(items, item{id: id, title: "T" + strconv.Itoa(id), state: "To Do", comments: []obj{comment("markdown", "hi", "")}})
	}
	return ids, items
}

func TestProgressMovesWhileCommentsLoad(t *testing.T) {
	ids, items := commented(10)
	f := newFake(append(items, mapItem("", ids...))...)
	var steps []mirror.Step
	var reads []int
	progress := func(s mirror.Step) {
		steps, reads = append(steps, s), append(reads, len(f.reads))
	}
	src := mirror.Source{Backend: mirror.AzureDevOps, Repo: "acme/" + project, Map: 1}

	err := puller(f, nil, &bytes.Buffer{}).Pull(mirror.Options{Source: src, Out: filepath.Join(t.TempDir(), "m"), Progress: progress})

	want := []mirror.Step{
		{Total: 1, Batches: 1},
		{Done: 5, Total: 11, Batch: 1, Batches: 3},
		{Done: 9, Total: 11, Batch: 2, Batches: 3},
		{Done: 11, Total: 11, Batch: 3, Batches: 3},
	}
	if err != nil || !slices.Equal(steps, want) || !slices.Equal(reads, []int{0, 4, 8, 10}) {
		t.Errorf("err %v, steps %+v, reads %v", err, steps, reads)
	}
}

func TestEveryTicketGetsItsOwnCommentsAcrossBatches(t *testing.T) {
	var ids []int
	var items []item
	want := map[int]string{}
	for id := 2; id <= 452; id++ {
		ids = append(ids, id)
		if id%50 == 0 {
			continue // unreadable
		}
		it := item{id: id, title: "T" + strconv.Itoa(id), state: "To Do"}
		if id%7 == 0 || id > 195 && id < 210 {
			want[id] = "on " + strconv.Itoa(id)
			it.comments = []obj{comment("markdown", want[id], "")}
		}
		items = append(items, it)
	}

	r := pull(t, newFake(append(items, mapItem("", ids...))...))

	if len(r.effort.Tickets) != len(items) {
		t.Errorf("%d tickets, want %d", len(r.effort.Tickets), len(items))
	}
	for _, tk := range r.effort.Tickets {
		if got := strings.Join(bodies(tk.Comments), "|"); got != want[tk.Num] {
			t.Errorf("#%d comments = %q, want %q", tk.Num, got, want[tk.Num])
		}
	}
}

func TestAFailedCommentReadKeepsTheOldMirror(t *testing.T) {
	ids, items := commented(6)
	f := newFake(append(items, mapItem("", ids...))...)
	r := pull(t, f)
	f.broken = 7
	before := r.read(t, "comments/7/0001.md")
	if err := os.WriteFile(filepath.Join(r.out, "keep"), nil, 0o644); err != nil {
		t.Fatal(err)
	}

	err := puller(f, nil, &bytes.Buffer{}).Pull(mirror.Options{Out: r.out, Refresh: true})

	if err == nil || !strings.Contains(err.Error(), "comments are down") {
		t.Errorf("err = %v", err)
	}
	if _, serr := os.Stat(filepath.Join(r.out, "keep")); serr != nil || r.read(t, "comments/7/0001.md") != before {
		t.Error("the old mirror was replaced")
	}
}
