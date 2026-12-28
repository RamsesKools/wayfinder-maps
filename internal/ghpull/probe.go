package ghpull

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/marks"
)

// The probe reads what moves when a mirror goes stale, and no bodies. Links and
// comment edits are listed because they may leave the ticket's updatedAt alone.
const probeQuery = `query WayfinderProbe($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    issue(number: $number) {
      updatedAt
      subIssues(first: 100, after: $after) {
        pageInfo { hasNextPage endCursor }
        nodes {
          number updatedAt
          comments(last: 20) { totalCount nodes { updatedAt } }
          blockedBy(first: 50) { totalCount nodes { number } }
          closedByPullRequestsReferences(first: 20, includeClosedPrs: true) { totalCount nodes { url merged } }
        }
      }
    }
  }
}`

// Stamp is a hash of the probe's answer: it moves when the map does.
func (b *backend) Stamp() (string, error) {
	stamp, err := b.probe()
	return stamp, b.explain(err)
}

func (b *backend) probe() (string, error) {
	repo, num := b.src.Repo, b.src.Map
	owner, name, _ := strings.Cut(repo, "/")
	subject := fmt.Sprintf("%s#%d", repo, num)
	h := sha256.New()
	for after := ""; ; {
		vars := []string{"-f", "owner=" + owner, "-f", "name=" + name, "-F", "number=" + strconv.Itoa(num)}
		if after != "" {
			vars = append(vars, "-f", "after="+after)
		}
		var res struct {
			Repository struct {
				Issue *struct {
					UpdatedAt string                `json:"updatedAt"`
					SubIssues conn[json.RawMessage] `json:"subIssues"`
				} `json:"issue"`
			} `json:"repository"`
		}
		if err := graphql(b.GH, b.token, subject, &res, probeQuery, vars...); err != nil {
			return "", err
		}
		m := res.Repository.Issue
		if m == nil {
			return "", fmt.Errorf("gh %s: no issue in the response", subject)
		}
		fmt.Fprintln(h, m.UpdatedAt)
		for _, n := range m.SubIssues.Nodes {
			fmt.Fprintf(h, "%s\n", n)
		}
		if !m.SubIssues.PageInfo.HasNextPage {
			return fmt.Sprintf("%x", h.Sum(nil)), nil
		}
		after = m.SubIssues.PageInfo.EndCursor
	}
}

// Style is the map style the map issue declares, "" when it is unmarked.
func (b *backend) Style() (string, error) {
	out, err := b.GH(b.token, "api", fmt.Sprintf("repos/%s/issues/%d", b.src.Repo, b.src.Map))
	if err != nil {
		return "", b.explain(err)
	}
	var m struct {
		Body   string  `json:"body"`
		Labels []label `json:"labels"`
	}
	if err := json.Unmarshal(out, &m); err != nil {
		return "", fmt.Errorf("gh %s#%d: bad JSON: %v", b.src.Repo, b.src.Map, err)
	}
	return marks.Read(names(m.Labels), m.Body).Style(), nil
}

// Labels are the names of the repo's labels.
func (b *backend) Labels() ([]string, error) {
	out, err := b.GH(b.token, "api", "--paginate", "repos/"+b.src.Repo+"/labels?per_page=100", "--jq", ".[].name")
	if err != nil {
		return nil, b.explain(err)
	}
	return strings.Split(strings.TrimSpace(string(out)), "\n"), nil
}
