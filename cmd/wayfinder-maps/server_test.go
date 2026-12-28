package main

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

func graphTicket(num int, typ wayfinder.Type, answered bool, pr string, afk bool, blocked ...int) *wayfinder.Ticket {
	t := &wayfinder.Ticket{Num: num, Path: "missing.md", Title: "T", Type: typ, BlockedBy: blocked, PR: pr, AFKFlag: afk}
	t.HasAnswer, t.AnswerHeading = answered, answered
	t.Derive()
	return t
}

func TestBuildGraphImplementFields(t *testing.T) {
	e := &wayfinder.Effort{
		Name: "e",
		Map:  wayfinder.ParseMap("map.md", "# M\n\n## Destination\nD.\n"),
		Tickets: []*wayfinder.Ticket{
			graphTicket(1, wayfinder.TypeGrilling, true, "", false),
			graphTicket(2, wayfinder.TypeImplement, true, "https://example.com/o/r/pull/2", true, 1),
			graphTicket(3, wayfinder.TypeImplement, false, "", true, 1),
			graphTicket(4, wayfinder.TypeGrilling, false, "", false),
			graphTicket(5, wayfinder.TypeTask, false, "", true),
			graphTicket(6, wayfinder.TypeResearch, false, "", false, 4),
		},
	}
	g := buildGraph(e)

	byNum := map[int]nodeDoc{}
	for _, n := range g.Nodes {
		byNum[n.Num] = n
	}
	if n := byNum[1]; n.Kind != "decision" || n.AFK || n.PR != "" {
		t.Errorf("grilling node = %+v", n)
	}
	if n := byNum[2]; n.Kind != "implement" || !n.AFK || n.PR != "https://example.com/o/r/pull/2" {
		t.Errorf("resolved implement node = %+v", n)
	}
	if n := byNum[5]; n.Kind != "decision" || !n.AFK {
		t.Errorf("afk task node = %+v", n)
	}

	c := g.Counts
	if c.Total != 6 || c.Resolved != 2 || c.Open != 4 {
		t.Errorf("overall counts = %+v", c)
	}
	if c.Decisions.Total != 4 || c.Decisions.Resolved != 1 || c.Decisions.Open != 3 {
		t.Errorf("decision counts = %+v", c.Decisions)
	}
	if c.Implement.Total != 2 || c.Implement.Resolved != 1 || c.Implement.Open != 1 {
		t.Errorf("implement counts = %+v", c.Implement)
	}
	if c.Frontier != (frontierDoc{AFK: 2, HITL: 1, Total: 3}) {
		t.Errorf("frontier counts = %+v, want afk 2 (03, 05) hitl 1 (04); 06 is blocked", c.Frontier)
	}
}

func TestGraphJSONKeepsExistingFieldsAndOmitsEmptyPR(t *testing.T) {
	e := &wayfinder.Effort{
		Name:    "e",
		Map:     wayfinder.ParseMap("map.md", "# M\n\n## Destination\nD.\n"),
		Tickets: []*wayfinder.Ticket{graphTicket(1, wayfinder.TypeGrilling, false, "", false)},
	}
	b, err := json.Marshal(buildGraph(e))
	if err != nil {
		t.Fatal(err)
	}
	var doc struct {
		Counts map[string]json.RawMessage   `json:"counts"`
		Nodes  []map[string]json.RawMessage `json:"nodes"`
	}
	if err := json.Unmarshal(b, &doc); err != nil {
		t.Fatal(err)
	}
	for _, k := range []string{"resolved", "claimed", "open", "outOfScope", "total", "decisions", "implement", "frontier"} {
		if _, ok := doc.Counts[k]; !ok {
			t.Errorf("counts.%s missing", k)
		}
	}
	for _, k := range []string{"num", "title", "type", "status", "rank", "undermined", "blockers", "body", "kind", "afk", "hitlMarked"} {
		if _, ok := doc.Nodes[0][k]; !ok {
			t.Errorf("node.%s missing", k)
		}
	}
	if got := string(doc.Nodes[0]["hitlMarked"]); got != "false" {
		t.Errorf("unmarked node hitlMarked = %s", got)
	}
	if _, ok := doc.Nodes[0]["pr"]; ok {
		t.Error("empty pr should be omitted")
	}
}

func TestOpenEndpoint(t *testing.T) {
	var opened []string
	old := openURL
	openURL = func(u string) error { opened = append(opened, u); return nil }
	t.Cleanup(func() { openURL = old })
	h := newServer("")

	do := func(method, body string, hdr bool) int {
		req := httptest.NewRequest(method, "/api/open", strings.NewReader(body))
		if hdr {
			req.Header.Set("X-Wayfinder", "1")
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code
	}

	if c := do("POST", "https://example.com/o/r/pull/2", true); c != http.StatusNoContent {
		t.Errorf("valid open = %d", c)
	}
	for name, c := range map[string]int{
		"no header":  do("POST", "https://example.com/", false),
		"GET":        do("GET", "https://example.com/", true),
		"file URL":   do("POST", "file:///etc/passwd", true),
		"javascript": do("POST", "javascript:alert(1)", true),
		"empty":      do("POST", "", true),
	} {
		if c != http.StatusBadRequest {
			t.Errorf("%s = %d, want 400", name, c)
		}
	}
	if len(opened) != 1 || opened[0] != "https://example.com/o/r/pull/2" {
		t.Errorf("opened = %v", opened)
	}
}

func TestPullEndpoint(t *testing.T) {
	dir := t.TempDir()
	plain := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, ".source.json"), []byte(`{"repo":"o/r","map":3,"auth":"gh","account":"me"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	var pulled []string
	old := runPull
	var fail error
	runPull = func(e string, progress func(mirror.Step)) error {
		pulled = append(pulled, e)
		progress(mirror.Step{Done: 1, Total: 3, Batches: 1})
		progress(mirror.Step{Done: 2, Total: 4, Batch: 1, Batches: 2})
		return fail
	}
	defer func() { runPull = old }()
	h := newServer("")

	var body string
	post := func(effort string, hdr bool) int {
		req := httptest.NewRequest(http.MethodPost, "/api/pull?effort="+url.QueryEscape(effort), nil)
		if hdr {
			req.Header.Set("X-Wayfinder", "1")
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		body = rec.Body.String()
		return rec.Code
	}
	if c := post(dir, false); c != http.StatusBadRequest {
		t.Errorf("no header: %d", c)
	}
	if c := post(plain, true); c != http.StatusBadRequest {
		t.Errorf("not a mirror: %d", c)
	}
	if c := post(dir, true); c != http.StatusOK || len(pulled) != 1 || pulled[0] != dir {
		t.Errorf("pull: %d %v", c, pulled)
	}
	for _, want := range []string{"event: progress\ndata: {\"done\":2,\"total\":4,\"batch\":1,\"batches\":2}\n\n", "event: done\n"} {
		if !strings.Contains(body, want) {
			t.Errorf("stream missing %q: %q", want, body)
		}
	}
	fail = errors.New("gh account 'x' is not logged in")
	post(dir, true)
	if !strings.Contains(body, "event: error\ndata: {\"message\":\"gh account 'x' is not logged in\"}") || strings.Contains(body, "event: done") {
		t.Errorf("error stream: %q", body)
	}

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/source?effort="+url.QueryEscape(dir), nil))
	if !strings.Contains(rec.Body.String(), `"pullable":true`) || !strings.Contains(rec.Body.String(), `"account":"me"`) {
		t.Errorf("source = %s", rec.Body)
	}
}

func TestSettingsEndpoint(t *testing.T) {
	cfg := t.TempDir()
	t.Setenv("HOME", cfg)
	t.Setenv("XDG_CONFIG_HOME", cfg)
	t.Setenv("AppData", cfg)
	h := newServer("")

	get := func() (int, string) {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
		return rec.Code, strings.TrimSpace(rec.Body.String())
	}
	post := func(body string, hdr bool) int {
		req := httptest.NewRequest(http.MethodPost, "/api/settings", strings.NewReader(body))
		if hdr {
			req.Header.Set("X-Wayfinder", "1")
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code
	}

	if c, b := get(); c != http.StatusOK || b != `{"direction":"E","freezeNodes":false,"updateCheck":true,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("default = %d %s", c, b)
	}
	for _, d := range []string{"N", "NE", "E", "SE", "S", "SW", "W", "NW", "none"} {
		if c := post(`{"direction":"`+d+`"}`, true); c != http.StatusNoContent {
			t.Errorf("post %s = %d", d, c)
		}
		if _, b := get(); b != `{"direction":"`+d+`","freezeNodes":false,"updateCheck":true,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
			t.Errorf("after post %s: %s", d, b)
		}
	}

	// A fresh server reads the choice back from disk: it survives a restart.
	if _, b := func() (int, string) {
		rec := httptest.NewRecorder()
		newServer("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
		return rec.Code, strings.TrimSpace(rec.Body.String())
	}(); b != `{"direction":"none","freezeNodes":false,"updateCheck":true,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("after restart: %s", b)
	}

	for name, c := range map[string]int{
		"no header":      post(`{"direction":"N"}`, false),
		"unknown":        post(`{"direction":"up"}`, true),
		"empty":          post(`{"direction":""}`, true),
		"lowercase":      post(`{"direction":"se"}`, true),
		"not json":       post(`nope`, true),
		"missing field":  post(`{}`, true),
		"bad freeze":     post(`{"freezeNodes":"yes"}`, true),
		"bad dir+freeze": post(`{"direction":"up","freezeNodes":true}`, true),
	} {
		if c != http.StatusBadRequest {
			t.Errorf("%s = %d, want 400", name, c)
		}
	}
	if _, b := get(); b != `{"direction":"none","freezeNodes":false,"updateCheck":true,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("rejected posts changed the setting: %s", b)
	}

	// Partial updates merge into the stored settings.
	if c := post(`{"freezeNodes":true}`, true); c != http.StatusNoContent {
		t.Errorf("post freezeNodes = %d", c)
	}
	if _, b := get(); b != `{"direction":"none","freezeNodes":true,"updateCheck":true,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("freezeNodes kept no direction: %s", b)
	}
	if c := post(`{"direction":"W"}`, true); c != http.StatusNoContent {
		t.Errorf("post direction = %d", c)
	}
	if _, b := get(); b != `{"direction":"W","freezeNodes":true,"updateCheck":true,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("direction dropped freezeNodes: %s", b)
	}
	rec := httptest.NewRecorder()
	newServer("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
	if b := strings.TrimSpace(rec.Body.String()); b != `{"direction":"W","freezeNodes":true,"updateCheck":true,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("freezeNodes after restart: %s", b)
	}
	if c := post(`{"freezeNodes":false}`, true); c != http.StatusNoContent {
		t.Errorf("post freezeNodes false = %d", c)
	}

	// updateCheck merges too, and an old file without it keeps the default on.
	if c := post(`{"updateCheck":false}`, true); c != http.StatusNoContent {
		t.Errorf("post updateCheck = %d", c)
	}
	if _, b := get(); b != `{"direction":"W","freezeNodes":false,"updateCheck":false,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("updateCheck off: %s", b)
	}
	rec = httptest.NewRecorder()
	newServer("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
	if b := strings.TrimSpace(rec.Body.String()); b != `{"direction":"W","freezeNodes":false,"updateCheck":false,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("updateCheck after restart: %s", b)
	}
	f0, _ := settingsFile()
	os.WriteFile(f0, []byte(`{"direction":"S","freezeNodes":true}`), 0o644)
	if _, b := get(); b != `{"direction":"S","freezeNodes":true,"updateCheck":true,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("old file without updateCheck: %s", b)
	}

	// The default gh account merges, trims, and can be cleared.
	if c := post(`{"ghAccount":" alice "}`, true); c != http.StatusNoContent {
		t.Errorf("post ghAccount = %d", c)
	}
	if _, b := get(); b != `{"direction":"S","freezeNodes":true,"updateCheck":true,"ghAccount":"alice","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("ghAccount set: %s", b)
	}
	if c := post(`{"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true}`, true); c != http.StatusNoContent {
		t.Errorf("clear ghAccount = %d", c)
	}
	if _, b := get(); b != `{"direction":"S","freezeNodes":true,"updateCheck":true,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("ghAccount cleared: %s", b)
	}
	if c := post(`{"exportDir":"relative/dir"}`, true); c != http.StatusBadRequest {
		t.Errorf("post relative exportDir = %d", c)
	}
	if c := post(`{"exportDir":"/no/such/folder"}`, true); c != http.StatusBadRequest {
		t.Errorf("post missing exportDir = %d", c)
	}
	if c := post(`{"exportDir":" ~ "}`, true); c != http.StatusNoContent {
		t.Errorf("post exportDir = %d", c)
	}
	if _, b := get(); !strings.Contains(b, `"exportDir":"~"`) {
		t.Errorf("exportDir set: %s", b)
	}
	if c := post(`{"exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}`, true); c != http.StatusNoContent {
		t.Errorf("clear exportDir = %d", c)
	}
	os.WriteFile(f0, []byte(`{"ghAccount":"not a login"}`), 0o644)
	if _, b := get(); !strings.Contains(b, `"ghAccount":""`) {
		t.Errorf("invalid account in file: %s", b)
	}

	// A hand-written file may hold just one key.
	os.WriteFile(f0, []byte(`{"updateCheck":false}`), 0o644)
	if _, b := get(); b != `{"direction":"E","freezeNodes":false,"updateCheck":false,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("minimal file: %s", b)
	}

	// autoRefresh is on by default, merges, survives a restart, and rejects a non-bool.
	os.WriteFile(f0, []byte(`{"direction":"E"}`), 0o644)
	if _, b := get(); !strings.Contains(b, `"autoRefresh":true`) {
		t.Errorf("old file without autoRefresh: %s", b)
	}
	if c := post(`{"autoRefresh":false}`, true); c != http.StatusNoContent {
		t.Errorf("post autoRefresh = %d", c)
	}
	if c := post(`{"direction":"N"}`, true); c != http.StatusNoContent {
		t.Errorf("post direction = %d", c)
	}
	rec = httptest.NewRecorder()
	newServer("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
	if b := strings.TrimSpace(rec.Body.String()); !strings.Contains(b, `"autoRefresh":false`) {
		t.Errorf("autoRefresh after a restart and another post: %s", b)
	}
	if c := post(`{"autoRefresh":"yes"}`, true); c != http.StatusBadRequest {
		t.Errorf("bad autoRefresh = %d, want 400", c)
	}

	// zoomButtons is off by default, merges, survives a restart, and rejects a non-bool.
	os.WriteFile(f0, []byte(`{}`), 0o644)
	if c := post(`{"zoomButtons":true,"autoRefresh":true,"focus":"full","focusCategory":true}`, true); c != http.StatusNoContent {
		t.Errorf("post zoomButtons = %d", c)
	}
	if _, b := get(); b != `{"direction":"E","freezeNodes":false,"updateCheck":true,"ghAccount":"","zoomButtons":true,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("zoomButtons on: %s", b)
	}
	rec = httptest.NewRecorder()
	newServer("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
	if b := strings.TrimSpace(rec.Body.String()); !strings.Contains(b, `"zoomButtons":true`) {
		t.Errorf("zoomButtons after restart: %s", b)
	}
	if c := post(`{"direction":"N"}`, true); c != http.StatusNoContent {
		t.Errorf("post direction = %d", c)
	}
	if _, b := get(); !strings.Contains(b, `"zoomButtons":true`) {
		t.Errorf("direction dropped zoomButtons: %s", b)
	}
	if c := post(`{"zoomButtons":"yes"}`, true); c != http.StatusBadRequest {
		t.Errorf("bad zoomButtons = %d, want 400", c)
	}
	if c := post(`{"zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true}`, true); c != http.StatusNoContent {
		t.Errorf("post zoomButtons false = %d", c)
	}
	if _, b := get(); !strings.Contains(b, `"zoomButtons":false`) {
		t.Errorf("zoomButtons off: %s", b)
	}

	// style defaults to the star map, merges, survives a restart, and rejects an unknown one.
	os.WriteFile(f0, []byte(`{"direction":"E"}`), 0o644)
	if c := post(`{"style":"flowchart"}`, true); c != http.StatusNoContent {
		t.Errorf("post style = %d", c)
	}
	if c := post(`{"direction":"N"}`, true); c != http.StatusNoContent {
		t.Errorf("post direction = %d", c)
	}
	rec = httptest.NewRecorder()
	newServer("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
	if b := strings.TrimSpace(rec.Body.String()); !strings.Contains(b, `"style":"flowchart"`) {
		t.Errorf("style after a restart and another post: %s", b)
	}
	if c := post(`{"style":"gantt"}`, true); c != http.StatusBadRequest {
		t.Errorf("bad style = %d, want 400", c)
	}
	os.WriteFile(f0, []byte(`{"direction":"E","style":"gantt"}`), 0o644)
	if _, b := get(); !strings.Contains(b, `"style":"starmap"`) {
		t.Errorf("invalid style in file: %s", b)
	}

	// theme defaults to dark, merges, survives a restart, and rejects an unknown one.
	os.WriteFile(f0, []byte(`{"direction":"E"}`), 0o644)
	if c := post(`{"theme":"light"}`, true); c != http.StatusNoContent {
		t.Errorf("post theme = %d", c)
	}
	if c := post(`{"style":"flowchart"}`, true); c != http.StatusNoContent {
		t.Errorf("post style = %d", c)
	}
	rec = httptest.NewRecorder()
	newServer("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
	if b := strings.TrimSpace(rec.Body.String()); !strings.Contains(b, `"theme":"light"`) {
		t.Errorf("theme after a restart and another post: %s", b)
	}
	if c := post(`{"theme":"sepia"}`, true); c != http.StatusBadRequest {
		t.Errorf("bad theme = %d, want 400", c)
	}
	os.WriteFile(f0, []byte(`{"direction":"E","theme":"sepia"}`), 0o644)
	if _, b := get(); !strings.Contains(b, `"theme":"dark"`) {
		t.Errorf("invalid theme in file: %s", b)
	}

	// A corrupt or invalid file falls back to the default.
	f, _ := settingsFile()
	os.WriteFile(f0, []byte(`{"direction":"W"}`), 0o644)
	for _, d := range []string{"S", "W", "N"} {
		if c := post(`{"flowDir":"`+d+`"}`, true); c != http.StatusNoContent {
			t.Errorf("post flowDir %s = %d", d, c)
		}
		if _, b := get(); !strings.Contains(b, `"direction":"W"`) || !strings.Contains(b, `"flowDir":"`+d+`"`) {
			t.Errorf("after post flowDir %s: %s", d, b)
		}
	}
	if c := post(`{"direction":"NE"}`, true); c != http.StatusNoContent {
		t.Errorf("post direction = %d", c)
	}
	if _, b := get(); !strings.Contains(b, `"flowDir":"N"`) {
		t.Errorf("direction dropped flowDir: %s", b)
	}
	rec = httptest.NewRecorder()
	newServer("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
	if b := rec.Body.String(); !strings.Contains(b, `"flowDir":"N"`) {
		t.Errorf("flowDir after restart: %s", b)
	}
	for _, bad := range []string{"NE", "none", "", "s"} {
		if c := post(`{"flowDir":"`+bad+`"}`, true); c != http.StatusBadRequest {
			t.Errorf("post flowDir %q = %d", bad, c)
		}
	}
	os.WriteFile(f0, []byte(`{"direction":"E","flowDir":"NE"}`), 0o644)
	if _, b := get(); !strings.Contains(b, `"flowDir":"E"`) {
		t.Errorf("invalid stored flowDir: %s", b)
	}

	os.WriteFile(f, []byte(`{"direction":"sideways","freezeNodes":true}`), 0o644)
	if _, b := get(); b != `{"direction":"E","freezeNodes":false,"updateCheck":true,"ghAccount":"","zoomButtons":false,"autoRefresh":true,"focus":"full","focusCategory":true,"style":"starmap","theme":"dark","stableLayout":false,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}` {
		t.Errorf("invalid file: %s", b)
	}

	if c := post(`{"stableLayout":true,"flowDir":"E","exportDir":"","azureConfigDir":"","azureExtensionDir":"","splashTracker":"github"}`, true); c != http.StatusNoContent {
		t.Errorf("post stableLayout = %d", c)
	}
	if c := post(`{"stableLayout":"yes"}`, true); c != http.StatusBadRequest {
		t.Errorf("bad stableLayout = %d, want 400", c)
	}
	rec = httptest.NewRecorder()
	newServer("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
	if b := rec.Body.String(); !strings.Contains(b, `"stableLayout":true`) {
		t.Errorf("stableLayout after restart: %s", b)
	}
}

// A map opened at start is served marked with its look, so no other one flashes first.
func TestBootLook(t *testing.T) {
	cfg := t.TempDir()
	t.Setenv("HOME", cfg)
	t.Setenv("XDG_CONFIG_HOME", cfg)
	effort := filepath.Join("..", "..", "internal", "wayfinder", "testdata", "implement-demo")
	page := func(initial string) string {
		rec := httptest.NewRecorder()
		newServer(initial).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
		return rec.Body.String()
	}
	for _, c := range []struct {
		style, theme, initial, want string
	}{
		{"starmap", "dark", effort, "<html>"},
		{"starmap", "light", effort, `<html class="light">`},
		{"flowchart", "dark", effort, `<html data-boot="flowchart">`},
		{"flowchart", "light", effort, `<html data-boot="flowchart" class="light">`},
		{"flowchart", "light", "", `<html class="light">`},
		{"flowchart", "dark", "", "<html>"},
	} {
		s := loadSettings()
		s.Style, s.Theme = c.style, c.theme
		if err := saveSettings(s); err != nil {
			t.Fatal(err)
		}
		if got := page(c.initial); !strings.Contains(got, c.want) {
			t.Errorf("%s %s initial=%q: no %s", c.style, c.theme, c.initial, c.want)
		}
	}
}

func TestFocusSetting(t *testing.T) {
	cfg := t.TempDir()
	t.Setenv("HOME", cfg)
	t.Setenv("XDG_CONFIG_HOME", cfg)
	t.Setenv("AppData", cfg)
	h := newServer("")

	post := func(body string) int {
		req := httptest.NewRequest(http.MethodPost, "/api/settings", strings.NewReader(body))
		req.Header.Set("X-Wayfinder", "1")
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code
	}
	for _, m := range []string{"off", "full", "direct", "up", "down"} {
		if c := post(`{"focus":"` + m + `"}`); c != http.StatusNoContent {
			t.Errorf("post %s = %d", m, c)
		}
	}
	for _, bad := range []string{`{"focus":"sideways","focusCategory":true}`, `{"focus":"Full"}`, `{"focus":"","focusCategory":true}`, `{"focus":true}`} {
		if c := post(bad); c != http.StatusBadRequest {
			t.Errorf("post %s = %d, want 400", bad, c)
		}
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
	if !strings.Contains(rec.Body.String(), `"focus":"down"`) {
		t.Errorf("rejected post changed focus: %s", rec.Body.String())
	}
}

func TestInitialEndpoint(t *testing.T) {
	t.Chdir(t.TempDir())
	wd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	get := func(h http.Handler) map[string]string {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/initial", nil))
		var got map[string]string
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
			t.Fatal(err)
		}
		return got
	}

	first := newServer("proj")
	a := get(first)
	if a["run"] == "" || get(first)["run"] != a["run"] {
		t.Errorf("run must be set and stable within a run, got %q", a["run"])
	}
	if b := get(newServer("proj")); b["run"] == a["run"] {
		t.Errorf("run must change on each run, got %q twice", b["run"])
	}
	// A browser remembers the path, so it must not depend on where serve started.
	if want := filepath.Join(wd, "proj"); a["project"] != want {
		t.Errorf("project = %q, want %q", a["project"], want)
	}
	if got := get(newServer("")); got["effort"] != "" || got["project"] != "" {
		t.Errorf("no path must stay empty, got %v", got)
	}
}

func TestSplashSettings(t *testing.T) {
	isolateConfig(t)
	h := newServer("")
	post := func(body string) int {
		req := httptest.NewRequest(http.MethodPost, "http://localhost/api/settings", strings.NewReader(body))
		req.Header.Set("X-Wayfinder", "1")
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code
	}
	stored := func() string {
		rec := httptest.NewRecorder()
		newServer("").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings", nil))
		return strings.TrimSpace(rec.Body.String())
	}
	dir := filepath.ToSlash(t.TempDir())

	if c := post(`{"azureConfigDir":" ` + dir + ` "}`); c != http.StatusNoContent {
		t.Errorf("post folder = %d", c)
	}
	if c := post(`{"splashTracker":"azure-devops"}`); c != http.StatusNoContent {
		t.Errorf("post tracker = %d", c)
	}
	for _, bad := range []string{`{"azureConfigDir":"relative"}`, `{"azureConfigDir":"//host/share"}`, `{"azureConfigDir":"` + dir + `/missing"}`, `{"splashTracker":"gitlab"}`} {
		if c := post(bad); c != http.StatusBadRequest {
			t.Errorf("post %s = %d, want 400", bad, c)
		}
	}
	want := `"azureConfigDir":"` + dir + `","azureExtensionDir":"","splashTracker":"azure-devops"`
	if b := stored(); !strings.Contains(b, want) {
		t.Errorf("after restart: %s", b)
	}
	if c := post(`{"azureConfigDir":""}`); c != http.StatusNoContent || !strings.Contains(stored(), `"azureConfigDir":""`) {
		t.Errorf("clearing the folder = %d %s", c, stored())
	}
}
