package ghpull

import (
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

// probeTicket is a sub-issue as the probe sees it.
func probeTicket(number int, updatedAt string) object {
	return object{"number": number, "updatedAt": updatedAt}
}

// saveProbe sets what the probe of map #10 answers, one page per slice.
func (f *fakeGH) saveProbe(mapUpdatedAt string, pages ...[]object) {
	f.t.Helper()
	for i, nodes := range pages {
		name := "probe__10.json"
		if i > 0 {
			name = fmt.Sprintf("probe__10__c%d.json", i)
		}
		f.save(name, object{"data": object{"repository": object{"issue": object{
			"updatedAt": mapUpdatedAt,
			"subIssues": object{"nodes": nodes, "pageInfo": object{"hasNextPage": i < len(pages)-1, "endCursor": fmt.Sprintf("c%d", i+1)}},
		}}}})
	}
}

// ran counts the calls of a GraphQL operation.
func (f *fakeGH) ran(operation string) int {
	n := 0
	for _, c := range f.calls {
		if slices.ContainsFunc(c.args, func(a string) bool { return strings.HasPrefix(a, "query=query "+operation+"(") }) {
			n++
		}
	}
	return n
}

// probed is a mirror of the full scenario, pulled while the probe answered one ticket per page.
func probed(t *testing.T, pages ...[]object) (*fakeGH, *testPuller, string) {
	t.Helper()
	f := fixtures(t)
	f.saveProbe("2026-01-01T00:00:00Z", pages...)
	p, _, _ := f.puller(nil)
	out := filepath.Join(t.TempDir(), "out")
	if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
		t.Fatal(err)
	}
	f.calls = nil
	return f, p, out
}

func ifChanged(t *testing.T, p *testPuller, out string) bool {
	t.Helper()
	pulled, err := p.PullIfChanged(Options{Out: out})
	if err != nil {
		t.Fatal(err)
	}
	return pulled
}

func TestPullIfChangedLeavesAnUnmovedMapAlone(t *testing.T) {
	f, p, out := probed(t, []object{probeTicket(11, "2026-01-01T00:00:00Z")})
	marker := filepath.Join(out, "marker")
	os.WriteFile(marker, nil, 0o644)
	var steps []Step

	pulled, err := p.PullIfChanged(Options{Out: out, Progress: func(s Step) { steps = append(steps, s) }})

	if err != nil || pulled {
		t.Fatalf("pulled = %v, err = %v", pulled, err)
	}
	if f.ran("WayfinderProbe") != 1 || f.ran("WayfinderMap") != 0 {
		t.Errorf("want one probe and no pull: %v", f.calls)
	}
	if _, err := os.Stat(marker); err != nil || len(steps) != 0 {
		t.Errorf("mirror rewritten or progress reported: %v, %v", err, steps)
	}
}

func TestPullIfChangedPullsOnceWhenTheMapMoves(t *testing.T) {
	page1 := []object{probeTicket(11, "2026-01-01T00:00:00Z")}
	page2 := []object{probeTicket(12, "2026-01-01T00:00:00Z")}
	linked := probeTicket(11, "2026-01-01T00:00:00Z")
	linked["closedByPullRequestsReferences"] = object{"totalCount": 1, "nodes": []any{object{"url": "u", "merged": false}}}
	for _, tc := range []struct {
		name  string
		move  func(f *fakeGH)
		pages int
	}{
		{"map edited", func(f *fakeGH) { f.saveProbe("2026-02-01T00:00:00Z", page1) }, 1},
		{"ticket edited", func(f *fakeGH) {
			f.saveProbe("2026-01-01T00:00:00Z", []object{probeTicket(11, "2026-02-01T00:00:00Z")})
		}, 1},
		{"ticket added", func(f *fakeGH) { f.saveProbe("2026-01-01T00:00:00Z", append(slices.Clone(page1), page2...)) }, 1},
		{"PR linked without a ticket update", func(f *fakeGH) { f.saveProbe("2026-01-01T00:00:00Z", []object{linked}) }, 1},
		{"second probe page", func(f *fakeGH) {
			f.saveProbe("2026-01-01T00:00:00Z", page1, []object{probeTicket(12, "2026-02-01T00:00:00Z")})
		}, 2},
	} {
		t.Run(tc.name, func(t *testing.T) {
			initial := [][]object{page1}
			if tc.pages == 2 {
				initial = append(initial, page2)
			}
			f, p, out := probed(t, initial...)
			tc.move(f)
			os.Remove(filepath.Join(out, "map.md"))

			if !ifChanged(t, p, out) {
				t.Fatal("a moved map was not pulled")
			}

			assertTree(t, filepath.Join(out, "tickets"), filepath.Join("testdata", "full", "golden", "tickets"))
			if _, err := os.Stat(filepath.Join(out, "map.md")); err != nil {
				t.Error(err)
			}
			if got := f.ran("WayfinderProbe"); got != tc.pages {
				t.Errorf("%d probe calls, want one per page (%d): the pull must reuse the probe", got, tc.pages)
			}
			if ifChanged(t, p, out) {
				t.Error("pulled again with nothing new")
			}
		})
	}
}

func TestPullIfChangedPullsAMirrorWithoutAStamp(t *testing.T) {
	f := fixtures(t)
	p, _, _ := f.puller(nil)
	out := filepath.Join(t.TempDir(), "out")
	// No probe fixture: the probe fails, and a plain pull goes ahead without a stamp.
	if err := p.Pull(Options{Repo: "acme/widgets", Map: 10, Out: out}); err != nil {
		t.Fatal(err)
	}
	if src, _ := ReadSource(out); src.Stamp != "" {
		t.Fatalf("stamp = %q", src.Stamp)
	}
	f.saveProbe("2026-01-01T00:00:00Z", []object{probeTicket(11, "2026-01-01T00:00:00Z")})

	if !ifChanged(t, p, out) || ifChanged(t, p, out) {
		t.Error("want exactly one pull to establish the stamp")
	}
}

func TestAChangeLandingDuringAPullIsPulledNextTime(t *testing.T) {
	f, p, out := probed(t, []object{probeTicket(11, "2026-01-01T00:00:00Z")})
	f.saveProbe("2026-02-01T00:00:00Z", []object{probeTicket(11, "2026-01-01T00:00:00Z")})
	landed := false

	_, err := p.PullIfChanged(Options{Out: out, Progress: func(Step) {
		if !landed {
			landed = true
			f.saveProbe("2026-03-01T00:00:00Z", []object{probeTicket(11, "2026-01-01T00:00:00Z")})
		}
	}})

	if err != nil || !ifChanged(t, p, out) {
		t.Errorf("the change was lost, err = %v", err)
	}
}

func TestPullIfChangedReportsAFailedProbeAndKeepsTheMirror(t *testing.T) {
	f, p, out := probed(t, []object{probeTicket(11, "2026-01-01T00:00:00Z")})
	os.Remove(filepath.Join(f.dir, "probe__10.json"))
	before := readTree(t, out)

	pulled, err := p.PullIfChanged(Options{Out: out})

	if pulled || err == nil || !strings.Contains(err.Error(), "cannot read acme/widgets#10 as gh account 'alice'") {
		t.Errorf("pulled = %v, err = %v", pulled, err)
	}
	if f.ran("WayfinderMap") != 0 || !maps.Equal(readTree(t, out), before) {
		t.Error("the mirror was touched")
	}
}

func TestPullIfChangedProbesAsTheRecordedAccount(t *testing.T) {
	f, p, out := probed(t, []object{probeTicket(11, "2026-01-01T00:00:00Z")})

	ifChanged(t, p, out)

	for _, c := range f.calls[1:] {
		if c.token != "tok-alice" {
			t.Errorf("call without alice's token: %v", c)
		}
	}
}
