package main

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/installmethod"
	"github.com/RamsesKools/wayfinder-maps/internal/selfupdate"
	"github.com/RamsesKools/wayfinder-maps/internal/updatecheck"
)

// fakeInstall is a v0.13.0 install.sh install, a release server for it, and a viewer on top.
type fakeInstall struct {
	t         *testing.T
	exe       string
	latest    string
	tamper    bool
	downloads atomic.Int32
	checker   *updatecheck.Checker
	h         http.Handler
}

func newFakeInstall(t *testing.T) *fakeInstall {
	t.Helper()
	cfg := t.TempDir()
	t.Setenv("HOME", cfg)
	t.Setenv("XDG_CONFIG_HOME", cfg)
	t.Setenv("AppData", cfg)

	f := &fakeInstall{t: t, latest: "v0.14.0", exe: filepath.Join(t.TempDir(), "wayfinder-maps")}
	os.WriteFile(f.exe, []byte("binary v0.13.0"), 0o755)
	os.WriteFile(filepath.Join(filepath.Dir(f.exe), selfupdate.ReceiptName), []byte(`{"version":"v0.13.0"}`), 0o644)

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/releases/latest" {
			http.Redirect(w, r, "/releases/tag/"+f.latest, http.StatusFound)
			return
		}
		parts := strings.Split(r.URL.Path, "/")
		tag, name := parts[len(parts)-2], parts[len(parts)-1]
		var buf bytes.Buffer
		gz := gzip.NewWriter(&buf)
		tw := tar.NewWriter(gz)
		data := []byte("binary " + tag)
		tw.WriteHeader(&tar.Header{Name: "wayfinder-maps", Mode: 0o755, Size: int64(len(data)), Typeflag: tar.TypeReg})
		tw.Write(data)
		tw.Close()
		gz.Close()
		if name == "checksums.txt" {
			sum := sha256.Sum256(buf.Bytes())
			if f.tamper {
				sum = sha256.Sum256(nil)
			}
			fmt.Fprintf(w, "%x  wayfinder-maps_%s_%s_%s.tar.gz\n", sum, strings.TrimPrefix(tag, "v"), runtime.GOOS, runtime.GOARCH)
			return
		}
		f.downloads.Add(1)
		w.Write(buf.Bytes())
	}))
	t.Cleanup(srv.Close)

	f.checker = testChecker(t, srv.URL+"/releases")
	f.checker.Method = installmethod.Script
	oldChecker, oldUpdater := updateChecker, newUpdater
	updateChecker = func() *updatecheck.Checker { return f.checker }
	newUpdater = func() (*selfupdate.Updater, error) {
		return &selfupdate.Updater{ReleasesURL: srv.URL + "/releases", GOOS: runtime.GOOS, GOARCH: runtime.GOARCH, Current: f.checker.Current, Exe: f.exe}, nil
	}
	t.Cleanup(func() { updateChecker, newUpdater = oldChecker, oldUpdater })
	f.h = newServer("")
	return f
}

func (f *fakeInstall) request(method, path, host string, header bool) (int, string) {
	req := httptest.NewRequest(method, path, nil)
	req.Host = host
	if header {
		req.Header.Set("X-Wayfinder", "1")
	}
	rec := httptest.NewRecorder()
	f.h.ServeHTTP(rec, req)
	return rec.Code, strings.TrimSpace(rec.Body.String())
}

func (f *fakeInstall) install() string {
	_, b := f.request(http.MethodPost, "/api/update/install", "localhost:7777", true)
	return b
}

func (f *fakeInstall) get() string {
	_, b := f.request(http.MethodGet, "/api/update", "localhost:7777", false)
	return b
}

func (f *fakeInstall) binary() string {
	b, _ := os.ReadFile(f.exe)
	return string(b)
}

const (
	offered   = `{"enabled":true,"current":"0.13.0","latest":"v0.14.0","outdated":true,"hint":"wayfinder-maps self-update","canUpdate":true}`
	installed = `{"enabled":true,"current":"0.13.0","latest":"v0.14.0","outdated":true,"restart":"v0.14.0"}`
)

func skipWithoutSelfUpdate(t *testing.T) {
	if runtime.GOOS != "darwin" && runtime.GOOS != "linux" {
		t.Skip("self-update is macOS and Linux only")
	}
}

func TestInstallFromViewerThenAsksForARestart(t *testing.T) {
	skipWithoutSelfUpdate(t)
	f := newFakeInstall(t)
	if b := f.get(); b != offered {
		t.Fatalf("before = %s", b)
	}
	if b := f.install(); b != installed {
		t.Fatalf("install = %s", b)
	}
	if f.binary() != "binary v0.14.0" {
		t.Fatalf("binary = %q", f.binary())
	}
	// The process is still v0.13.0: every view keeps asking for a restart.
	if b := f.get(); b != installed {
		t.Errorf("passive after install = %s", b)
	}
	if _, b := f.request(http.MethodPost, "/api/update/check", "localhost:7777", true); b != installed {
		t.Errorf("check now after install = %s", b)
	}
	if b := f.install(); b != installed || f.downloads.Load() != 1 {
		t.Errorf("second install = %s, downloads %d", b, f.downloads.Load())
	}
	s := loadSettings()
	s.UpdateCheck = false
	saveSettings(s)
	if b := f.get(); b != `{"enabled":false,"current":"0.13.0","restart":"v0.14.0"}` {
		t.Errorf("switch off after install = %s", b)
	}
}

// Someone ran self-update in a terminal while the viewer was open.
func TestRestartIsAskedForAfterAnUpdateElsewhere(t *testing.T) {
	skipWithoutSelfUpdate(t)
	f := newFakeInstall(t)
	os.WriteFile(filepath.Join(filepath.Dir(f.exe), selfupdate.ReceiptName), []byte(`{"version":"v0.14.0"}`), 0o644)
	if b := f.get(); b != installed {
		t.Errorf("passive = %s", b)
	}
}

func TestAReleaseAfterAPendingRestartIsOfferedToo(t *testing.T) {
	skipWithoutSelfUpdate(t)
	f := newFakeInstall(t)
	f.install()
	f.latest = "v0.15.0"
	want := `{"enabled":true,"current":"0.13.0","latest":"v0.15.0","outdated":true,"hint":"wayfinder-maps self-update","canUpdate":true,"restart":"v0.14.0"}`
	if _, b := f.request(http.MethodPost, "/api/update/check", "localhost:7777", true); b != want {
		t.Errorf("check = %s", b)
	}
	if b := f.install(); !strings.Contains(b, `"restart":"v0.15.0"`) || f.binary() != "binary v0.15.0" {
		t.Errorf("install = %s, binary %q", b, f.binary())
	}
}

func TestFailedInstallKeepsTheOldBinaryAndTheOffer(t *testing.T) {
	skipWithoutSelfUpdate(t)
	f := newFakeInstall(t)
	f.tamper = true
	b := f.install()
	if !strings.Contains(b, `"error":"checksum mismatch`) || !strings.Contains(b, `"canUpdate":true`) || strings.Contains(b, "restart") {
		t.Errorf("install = %s", b)
	}
	if f.binary() != "binary v0.13.0" {
		t.Errorf("binary = %q", f.binary())
	}
}

func TestViewerNeverDowngrades(t *testing.T) {
	skipWithoutSelfUpdate(t)
	f := newFakeInstall(t)
	f.latest = "v0.12.0"
	if b := f.install(); strings.Contains(b, "canUpdate") || f.binary() != "binary v0.13.0" || f.downloads.Load() != 0 {
		t.Errorf("install = %s, binary %q, downloads %d", b, f.binary(), f.downloads.Load())
	}
}

func TestOnlyInstallScriptInstallsAreUpdatable(t *testing.T) {
	for _, m := range []installmethod.Method{installmethod.Homebrew, installmethod.GoInstall, installmethod.Manual, installmethod.Dev} {
		f := newFakeInstall(t)
		f.checker.Method = m
		if b := f.get(); strings.Contains(b, "canUpdate") {
			t.Errorf("%s: offered = %s", m, b)
		}
		f.install()
		if f.binary() != "binary v0.13.0" || f.downloads.Load() != 0 {
			t.Errorf("%s: installed anyway", m)
		}
	}
}

func TestInstallEndpointRefusesForeignRequests(t *testing.T) {
	skipWithoutSelfUpdate(t)
	f := newFakeInstall(t)
	for _, tt := range []struct {
		name, method, host string
		header             bool
	}{
		{"no X-Wayfinder", http.MethodPost, "localhost:7777", false},
		{"GET", http.MethodGet, "localhost:7777", true},
		{"rebound DNS name", http.MethodPost, "evil.example:7777", true},
		{"lookalike", http.MethodPost, "localhost.evil.example", true},
	} {
		if code, _ := f.request(tt.method, "/api/update/install", tt.host, tt.header); code == http.StatusOK {
			t.Errorf("%s was accepted", tt.name)
		}
	}
	if f.binary() != "binary v0.13.0" || f.downloads.Load() != 0 {
		t.Fatal("a refused request installed something")
	}
	for _, host := range []string{"localhost:7777", "127.0.0.1:50123", "[::1]:50123"} {
		if code, _ := f.request(http.MethodPost, "/api/update/install", host, true); code != http.StatusOK {
			t.Errorf("%s: code %d", host, code)
		}
	}
}
