package ghpull

import (
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"
)

func TestPullReadsTheMapMarkAndTicketLines(t *testing.T) {
	f := newFakeGH(t, "full")
	f.dir = t.TempDir()
	f.save("map__9.json", json.RawMessage(`{"data":{"repository":{"issue":{"title":"Plot","body":"## Destination\n\nDone.",
		"labels":{"nodes":[{"name":"wayfinder:map"}]},
		"subIssues":{"totalCount":3,"nodes":[
		 {"number":1,"title":"A","body":"Which?\r\n\r\n**Wayfinder: research, afk**","state":"OPEN"},
		 {"number":3,"title":"C","body":"Wayfinder: afk","state":"OPEN"},
		 {"number":2,"title":"B","body":"Why?\n\nWayfinder: task, out-of-scope","state":"CLOSED","stateReason":"COMPLETED"}
		]}}}}}`))
	p, _, _ := f.puller(nil)
	out := filepath.Join(t.TempDir(), "out")

	if err := p.Pull(Options{Repo: "acme/widgets", Map: 9, Out: out}); err != nil {
		t.Fatal(err)
	}

	tree := readTree(t, out)
	for name, want := range map[string]string{
		"map.md":         "---\nstyle: labels\n---\n\n# Plot\n",
		"tickets/1-a.md": "---\ntype: research\nblocked_by: []\nafk: true\ninfo: line\n---\n\n# A\n\nWhich?\n",
		"tickets/2-b.md": "## Ruled out\n",
		"tickets/3-c.md": "type: task\nblocked_by: []\nafk: true\ninfo: line\nuntyped: true\n",
	} {
		if !strings.Contains(tree[name], want) {
			t.Errorf("%s lacks %q:\n%s", name, want, tree[name])
		}
	}
}
