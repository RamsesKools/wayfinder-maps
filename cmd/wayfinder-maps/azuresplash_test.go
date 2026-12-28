package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/azpull"
	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

func TestAzureEndpointsNeedTheCustomHeader(t *testing.T) {
	isolateGitHub(t, noGH(t))
	calls := fakeAZ(t)
	h := newServer("")

	for _, c := range []struct{ method, target string }{
		{"GET", "/api/azure/status"},
		{"GET", "/api/azure/folders"},
		{"GET", "/api/azure/repos"},
		{"GET", "/api/azure/maps?repo=acme/widgets"},
		{"GET", "/api/azure/cached?repo=acme/widgets&map=10"},
		{"POST", "/api/azure/open?repo=acme/widgets&map=10&title=x"},
	} {
		if rec := call(h, c.method, c.target, false); rec.Code != 400 {
			t.Errorf("%s %s without header = %d, want 400", c.method, c.target, rec.Code)
		}
	}
	if *calls != 0 {
		t.Errorf("az ran %d times", *calls)
	}
}

func TestAzureOpenPullsIntoTheCacheAndRemembersTheProject(t *testing.T) {
	cache := isolateGitHub(t, noGH(t))
	fakeAZ(t)
	h := newServer("")

	rec := call(h, "POST", "/api/azure/open?repo=acme/other&map=10&title=Map", true)

	dir := filepath.Join(cache, "wayfinder-maps", "azure-devops", "acme-other", "map")
	if !strings.Contains(rec.Body.String(), "event: done") {
		t.Fatalf("body %s", rec.Body)
	}
	if src, ok := mirror.ReadSource(dir); !ok || src.Repo != "acme/widgets" || src.Map != 10 {
		t.Errorf("source = %+v, %v", src, ok)
	}
	// The item names its own project, which is the one remembered.
	if got := rememberedRepos(azureProjects); !slices.Equal(got, []string{"acme/widgets"}) {
		t.Errorf("remembered = %v", got)
	}
	cached := call(h, "GET", "/api/azure/cached?repo="+url.QueryEscape("acme/other")+"&map=10", true)
	if !strings.Contains(cached.Body.String(), `"cached":false`) {
		t.Errorf("cached under another project: %s", cached.Body)
	}
}

func TestAzureCachedFindsAnOpenedMap(t *testing.T) {
	isolateGitHub(t, noGH(t))
	fakeAZ(t)
	h := newServer("")
	call(h, "POST", "/api/azure/open?repo=acme/widgets&map=10&title=Map", true)

	rec := call(h, "GET", "/api/azure/cached?repo=acme/widgets&map=10", true)

	if !strings.Contains(rec.Body.String(), `"cached":true`) {
		t.Errorf("body %s", rec.Body)
	}
}

func TestAzureReposListsRememberedProjectsThenTheirOrganizations(t *testing.T) {
	isolateGitHub(t, noGH(t))
	old := azRunner
	azRunner = func(_ []string, args ...string) ([]byte, error) {
		org := args[slices.Index(args, "--org")+1]
		if strings.HasSuffix(org, "/gone") {
			return nil, azpull.Classify(os.ErrPermission, "status code: 401")
		}
		if strings.HasSuffix(org, "/zed") {
			return []byte(`{"value":[{"name":"new"}]}`), nil
		}
		return []byte(`{"value":[{"name":"Widgets"},{"name":"gadgets"}]}`), nil
	}
	t.Cleanup(func() { azRunner = old })
	rememberRepo(azureProjects, "gone/kept")
	rememberRepo(azureProjects, "acme/widgets")

	rec := call(newServer(""), "GET", "/api/azure/repos?repo="+url.QueryEscape("https://dev.azure.com/zed/new"), true)

	var got []string
	json.Unmarshal(rec.Body.Bytes(), &got)
	if want := []string{"acme/widgets", "gone/kept", "zed/new", "acme/gadgets"}; !slices.Equal(got, want) {
		t.Errorf("repos = %v, want %v", got, want)
	}
}

func TestAzureGetenvFallsBackToTheSetting(t *testing.T) {
	isolateConfig(t)
	home, _ := os.UserHomeDir()
	t.Setenv("USERPROFILE", home)
	t.Setenv(azpull.ConfigDirVar, "")
	t.Setenv(azpull.ExtensionDirVar, "")
	if env := azureEnv(); len(env) != 0 {
		t.Errorf("env without the setting = %v", env)
	}
	config := t.TempDir()
	extensions := filepath.Join(home, ".azure", "cliextensions")
	if err := os.MkdirAll(extensions, 0o755); err != nil {
		t.Fatal(err)
	}
	s := loadSettings()
	s.AzureConfigDir = config
	if err := saveSettings(s); err != nil {
		t.Fatal(err)
	}

	if env, want := azureEnv(), []string{azpull.ConfigDirVar + "=" + config, azpull.ExtensionDirVar + "=" + extensions}; !slices.Equal(env, want) {
		t.Errorf("env = %v, want %v", env, want)
	}

	t.Setenv(azpull.ConfigDirVar, "/from/the/shell")
	if env, want := azureEnv(), []string{azpull.ConfigDirVar + "=/from/the/shell"}; !slices.Equal(env, want) {
		t.Errorf("env with the variable = %v, want %v", env, want)
	}
}

func TestAzureExtensionsFolderSettingAndFolders(t *testing.T) {
	isolateConfig(t)
	home, _ := os.UserHomeDir()
	t.Setenv("USERPROFILE", home)
	t.Setenv(azpull.ConfigDirVar, "")
	t.Setenv(azpull.ExtensionDirVar, "")
	def := filepath.Join("~", ".azure", "cliextensions")
	if got := azureFolders()["extensions"]; got.Env != "" || got.InUse != filepath.ToSlash(def) {
		t.Errorf("without settings = %+v", got)
	}
	extensions := t.TempDir()
	s := loadSettings()
	s.AzureExtensionDir = extensions
	if err := saveSettings(s); err != nil {
		t.Fatal(err)
	}

	if env, want := azureEnv(), []string{azpull.ExtensionDirVar + "=" + extensions}; !slices.Equal(env, want) {
		t.Errorf("env = %v, want %v", env, want)
	}

	// AZURE_CONFIG_DIR overrides the config setting only.
	t.Setenv(azpull.ConfigDirVar, "/from/the/shell")
	if got := azureGetenv(azpull.ExtensionDirVar); got != extensions {
		t.Errorf("with a config variable = %q", got)
	}
	if got := azureFolders()["config"]; got.Env != "/from/the/shell" || got.InUse != "/from/the/shell" {
		t.Errorf("config = %+v", got)
	}

	t.Setenv(azpull.ExtensionDirVar, "/also/shell")
	if got := azureSetting(azpull.ExtensionDirVar); got != "" {
		t.Errorf("setting under its variable = %q", got)
	}
}

func TestSettingsSayWhyATextIsRefused(t *testing.T) {
	isolateConfig(t)
	h := newServer("")
	file := filepath.Join(t.TempDir(), "file")
	if err := os.WriteFile(file, nil, 0o644); err != nil {
		t.Fatal(err)
	}
	for body, want := range map[string]string{
		`{"ghAccount":"@me"}`:                                   "Not a GitHub login",
		`{"azureConfigDir":"relative"}`:                         "Use a full path",
		`{"azureConfigDir":"~"}`:                                "a folder of its own",
		`{"azureExtensionDir":"/"}`:                             "a folder of its own",
		`{"azureExtensionDir":"//host/share"}`:                  "Network shares",
		`{"azureExtensionDir":"` + file + `"}`:                  "is a file",
		`{"azureConfigDir":"` + filepath.ToSlash(file) + `x"}`:  "does not exist, create it first",
		`{"exportDir":"` + filepath.ToSlash(file) + `missing"}`: "does not exist, create it first",
	} {
		req := httptest.NewRequest("POST", "http://localhost/api/settings", strings.NewReader(body))
		req.Header.Set("X-Wayfinder", "1")
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), want) {
			t.Errorf("%s = %d %q, want %q", body, rec.Code, rec.Body, want)
		}
	}
}

func TestAzureRefusesAForeignHost(t *testing.T) {
	isolateGitHub(t, noGH(t))
	calls := fakeAZ(t)
	h := newServer("")
	for _, c := range []struct{ method, path, body string }{
		{"GET", "/api/azure/status", ""},
		{"POST", "/api/settings", `{"azureConfigDir":"` + filepath.ToSlash(t.TempDir()) + `"}`},
		{"POST", "/api/settings", `{"azureExtensionDir":"` + filepath.ToSlash(t.TempDir()) + `"}`},
	} {
		req := httptest.NewRequest(c.method, "http://evil.example"+c.path, strings.NewReader(c.body))
		req.Header.Set("X-Wayfinder", "1")
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusForbidden {
			t.Errorf("%s %s = %d, want 403", c.method, c.path, rec.Code)
		}
	}
	if *calls != 0 {
		t.Errorf("az ran %d times", *calls)
	}
}
