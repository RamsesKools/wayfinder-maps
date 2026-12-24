package azpull

import (
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

const forms = "  https://dev.azure.com/<org>/<project>/_workitems/edit/<id>\n" +
	"  https://dev.azure.com/<org>/<project> <id>"

var (
	orgRE    = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9-]*$`)
	bareRE   = regexp.MustCompile(`(?i)^(dev\.azure\.com|[a-z0-9-]+\.visualstudio\.com)/`)
	serverRE = regexp.MustCompile(`/_(workitems|boards)(/|\?|$)`)
)

// ParseMapRef reads pull's first argument as an Azure DevOps project or work
// item URL. ok is false when it is not about Azure DevOps at all. Map is 0 for
// a project URL.
func ParseMapRef(s string) (src mirror.Source, ok bool, err error) {
	ref := strings.TrimSpace(s)
	if bareRE.MatchString(ref) {
		ref = "https://" + ref
	}
	u, perr := url.Parse(ref)
	if perr != nil || (u.Scheme != "https" && u.Scheme != "http") {
		return src, false, nil
	}
	host := strings.ToLower(u.Hostname())
	var segs []string
	for _, p := range strings.Split(strings.Trim(u.EscapedPath(), "/"), "/") {
		if p, perr = url.PathUnescape(p); perr == nil && p != "" {
			segs = append(segs, p)
		}
	}
	org, isVS := strings.CutSuffix(host, ".visualstudio.com")
	switch {
	case host == "dev.azure.com":
		if len(segs) > 0 {
			org, segs = segs[0], segs[1:]
		}
	case isVS:
		if len(segs) > 0 && strings.EqualFold(segs[0], "DefaultCollection") {
			segs = segs[1:]
		}
	case host != "github.com" && serverRE.MatchString(u.Path):
		return src, true, mirror.UserError("%q is not on dev.azure.com or visualstudio.com; Azure DevOps Server is not supported", s)
	default:
		return src, false, nil
	}
	bad := mirror.UserError("%q is not an Azure DevOps project or work item. Use one of:\n%s", s, forms)
	if !orgRE.MatchString(org) || len(segs) == 0 || strings.HasPrefix(segs[0], "_") {
		return src, true, bad
	}
	src = mirror.Source{Backend: mirror.AzureDevOps, Repo: org + "/" + segs[0]}
	id := u.Query().Get("workitem")
	if rest := segs[1:]; len(rest) > 0 {
		if !slices.Contains([]string{"_workitems", "_boards", "_sprints", "_backlogs"}, rest[0]) {
			return src, true, bad
		}
		if len(rest) > 2 && rest[0] == "_workitems" && rest[1] == "edit" {
			id = rest[2]
		}
	}
	if id != "" {
		if src.Map, err = strconv.Atoi(id); err != nil || src.Map <= 0 {
			return src, true, bad
		}
	}
	return src, true, nil
}
