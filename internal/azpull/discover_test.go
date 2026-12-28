package azpull_test

import (
	"encoding/json"
	"errors"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/azpull"
	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

func TestParseProject(t *testing.T) {
	for _, tc := range []struct {
		in, repo string
		item     int
	}{
		{"acme/widgets", "acme/widgets", 0},
		{" acme/Green House ", "acme/Green House", 0},
		{"https://dev.azure.com/acme/Green%20House", "acme/Green House", 0},
		{"https://dev.azure.com/acme/widgets/_workitems/edit/18", "acme/widgets", 18},
		{"acme.visualstudio.com/widgets/_boards/board?workitem=7", "acme/widgets", 7},
	} {
		repo, item, err := azpull.ParseProject(tc.in)
		if err != nil || repo != tc.repo || item != tc.item {
			t.Errorf("%q = %q, %d, %v", tc.in, repo, item, err)
		}
	}
	for _, in := range []string{"", "acme", "acme/a/b", "https://github.com/acme/widgets", "https://dev.azure.com/acme", "acme/-x"} {
		var pe *mirror.Error
		if _, _, err := azpull.ParseProject(in); !errors.As(err, &pe) {
			t.Errorf("%q: err = %v, want a user error", in, err)
		}
	}
}

func TestGetStatus(t *testing.T) {
	run := func(extension, account string, extErr, accountErr error) azpull.Runner {
		return func(_ []string, args ...string) ([]byte, error) {
			if args[0] == "extension" {
				return []byte(extension), extErr
			}
			return []byte(account), accountErr
		}
	}
	missing := azpull.Classify(azpull.ErrNotInstalled, "")
	loggedOut := azpull.Classify(errors.New("exit 1"), "ERROR: Please run 'az login' to setup account.")
	none := func(string) string { return "" }
	for _, tc := range []struct {
		name string
		az   azpull.Runner
		env  func(string) string
		want azpull.Status
	}{
		{"all set", run("1.0.1\n", "pat@example.test\n", nil, nil), none, azpull.Status{Installed: true, Extension: true, LoggedIn: true, Account: "pat@example.test"}},
		{"no az", run("", "", missing, missing), none, azpull.Status{}},
		{"no extension", run("", "pat\n", nil, nil), none, azpull.Status{Installed: true, LoggedIn: true, Account: "pat"}},
		{"no login", run("1.0.1", "", nil, loggedOut), none, azpull.Status{Installed: true, Extension: true}},
		{"a PAT", run("1.0.1", "", nil, loggedOut), func(string) string { return "token" }, azpull.Status{Installed: true, Extension: true, LoggedIn: true}},
	} {
		if got := azpull.GetStatus(tc.az, nil, tc.env); got != tc.want {
			t.Errorf("%s = %+v, want %+v", tc.name, got, tc.want)
		}
	}
}

func TestListProjects(t *testing.T) {
	az := func(_ []string, args ...string) ([]byte, error) {
		if arg(args, "--org") != "https://dev.azure.com/acme" {
			return nil, errors.New("wrong org")
		}
		return []byte(`{"value":[{"name":"widgets"},{"name":"Zoo"},{"name":"green house"},{"name":"a&b"}]}`), nil
	}

	got, err := azpull.ListProjects(az, nil, "acme")

	if err != nil || !slices.Equal(got, []string{"acme/green house", "acme/widgets", "acme/Zoo"}) {
		t.Errorf("projects = %q, %v", got, err)
	}
}

func TestListMaps(t *testing.T) {
	fake := newFake(
		item{id: 1, title: "Old", state: "Done", children: []int{10, 11}},
		item{id: 2, title: "Live", state: "To Do", children: []int{20, 21, 22, 99}},
		item{id: 3, title: "Marked by tag", state: "To Do", tags: "wayfinder:map", children: []int{30}},
		item{id: 4, title: "Marked by line", state: "To Do", body: "<div>Goal</div><div>Wayfinder: map, no-labels</div>", children: []int{30}},
		item{id: 5, title: "Only talks about it", state: "To Do", format: "markdown", body: "Wayfinder is nice", children: []int{30}},
		item{id: 10, state: "Done", tags: "wayfinder:task"}, item{id: 11, state: "Cut"},
		item{id: 20, state: "Done"}, item{id: 21, state: "Doing", format: "markdown", body: "Q\n\nWayfinder: research"},
		item{id: 22, state: "To Do"}, item{id: 30, state: "To Do"},
	)
	var queries []string
	az := func(env []string, args ...string) ([]byte, error) {
		if arg(args, "--resource") != "wiql" {
			return fake.run(env, args...)
		}
		b, err := os.ReadFile(arg(args, "--in-file"))
		if err != nil || arg(args, "--route-parameters") != "project="+project {
			return nil, errors.New("bad wiql call")
		}
		queries = append(queries, string(b))
		relations := []obj{{"source": nil}}
		for id := 1; id <= 5; id++ {
			relations = append(relations, obj{"source": obj{"id": id}})
		}
		return json.Marshal(obj{"workItemRelations": relations})
	}

	got, err := azpull.ListMaps(az, []string{"AZURE_CONFIG_DIR=/x"}, "acme/"+project)

	want := []mirror.MapInfo{
		{Number: 4, Title: "Marked by line", Total: 1},
		{Number: 3, Title: "Marked by tag", Total: 1},
		{Number: 2, Title: "Live", Completed: 1, Total: 3, Percent: 33},
		{Number: 1, Title: "Old", Closed: true, Completed: 2, Total: 2, Percent: 100},
	}
	if err != nil || !slices.Equal(got, want) {
		t.Errorf("maps = %+v, %v", got, err)
	}
	all := strings.Join(queries, "\n")
	for _, clause := range []string{"wayfinder:research", "wayfinder:prototype", "wayfinder:grilling", "wayfinder:task", "wayfinder:implement",
		"[Target].[System.Description] CONTAINS WORDS 'Wayfinder'", "[Source].[System.Tags] CONTAINS 'wayfinder:map'",
		"[Source].[System.Description] CONTAINS WORDS 'Wayfinder'"} {
		if !strings.Contains(all, clause) {
			t.Errorf("queries lack %s:\n%s", clause, all)
		}
	}
	if !slices.Equal(fake.env[0], []string{"AZURE_CONFIG_DIR=/x"}) {
		t.Errorf("env = %v", fake.env[0])
	}
}

func TestListMapsSaysWhatToDoWithoutALogin(t *testing.T) {
	az := func([]string, ...string) ([]byte, error) {
		return nil, azpull.Classify(errors.New("exit 1"), "ERROR: Please run 'az login'")
	}

	_, err := azpull.ListMaps(az, nil, "acme/widgets")

	var pe *mirror.Error
	if !errors.As(err, &pe) || !strings.Contains(err.Error(), "az login") {
		t.Errorf("err = %v", err)
	}
}

func TestASettingFolderIsUsedButNotRecorded(t *testing.T) {
	folder := "/first"
	var env []string
	cfg := azpull.Config{
		AZ:     func(got []string, _ ...string) ([]byte, error) { env = got; return []byte(`{"value":[null]}`), nil },
		Getenv: func(string) string { return "" },
		Setting: func(name string) string {
			if name == azpull.ConfigDirVar {
				return folder
			}
			return ""
		},
	}
	src := mirror.Source{Repo: "acme/widgets", Map: 1}
	for _, want := range []string{"/first", "/second"} {
		folder = want
		b, err := cfg.Connect(src, "")
		if err != nil {
			t.Fatal(err)
		}
		b.Stamp()
		if src = b.Source(); src.AzureConfigDir != "" || !slices.Equal(env, []string{azpull.ConfigDirVar + "=" + want}) {
			t.Errorf("recorded %q, env %v, want %s", src.AzureConfigDir, env, want)
		}
	}
}
