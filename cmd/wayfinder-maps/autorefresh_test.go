package main

import (
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// probeGH is a fake gh whose probe answers updatedAt, and which serves a one-ticket map.
type probeGH struct {
	updatedAt string
	pulls     int
	fail      error
}

func (g *probeGH) run(_ string, args ...string) ([]byte, error) {
	if args[0] == "auth" {
		return []byte("tok\n"), nil
	}
	query := strings.Join(args, " ")
	switch {
	case g.fail != nil:
		return nil, g.fail
	case strings.Contains(query, "query WayfinderProbe("):
		return []byte(`{"data":{"repository":{"issue":{"updatedAt":"` + g.updatedAt + `","subIssues":{"nodes":[]}}}}}`), nil
	case strings.Contains(query, "query WayfinderMap("):
		g.pulls++
		return []byte(`{"data":{"repository":{"issue":{"title":"Live map","body":"## Destination\nD.","subIssues":{"totalCount":1,
		  "nodes":[{"id":"I_3","number":3,"title":"Pick a store","body":"B","state":"OPEN"}]}}}}}`), nil
	}
	return nil, errBoom
}

func autoRefreshMirror(t *testing.T, g *probeGH) (h http.Handler, mirror, target string) {
	t.Helper()
	cache := isolateGitHub(t, g.run)
	mirror = fakeMirror(t, cache, "acme/widgets", "Live map", 2)
	return newServer(""), mirror, "/api/autorefresh?effort=" + url.QueryEscape(mirror)
}

func TestAutoRefreshPullsOnlyWhenGitHubMoved(t *testing.T) {
	g := &probeGH{updatedAt: "1"}
	h, mirror, target := autoRefreshMirror(t, g)
	refresh := func() string { return call(h, "POST", target, true).Body.String() }

	first := refresh() // a mirror without a stamp is brought up to date once
	if g.pulls != 1 || !strings.Contains(first, `data: {"pulled":true}`) {
		t.Fatalf("pulls = %d, stream = %q", g.pulls, first)
	}
	if _, err := os.Stat(filepath.Join(mirror, "tickets", "3-pick-a-store.md")); err != nil {
		t.Error(err)
	}
	version := effortVersion(mirror)

	unmoved := refresh()
	if g.pulls != 1 || !strings.Contains(unmoved, `data: {"pulled":false}`) || strings.Contains(unmoved, `"batches":1`) {
		t.Errorf("pulls = %d, stream = %q", g.pulls, unmoved)
	}
	if effortVersion(mirror) != version {
		t.Error("an unmoved map changed the version the viewer polls")
	}

	g.updatedAt = "2"
	moved := refresh()
	if g.pulls != 2 || !strings.Contains(moved, `"batches":1`) || !strings.Contains(moved, `data: {"pulled":true}`) {
		t.Errorf("pulls = %d, stream = %q", g.pulls, moved)
	}
}

func TestAutoRefreshStreamsAFailedProbeAsAnError(t *testing.T) {
	g := &probeGH{fail: errBoom}
	h, _, target := autoRefreshMirror(t, g)

	body := call(h, "POST", target, true).Body.String()

	if !strings.Contains(body, "event: error") || !strings.Contains(body, "boom") || strings.Contains(body, "event: done") {
		t.Errorf("stream = %q", body)
	}
}

func TestAutoRefreshWaitsForARunningPull(t *testing.T) {
	g := &probeGH{updatedAt: "1"}
	h, _, target := autoRefreshMirror(t, g)
	pullMu.Lock()
	done := make(chan struct{})

	go func() { call(h, "POST", target, true); close(done) }()

	select {
	case <-done:
		t.Fatal("ran beside another pull")
	case <-time.After(50 * time.Millisecond):
	}
	pullMu.Unlock()
	<-done
}

func TestAutoRefreshRejectsBadRequests(t *testing.T) {
	g := &probeGH{updatedAt: "1"}
	h, _, target := autoRefreshMirror(t, g)

	for name, code := range map[string]int{
		"no header":    call(h, "POST", target, false).Code,
		"GET":          call(h, "GET", target, true).Code,
		"not a mirror": call(h, "POST", "/api/autorefresh?effort="+url.QueryEscape(t.TempDir()), true).Code,
	} {
		if code != http.StatusBadRequest {
			t.Errorf("%s = %d, want 400", name, code)
		}
	}
	if g.pulls != 0 {
		t.Errorf("pulls = %d", g.pulls)
	}
}
