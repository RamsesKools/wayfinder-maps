package azpull_test

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/azpull"
	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
	"github.com/RamsesKools/wayfinder-maps/internal/version"
	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

type obj = map[string]any

const project = "Green House"

// item is one work item as workItemsBatch returns it.
type item struct {
	id, rev            int
	title, state, tags string
	body, format       string
	assignee           string
	children, blocks   []int // blocks: the predecessors of this item
	related            []int
	comments           []obj // oldest first
	links              []obj // relations other than work item links
}

func (it item) json() obj {
	fields := obj{
		"System.Title": it.title, "System.State": it.state, "System.Tags": it.tags,
		"System.WorkItemType": "Issue", "System.TeamProject": project,
		"System.CreatedDate": "2026-01-01T10:00:00.5Z", "System.ChangedDate": "2026-01-02T10:00:00Z",
		"System.CommentCount": len(it.comments),
	}
	if it.body != "" {
		fields["System.Description"] = it.body
	}
	if it.assignee != "" {
		fields["System.AssignedTo"] = obj{"displayName": it.assignee, "uniqueName": "pat@example.test"}
	}
	relations := []obj{}
	add := func(rel string, ids []int) {
		for _, id := range ids {
			relations = append(relations, obj{"rel": rel, "url": fmt.Sprintf("https://dev.azure.com/acme/x/_apis/wit/workItems/%d", id)})
		}
	}
	add("System.LinkTypes.Hierarchy-Forward", it.children)
	add("System.LinkTypes.Dependency-Reverse", it.blocks)
	add("System.LinkTypes.Related", it.related)
	relations = append(relations, it.links...)
	out := obj{"id": it.id, "rev": it.rev, "fields": fields, "relations": relations}
	if it.format != "" {
		out["multilineFieldsFormat"] = obj{"System.Description": it.format}
	}
	return out
}

// comment is one comment as the Comments API returns it.
func comment(format, text, rendered string) obj {
	return obj{
		"format": format, "text": text, "renderedText": rendered, "createdDate": "2026-01-03T10:00:00.5Z",
		"createdBy": obj{"displayName": "Pat Jones", "uniqueName": "pat@example.test"},
	}
}

// fakeAZ serves work items from memory.
type fakeAZ struct {
	items   map[int]item
	env     [][]string
	batches [][]int
	calls   int
	fail    error

	mu       sync.Mutex
	pageSize int   // comments per page; 0 is all of them
	reads    []int // the item of each comment page read
	broken   int   // the item whose comments fail to read

	prs   map[int]string // status by pull request id
	shown []int          // the pull requests read
	// showFails is what reading a PR of another organization gives.
	showFails error
}

func newFake(items ...item) *fakeAZ {
	f := &fakeAZ{items: map[int]item{}}
	for _, it := range items {
		f.items[it.id] = it
	}
	return f
}

func arg(args []string, name string) string {
	if i := slices.Index(args, name); i >= 0 && i+1 < len(args) {
		return args[i+1]
	}
	return ""
}

// commentPage is one page of an item's comments; the token is the next index.
func (f *fakeAZ) commentPage(args []string) ([]byte, error) {
	params := map[string]string{}
	for _, a := range args {
		if k, v, ok := strings.Cut(a, "="); ok {
			params[k] = v
		}
	}
	id, _ := strconv.Atoi(params["workItemId"])
	if params["project"] != project || params["order"] != "asc" || params["$expand"] != "renderedText" {
		return nil, fmt.Errorf("bad comments query %v", params)
	}
	f.reads = append(f.reads, id)
	if id == f.broken {
		return nil, errors.New("comments are down")
	}
	all := f.items[id].comments
	from, _ := strconv.Atoi(params["continuationToken"])
	to := len(all)
	if f.pageSize > 0 {
		to = min(from+f.pageSize, to)
	}
	page := obj{"comments": all[from:to], "continuation_token": nil}
	if to < len(all) {
		page["continuationToken"] = strconv.Itoa(to)
	}
	return json.Marshal(page)
}

func (f *fakeAZ) run(env []string, args ...string) ([]byte, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.calls++
	f.env = append(f.env, env)
	if f.fail != nil {
		return nil, f.fail
	}
	if args[0] == "repos" && arg(args, "--org") != "https://dev.azure.com/acme" && f.showFails != nil {
		return nil, f.showFails
	}
	if arg(args, "--org") != "https://dev.azure.com/acme" {
		return nil, errors.New("wrong org " + arg(args, "--org"))
	}
	if len(args) > 2 && args[0] == "repos" && args[1] == "pr" && args[2] == "show" {
		id, _ := strconv.Atoi(arg(args, "--id"))
		f.shown = append(f.shown, id)
		status, ok := f.prs[id]
		if !ok {
			return nil, errors.New("no such pull request")
		}
		return json.Marshal(obj{"pullRequestId": id, "status": status})
	}
	switch arg(args, "--resource") {
	case "comments":
		return f.commentPage(args)
	case "workItemsBatch":
		b, err := os.ReadFile(arg(args, "--in-file"))
		if err != nil {
			return nil, err
		}
		var req struct {
			IDs    []int    `json:"ids"`
			Expand string   `json:"$expand"`
			Fields []string `json:"fields"`
		}
		if err := json.Unmarshal(b, &req); err != nil || (req.Expand == "relations") == (len(req.Fields) > 0) || len(req.IDs) > 200 {
			return nil, fmt.Errorf("bad request %s", b)
		}
		f.batches = append(f.batches, req.IDs)
		var value []any
		for _, id := range req.IDs {
			if it, ok := f.items[id]; ok {
				value = append(value, it.json())
			} else {
				value = append(value, nil)
			}
		}
		return json.Marshal(obj{"value": value})
	case "workItemTypes":
		if arg(args, "--route-parameters") != "project="+project {
			return nil, errors.New("wrong project")
		}
		var states []obj
		for name, category := range map[string]string{"To Do": "Proposed", "Doing": "InProgress", "Fixed": "Resolved", "Done": "Completed", "Cut": "Removed"} {
			states = append(states, obj{"name": name, "category": category})
		}
		return json.Marshal(obj{"value": []obj{{"name": "Issue", "states": states}}})
	}
	return nil, errors.New("unexpected call " + strings.Join(args, " "))
}

type result struct {
	out    string
	effort *wayfinder.Effort
	stderr string
}

func (r result) read(t *testing.T, name string) string {
	t.Helper()
	b, err := os.ReadFile(filepath.Join(r.out, name))
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func puller(f *fakeAZ, env map[string]string, stderr *bytes.Buffer, trust ...string) *mirror.Puller {
	c := azpull.Config{AZ: f.run, Getenv: func(k string) string { return env[k] }, Stderr: stderr}
	if len(trust) > 0 {
		c.TrustFile = trust[0]
	}
	return &mirror.Puller{Connect: c.Connect, Stdout: &bytes.Buffer{}}
}

func pull(t *testing.T, f *fakeAZ) result {
	t.Helper()
	var stderr bytes.Buffer
	out := filepath.Join(t.TempDir(), "map")
	src := mirror.Source{Backend: mirror.AzureDevOps, Repo: "acme/" + project, Map: 1}
	if err := puller(f, nil, &stderr).Pull(mirror.Options{Source: src, Out: out}); err != nil {
		t.Fatal(err)
	}
	e, err := wayfinder.Load(out)
	if err != nil {
		t.Fatal(err)
	}
	return result{out, e, stderr.String()}
}

func mapItem(body string, children ...int) item {
	return item{id: 1, title: "Greenhouse", state: "To Do", tags: "wayfinder:map", body: body, format: "markdown", children: children}
}

func TestPullMirrorsTheChildrenOfTheMap(t *testing.T) {
	f := newFake(
		mapItem("## Destination\n\nIt waters itself.\n", 4, 2, 3),
		item{id: 2, title: "Pick a sensor", state: "Done", tags: "wayfinder:research", body: "## Question\n\nWhich?\n", format: "markdown"},
		item{id: 3, title: "Order parts", state: "Doing", tags: "greenhouse; Wayfinder:Task; wayfinder:afk", assignee: "Pat Jones", blocks: []int{2}, related: []int{4}},
		item{id: 4, title: "Sketch", state: "Fixed", tags: "wayfinder:afk; wayfinder:hitl", children: []int{9}},
	)

	r := pull(t, f)

	if tk := r.effort.ByNum(4); tk.AFKFlag || !tk.HITLMarked() {
		t.Error("with both marks, HITL does not win")
	}

	var got []string
	for _, tk := range r.effort.Tickets {
		got = append(got, fmt.Sprintf("%d %s %s %v %s", tk.Num, tk.Type, tk.Status, tk.BlockedBy, tk.ClaimedBy))
	}
	want := []string{"2 research resolved [] ", "3 task claimed [2] Pat Jones", "4 task open [] "}
	if !slices.Equal(got, want) {
		t.Errorf("tickets = %q, want %q", got, want)
	}
	if !r.effort.ByNum(3).AFKFlag {
		t.Error("ticket 3 is not afk")
	}
	if s := r.read(t, "tickets/3-order-parts.md"); strings.Contains(s, "example.test") {
		t.Error("an email reached the mirror")
	}
	if !strings.Contains(r.read(t, "map.md"), "- [Pick a sensor](./tickets/2-pick-a-sensor.md)") {
		t.Errorf("map.md = %s", r.read(t, "map.md"))
	}
	if src, ok := mirror.ReadSource(r.out); !ok || src.Backend != "azure-devops" || src.Repo != "acme/Green House" || src.Map != 1 || src.Auth != "az" {
		t.Errorf("source = %+v", src)
	}
}

func TestOutOfScopeIsATagOrARemovedState(t *testing.T) {
	f := newFake(
		mapItem("", 2, 3, 4),
		item{id: 2, title: "A", state: "Done", tags: "wayfinder:out-of-scope; wayfinder:research"},
		item{id: 3, title: "B", state: "Cut"},
		item{id: 4, title: "C", state: "To Do", tags: "wayfinder:out-of-scope"},
	)

	r := pull(t, f)

	a, b, c := r.effort.ByNum(2), r.effort.ByNum(3), r.effort.ByNum(4)
	if a.Status != wayfinder.StatusOutOfScope || a.Type != wayfinder.TypeResearch || b.Status != wayfinder.StatusOutOfScope || c.Status != wayfinder.StatusOpen {
		t.Errorf("statuses = %s/%s %s %s", a.Status, a.Type, b.Status, c.Status)
	}
}

func TestMoreThan200TicketsComeInSeveralBatches(t *testing.T) {
	var children []int
	var items []item
	for id := 2; id <= 452; id++ {
		children = append(children, id)
		items = append(items, item{id: id, title: "T" + strconv.Itoa(id), state: "To Do"})
	}
	f := newFake(append(items, mapItem("See https://dev.azure.com/acme/Green%20House/_workitems/edit/452", children...))...)

	r := pull(t, f)

	var sizes []int
	for _, b := range f.batches {
		sizes = append(sizes, len(b))
	}
	if len(r.effort.Tickets) != 451 || !slices.Equal(sizes, []int{1, 200, 200, 51, 1, 200, 200, 51}) {
		t.Errorf("%d tickets in batches of %v", len(r.effort.Tickets), sizes)
	}
	if !strings.Contains(r.read(t, "map.md"), "See ./tickets/452-t452.md") {
		t.Error("a link to a ticket of the last batch was not rewritten")
	}
}

func TestMapBodyLinksToTicketsBecomeMirrorLinks(t *testing.T) {
	body := strings.Join([]string{
		"[a](https://dev.azure.com/acme/Green%20House/_workitems/edit/2)",
		"[b](https://dev.azure.com/Acme/Green%20House/_workitems/edit/2/)",
		"[c](https://acme.visualstudio.com/Green%20House/_workitems/edit/2?view=x)",
		"[d](https://dev.azure.com/acme/Green%20House/_boards/board/t/Team/Issues?workitem=2)",
		"[e](https://dev.azure.com/acme/_workitems/edit/2)",
		"[other](https://dev.azure.com/acme/Green%20House/_workitems/edit/20)",
		"[elsewhere](https://dev.azure.com/globex/P/_workitems/edit/2)",
	}, "\n")
	f := newFake(mapItem(body, 2), item{id: 2, title: "Two", state: "To Do"})

	got := pull(t, f).read(t, "map.md")

	want := strings.Join([]string{
		"[a](./tickets/2-two.md)", "[b](./tickets/2-two.md)", "[c](./tickets/2-two.md)", "[d](./tickets/2-two.md)", "[e](./tickets/2-two.md)",
		"[other](https://dev.azure.com/acme/Green%20House/_workitems/edit/20)",
		"[elsewhere](https://dev.azure.com/globex/P/_workitems/edit/2)",
	}, "\n")
	if !strings.Contains(got, want) {
		t.Errorf("map.md = %s", got)
	}
}

func TestHTMLReadsAsMarkdownAndKeepsFogAnchors(t *testing.T) {
	for name, m := range map[string]item{
		"entities in markdown": {format: "markdown", body: "## Not yet specified\n\n- **Dosing.** later &lt;clears-with: 2&gt;"},
		"markdown":             {format: "markdown", body: "## Not yet specified\r\n\r\n- **Dosing.** later <clears-with: 2>\r\n"},
		"escaped html":         {format: "html", body: "<h2>Not yet specified</h2><ul><li><b>Dosing.</b> later &lt;clears-with: 2&gt;</li></ul>"},
		"raw html":             {body: "<h2>Not yet specified</h2><ul><li><b>Dosing.</b> later <clears-with: 2></li></ul>"},
	} {
		t.Run(name, func(t *testing.T) {
			m.id, m.title, m.state, m.children = 1, "Greenhouse", "To Do", []int{2}
			ticket := item{id: 2, title: "Frost", state: "To Do", format: "html", body: "<h2>Question </h2><p>Below <b>2 C</b>? </p><table><tr><th>a</th></tr><tr><td>1</td></tr></table>"}

			r := pull(t, newFake(m, ticket))

			fog := r.effort.Map.Fog
			if len(fog) != 1 || fog[0].Title != "Dosing" || fog[0].ClearsWith != 2 {
				t.Errorf("fog = %+v from %s", fog, r.read(t, "map.md"))
			}
			if s := r.read(t, "map.md"); !strings.Contains(s, "later <clears-with: 2>") {
				t.Errorf("anchor not as written locally: %s", s)
			}
			body := r.read(t, "tickets/2-frost.md")
			for _, want := range []string{"## Question\n", "Below **2 C**?", "| a |"} {
				if !strings.Contains(body, want) {
					t.Errorf("%q lacks %q", body, want)
				}
			}
		})
	}
}

func TestAnUnreadableChildIsSkippedWithAWarning(t *testing.T) {
	r := pull(t, newFake(mapItem("", 2, 3), item{id: 2, title: "Two", state: "To Do"}))

	if len(r.effort.Tickets) != 1 || !strings.Contains(r.stderr, "#3") {
		t.Errorf("%d tickets, stderr %q", len(r.effort.Tickets), r.stderr)
	}
}

func TestAzureFoldersAreRecordedAndReused(t *testing.T) {
	f := newFake(mapItem("", 2), item{id: 2, title: "Two", state: "To Do"})
	config, ext := t.TempDir(), t.TempDir()
	out := filepath.Join(t.TempDir(), "map")
	trust := filepath.Join(t.TempDir(), "conf", "azure-folders.json")
	var stderr bytes.Buffer
	src := mirror.Source{Backend: mirror.AzureDevOps, Repo: "acme/" + project, Map: 1}
	with := puller(f, map[string]string{"AZURE_CONFIG_DIR": config, "AZURE_EXTENSION_DIR": ext}, &stderr, trust)
	if err := with.Pull(mirror.Options{Source: src, Out: out}); err != nil {
		t.Fatal(err)
	}
	f.env = nil

	if err := puller(f, nil, &stderr, trust).Pull(mirror.Options{Out: out, Refresh: true}); err != nil {
		t.Fatal(err)
	}

	for _, want := range []string{"AZURE_CONFIG_DIR=" + config, "AZURE_EXTENSION_DIR=" + ext} {
		if len(f.env) == 0 || !slices.Contains(f.env[0], want) {
			t.Errorf("env = %v, want %s", f.env, want)
		}
	}
}

// A .source.json travels with a repo, and az runs code from these folders.
func TestAnAzureFolderTheUserNeverSetIsRefused(t *testing.T) {
	for name, src := range map[string]mirror.Source{
		"extensions": {AzureExtensionDir: t.TempDir()},
		"config":     {AzureConfigDir: t.TempDir()},
		"relative":   {AzureExtensionDir: "evil"},
	} {
		t.Run(name, func(t *testing.T) {
			f := newFake(mapItem("", 2), item{id: 2, title: "Two", state: "To Do"})
			src.Backend, src.Repo, src.Map = mirror.AzureDevOps, "acme/P", 1

			err := puller(f, nil, &bytes.Buffer{}, filepath.Join(t.TempDir(), "trust.json")).
				Pull(mirror.Options{Source: src, Out: filepath.Join(t.TempDir(), "m")})

			if err == nil || !strings.Contains(err.Error(), "AZURE_") || f.calls != 0 {
				t.Errorf("err = %v, %d az calls", err, f.calls)
			}
		})
	}
}

func TestTheUsersOwnAzureFolderReplacesAnUntrustedOne(t *testing.T) {
	f := newFake(mapItem("", 2), item{id: 2, title: "Two", state: "To Do"})
	mine := t.TempDir()
	out := filepath.Join(t.TempDir(), "m")
	src := mirror.Source{Backend: mirror.AzureDevOps, Repo: "acme/" + project, Map: 1, AzureExtensionDir: t.TempDir()}

	if err := puller(f, map[string]string{"AZURE_EXTENSION_DIR": mine}, &bytes.Buffer{}).Pull(mirror.Options{Source: src, Out: out}); err != nil {
		t.Fatal(err)
	}

	if got, _ := mirror.ReadSource(out); got.AzureExtensionDir != mine || !slices.Equal(f.env[0], []string{"AZURE_EXTENSION_DIR=" + mine}) {
		t.Errorf("recorded %q, env %v", got.AzureExtensionDir, f.env[0])
	}
}

func TestTheRecordedProjectIsTheMapsOwn(t *testing.T) {
	out := filepath.Join(t.TempDir(), "m")
	src := mirror.Source{Backend: mirror.AzureDevOps, Repo: "acme/Wrong", Map: 1}

	if err := puller(newFake(mapItem("", 2), item{id: 2, title: "Two", state: "To Do"}), nil, &bytes.Buffer{}).Pull(mirror.Options{Source: src, Out: out}); err != nil {
		t.Fatal(err)
	}

	if got, _ := mirror.ReadSource(out); got.Repo != "acme/"+project {
		t.Errorf("repo = %q", got.Repo)
	}
}

func TestSetupAdviceNamesBothAzureFolders(t *testing.T) {
	config, ext := t.TempDir(), t.TempDir()
	for _, stderr := range []string{"", "ERROR: 'devops invoke' is misspelled or not recognized by the system."} {
		f := newFake()
		f.fail = azpull.Classify(errors.New("exit status 1"), stderr)
		if stderr == "" {
			f.fail = azpull.Classify(azpull.ErrNotInstalled, "")
		}
		src := mirror.Source{Backend: mirror.AzureDevOps, Repo: "acme/P", Map: 1}
		env := map[string]string{"AZURE_CONFIG_DIR": config, "AZURE_EXTENSION_DIR": ext}

		err := puller(f, env, &bytes.Buffer{}).Pull(mirror.Options{Source: src, Out: filepath.Join(t.TempDir(), "m")})

		want := fmt.Sprintf("AZURE_CONFIG_DIR=%q AZURE_EXTENSION_DIR=%q az extension add", config, ext)
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("err = %v, want %q", err, want)
		}
	}
}

func TestHTMLTablesAndHeadingsKeepTheirShape(t *testing.T) {
	body := "<h2><b>Destination</b></h2><p>Wet.</p>" +
		"<h2>Not yet specified</h2><ul><li><b>Dosing.</b> later &lt;clears-with:&nbsp;2&gt;</li></ul>" +
		"<table><tr><th>a</th><th>b</th></tr><tr><td>1<br>2</td><td>3</td></tr></table>" +
		"<table><tr><td>c</td><td>d</td></tr><tr><td>4</td><td>5</td></tr></table>"

	r := pull(t, newFake(item{id: 1, title: "G", state: "To Do", body: body, children: []int{2}}, item{id: 2, title: "Two", state: "To Do"}))

	got := r.read(t, "map.md")
	for _, want := range []string{"## Destination\n", "| a ", "| 3 ", "<br />", "| c "} {
		if !strings.Contains(got, want) {
			t.Errorf("%q lacks %q", got, want)
		}
	}
	if strings.Contains(got, "|     |") || len(r.effort.Map.Fog) != 1 || r.effort.Map.Fog[0].ClearsWith != 2 {
		t.Errorf("empty header or lost anchor: %s", got)
	}
}

func TestFailuresSayWhatToDo(t *testing.T) {
	exit := errors.New("exit status 1")
	for _, tc := range []struct {
		name, stderr string
		run          error
		want         string
	}{
		{"no az", "", azpull.ErrNotInstalled, "Install the Azure CLI"},
		{"no extension", "ERROR: 'devops invoke' is misspelled or not recognized by the system.\nIf the command is from an extension, ...", exit, "az extension add --name azure-devops"},
		{"logged out", "ERROR: Before you can run Azure DevOps commands, you need to run the login command(az login if ...)", exit, "az login --allow-no-subscriptions"},
		{"expired", "ERROR: AADSTS700082: The refresh token has expired due to inactivity.", exit, "az login --allow-no-subscriptions"},
		{"refused", "ERROR: TF400813: The user '11111111-2222' is not authorized to access this resource.", exit, "acme refused this az login"},
		{"not found", "ERROR: The resource cannot be found.  Operation returned a 404 status code.", exit, "check the organization and project"},
		{"other", "ERROR: something odd", exit, "something odd"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newFake()
			f.fail = azpull.Classify(tc.run, tc.stderr)
			src := mirror.Source{Backend: mirror.AzureDevOps, Repo: "acme/P", Map: 1}

			err := puller(f, nil, &bytes.Buffer{}).Pull(mirror.Options{Source: src, Out: filepath.Join(t.TempDir(), "m")})

			if err == nil || !strings.Contains(err.Error(), tc.want) || strings.Contains(err.Error(), "11111111") {
				t.Errorf("err = %v, want %q", err, tc.want)
			}
		})
	}
}

func TestMapsThatCannotBePulled(t *testing.T) {
	for _, tc := range []struct {
		name, account string
		repo          string
		items         []item
		want          string
	}{
		{"account", "bob", "acme/P", nil, "--account is for GitHub"},
		{"no map", "", "acme/P", nil, "work item #1 does not exist"},
		{"no children", "", "acme/P", []item{mapItem("")}, "#1 has no child work items"},
		{"bad organization", "", "evil.test?x/P", nil, "not an Azure DevOps organization/project"},
		{"shell characters", "", "acme/R&calc", nil, "not an Azure DevOps organization/project"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			src := mirror.Source{Backend: mirror.AzureDevOps, Repo: tc.repo, Map: 1}

			err := puller(newFake(tc.items...), nil, &bytes.Buffer{}).Pull(mirror.Options{Source: src, Account: tc.account, Out: filepath.Join(t.TempDir(), "m")})

			var me *mirror.Error
			if !errors.As(err, &me) || me.Code != 2 || !strings.Contains(me.Msg, tc.want) {
				t.Errorf("err = %v, want %q", err, tc.want)
			}
		})
	}
}

func TestPullReadsTheWayfinderLine(t *testing.T) {
	f := newFake(
		item{id: 1, title: "Greenhouse", state: "To Do", format: "markdown", children: []int{2, 3, 4, 5},
			body: "## Destination\n\nIt waters itself.\n\nWayfinder: map, no-labels"},
		item{id: 2, title: "A", state: "To Do", format: "markdown", body: "## Question\n\nWhich?\n\nWayfinder: research, afk"},
		item{id: 3, title: "B", state: "Done", body: "<div>Why?</div><div><b>Wayfinder:</b>&nbsp;task, out-of-scope<br></div>"},
		item{id: 4, title: "C", state: "To Do", format: "markdown", tags: "wayfinder:prototype", body: "Wayfinder: task"},
		item{id: 5, title: "D", state: "To Do", format: "markdown", body: "Wayfinder: tsak"},
	)

	r := pull(t, f)

	if m := r.effort.Map; m.Style != "no-labels" || m.Info != "" || strings.Contains(r.read(t, "map.md"), "Wayfinder:") {
		t.Errorf("map %+v\n%s", m, r.read(t, "map.md"))
	}
	var got []string
	for _, tk := range r.effort.Tickets {
		got = append(got, fmt.Sprintf("%d %s %s %v %s %v", tk.Num, tk.Type, tk.Status, tk.AFK(), tk.Info, tk.BrokenLine))
	}
	want := []string{"2 research open true line false", "3 task out_of_scope false line false",
		"4 prototype open false conflict false", "5 task open false none true"}
	if !slices.Equal(got, want) {
		t.Errorf("tickets = %q, want %q", got, want)
	}
	if s := r.read(t, "tickets/2-a.md"); !strings.HasSuffix(s, "Which?\n") {
		t.Errorf("line not stripped:\n%s", s)
	}
	if s := r.read(t, "tickets/5-d.md"); !strings.Contains(s, "Wayfinder: tsak") {
		t.Errorf("broken line stripped:\n%s", s)
	}
	if src := r.read(t, ".source.json"); !strings.Contains(src, `"version": "`+version.Build()+`"`) {
		t.Errorf("source = %s", src)
	}
}
