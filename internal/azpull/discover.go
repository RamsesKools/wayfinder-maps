package azpull

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"slices"
	"strings"
	"sync"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

// ParseProject reads an "organization/project" or an Azure DevOps URL, whose
// work item id comes back as item (0 without one).
func ParseProject(s string) (repo string, item int, err error) {
	s = strings.TrimSpace(s)
	src, ok, err := ParseMapRef(s)
	if ok {
		return src.Repo, src.Map, err
	}
	org, project, _ := strings.Cut(s, "/")
	if !orgRE.MatchString(org) || !validProject(project) {
		return "", 0, mirror.UserError("%q is not an organization/project or an Azure DevOps URL", s)
	}
	return s, 0, nil
}

// Status is what finding maps needs of az, and who is signed in.
type Status struct {
	Installed bool   `json:"installed"`
	Extension bool   `json:"extension"`
	LoggedIn  bool   `json:"loggedIn"`
	Account   string `json:"account"`
	// The folders az was pointed at; "" is its default.
	ConfigDir    string `json:"configDir"`
	ExtensionDir string `json:"extensionDir"`
}

// GetStatus looks for az, its azure-devops extension and a login. A PAT in the
// environment counts as one.
func GetStatus(az Runner, env []string, getenv func(string) string) Status {
	var st Status
	for _, kv := range env {
		switch name, dir, _ := strings.Cut(kv, "="); name {
		case ConfigDirVar:
			st.ConfigDir = dir
		case ExtensionDirVar:
			st.ExtensionDir = dir
		}
	}
	var extension, account []byte
	var extErr, accountErr error
	var wg sync.WaitGroup
	wg.Go(func() {
		extension, extErr = az(env, "extension", "list", "--query", "[?name=='azure-devops'].version", "--output", "tsv", "--only-show-errors")
	})
	wg.Go(func() {
		account, accountErr = az(env, "account", "show", "--query", "user.name", "--output", "tsv", "--only-show-errors")
	})
	wg.Wait()
	var ae *azError
	if errors.As(extErr, &ae) && ae.kind == kindMissing {
		return Status{}
	}
	st.Installed = true
	st.Extension = extErr == nil && strings.TrimSpace(string(extension)) != ""
	if accountErr == nil {
		st.Account = strings.TrimSpace(string(account))
	}
	st.LoggedIn = accountErr == nil || getenv("AZURE_DEVOPS_EXT_PAT") != ""
	return st
}

// finder is a backend with no map yet, for its calls and messages.
func finder(az Runner, env []string, repo string) *backend {
	org, _, _ := strings.Cut(repo, "/")
	return &backend{Config: Config{AZ: az}, src: mirror.Source{Repo: repo}, org: org, env: env, categories: map[string]map[[2]string]string{}}
}

// ListProjects are the projects of an organization, as "organization/project".
func ListProjects(az Runner, env []string, org string) ([]string, error) {
	if !orgRE.MatchString(org) {
		return nil, mirror.UserError("%q is not an Azure DevOps organization", org)
	}
	b := finder(az, env, org)
	out, err := az(env, "devops", "project", "list", "--org", orgURL(org), "--top", "500", "--output", "json", "--only-show-errors")
	if err != nil {
		return nil, b.explain(err)
	}
	var res struct {
		Value []struct {
			Name string `json:"name"`
		} `json:"value"`
	}
	if err := json.Unmarshal(out, &res); err != nil {
		return nil, fmt.Errorf("az devops project list: bad JSON: %v", err)
	}
	repos := []string{}
	for _, p := range res.Value {
		if validProject(p.Name) {
			repos = append(repos, org+"/"+p.Name)
		}
	}
	slices.SortFunc(repos, func(a, b string) int { return strings.Compare(strings.ToLower(a), strings.ToLower(b)) })
	return repos, nil
}

// mapsWIQL selects the parent links that may be of a map: by the child's marks,
// then by the parent's. A link query cannot OR source and target fields. A line
// is only prefiltered here; marked checks it.
func mapsWIQL() [2]string {
	var tags []string
	for _, t := range []wayfinder.Type{wayfinder.TypeResearch, wayfinder.TypePrototype, wayfinder.TypeGrilling, wayfinder.TypeTask, wayfinder.TypeImplement} {
		tags = append(tags, fmt.Sprintf("[Target].[System.Tags] CONTAINS 'wayfinder:%s'", t))
	}
	query := func(clauses ...string) string {
		return "SELECT [System.Id] FROM WorkItemLinks WHERE [Source].[System.TeamProject] = @project" +
			" AND [System.Links.LinkType] = '" + childLink + "' AND (" + strings.Join(clauses, " OR ") + ") MODE (MustContain)"
	}
	const line = "[System.Description] CONTAINS WORDS 'Wayfinder'"
	return [2]string{
		query(append(tags, "[Target]."+line)...),
		query("[Source].[System.Tags] CONTAINS 'wayfinder:map'", "[Source]."+line),
	}
}

// mapParents are the ids of the project's items that may be maps.
func (b *backend) mapParents(project string) ([]int, error) {
	var ids []int
	for _, query := range mapsWIQL() {
		found, err := b.linkSources(project, query)
		if err != nil {
			return nil, err
		}
		ids = append(ids, found...)
	}
	slices.Sort(ids)
	return slices.Compact(ids), nil
}

func (b *backend) linkSources(project, query string) ([]int, error) {
	body, err := json.Marshal(map[string]string{"query": query})
	if err != nil {
		return nil, err
	}
	file, remove, err := inFile(body)
	if err != nil {
		return nil, err
	}
	defer remove()
	var res struct {
		Relations []struct {
			Source *struct {
				ID int `json:"id"`
			} `json:"source"`
		} `json:"workItemRelations"`
	}
	if err := b.call(&res, "wiql", apiVersion, "--route-parameters", "project="+project, "--http-method", "POST", "--in-file", file); err != nil {
		return nil, err
	}
	var ids []int
	for _, r := range res.Relations {
		if r.Source != nil {
			ids = append(ids, r.Source.ID)
		}
	}
	return ids, nil
}

// marked reports whether m is a marked map item or has a marked child.
func marked(m workItem, children map[int]*workItem) (bool, error) {
	mark, err := read(m)
	if err != nil || mark.Map {
		return mark.Map, err
	}
	for _, id := range m.linked(childLink) {
		if it, ok := children[id]; ok {
			if mark, err = read(*it); err != nil || mark.Type != "" {
				return err == nil, err
			}
		}
	}
	return false, nil
}

// readAll reads the items in batches, leaving out those that cannot be read.
// It reads all fields: a fields list would drop the description's format.
func (b *backend) readAll(ids []int) (map[int]*workItem, error) {
	items := map[int]*workItem{}
	for want := range slices.Chunk(ids, batchSize) {
		got, err := b.read(want)
		if err != nil {
			return nil, err
		}
		for _, it := range got {
			if it != nil {
				items[it.ID] = it
			}
		}
	}
	return items, nil
}

// closed counts an item whose project name is unusable as open, so that one
// such child does not fail the whole listing.
func (b *backend) closed(it workItem) (bool, error) {
	if !validProject(it.Fields.Project) {
		return false, nil
	}
	category, err := b.category(it)
	return category == "Completed" || category == "Removed", err
}

// ListMaps finds the maps of an "organization/project", open ones first (most
// recently changed first within each group), closed ones after.
func ListMaps(az Runner, env []string, repo string) ([]mirror.MapInfo, error) {
	b := finder(az, env, repo)
	_, project, _ := strings.Cut(repo, "/")
	if !orgRE.MatchString(b.org) || !validProject(project) {
		return nil, mirror.UserError("%q is not an Azure DevOps organization/project", repo)
	}
	ids, err := b.mapParents(project)
	if err != nil {
		return nil, err
	}
	parents, err := b.readAll(ids)
	if err != nil {
		return nil, err
	}
	var all []int
	for _, m := range parents {
		all = append(all, m.linked(childLink)...)
	}
	slices.Sort(all)
	children, err := b.readAll(slices.Compact(all))
	if err != nil {
		return nil, err
	}
	var sorted []*workItem
	for _, m := range parents {
		sorted = append(sorted, m)
	}
	slices.SortFunc(sorted, func(a, b *workItem) int {
		if c := strings.Compare(b.Fields.Changed, a.Fields.Changed); c != 0 {
			return c
		}
		return b.ID - a.ID
	})
	open, done := []mirror.MapInfo{}, []mirror.MapInfo{}
	for _, m := range sorted {
		if ok, err := marked(*m, children); err != nil {
			return nil, err
		} else if !ok {
			continue
		}
		info := mirror.MapInfo{Number: m.ID, Title: m.Fields.Title}
		for _, id := range m.linked(childLink) {
			it, ok := children[id]
			if !ok {
				continue
			}
			closed, err := b.closed(*it)
			if err != nil {
				return nil, err
			}
			info.Total++
			if closed {
				info.Completed++
			}
		}
		if info.Total == 0 {
			continue
		}
		info.Percent = info.Completed * 100 / info.Total
		if info.Closed, err = b.closed(*m); err != nil {
			return nil, err
		}
		if info.Closed {
			done = append(done, info)
		} else {
			open = append(open, info)
		}
	}
	return append(open, done...), nil
}

// inFile writes a request body for `az devops invoke --in-file`.
func inFile(body []byte) (string, func(), error) {
	f, err := os.CreateTemp("", "wayfinder-az-*.json")
	if err != nil {
		return "", nil, err
	}
	remove := func() { os.Remove(f.Name()) }
	_, werr := f.Write(body)
	if err := errors.Join(werr, f.Close()); err != nil {
		remove()
		return "", nil, err
	}
	return f.Name(), remove, nil
}
