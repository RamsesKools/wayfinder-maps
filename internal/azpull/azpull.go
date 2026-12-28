// Package azpull is the mirror backend for wayfinder maps kept as Azure DevOps
// work items. It is read-only against Azure DevOps and shells out to az for all HTTP.
package azpull

import (
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

// Config is what reading Azure DevOps depends on: the az runner, the
// environment, and the writer for warnings.
type Config struct {
	AZ     Runner
	Getenv func(string) string
	// Setting, if set, is the folder to use for a variable the environment
	// leaves unset. It is read live and never recorded.
	Setting func(string) string
	Stderr  io.Writer
	// TrustFile lists the az folders this user has set; "" keeps no list.
	TrustFile string
	// ReadOnly leaves TrustFile as it is.
	ReadOnly bool
}

// The environment variables that move az's login and extensions.
const (
	ConfigDirVar    = "AZURE_CONFIG_DIR"
	ExtensionDirVar = "AZURE_EXTENSION_DIR"
)

const (
	batchSize = 200
	// parallel is how many comment threads are read at once, and between two progress steps.
	parallel   = 4
	apiVersion = "7.1"
	childLink  = "System.LinkTypes.Hierarchy-Forward"
)

// backend is one map's mirror.Backend.
type backend struct {
	Config
	src mirror.Source
	org string
	env []string
	// categories are the state categories by project, then type and state.
	categories map[string]map[[2]string]string
}

// Connect is the Azure DevOps mirror.Connect. It calls nothing: az signs in itself.
func (c Config) Connect(src mirror.Source, account string) (mirror.Backend, error) {
	if account != "" {
		return nil, mirror.UserError("--account is for GitHub. An Azure DevOps pull uses the az login; to switch, run: az login --allow-no-subscriptions")
	}
	org, project, _ := strings.Cut(src.Repo, "/")
	if !orgRE.MatchString(org) || !validProject(project) {
		return nil, mirror.UserError("%q is not an Azure DevOps organization/project", src.Repo)
	}
	if src.Map <= 0 {
		return nil, mirror.UserError("name the map by its work item:\n%s", forms)
	}
	src.Backend, src.Auth = mirror.AzureDevOps, "az"
	b := &backend{Config: c, org: org, categories: map[string]map[[2]string]string{}}
	var err error
	if src.AzureConfigDir, err = b.folder(ConfigDirVar, src.AzureConfigDir); err != nil {
		return nil, err
	}
	if src.AzureExtensionDir, err = b.folder(ExtensionDirVar, src.AzureExtensionDir); err != nil {
		return nil, err
	}
	b.src = src
	return b, nil
}

// validProject rejects what no project name has, and what would reach cmd.exe
// unquoted: az is a batch file on Windows.
func validProject(name string) bool {
	return name != "" && !strings.HasPrefix(name, "-") && !strings.ContainsAny(name, `/\&|<>^%"`) && !strings.ContainsFunc(name, unicode.IsControl)
}

// folder picks the az folder and passes it on to az. A .source.json can come
// with a cloned repo and az runs code from these folders, so a recorded one
// counts only if this user has set it in their environment before.
func (b *backend) folder(name, recorded string) (string, error) {
	var own string
	if dir := b.Getenv(name); dir != "" {
		abs, err := filepath.Abs(dir)
		if err != nil {
			return "", err
		}
		own = abs
	}
	trusted := b.trusted()
	dir := own
	if recorded != "" && (recorded == own || slices.Contains(trusted, name+"="+recorded)) {
		dir = recorded
	} else if own == "" {
		if b.Setting != nil {
			if set := b.Setting(name); set != "" {
				b.env = append(b.env, name+"="+set)
				return "", nil
			}
		}
		if recorded != "" {
			return "", mirror.UserError("this map names an az folder you have not used: %s=%q. az runs code from it, so if you trust it, pull once with that variable set", name, recorded)
		}
	}
	if dir == "" {
		return "", nil
	}
	if dir == own {
		b.trust(trusted, name+"="+dir)
	}
	b.env = append(b.env, name+"="+dir)
	return dir, nil
}

func (b *backend) trusted() []string {
	var list []string
	if data, err := os.ReadFile(b.TrustFile); err == nil {
		json.Unmarshal(data, &list)
	}
	return list
}

func (b *backend) trust(list []string, entry string) {
	if b.ReadOnly || b.TrustFile == "" || slices.Contains(list, entry) {
		return
	}
	data, err := json.Marshal(append(list, entry))
	if err == nil {
		err = os.MkdirAll(filepath.Dir(b.TrustFile), 0o700)
	}
	if err == nil {
		err = os.WriteFile(b.TrustFile, data, 0o600)
	}
	if err != nil {
		fmt.Fprintf(b.Stderr, "wayfinder-maps pull: cannot remember %s: %v\n", entry, err)
	}
}

func (b *backend) Source() mirror.Source { return b.src }

// Env is what this map's az runs get added to their environment.
func (b *backend) Env() []string { return b.env }

// Stamp hashes each item's revision and links: a new or removed link moves
// neither the revision nor the changed date.
func (b *backend) Stamp() (string, error) {
	m, err := b.readMap()
	if err != nil {
		return "", err
	}
	h := sha256.New()
	stamp(h, b.src.Map, m)
	for want := range slices.Chunk(m.linked(childLink), batchSize) {
		items, err := b.read(want)
		if err != nil {
			return "", err
		}
		for i, id := range want {
			var it *workItem
			if i < len(items) {
				it = items[i]
			}
			stamp(h, id, it)
		}
	}
	return fmt.Sprintf("%x", h.Sum(nil)), nil
}

// stamp writes what moves when one item does; a nil item cannot be read.
func stamp(w io.Writer, id int, it *workItem) {
	if it == nil {
		fmt.Fprintln(w, id, "unreadable")
		return
	}
	links := make([]string, len(it.Relations))
	for i, r := range it.Relations {
		links[i] = r.Rel + " " + r.URL
	}
	slices.Sort(links)
	fmt.Fprintln(w, id, it.Rev, links)
}

type workItem struct {
	ID     int `json:"id"`
	Rev    int `json:"rev"`
	Fields struct {
		Title       string `json:"System.Title"`
		Description string `json:"System.Description"`
		Tags        string `json:"System.Tags"`
		State       string `json:"System.State"`
		Type        string `json:"System.WorkItemType"`
		Project     string `json:"System.TeamProject"`
		Created     string `json:"System.CreatedDate"`
		Changed     string `json:"System.ChangedDate"`
		Comments    int    `json:"System.CommentCount"`
		AssignedTo  *struct {
			DisplayName string `json:"displayName"`
		} `json:"System.AssignedTo"`
	} `json:"fields"`
	Formats   map[string]string `json:"multilineFieldsFormat"`
	Relations []struct {
		Rel string `json:"rel"`
		URL string `json:"url"`
	} `json:"relations"`
}

// linked are the ids of the items the relations of one kind point to, ascending.
func (it workItem) linked(rel string) []int {
	var ids []int
	for _, r := range it.Relations {
		if r.Rel != rel {
			continue
		}
		if id, err := strconv.Atoi(r.URL[strings.LastIndex(r.URL, "/")+1:]); err == nil {
			ids = append(ids, id)
		}
	}
	slices.Sort(ids)
	return slices.Compact(ids)
}

// call runs one REST route through `az devops invoke` and decodes the response into v.
func (b *backend) call(v any, resource, version string, args ...string) error {
	out, err := b.AZ(b.env, append([]string{"devops", "invoke", "--org", orgURL(b.org),
		"--area", "wit", "--resource", resource, "--api-version", version, "--output", "json", "--only-show-errors"}, args...)...)
	if err != nil {
		return b.explain(err)
	}
	if err := json.Unmarshal(out, v); err != nil {
		return fmt.Errorf("az %s: bad JSON: %v", resource, err)
	}
	return nil
}

func orgURL(org string) string { return "https://dev.azure.com/" + org }

// invoke is call for a route that answers with a list.
func (b *backend) invoke(v any, resource string, args ...string) error {
	return b.call(&struct {
		Value any `json:"value"`
	}{v}, resource, apiVersion, args...)
}

// read returns the items in the order of ids; nil for one that cannot be read.
func (b *backend) read(ids []int) ([]*workItem, error) {
	return b.request(map[string]any{"ids": ids, "$expand": "relations"})
}

// request is one workItemsBatch call, leaving out what cannot be read.
func (b *backend) request(query map[string]any) ([]*workItem, error) {
	query["errorPolicy"] = "omit"
	body, err := json.Marshal(query)
	if err != nil {
		return nil, err
	}
	file, remove, err := inFile(body)
	if err != nil {
		return nil, err
	}
	defer remove()
	var items []*workItem
	err = b.invoke(&items, "workItemsBatch", "--http-method", "POST", "--in-file", file)
	return items, err
}

// category is the state category of an item, e.g. "Completed".
func (b *backend) category(it workItem) (string, error) {
	project := it.Fields.Project
	if !validProject(project) {
		return "", fmt.Errorf("work item #%d is in a project with an unusable name: %q", it.ID, project)
	}
	states, ok := b.categories[project]
	if !ok {
		var types []struct {
			Name   string `json:"name"`
			States []struct {
				Name     string `json:"name"`
				Category string `json:"category"`
			} `json:"states"`
		}
		if err := b.invoke(&types, "workItemTypes", "--route-parameters", "project="+project); err != nil {
			return "", err
		}
		states = map[[2]string]string{}
		for _, t := range types {
			for _, s := range t.States {
				states[[2]string{t.Name, s.Name}] = s.Category
			}
		}
		b.categories[project] = states
	}
	return states[[2]string{it.Fields.Type, it.Fields.State}], nil
}

func (b *backend) readMap() (*workItem, error) {
	items, err := b.read([]int{b.src.Map})
	if err != nil {
		return nil, err
	}
	if len(items) == 0 || items[0] == nil {
		return nil, mirror.UserError("work item #%d does not exist in %s, or you cannot read it", b.src.Map, b.org)
	}
	return items[0], nil
}

// Fetch reads the map and its first batch of tickets.
func (b *backend) Fetch() (*mirror.Map, error) {
	m, err := b.readMap()
	if err != nil {
		return nil, err
	}
	// Work item ids are organization-wide, so the URL may have named another project.
	if validProject(m.Fields.Project) {
		b.src.Repo = b.org + "/" + m.Fields.Project
	}
	children := m.linked(childLink)
	if len(children) == 0 {
		return nil, mirror.UserError("work item #%d has no child work items", b.src.Map)
	}
	body, err := markdown(*m)
	if err != nil {
		return nil, err
	}
	comments, err := b.comments(*m)
	if err != nil {
		return nil, err
	}
	first, err := b.batch(children, 0, 0)
	if err != nil {
		return nil, err
	}
	return &mirror.Map{Tracker: "Azure DevOps", Title: m.Fields.Title, Body: canonicalLinks(body, b.org, children), Comments: comments, First: first}, nil
}

// batch reads the items from ids[from:] on; done counts the batches before it.
func (b *backend) batch(ids []int, from, done int) (*mirror.Batch, error) {
	want := ids[from:min(from+batchSize, len(ids))]
	items, err := b.read(want)
	if err != nil {
		return nil, err
	}
	page := make([]*workItem, len(want))
	copy(page, items)
	return b.chunk(ids, from, page, done), nil
}

// cut is how many of the items take no more than parallel comment reads.
func cut(items []*workItem) int {
	reads := 0
	for i, it := range items {
		if it != nil && it.Fields.Comments > 0 {
			if reads == parallel {
				return i
			}
			reads++
		}
	}
	return len(items)
}

// chunk is the mirror's batch: page starts at ids[from], and only as much of it
// as one round of comment reads covers goes in, so that progress moves.
func (b *backend) chunk(ids []int, from int, page []*workItem, done int) *mirror.Batch {
	n := cut(page)
	// Later pages are unread, so each counts as one batch.
	batches := done + (len(ids)-from-len(page)+batchSize-1)/batchSize
	for rest := page; len(rest) > 0; rest = rest[cut(rest):] {
		batches++
	}
	out := &mirror.Batch{Total: len(ids), Batches: batches}
	out.Tickets = func(yield func(mirror.Ticket, error) bool) {
		comments, errs := b.threads(page[:n])
		for i, it := range page[:n] {
			if it == nil {
				fmt.Fprintf(b.Stderr, "wayfinder-maps pull: cannot read child #%d; it is left out\n", ids[from+i])
				continue
			}
			t, err := mirror.Ticket{}, errs[i]
			if err == nil {
				t, err = b.ticket(*it)
				t.Comments = comments[i]
			}
			if !yield(t, err) || err != nil {
				return
			}
		}
	}
	switch next := from + n; {
	case n < len(page):
		out.Next = func() (*mirror.Batch, error) { return b.chunk(ids, next, page[n:], done+1), nil }
	case next < len(ids):
		out.Next = func() (*mirror.Batch, error) { return b.batch(ids, next, done+1) }
	}
	return out
}

// ItemURL is the browser link of a work item of the organization/project repo; "" if unknown.
func ItemURL(repo string, id int) string {
	org, _, _ := strings.Cut(repo, "/")
	if !orgRE.MatchString(org) || id <= 0 {
		return ""
	}
	return ticketURL(org, id)
}

// ticketURL is the organization-wide browser link, which needs no project name.
func ticketURL(org string, id int) string {
	return fmt.Sprintf("https://dev.azure.com/%s/_workitems/edit/%d", org, id)
}

func (b *backend) ticket(it workItem) (mirror.Ticket, error) {
	category, err := b.category(it)
	if err != nil {
		return mirror.Ticket{}, err
	}
	body, err := markdown(it)
	if err != nil {
		return mirror.Ticket{}, err
	}
	typ, afk, hitl, outOfScope := tags(it.Fields.Tags)
	t := mirror.Ticket{
		Num: it.ID, URL: ticketURL(b.org, it.ID), Title: it.Fields.Title, Body: body,
		Type: typ, AFK: afk, HITL: hitl, BlockedBy: it.linked("System.LinkTypes.Dependency-Reverse"),
		Created: it.Fields.Created, Updated: it.Fields.Changed,
		Closed:     category == "Completed" || category == "Removed",
		NotPlanned: category == "Removed" || category == "Completed" && outOfScope,
	}
	if typ == "implement" {
		t.PR = b.linkedPR(it)
	}
	if who := it.Fields.AssignedTo; who != nil {
		t.Assignee = name(who.DisplayName)
	}
	return t, nil
}

// name is a display name with no email in it, which some accounts have there.
func name(display string) string {
	display, _, _ = strings.Cut(display, " <")
	if strings.Contains(display, "@") {
		return "someone"
	}
	return display
}

// tags reads the wayfinder:* tags. A ticket with no known type is a grilling one.
func tags(field string) (typ string, afk, hitl, outOfScope bool) {
	for _, tag := range strings.Split(field, ";") {
		rest, ok := strings.CutPrefix(strings.ToLower(strings.TrimSpace(tag)), "wayfinder:")
		if !ok {
			continue
		}
		switch rest {
		case "afk":
			afk = true
		case "hitl":
			hitl = true
		case "out-of-scope":
			outOfScope = true
		case "research", "prototype", "grilling", "task", "implement":
			if typ == "" {
				typ = rest
			}
		}
	}
	if typ == "" {
		typ = "grilling"
	}
	return typ, afk, hitl, outOfScope
}

// explain turns an az failure into a message that says what to do next. az
// messages may name the signed-in identity, so known failures do not repeat them.
func (b *backend) explain(err error) error {
	var ae *azError
	if !errors.As(err, &ae) {
		return err
	}
	var folders string
	for _, kv := range b.env {
		name, dir, _ := strings.Cut(kv, "=")
		folders += fmt.Sprintf("%s=%q ", name, dir)
	}
	login := folders + "az login --allow-no-subscriptions"
	add := folders + "az extension add --name azure-devops"
	switch ae.kind {
	case kindMissing:
		return mirror.UserError("az is not installed or not on PATH. Install the Azure CLI from https://aka.ms/azure-cli, then run: %s, and: %s", add, login)
	case kindNoExtension:
		return mirror.UserError("az has no azure-devops extension. Run: %s", add)
	case kindNoAuth:
		return mirror.UserError("az is not logged in, or the login expired. Run: %s", login)
	case kindRefused:
		return mirror.UserError("Azure DevOps organization %s refused this az login. Sign in with an account that has access: %s", b.org, login)
	case kindNoItem:
		return mirror.UserError("a work item does not exist in %s, or you cannot read it", b.org)
	case kindNotFound:
		return mirror.UserError("Azure DevOps found nothing at %s; check the organization and project names", b.src.Repo)
	}
	return ae
}
