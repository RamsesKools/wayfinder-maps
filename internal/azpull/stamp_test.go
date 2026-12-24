package azpull_test

import (
	"bytes"
	"path/filepath"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

// stampFixture is a mirror of a two-ticket map, and a check of whether f moved past it.
func stampFixture(t *testing.T) (f *fakeAZ, moved func() bool) {
	t.Helper()
	f = newFake(mapItem("", 2, 3), item{id: 2, title: "Two", state: "To Do"}, item{id: 3, title: "Three", state: "To Do"})
	out := filepath.Join(t.TempDir(), "map")
	p := puller(f, nil, &bytes.Buffer{})
	if err := p.Pull(mirror.Options{Source: mirror.Source{Backend: mirror.AzureDevOps, Repo: "acme/" + project, Map: 1}, Out: out}); err != nil {
		t.Fatal(err)
	}
	return f, func() bool {
		t.Helper()
		pulled, err := p.PullIfChanged(mirror.Options{Out: out})
		if err != nil {
			t.Fatal(err)
		}
		return pulled
	}
}

func (f *fakeAZ) edit(id int, change func(*item)) {
	it := f.items[id]
	change(&it)
	f.items[id] = it
}

func TestAnUnchangedMapIsNotPulledAgain(t *testing.T) {
	f, moved := stampFixture(t)
	f.batches = nil

	if moved() {
		t.Error("pulled an unchanged map")
	}
	if len(f.batches) != 2 {
		t.Errorf("batches = %v, want the map and its tickets once", f.batches)
	}
}

func TestTheStampMovesWithARevisionOrALink(t *testing.T) {
	for name, change := range map[string]func(*fakeAZ){
		"ticket revision": func(f *fakeAZ) { f.edit(3, func(it *item) { it.rev++ }) },
		"map revision":    func(f *fakeAZ) { f.edit(1, func(it *item) { it.rev++ }) },
		// Azure DevOps moves no revision for these.
		"predecessor added": func(f *fakeAZ) { f.edit(3, func(it *item) { it.blocks = []int{2} }) },
		"child added": func(f *fakeAZ) {
			f.items[4] = item{id: 4, title: "Four", state: "To Do"}
			f.edit(1, func(it *item) { it.children = []int{2, 3, 4} })
		},
		"child removed":    func(f *fakeAZ) { f.edit(1, func(it *item) { it.children = []int{2} }) },
		"child unreadable": func(f *fakeAZ) { delete(f.items, 3) },
	} {
		t.Run(name, func(t *testing.T) {
			f, moved := stampFixture(t)

			change(f)

			if !moved() {
				t.Error("the change was not noticed")
			}
			if moved() {
				t.Error("pulled twice for one change")
			}
		})
	}
}

func TestTheStampMovesWhenAPredecessorIsRemoved(t *testing.T) {
	f, moved := stampFixture(t)
	f.edit(3, func(it *item) { it.blocks = []int{2} })
	moved()

	f.edit(3, func(it *item) { it.blocks = nil })

	if !moved() {
		t.Error("the change was not noticed")
	}
}
