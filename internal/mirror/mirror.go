// Package mirror keeps a local .plan/ copy of a wayfinder map that lives in an
// issue tracker. It owns the files; a Backend reads the tracker.
package mirror

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"iter"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/marks"
	"github.com/RamsesKools/wayfinder-maps/internal/version"
	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

// Backend reads one map from a tracker. Its errors say what to do next.
type Backend interface {
	// Source is what to record for this map, with the sign-in that was used.
	Source() Source
	// Stamp is a token that moves when the map does.
	Stamp() (string, error)
	Fetch() (*Map, error)
}

// Connect signs in to the backend of src. A non-empty account overrides the
// recorded one. src comes from the caller or a .source.json, so it may be incomplete.
type Connect func(src Source, account string) (Backend, error)

// Map is a fetched map. Its tickets arrive in batches.
type Map struct {
	// Tracker is the backend's name as shown to people.
	Tracker     string
	Title, Body string
	// Style, Info and BrokenLine are what the map item's marks say, see package marks.
	Style, Info string
	BrokenLine  bool
	Comments    []wayfinder.Comment
	First       *Batch
}

// Batch is one round of tickets.
type Batch struct {
	Tickets iter.Seq2[Ticket, error]
	// Total and Batches are the expected tickets and batches of the whole map.
	Total, Batches int
	// Next fetches the following batch; nil on the last one.
	Next func() (*Batch, error)
}

// Ticket is one ticket of a map.
type Ticket struct {
	Num int
	// URL is the ticket's browser link, which the map body may refer to.
	URL         string
	Title, Body string
	// Type is a wayfinder ticket type.
	Type string
	AFK  bool
	// HITL is an explicit mark, not just the lack of AFK; it wins over AFK.
	HITL bool
	// Info and BrokenLine say where the type and AFK mark come from, see package marks.
	Info       string
	BrokenLine bool
	// Untyped says the marks name no type, so Type is a guess.
	Untyped   bool
	BlockedBy []int
	// Created and Updated are RFC 3339 times.
	Created, Updated   string
	Assignee, PR       string
	Closed, NotPlanned bool
	Comments           []wayfinder.Comment
}

// Error carries the process exit code for failures the caller caused (usage, an
// unknown account, a map without tickets). Other errors exit 1.
type Error struct {
	Code int
	Msg  string
}

func (e *Error) Error() string { return e.Msg }

// UserError is an *Error with exit code 2.
func UserError(format string, a ...any) error {
	return &Error{Code: 2, Msg: fmt.Sprintf(format, a...)}
}

// Step is how far a pull has come, in mirrored items and fetched batches. Both
// totals move: they are 1 until the first batch is in.
type Step struct {
	Done    int `json:"done"`
	Total   int `json:"total"`
	Batch   int `json:"batch"`
	Batches int `json:"batches"`
}

// Options selects what to pull. With Refresh, only Out is read and the source
// comes from <Out>/.source.json.
type Options struct {
	Source  Source
	Out     string
	Refresh bool
	// Account pulls as this account and records it in .source.json.
	Account string
	// Progress, if set, is called at the start and once per batch.
	Progress func(Step)
}

// Puller mirrors maps, logging each ticket to Stdout.
type Puller struct {
	Connect Connect
	Stdout  io.Writer
}

// Pull mirrors the map into o.Out. The mirror is built in a staging dir and
// swapped in at the end, so a failed pull leaves the previous mirror intact.
func (p *Puller) Pull(o Options) error {
	_, err := p.pull(o, false)
	return err
}

// PullIfChanged refreshes the mirror at o.Out only when the map moved since it
// was pulled, and reports whether it did.
func (p *Puller) PullIfChanged(o Options) (bool, error) {
	o.Refresh = true
	return p.pull(o, true)
}

func (p *Puller) pull(o Options, ifChanged bool) (bool, error) {
	src := o.Source
	if o.Refresh {
		recorded, ok := ReadSource(o.Out)
		if !ok {
			return false, UserError("--refresh needs a pulled map dir containing .source.json")
		}
		src = recorded
	}
	b, err := p.Connect(src, o.Account)
	if err != nil {
		return false, err
	}

	// Taken before the fetch, so a change landing during the pull shows next time.
	stamp, err := b.Stamp()
	if ifChanged && (err != nil || stamp == src.Stamp) {
		return false, err
	}
	if err != nil {
		stamp = ""
	}

	progress := o.Progress
	if progress == nil {
		progress = func(Step) {}
	}
	progress(Step{Total: 1, Batches: 1})
	m, err := b.Fetch()
	if err != nil {
		return false, err
	}

	src = b.Source()
	src.Stamp, src.Version = stamp, version.Build()
	out := o.Out
	if out == "" {
		slug := Slugify(m.Title)
		if slug == "" {
			slug = fmt.Sprintf("map-%d", src.Map)
		}
		out = filepath.Join(".plan", slug)
	}
	count, err := p.write(out, src, m, progress)
	if err != nil {
		return false, err
	}
	fmt.Fprintf(p.Stdout, "wayfinder-maps pull: %s#%d -> %s (%d tickets)\n", src.Repo, src.Map, out, count)
	return true, nil
}

// write builds the mirror beside out, swaps it in and counts its tickets.
func (p *Puller) write(out string, src Source, m *Map, progress func(Step)) (int, error) {
	if err := os.MkdirAll(filepath.Dir(out), 0o755); err != nil {
		return 0, err
	}
	stage, err := os.MkdirTemp(filepath.Dir(out), ".wayfinder-pull-")
	if err != nil {
		return 0, err
	}
	defer os.RemoveAll(stage)
	if err := os.Chmod(stage, 0o755); err != nil {
		return 0, err
	}
	if err := os.Mkdir(filepath.Join(stage, "tickets"), 0o755); err != nil {
		return 0, err
	}
	if err := wayfinder.WriteComments(stage, wayfinder.MapCommentsFile, m.Comments); err != nil {
		return 0, err
	}

	var lists sections
	var links []link
	for batch, n := m.First, 1; ; n++ {
		for t, err := range batch.Tickets {
			if err != nil {
				return 0, err
			}
			file, err := p.writeTicket(stage, m.Tracker, t, &lists)
			if err != nil {
				return 0, err
			}
			links = append(links, link{regexp.MustCompile(regexp.QuoteMeta(t.URL) + `([^0-9]|$)`), file})
		}
		done := len(links) + 1
		if batch.Next == nil {
			progress(Step{Done: done, Total: done, Batch: n, Batches: n})
			break
		}
		progress(Step{Done: done, Total: max(batch.Total, len(links)+1) + 1, Batch: n, Batches: max(batch.Batches, n+1)})
		if batch, err = batch.Next(); err != nil {
			return 0, err
		}
	}

	if err := os.WriteFile(filepath.Join(stage, "map.md"), []byte(mapFile(m, links, lists)), 0o644); err != nil {
		return 0, err
	}
	var sb bytes.Buffer
	enc := json.NewEncoder(&sb)
	enc.SetEscapeHTML(false)
	enc.SetIndent("", "  ")
	if err := enc.Encode(src); err != nil {
		return 0, err
	}
	if err := os.WriteFile(filepath.Join(stage, ".source.json"), sb.Bytes(), 0o644); err != nil {
		return 0, err
	}
	if err := os.RemoveAll(out); err != nil {
		return 0, err
	}
	return len(links), os.Rename(stage, out)
}

// link turns a ticket's URL into its mirrored file.
type link struct {
	url  *regexp.Regexp
	file string
}

// sections are the map's generated ticket lists.
type sections struct{ decisions, implemented, outOfScope strings.Builder }

// mapFile is the map body with ticket URLs pointed at the mirrored files. A
// section the body lacks is generated from ticket states.
func mapFile(m *Map, links []link, lists sections) string {
	body := strings.TrimRight(m.Body, "\n")
	for _, l := range links {
		body = l.url.ReplaceAllString(body, l.file+"${1}")
	}
	body = strings.TrimRight(body, "\n")

	var mb strings.Builder
	var marked strings.Builder
	if m.Style != "" {
		fmt.Fprintf(&marked, "style: %s\n", m.Style)
	}
	if m.Info == marks.Conflict {
		fmt.Fprintf(&marked, "info: %s\n", m.Info)
	}
	if m.BrokenLine {
		marked.WriteString("line: broken\n")
	}
	if marked.Len() > 0 {
		fmt.Fprintf(&mb, "---\n%s---\n\n", &marked)
	}
	fmt.Fprintf(&mb, "# %s\n\n%s\n", m.Title, body)
	for _, s := range []struct{ heading, list string }{
		{"## Decisions so far", lists.decisions.String()},
		{"## Implemented so far", lists.implemented.String()},
		{"## Out of scope", lists.outOfScope.String()},
	} {
		if s.list == "" || regexp.MustCompile(`(?m)^`+regexp.QuoteMeta(s.heading)).MatchString(body) {
			continue
		}
		fmt.Fprintf(&mb, "\n%s\n\n%s", s.heading, s.list)
	}
	return mb.String()
}

// writeTicket writes one ticket file and its comments, files the ticket into
// the map sections and returns its relative link.
func (p *Puller) writeTicket(dir, tracker string, t Ticket, lists *sections) (string, error) {
	blockedBy := t.BlockedBy
	if blockedBy == nil {
		blockedBy = []int{}
	}
	blockedJSON, _ := json.Marshal(blockedBy)

	slug := Slugify(t.Title)
	if slug == "" {
		slug = "ticket" // The parser skips "7-.md".
	}
	name := fmt.Sprintf("%d-%s.md", t.Num, slug)
	file := "./tickets/" + name

	var f strings.Builder
	fmt.Fprintf(&f, "---\ntype: %s\nblocked_by: %s\n", t.Type, blockedJSON)
	if t.Created != "" {
		fmt.Fprintf(&f, "created: %s\n", t.Created)
	}
	if t.PR != "" {
		fmt.Fprintf(&f, "pr: %s\n", t.PR)
	}
	if t.HITL {
		f.WriteString("afk: false\n")
	} else if t.AFK {
		f.WriteString("afk: true\n")
	}
	if t.Info != "" {
		fmt.Fprintf(&f, "info: %s\n", t.Info)
	}
	if t.BrokenLine {
		f.WriteString("line: broken\n")
	}
	if t.Untyped {
		f.WriteString("untyped: true\n")
	}
	if !t.Closed && t.Assignee != "" {
		fmt.Fprintf(&f, "claimed_by: %s\nclaimed_at: %s\n", t.Assignee, t.Updated)
	}
	fmt.Fprintf(&f, "---\n\n# %s\n\n%s\n", t.Title, t.Body)

	state := "open"
	if t.Closed {
		state = "closed"
		heading, list := "Answer", &lists.decisions
		switch {
		case t.NotPlanned:
			heading, list = "Ruled out", &lists.outOfScope
		case t.Type == string(wayfinder.TypeImplement):
			list = &lists.implemented
		}
		fmt.Fprintf(&f, "\n## %s\n\n%s\n", heading, closedAnswer(tracker, t))
		fmt.Fprintf(list, "- [%s](%s)\n", t.Title, file)
	}
	if err := os.WriteFile(filepath.Join(dir, "tickets", name), []byte(f.String()), 0o644); err != nil {
		return "", err
	}
	if err := wayfinder.WriteComments(dir, strconv.Itoa(t.Num), t.Comments); err != nil {
		return "", err
	}

	line := fmt.Sprintf("  #%d  %s  %s", t.Num, t.Type, state)
	if t.Assignee != "" {
		line += "  @" + t.Assignee
	}
	fmt.Fprintln(p.Stdout, line)
	return file, nil
}

// closedAnswer is the answer of a closed ticket, which needs prose to count as closed.
func closedAnswer(tracker string, t Ticket) string {
	if t.Type == string(wayfinder.TypeImplement) && !t.NotPlanned && t.PR != "" {
		return "Shipped in " + t.PR + "."
	}
	if len(t.Comments) > 0 {
		return "_Closed on " + tracker + "; see its comments._"
	}
	return "_Closed on " + tracker + " with no answer comment._"
}

var nonSlug = regexp.MustCompile(`[^a-z0-9]+`)

// Slugify lowercases ASCII, collapses other runs to "-", and caps at 50 chars.
func Slugify(s string) string {
	lower := strings.Map(func(r rune) rune {
		if r >= 'A' && r <= 'Z' {
			return r + 'a' - 'A'
		}
		return r
	}, s)
	s = strings.Trim(nonSlug.ReplaceAllString(lower, "-"), "-")
	if len(s) > 50 {
		s = s[:50]
	}
	return strings.TrimRight(s, "-")
}
