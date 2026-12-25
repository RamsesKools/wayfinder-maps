package main

import (
	"bytes"
	"errors"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

// fakeAZ swaps in an az serving a map with one ticket, and counts its calls.
func fakeAZ(t *testing.T) *int {
	t.Helper()
	calls := new(int)
	old := azRunner
	azRunner = func(_ []string, args ...string) ([]byte, error) {
		*calls++
		if strings.Contains(strings.Join(args, " "), "workItemTypes") {
			return []byte(`{"value":[]}`), nil
		}
		return []byte(`{"value":[{"id":10,"fields":{"System.Title":"Map","System.Description":"b","System.TeamProject":"widgets"},
		  "relations":[{"rel":"System.LinkTypes.Hierarchy-Forward","url":"x/10"}]}]}`), nil
	}
	t.Cleanup(func() { azRunner = old })
	return calls
}

func noGH(t *testing.T) func(string, ...string) ([]byte, error) {
	return func(string, ...string) ([]byte, error) { t.Error("gh called"); return nil, errors.New("boom") }
}

func TestPullCmdAcceptsAzureDevOpsURLs(t *testing.T) {
	for _, tc := range []struct {
		name string
		args []string
		out  string // "" is the default under .plan/
	}{
		{"work item URL", []string{"https://dev.azure.com/acme/widgets/_workitems/edit/10"}, ""},
		{"work item URL, out", []string{"https://acme.visualstudio.com/widgets/_workitems/edit/10", "o"}, "o"},
		{"project URL", []string{"https://dev.azure.com/acme/widgets", "10"}, ""},
		{"project URL, out", []string{"https://dev.azure.com/acme/widgets", "10", "o"}, "o"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			isolateConfig(t)
			t.Chdir(t.TempDir())
			fakeAZ(t)
			var out, errw bytes.Buffer

			if code := pullCmd(append([]string{"-q"}, tc.args...), noGH(t), &out, &errw); code != 0 {
				t.Fatalf("code %d, stderr %q", code, errw.String())
			}

			dir := tc.out
			if dir == "" {
				dir = ".plan/map"
			}
			if src, ok := mirror.ReadSource(dir); !ok || src.Repo != "acme/widgets" || src.Map != 10 || src.Backend != mirror.AzureDevOps {
				t.Errorf("source in %s = %+v, %v", dir, src, ok)
			}
		})
	}
}

func TestPullCmdRejectsBadAzureDevOpsInput(t *testing.T) {
	isolateConfig(t)
	calls := fakeAZ(t)
	for _, tc := range []struct {
		args []string
		msg  string
	}{
		{[]string{"https://dev.azure.com/acme/widgets"}, "name the map by its work item"},
		{[]string{"https://dev.azure.com/acme/widgets", "x"}, "positive integer"},
		{[]string{"https://dev.azure.com/acme"}, "_workitems/edit/<id>"},
		{[]string{"--account", "bob", "https://dev.azure.com/acme/widgets", "10"}, "--account is for GitHub"},
	} {
		var out, errw bytes.Buffer
		if code := pullCmd(tc.args, noGH(t), &out, &errw); code != 2 || !strings.Contains(errw.String(), tc.msg) {
			t.Errorf("%v: code %d, stderr %q; want 2 containing %q", tc.args, code, errw.String(), tc.msg)
		}
	}
	if *calls != 0 {
		t.Errorf("%d az calls", *calls)
	}
}

func TestViewerRefreshesAnAzureDevOpsMirror(t *testing.T) {
	isolateGitHub(t, noGH(t))
	calls := fakeAZ(t)
	t.Chdir(t.TempDir())
	var out, errw bytes.Buffer
	if code := pullCmd([]string{"-q", "https://dev.azure.com/acme/widgets", "10", "o"}, noGH(t), &out, &errw); code != 0 {
		t.Fatal(errw.String())
	}
	dir, _ := filepath.Abs("o")
	h, effort := newServer(""), url.QueryEscape(dir)
	*calls = 0

	auto := call(h, "POST", "/api/autorefresh?effort="+effort, true).Body.String()
	if *calls != 0 || !strings.Contains(auto, `data: {"pulled":false}`) {
		t.Errorf("%d az calls, stream = %q", *calls, auto)
	}
	button := call(h, "POST", "/api/pull?effort="+effort, true).Body.String()
	if *calls == 0 || !strings.Contains(button, "event: done") {
		t.Errorf("%d az calls, stream = %q", *calls, button)
	}
	// The viewer's issue links say GitHub, so a mirror without them gets none.
	graph := call(h, "GET", "/api/graph?effort="+effort, false).Body.String()
	if strings.Contains(graph, `"issue`) {
		t.Errorf("graph = %s", graph)
	}
	if _, err := os.Stat(filepath.Join(dir, "tickets")); err != nil {
		t.Error(err)
	}
}

func TestPullKeepsOtherMapsWhenATitleHasNoSlug(t *testing.T) {
	isolateConfig(t)
	t.Chdir(t.TempDir())
	fakeAZ(t)
	inner := azRunner
	azRunner = func(env []string, args ...string) ([]byte, error) {
		b, err := inner(env, args...)
		return bytes.Replace(b, []byte(`"Map"`), []byte(`"地図"`), 1), err
	}
	if err := os.MkdirAll(".plan/other", 0o755); err != nil {
		t.Fatal(err)
	}
	var out, errw bytes.Buffer

	if code := pullCmd([]string{"-q", "https://dev.azure.com/acme/widgets", "10"}, noGH(t), &out, &errw); code != 0 {
		t.Fatal(errw.String())
	}

	for _, dir := range []string{".plan/other", ".plan/map-10/tickets/10-ticket.md"} {
		if _, err := os.Stat(dir); err != nil {
			t.Error(err)
		}
	}
}

func TestGraphCarriesAnAzureDevOpsMapsComments(t *testing.T) {
	isolateConfig(t)
	t.Chdir(t.TempDir())
	fakeAZ(t)
	var out, errw bytes.Buffer
	if code := pullCmd([]string{"-q", "https://dev.azure.com/acme/widgets", "10", "o"}, noGH(t), &out, &errw); code != 0 {
		t.Fatal(errw.String())
	}
	note := wayfinder.Comment{Author: "Pat Jones", CreatedAt: "2026-01-03T10:00:00Z", HTMLURL: "https://dev.azure.com/acme/_workitems/edit/10", Body: "Map note."}
	if err := wayfinder.WriteComments("o", wayfinder.MapCommentsFile, []wayfinder.Comment{note}); err != nil {
		t.Fatal(err)
	}
	e, err := wayfinder.Load("o")
	if err != nil {
		t.Fatal(err)
	}

	g := buildGraph(e)

	if g.Issue == nil || g.Issue.URL != "" || g.Issue.CommentCount != 1 || len(g.Issue.Comments) != 1 {
		t.Errorf("issue = %+v", g.Issue)
	}
}
