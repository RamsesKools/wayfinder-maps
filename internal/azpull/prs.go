package azpull

import (
	"encoding/json"
	"fmt"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

const (
	reposArtifact  = "vstfs:///Git/PullRequestId/"
	boardsArtifact = "vstfs:///GitHub/PullRequest/"
)

var githubRE = regexp.MustCompile(`^[A-Za-z0-9_.-]+$`)

// pullRequest is one PR a work item links to.
type pullRequest struct {
	url string
	// org and id name an Azure Repos PR; org is empty for a GitHub one.
	org string
	id  int
}

func (p pullRequest) same(q pullRequest) bool {
	if p.org == "" || q.org == "" {
		return strings.EqualFold(p.url, q.url)
	}
	return strings.EqualFold(p.org, q.org) && p.id == q.id
}

// reposArtifactPR reads the link Azure Repos makes: project, repository and PR id.
func (b *backend) reposArtifactPR(ref string) (pullRequest, bool) {
	rest, ok := strings.CutPrefix(ref, reposArtifact)
	rest, err := url.PathUnescape(rest)
	parts := strings.Split(rest, "/")
	if !ok || err != nil || len(parts) != 3 {
		return pullRequest{}, false
	}
	id, err := strconv.Atoi(parts[2])
	if err != nil || id <= 0 {
		return pullRequest{}, false
	}
	return pullRequest{org: b.org, id: id, url: fmt.Sprintf("https://dev.azure.com/%s/%s/_git/%s/pullrequest/%d",
		b.org, url.PathEscape(parts[0]), url.PathEscape(parts[1]), id)}, true
}

// hyperlinkPR reads a PR's browser address. The URL is rebuilt from its parts,
// so nothing else a hyperlink carries reaches the mirror.
func hyperlinkPR(ref string) (pullRequest, bool) {
	u, err := url.Parse(strings.TrimSpace(ref))
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") {
		return pullRequest{}, false
	}
	host := strings.ToLower(u.Hostname())
	segs := strings.Split(strings.Trim(u.Path, "/"), "/")
	if host == "github.com" || host == "www.github.com" {
		if len(segs) < 4 || !strings.EqualFold(segs[2], "pull") || !githubRE.MatchString(segs[0]) || !githubRE.MatchString(segs[1]) {
			return pullRequest{}, false
		}
		id, err := strconv.Atoi(segs[3])
		if err != nil || id <= 0 {
			return pullRequest{}, false
		}
		return pullRequest{id: id, url: fmt.Sprintf("https://github.com/%s/%s/pull/%d", segs[0], segs[1], id)}, true
	}

	org, isVS := strings.CutSuffix(host, ".visualstudio.com")
	switch {
	case host == "dev.azure.com":
		org, segs = segs[0], segs[1:]
	case !isVS:
		return pullRequest{}, false
	case strings.EqualFold(segs[0], "DefaultCollection"):
		segs = segs[1:]
	}
	// [project/]_git/repo/pullrequest/id
	git := slices.IndexFunc(segs, func(s string) bool { return strings.EqualFold(s, "_git") })
	if !orgRE.MatchString(org) || git < 0 || git > 1 || len(segs) != git+4 || !strings.EqualFold(segs[git+2], "pullrequest") {
		return pullRequest{}, false
	}
	id, err := strconv.Atoi(segs[git+3])
	if err != nil || id <= 0 {
		return pullRequest{}, false
	}
	path := org
	for _, s := range append(segs[:git:git], "_git", segs[git+1]) {
		path += "/" + url.PathEscape(s)
	}
	return pullRequest{org: org, id: id, url: fmt.Sprintf("https://dev.azure.com/%s/pullrequest/%d", path, id)}, true
}

// linkedPR picks the ticket's PR: a completed Azure Repos one, else the first not abandoned.
// It is "" when the work item links none.
func (b *backend) linkedPR(it workItem) string {
	var prs []pullRequest
	var unreadable []int
	for _, r := range it.Relations {
		var p pullRequest
		var ok bool
		switch {
		case r.Rel == "Hyperlink":
			p, ok = hyperlinkPR(r.URL)
		case r.Rel != "ArtifactLink":
		case strings.HasPrefix(r.URL, boardsArtifact):
			// The GUID names a repository in no documented way; only the number is readable.
			ref, _ := url.PathUnescape(r.URL)
			if n, err := strconv.Atoi(ref[strings.LastIndex(ref, "/")+1:]); err == nil {
				unreadable = append(unreadable, n)
			}
		default:
			p, ok = b.reposArtifactPR(r.URL)
		}
		if !ok {
			continue
		}
		if i := slices.IndexFunc(prs, p.same); i < 0 {
			prs = append(prs, p)
		} else if r.Rel == "Hyperlink" {
			// A hyperlink names the project and repository, an artifact link only their ids.
			prs[i] = p
		}
	}
	for _, n := range unreadable {
		if !slices.ContainsFunc(prs, func(p pullRequest) bool { return p.org == "" && p.id == n }) {
			fmt.Fprintf(b.Stderr, "wayfinder-maps pull: #%d links GitHub PR %d through Azure Boards, which pull cannot read; add the PR's URL as a hyperlink\n", it.ID, n)
		}
	}
	if len(prs) == 0 {
		return ""
	}
	if len(prs) == 1 {
		return prs[0].url
	}
	pick := b.pick(it.ID, prs)
	fmt.Fprintf(b.Stderr, "wayfinder-maps pull: #%d links more than one PR; using %s\n", it.ID, pick.url)
	return pick.url
}

func (b *backend) pick(ticket int, prs []pullRequest) pullRequest {
	abandoned := make([]bool, len(prs))
	for i, p := range prs {
		if p.org == "" {
			continue
		}
		switch b.status(ticket, p) {
		case "completed":
			return p
		case "abandoned":
			abandoned[i] = true
		}
	}
	return prs[max(slices.Index(abandoned, false), 0)]
}

// status is "" for an Azure Repos PR that cannot be read, which only warns: a
// dead link must not fail the pull.
func (b *backend) status(ticket int, p pullRequest) string {
	var pr struct {
		Status string `json:"status"`
	}
	out, err := b.AZ(b.env, "repos", "pr", "show", "--id", strconv.Itoa(p.id), "--org", "https://dev.azure.com/"+p.org,
		"--detect", "false", "--output", "json", "--only-show-errors")
	if err == nil {
		err = json.Unmarshal(out, &pr)
	}
	switch {
	case err == nil:
	case strings.EqualFold(p.org, b.org):
		fmt.Fprintf(b.Stderr, "wayfinder-maps pull: #%d: cannot read pull request %d: %v\n", ticket, p.id, b.explain(err))
	default:
		// explain speaks of the map's organization.
		fmt.Fprintf(b.Stderr, "wayfinder-maps pull: #%d: cannot read %s\n", ticket, p.url)
	}
	return pr.Status
}
