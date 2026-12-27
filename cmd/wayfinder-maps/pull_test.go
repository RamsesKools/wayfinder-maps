package main

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

func TestPullCmdArgs(t *testing.T) {
	failGH := func(_ string, args ...string) ([]byte, error) { return nil, errors.New("boom") }
	for _, tc := range []struct {
		name string
		args []string
		code int
		msg  string
	}{
		{"no args", nil, 2, "usage:"},
		{"missing map", []string{"acme/widgets"}, 2, "usage:"},
		{"bad map", []string{"acme/widgets", "x"}, 2, "positive integer"},
		{"account without value", []string{"--account"}, 2, "--account needs"},
		{"account not logged in", []string{"--account", "ghost", "acme/widgets", "1"}, 2, "gh account 'ghost' is not logged in"},
		{"unknown flag", []string{"--nope"}, 2, "unknown option --nope"},
		{"refresh without dir", []string{"--refresh"}, 2, "--refresh needs"},
		{"refresh without source", []string{"--refresh", t.TempDir()}, 2, ".source.json"},
		{"quiet gh failure", []string{"-q", "acme/widgets", "1", t.TempDir() + "/o"}, 1, "boom"},
		{"gh failure", []string{"acme/widgets", "1", t.TempDir() + "/o"}, 1, "boom"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var out, errw bytes.Buffer
			if code := pullCmd(tc.args, failGH, &out, &errw); code != tc.code || !strings.Contains(errw.String(), tc.msg) {
				t.Errorf("code %d, stderr %q; want %d containing %q", code, errw.String(), tc.code, tc.msg)
			}
		})
	}
}

func TestPullCmdAcceptsBrowserURLs(t *testing.T) {
	const page = `{"data":{"repository":{"issue":{"title":"Map","body":"b","subIssues":{"totalCount":1,"nodes":[{"number":11,"title":"One","state":"OPEN"}]}}}}}`
	for _, tc := range []struct {
		name string
		args []string
		out  string // "" is the default under .plan/
	}{
		{"owner/repo", []string{"acme/widgets", "10"}, ""},
		{"owner/repo, out", []string{"acme/widgets", "10", "o"}, "o"},
		{"repo URL", []string{"https://github.com/acme/widgets", "10"}, ""},
		{"repo URL, out", []string{"https://github.com/acme/widgets/", "10", "o"}, "o"},
		{"issue URL", []string{"https://github.com/acme/widgets/issues/10"}, ""},
		{"issue URL, out", []string{"https://github.com/acme/widgets/issues/10#issuecomment-1", "o"}, "o"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Chdir(t.TempDir())
			var query string
			gh := func(token string, args ...string) ([]byte, error) {
				switch {
				case args[0] == "auth":
					return []byte("tok-bob\n"), nil
				case args[1] == "graphql" && strings.Contains(strings.Join(args, " "), "subIssues"):
					if token != "tok-bob" {
						t.Errorf("token = %q", token)
					}
					query = strings.Join(args, " ")
					return []byte(page), nil
				}
				return nil, errors.New("boom")
			}
			var out, errw bytes.Buffer
			if code := pullCmd(append([]string{"-q", "--account", "bob"}, tc.args...), gh, &out, &errw); code != 0 {
				t.Fatalf("code %d, stderr %q", code, errw.String())
			}
			for _, want := range []string{"owner=acme", "name=widgets", "=10"} {
				if !strings.Contains(query, want) {
					t.Errorf("query args %q lack %q", query, want)
				}
			}
			dir := tc.out
			if dir == "" {
				dir = ".plan/map"
			}
			src, ok := mirror.ReadSource(dir)
			if !ok || src.Repo != "acme/widgets" || src.Map != 10 || src.Account != "bob" {
				t.Errorf("source in %s = %+v, %v", dir, src, ok)
			}
		})
	}
}

func TestPullCmdRejectsOtherURLs(t *testing.T) {
	noGH := func(string, ...string) ([]byte, error) { t.Error("gh called"); return nil, errors.New("boom") }
	for _, in := range []string{
		"https://github.com/acme/widgets/pull/12",
		"https://github.com/acme/widgets/tree/main",
		"https://github.com/acme/widgets/issues",
		"https://github.com/acme/widgets/issues/x",
		"https://github.com/acme",
		"https://example.com/acme/widgets/issues/1",
		"acme/widgets#10",
		"acme",
	} {
		var out, errw bytes.Buffer
		code := pullCmd([]string{in, "10"}, noGH, &out, &errw)
		for _, want := range []string{"<owner>/<repo> <n>", "https://github.com/<owner>/<repo> <n>", "https://github.com/<owner>/<repo>/issues/<n>"} {
			if code != 2 || !strings.Contains(errw.String(), want) {
				t.Errorf("%s: code %d, stderr %q; want 2 listing %q", in, code, errw.String(), want)
			}
		}
	}
}

func TestRefreshingAMirrorOfAnUnknownBackendSaysToUpdate(t *testing.T) {
	isolateConfig(t)
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, ".source.json"), []byte(`{"backend":"elsewhere","repo":"a/b","map":1}`), 0o644); err != nil {
		t.Fatal(err)
	}
	noGH := func(string, ...string) ([]byte, error) { t.Error("gh called"); return nil, errBoom }
	var out, errw bytes.Buffer

	code := pullCmd([]string{"--refresh", dir}, noGH, &out, &errw)

	if code != 2 || !strings.Contains(errw.String(), "cannot read. "+updateAdvice()) {
		t.Errorf("code %d, stderr %q", code, errw.String())
	}
}
