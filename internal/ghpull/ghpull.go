// Package ghpull is the mirror backend for wayfinder maps kept as GitHub
// issues. It is read-only against GitHub and shells out to gh for all HTTP.
package ghpull

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strconv"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

// Runner runs `gh <args>` and returns stdout. A non-empty token is passed to
// gh as GH_TOKEN.
type Runner func(token string, args ...string) ([]byte, error)

// GH is the Runner that executes the real gh binary.
func GH(token string, args ...string) ([]byte, error) {
	cmd := exec.Command("gh", args...)
	if token != "" {
		cmd.Env = append(os.Environ(), "GH_TOKEN="+token)
	}
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	out, err := cmd.Output()
	if err != nil {
		return nil, classify(args, err, stderr.String())
	}
	return out, nil
}

// Config is what signing in to GitHub depends on: the gh runner, the
// environment, and the writer for warnings.
type Config struct {
	GH     Runner
	Getenv func(string) string
	// DefaultAccount is the gh account used when nothing else picks one; the env var beats it.
	DefaultAccount string
	Stderr         io.Writer
}

// IssueURL is the browser link of an issue.
func IssueURL(repo string, num int) string {
	return fmt.Sprintf("https://%s/%s/issues/%d", DefaultHost, repo, num)
}

// backend is one map's signed-in mirror.Backend.
type backend struct {
	Config
	src        mirror.Source
	token, who string
}

const usage = "usage: wayfinder-maps pull [--account <gh-user>] <owner/repo> <map-issue-number> [out-dir]\n       wayfinder-maps pull [--account <gh-user>] <issue-url> [out-dir]\n       wayfinder-maps pull [--account <gh-user>] --refresh <out-dir>\n       wayfinder-maps pull <azure-devops-work-item-url> [out-dir]"

// Connect is the GitHub mirror.Connect.
func (c Config) Connect(src mirror.Source, account string) (mirror.Backend, error) {
	if src.Repo == "" || src.Map == 0 {
		return nil, mirror.UserError(usage)
	}
	src.Backend = mirror.GitHub
	switch {
	case account != "":
		src.Auth, src.Account = "gh", account
	case src.Account == "" && c.Getenv("WAYFINDER_GH_ACCOUNT") != "":
		src.Auth, src.Account = "gh", c.Getenv("WAYFINDER_GH_ACCOUNT")
	case src.Account == "" && c.DefaultAccount != "":
		src.Auth, src.Account = "gh", c.DefaultAccount
	}
	b := &backend{Config: c}
	if src.Auth == "gh" && src.Account != "" {
		b.who = fmt.Sprintf("gh account '%s'", src.Account)
		var err error
		if b.token, err = AccountToken(c.GH, src.Account); err != nil {
			return nil, b.explain(err)
		}
	}

	if src.Auth == "" {
		if c.Getenv("GH_TOKEN")+c.Getenv("GITHUB_TOKEN") != "" {
			src.Auth = "env"
		} else {
			src.Auth = "gh"
			if out, err := c.GH(b.token, "api", "user", "--jq", ".login"); err == nil {
				src.Account = strings.TrimSpace(string(out))
			}
		}
	}

	switch {
	case src.Auth == "env":
		b.who = "the GH_TOKEN/GITHUB_TOKEN token"
	case src.Account != "":
		b.who = fmt.Sprintf("gh account '%s'", src.Account)
	}
	b.src = src
	return b, nil
}

func (b *backend) Source() mirror.Source { return b.src }

func (b *backend) explain(err error) error { return Explain(err, b.who) }

type issue struct {
	ID          string `json:"id"`
	Number      int    `json:"number"`
	Title       string `json:"title"`
	Body        string `json:"body"`
	State       string `json:"state"`
	StateReason string `json:"stateReason"`
	CreatedAt   string `json:"createdAt"`
	UpdatedAt   string `json:"updatedAt"`
	Assignees   struct {
		Nodes []struct {
			Login string `json:"login"`
		} `json:"nodes"`
	} `json:"assignees"`
	Labels   conn[label] `json:"labels"`
	Comments struct {
		TotalCount int `json:"totalCount"`
	} `json:"comments"`
	BlockedBy conn[blocker]  `json:"blockedBy"`
	PRs       conn[linkedPR] `json:"closedByPullRequestsReferences"`
}

type conn[T any] struct {
	PageInfo struct {
		HasNextPage bool   `json:"hasNextPage"`
		EndCursor   string `json:"endCursor"`
	} `json:"pageInfo"`
	Nodes []T `json:"nodes"`
}

type label struct {
	Name string `json:"name"`
}

type blocker struct {
	Number int `json:"number"`
}

type linkedPR struct {
	URL    string `json:"url"`
	Merged bool   `json:"merged"`
}

type mapPage struct {
	Title    string `json:"title"`
	Body     string `json:"body"`
	Comments struct {
		TotalCount int `json:"totalCount"`
	} `json:"comments"`
	SubIssues struct {
		TotalCount int `json:"totalCount"`
		conn[issue]
	} `json:"subIssues"`
}

// nested is a paged connection of a ticket.
type nested struct {
	name, args, fields string
	first              int
}

// A full batch asks for at most 6,100 of the 500,000 nodes GraphQL allows, and
// stays well clear of its query timeout.
const ticketBatch = 50

var (
	labelConn = nested{name: "labels", fields: "name", first: 20}
	// The default order is newest first; this one matches REST.
	blockerConn = nested{name: "blockedBy", args: ", orderBy: {field: DEPENDENCY_ADDED_AT, direction: ASC}", fields: "number", first: 50}
	prConn      = nested{name: "closedByPullRequestsReferences", args: ", includeClosedPrs: true", fields: "url merged", first: 20}
)

const pageInfoFields = "pageInfo { hasNextPage endCursor }"

func (n nested) selection() string {
	return fmt.Sprintf("%s(first: %d%s) { %s nodes { %s } }", n.name, n.first, n.args, pageInfoFields, n.fields)
}

var mapQuery = fmt.Sprintf(`query WayfinderMap($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    issue(number: $number) {
      title body comments { totalCount }
      subIssues(first: %d, after: $after) {
        totalCount %s
        nodes {
          id number title body state stateReason(enableDuplicate: true) createdAt updatedAt
          assignees(first: 1) { nodes { login } }
          %s
          comments { totalCount }
          %s
          %s
        }
      }
    }
  }
}`, ticketBatch, pageInfoFields, labelConn.selection(), blockerConn.selection(), prConn.selection())

// fetchMap reads one batch of the map's sub-issues, along with the map itself.
func (b *backend) fetchMap(after string) (*mapPage, error) {
	repo, num := b.src.Repo, b.src.Map
	owner, name, _ := strings.Cut(repo, "/")
	vars := []string{"-f", "owner=" + owner, "-f", "name=" + name, "-F", "number=" + strconv.Itoa(num)}
	if after != "" {
		vars = append(vars, "-f", "after="+after)
	}
	var res struct {
		Repository struct {
			Issue *mapPage `json:"issue"`
		} `json:"repository"`
	}
	subject := fmt.Sprintf("%s#%d", repo, num)
	if err := graphql(b.GH, b.token, subject, &res, mapQuery, vars...); err != nil {
		return nil, err
	}
	m := res.Repository.Issue
	if m == nil {
		return nil, fmt.Errorf("gh %s: no issue in the response", subject)
	}
	// GraphQL enums are upper case; the mirror and the log use lower case.
	for i := range m.SubIssues.Nodes {
		t := &m.SubIssues.Nodes[i]
		t.State, t.StateReason = strings.ToLower(t.State), strings.ToLower(t.StateReason)
	}
	return m, nil
}

const morePageSize = 100

func (n nested) moreQuery() string {
	return fmt.Sprintf(`query WayfinderMore_%s($id: ID!, $after: String!) {
  node(id: $id) { ... on Issue { page: %s(first: %d, after: $after%s) { %s nodes { %s } } } }
}`, n.name, n.name, morePageSize, n.args, pageInfoFields, n.fields)
}

// drain appends the pages of c that did not fit in the batch.
func drain[T any](b *backend, subject, id string, n nested, c *conn[T]) error {
	for c.PageInfo.HasNextPage {
		var res struct {
			Node struct {
				Page *conn[T] `json:"page"`
			} `json:"node"`
		}
		err := graphql(b.GH, b.token, subject, &res, n.moreQuery(), "-f", "id="+id, "-f", "after="+c.PageInfo.EndCursor)
		if err != nil {
			return err
		}
		if res.Node.Page == nil {
			return fmt.Errorf("gh %s: no %s page in the response", subject, n.name)
		}
		c.Nodes = append(c.Nodes, res.Node.Page.Nodes...)
		c.PageInfo = res.Node.Page.PageInfo
	}
	return nil
}

// complete fetches what the mirror needs of the ticket's overflowing connections.
func (b *backend) complete(t *issue) error {
	subject := fmt.Sprintf("%s#%d", b.src.Repo, t.Number)
	if err := drain(b, subject, t.ID, labelConn, &t.Labels); err != nil {
		return err
	}
	if err := drain(b, subject, t.ID, blockerConn, &t.BlockedBy); err != nil {
		return err
	}
	if typ, _, _ := ticketType(*t); typ == "implement" {
		if err := drain(b, subject, t.ID, prConn, &t.PRs); err != nil {
			return err
		}
	}
	return nil
}

// graphql runs a query and decodes its data into v. subject names what is
// read in errors.
func graphql(gh Runner, token, subject string, v any, query string, vars ...string) error {
	b, err := gh(token, append([]string{"api", "graphql", "-f", "query=" + query}, vars...)...)
	if err != nil {
		var ge *GHError
		if errors.As(err, &ge) && ge.Endpoint == "graphql" {
			ge.Endpoint = subject
		}
		return err
	}
	res := struct {
		Data any `json:"data"`
	}{v}
	if err := json.Unmarshal(b, &res); err != nil {
		return fmt.Errorf("gh %s: bad JSON: %v", subject, err)
	}
	return nil
}

// Fetch reads the map with its comments and first batch of tickets.
func (b *backend) Fetch() (*mirror.Map, error) {
	m, err := b.fetchMap("")
	if err != nil {
		return nil, b.explain(err)
	}
	if len(m.SubIssues.Nodes) == 0 && !m.SubIssues.PageInfo.HasNextPage {
		return nil, mirror.UserError("issue #%d has no sub-issues", b.src.Map)
	}
	comments, err := b.comments(b.src.Map, m.Comments.TotalCount)
	if err != nil {
		return nil, b.explain(err)
	}
	return &mirror.Map{Tracker: "GitHub", Title: m.Title, Body: m.Body, Comments: comments, First: b.batch(m)}, nil
}

func (b *backend) batch(m *mapPage) *mirror.Batch {
	total := m.SubIssues.TotalCount
	out := &mirror.Batch{Total: total, Batches: (total + ticketBatch - 1) / ticketBatch}
	out.Tickets = func(yield func(mirror.Ticket, error) bool) {
		for _, t := range m.SubIssues.Nodes {
			ticket, err := b.ticket(t)
			if !yield(ticket, b.explain(err)) || err != nil {
				return
			}
		}
	}
	if page := m.SubIssues.PageInfo; page.HasNextPage {
		out.Next = func() (*mirror.Batch, error) {
			m, err := b.fetchMap(page.EndCursor)
			if err != nil {
				return nil, b.explain(err)
			}
			return b.batch(m), nil
		}
	}
	return out
}

// ticket reads what the batch left out of a sub-issue and converts it.
func (b *backend) ticket(t issue) (mirror.Ticket, error) {
	if err := b.complete(&t); err != nil {
		return mirror.Ticket{}, err
	}
	comments, err := b.comments(t.Number, t.Comments.TotalCount)
	if err != nil {
		return mirror.Ticket{}, err
	}
	out := mirror.Ticket{
		Num: t.Number, URL: IssueURL(b.src.Repo, t.Number), Title: t.Title, Body: t.Body,
		Created: t.CreatedAt, Updated: t.UpdatedAt, Comments: comments,
		Closed: t.State == "closed", NotPlanned: t.StateReason == "not_planned",
	}
	out.Type, out.AFK, out.HITL = ticketType(t)
	if len(t.Assignees.Nodes) > 0 {
		out.Assignee = t.Assignees.Nodes[0].Login
	}
	for _, blocker := range t.BlockedBy.Nodes {
		out.BlockedBy = append(out.BlockedBy, blocker.Number)
	}
	if out.Type == "implement" {
		nodes := t.PRs.Nodes
		for i, n := range nodes {
			if i == 0 {
				out.PR = n.URL
			}
			if n.Merged {
				out.PR = n.URL
				break
			}
		}
		if len(nodes) > 1 {
			fmt.Fprintf(b.Stderr, "wayfinder-maps pull: #%d links more than one PR; using %s\n", t.Number, out.PR)
		}
	}
	return out, nil
}

// restComment is the part of a GitHub issue comment the mirror keeps.
type restComment struct {
	Body      string `json:"body"`
	HTMLURL   string `json:"html_url"`
	CreatedAt string `json:"created_at"`
	User      *struct {
		Login string `json:"login"`
	} `json:"user"`
}

// comments reads an issue's comments. Nothing is read when GitHub counts none.
func (b *backend) comments(num, count int) ([]wayfinder.Comment, error) {
	if count == 0 {
		return nil, nil
	}
	return b.fetchComments(num)
}

// fetchComments reads every page of an issue's comments, oldest first. A comment
// whose author is gone reads as "ghost", as GitHub shows it.
func (b *backend) fetchComments(num int) ([]wayfinder.Comment, error) {
	repo := b.src.Repo
	raw, err := b.GH(b.token, "api", "--paginate", fmt.Sprintf("repos/%s/issues/%d/comments?per_page=100", repo, num))
	if err != nil {
		return nil, err
	}
	var out []wayfinder.Comment
	dec := json.NewDecoder(bytes.NewReader(raw))
	for dec.More() {
		var page []restComment
		if err := dec.Decode(&page); err != nil {
			return nil, fmt.Errorf("gh %s#%d: bad JSON: %v", repo, num, err)
		}
		for _, c := range page {
			author := "ghost"
			if c.User != nil {
				author = c.User.Login
			}
			out = append(out, wayfinder.Comment{Author: author, CreatedAt: c.CreatedAt, HTMLURL: c.HTMLURL, Body: c.Body})
		}
	}
	return out, nil
}

// ticketType is the first wayfinder:<type> label other than afk and hitl;
// anything unknown is a grilling ticket.
func ticketType(t issue) (typ string, afk, hitl bool) {
	typ = "grilling"
	found := false
	for _, l := range t.Labels.Nodes {
		switch l.Name {
		case "wayfinder:afk":
			afk = true
			continue
		case "wayfinder:hitl":
			hitl = true
			continue
		}
		if rest, ok := strings.CutPrefix(l.Name, "wayfinder:"); ok && !found {
			typ, found = rest, true
		}
	}
	switch typ {
	case "research", "prototype", "grilling", "task", "implement":
	default:
		typ = "grilling"
	}
	return typ, afk, hitl
}
