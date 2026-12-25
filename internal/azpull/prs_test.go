package azpull_test

import (
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/azpull"
)

const (
	projectID = "11111111-1111-1111-1111-111111111111"
	repoID    = "22222222-2222-2222-2222-222222222222"
)

func relation(rel, url string) obj { return obj{"rel": rel, "url": url} }

func hyperlink(url string) obj { return relation("Hyperlink", url) }

func reposLink(id int) obj {
	return relation("ArtifactLink", fmt.Sprintf("vstfs:///Git/PullRequestId/%s%%2F%s%%2F%d", projectID, repoID, id))
}

func boardsGitHubLink(num int) obj {
	return relation("ArtifactLink", fmt.Sprintf("vstfs:///GitHub/PullRequest/%s%%2F%d", repoID, num))
}

func reposURL(id int) string {
	return fmt.Sprintf("https://dev.azure.com/acme/%s/_git/%s/pullrequest/%d", projectID, repoID, id)
}

func implementing(links ...obj) item {
	return item{id: 2, title: "Build", state: "To Do", tags: "wayfinder:implement", links: links}
}

// pulledPR mirrors a map with the one ticket and gives its pr: and the warnings.
func pulledPR(t *testing.T, f *fakeAZ) (string, string) {
	t.Helper()
	r := pull(t, f)
	return r.effort.ByNum(2).PR, r.stderr
}

func TestAnAzureReposPRLinkIsMirroredWithoutAnExtraCall(t *testing.T) {
	f := newFake(mapItem("", 2), implementing(reposLink(7)))

	pr, stderr := pulledPR(t, f)

	if pr != reposURL(7) || stderr != "" || len(f.shown) != 0 {
		t.Errorf("pr %q, stderr %q, shown %v", pr, stderr, f.shown)
	}
}

func TestAPRHyperlinkIsMirrored(t *testing.T) {
	for link, want := range map[string]string{
		"https://github.com/acme/pump/pull/4":                                   "https://github.com/acme/pump/pull/4",
		"https://github.com/acme/pump/pull/4/files#diff-1":                      "https://github.com/acme/pump/pull/4",
		"https://dev.azure.com/acme/Green%20House/_git/pump/pullrequest/4":      "https://dev.azure.com/acme/Green%20House/_git/pump/pullrequest/4",
		"https://acme.visualstudio.com/Green%20House/_git/pump/pullrequest/4?a": "https://dev.azure.com/acme/Green%20House/_git/pump/pullrequest/4",
		"https://dev.azure.com/acme/_git/pump/pullrequest/4":                    "https://dev.azure.com/acme/_git/pump/pullrequest/4",
		"https://dev.azure.com/acme/P/_Git/pump/pullRequest/4":                  "https://dev.azure.com/acme/P/_git/pump/pullrequest/4",
		"https://github.com/acme/pump/Pull/4":                                   "https://github.com/acme/pump/pull/4",
		"https://github.com/acme/pump/issues/4":                                 "",
		"https://github.com/acme/pump":                                          "",
		"https://example.test/acme/pump/pull/4":                                 "",
		"https://dev.azure.com/acme/Green%20House/_workitems/edit/4":            "",
		"https://github.com/acme/pu mp/pull/4":                                  "",
		"javascript://github.com/acme/pump/pull/4":                              "",
	} {
		t.Run(link, func(t *testing.T) {
			pr, stderr := pulledPR(t, newFake(mapItem("", 2), implementing(hyperlink(link))))

			if pr != want || stderr != "" {
				t.Errorf("pr %q, want %q; stderr %q", pr, want, stderr)
			}
		})
	}
}

func TestOnlyImplementTicketsGetAPR(t *testing.T) {
	ticket := implementing(reposLink(7), boardsGitHubLink(9))
	ticket.tags = "wayfinder:task"

	pr, stderr := pulledPR(t, newFake(mapItem("", 2), ticket))

	if pr != "" || stderr != "" {
		t.Errorf("pr %q, stderr %q", pr, stderr)
	}
}

func TestACompletedAzureReposPRIsPreferred(t *testing.T) {
	f := newFake(mapItem("", 2), implementing(hyperlink("https://github.com/acme/pump/pull/4"), reposLink(7), reposLink(8), reposLink(9)))
	f.prs = map[int]string{7: "abandoned", 8: "completed", 9: "completed"}

	pr, stderr := pulledPR(t, f)

	if pr != reposURL(8) || !strings.Contains(stderr, "#2 links more than one PR; using "+reposURL(8)) {
		t.Errorf("pr %q, stderr %q", pr, stderr)
	}
}

func TestWithNoneCompletedTheFirstPRIsUsed(t *testing.T) {
	f := newFake(mapItem("", 2), implementing(hyperlink("https://github.com/acme/pump/pull/4"), reposLink(7)))
	f.prs = map[int]string{7: "active"}

	pr, stderr := pulledPR(t, f)

	if pr != "https://github.com/acme/pump/pull/4" || !strings.Contains(stderr, "more than one PR") {
		t.Errorf("pr %q, stderr %q", pr, stderr)
	}
}

func TestOnePRLinkedTwiceIsOnePR(t *testing.T) {
	readable := "https://dev.azure.com/acme/Green%20House/_git/pump/pullrequest/7"
	f := newFake(mapItem("", 2), implementing(reposLink(7), hyperlink(readable)))

	pr, stderr := pulledPR(t, f)

	if pr != readable || stderr != "" || len(f.shown) != 0 {
		t.Errorf("pr %q, stderr %q, shown %v", pr, stderr, f.shown)
	}
}

func TestAPRWhoseStateCannotBeReadDoesNotFailThePull(t *testing.T) {
	f := newFake(mapItem("", 2), implementing(reposLink(7), reposLink(8)))
	f.prs = map[int]string{8: "completed"}

	pr, stderr := pulledPR(t, f)

	if pr != reposURL(8) || !strings.Contains(stderr, "pull request 7") {
		t.Errorf("pr %q, stderr %q", pr, stderr)
	}
}

func TestAGitHubPRLinkedByAzureBoardsWarns(t *testing.T) {
	pr, stderr := pulledPR(t, newFake(mapItem("", 2), implementing(boardsGitHubLink(9))))

	if pr != "" || !strings.Contains(stderr, "#2") || !strings.Contains(stderr, "as a hyperlink") {
		t.Errorf("pr %q, stderr %q", pr, stderr)
	}
}

func TestTheSuggestedHyperlinkSilencesTheWarning(t *testing.T) {
	link := "https://github.com/acme/pump/pull/9"

	pr, stderr := pulledPR(t, newFake(mapItem("", 2), implementing(boardsGitHubLink(9), hyperlink(link))))

	if pr != link || stderr != "" {
		t.Errorf("pr %q, stderr %q", pr, stderr)
	}
}

func TestAnAbandonedPRGivesWayToAnotherOne(t *testing.T) {
	f := newFake(mapItem("", 2), implementing(reposLink(7), reposLink(8)))
	f.prs = map[int]string{7: "abandoned", 8: "active"}

	pr, _ := pulledPR(t, f)

	if pr != reposURL(8) || len(f.shown) != 2 {
		t.Errorf("pr %q, shown %v", pr, f.shown)
	}
}

func TestWithOnlyAbandonedPRsTheFirstIsUsed(t *testing.T) {
	f := newFake(mapItem("", 2), implementing(reposLink(7), reposLink(8)))
	f.prs = map[int]string{7: "abandoned", 8: "abandoned"}

	pr, _ := pulledPR(t, f)

	if pr != reposURL(7) {
		t.Errorf("pr %q", pr)
	}
}

func TestAnUnreadablePROfAnotherOrganizationIsNamedByItsURL(t *testing.T) {
	other := "https://dev.azure.com/globex/P/_git/r/pullrequest/9"
	f := newFake(mapItem("", 2), implementing(reposLink(7), hyperlink(other)))
	f.prs = map[int]string{7: "active"}
	f.showFails = azpull.Classify(errors.New("exit status 1"), "ERROR: TF400813: not authorized")

	_, stderr := pulledPR(t, f)

	if !strings.Contains(stderr, "cannot read "+other) || strings.Contains(stderr, "organization acme") {
		t.Errorf("stderr %q", stderr)
	}
}
