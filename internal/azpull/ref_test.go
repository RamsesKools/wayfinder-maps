package azpull_test

import (
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/azpull"
)

func TestParseMapRef(t *testing.T) {
	for _, tc := range []struct {
		in, repo string
		id       int
	}{
		{"https://dev.azure.com/acme/widgets", "acme/widgets", 0},
		{"https://dev.azure.com/acme/Green%20House/", "acme/Green House", 0},
		{"dev.azure.com/acme/widgets/_workitems/edit/18", "acme/widgets", 18},
		{"https://dev.azure.com/acme/widgets/_workitems/edit/18/?x=1", "acme/widgets", 18},
		{"https://pat@dev.azure.com/acme/widgets/_workitems/edit/18", "acme/widgets", 18},
		{"https://acme.visualstudio.com/widgets/_workitems/edit/18", "acme/widgets", 18},
		{"https://acme.visualstudio.com/DefaultCollection/widgets", "acme/widgets", 0},
		{"https://dev.azure.com/acme/widgets/_boards/board/t/A%20Team/Issues?workitem=18", "acme/widgets", 18},
		{"https://dev.azure.com/acme/widgets/_sprints/taskboard/Team/widgets/Sprint%201?workitem=18", "acme/widgets", 18},
		{"https://dev.azure.com/acme/widgets/_boards/board/t/Team/Issues", "acme/widgets", 0},
	} {
		src, ok, err := azpull.ParseMapRef(tc.in)
		if !ok || err != nil || src.Repo != tc.repo || src.Map != tc.id || src.Backend != "azure-devops" {
			t.Errorf("%s = %+v, %v, %v", tc.in, src, ok, err)
		}
	}
}

func TestParseMapRefRejects(t *testing.T) {
	for _, tc := range []struct{ in, want string }{
		{"https://dev.azure.com/acme", "_workitems/edit/<id>"},
		{"https://dev.azure.com/acme/_workitems/edit/18", "_workitems/edit/<id>"},
		{"https://dev.azure.com/acme/widgets/_git/repo", "_workitems/edit/<id>"},
		{"https://tfs.example.test/tfs/Col/widgets/_workitems/edit/18", "Azure DevOps Server is not supported"},
	} {
		_, ok, err := azpull.ParseMapRef(tc.in)
		if !ok || err == nil || !strings.Contains(err.Error(), tc.want) {
			t.Errorf("%s: %v, %v; want %q", tc.in, ok, err, tc.want)
		}
	}
	for _, in := range []string{"acme/widgets", "https://github.com/acme/widgets/issues/1", "git@github.com:acme/widgets", "acme"} {
		if _, ok, _ := azpull.ParseMapRef(in); ok {
			t.Errorf("%s read as Azure DevOps", in)
		}
	}
}
