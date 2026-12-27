package main

import (
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"

	"github.com/RamsesKools/wayfinder-maps/internal/installmethod"
	"github.com/RamsesKools/wayfinder-maps/internal/selfupdate"
)

func writeExe(t *testing.T, path, body string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(body), 0o755); err != nil {
		t.Fatal(err)
	}
}

func changed(t *testing.T, w *watcher) bool {
	t.Helper()
	s, err := w.stamp()
	return err == nil && s != w.start
}

func TestWatchScriptInstall(t *testing.T) {
	old := newUpdater
	newUpdater = func() (*selfupdate.Updater, error) {
		return &selfupdate.Updater{Current: "1.0.0", GOOS: "linux"}, nil
	}
	t.Cleanup(func() { newUpdater = old })
	dir := t.TempDir()
	exe := filepath.Join(dir, "wayfinder-maps")
	receipt := filepath.Join(dir, selfupdate.ReceiptName)
	writeExe(t, exe, "old")
	writeExe(t, receipt, `{"version":"v1.0.0"}`)

	w := newWatcher(installmethod.Install{Method: installmethod.Script, Exe: exe}, "linux")
	writeExe(t, exe, "newer")
	if changed(t, w) {
		t.Error("changed before the receipt did")
	}
	writeExe(t, receipt, `{"version":"v1.1.0"}`)
	if !changed(t, w) || w.target != exe {
		t.Errorf("no change to %s after a new receipt", w.target)
	}
}

func TestWatchHomebrew(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("symlinks")
	}
	prefix, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	keg := func(v string) string {
		return filepath.Join(prefix, "Cellar", "wayfinder-maps", v, "bin", "wayfinder-maps")
	}
	link := filepath.Join(prefix, "bin", "wayfinder-maps")
	writeExe(t, keg("1.0.0"), "old")
	writeExe(t, keg("1.1.0"), "new")
	os.MkdirAll(filepath.Dir(link), 0o755)
	if err := os.Symlink(keg("1.0.0"), link); err != nil {
		t.Fatal(err)
	}

	w := newWatcher(installmethod.Install{Method: installmethod.Homebrew, Exe: keg("1.0.0")}, "darwin")
	if w == nil || w.target != link || changed(t, w) {
		t.Fatalf("watcher = %+v", w)
	}
	os.Remove(link)
	if changed(t, w) {
		t.Error("an unlinked keg counted as a change")
	}
	os.Symlink(keg("1.1.0"), link)
	if !changed(t, w) {
		t.Error("a repointed link went unnoticed")
	}
}

func TestBrewLink(t *testing.T) {
	root := filepath.FromSlash
	for exe, want := range map[string]string{
		"/opt/homebrew/Caskroom/wayfinder-maps/1.0.0/wayfinder-maps":   "/opt/homebrew/bin/wayfinder-maps",
		"/opt/homebrew/Cellar/wayfinder-maps/1.0.0/bin/wayfinder-maps": "/opt/homebrew/bin/wayfinder-maps",
		"/usr/local/bin/wayfinder-maps":                                "",
	} {
		if got, _ := brewLink(root(exe)); got != root(want) {
			t.Errorf("brewLink(%s) = %q", exe, got)
		}
	}
}

func TestWatchGoInstall(t *testing.T) {
	exe := filepath.Join(t.TempDir(), "wayfinder-maps")
	writeExe(t, exe, "old")
	w := newWatcher(installmethod.Install{Method: installmethod.GoInstall, Exe: exe}, "linux")
	if changed(t, w) {
		t.Error("changed at once")
	}
	writeExe(t, exe, "newer")
	if !changed(t, w) {
		t.Error("a new binary went unnoticed")
	}
}

func TestNoWatcher(t *testing.T) {
	exe := filepath.Join(t.TempDir(), "wayfinder-maps")
	writeExe(t, exe, "x")
	for _, c := range []struct {
		m    installmethod.Method
		goos string
	}{{installmethod.GoInstall, "windows"}, {installmethod.Dev, "linux"}, {installmethod.Manual, "linux"}} {
		if w := newWatcher(installmethod.Install{Method: c.m, Exe: exe}, c.goos); w != nil {
			t.Errorf("%s on %s is watched", c.m, c.goos)
		}
	}
}

func TestRestartDrainsRequests(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("needs a shell script")
	}
	exe := filepath.Join(t.TempDir(), "wayfinder-maps")
	writeExe(t, exe, "#!/bin/sh\nexit 1\n")
	oldEvery, oldExec := restartEvery, execve
	restartEvery = 10 * time.Millisecond
	execed := make(chan string, 1)
	finished := make(chan struct{})
	execve = func(path string, _, _ []string) error {
		select {
		case <-finished:
		default:
			t.Error("exec before the request in flight finished")
		}
		execed <- path
		return nil
	}
	t.Cleanup(func() { restartEvery, execve = oldEvery, oldExec })

	w := newWatcher(installmethod.Install{Method: installmethod.GoInstall, Exe: exe}, runtime.GOOS)
	started, release := make(chan struct{}), make(chan struct{})
	ln, err := net.Listen("tcp", "localhost:0")
	if err != nil {
		t.Fatal(err)
	}
	served := make(chan error, 1)
	go func() {
		served <- serveUntilUpdated(ln, http.HandlerFunc(func(rw http.ResponseWriter, r *http.Request) {
			close(started)
			<-release
			io.WriteString(rw, "done")
			close(finished)
		}), w)
	}()
	body := make(chan string, 1)
	go func() {
		res, err := http.Get("http://" + ln.Addr().String())
		if err != nil {
			body <- err.Error()
			return
		}
		b, _ := io.ReadAll(res.Body)
		res.Body.Close()
		body <- string(b)
	}()
	<-started

	writeExe(t, exe, "#!/bin/sh\nexit 1\n# broken")
	select {
	case <-execed:
		t.Fatal("restarted into a binary that does not run")
	case <-time.After(200 * time.Millisecond):
	}
	writeExe(t, exe, "#!/bin/sh\nexit 0\n")
	time.Sleep(200 * time.Millisecond)
	close(release)

	if got := <-body; got != "done" {
		t.Errorf("request in flight got %q", got)
	}
	if got := <-execed; got != exe {
		t.Errorf("exec %q", got)
	}
	if err := <-served; err != nil {
		t.Error(err)
	}
}
