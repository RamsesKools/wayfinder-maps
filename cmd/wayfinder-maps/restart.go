package main

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"syscall"
	"time"

	"github.com/RamsesKools/wayfinder-maps/internal/installmethod"
)

// restartsItself tells the viewer that an installed update needs no hand.
var restartsItself bool

var restartEvery = 5 * time.Second

// execve is a seam for tests.
var execve = syscall.Exec

// watcher tells when another binary has been installed over this one. stamp identifies
// what is on disk, target is the binary to start then.
type watcher struct {
	target string
	start  string
	stamp  func() (string, error)
}

// newWatcher is nil when this install cannot be watched or restarted.
func newWatcher(in installmethod.Install, goos string) *watcher {
	// Windows has no exec that keeps the process and its terminal.
	if goos == "windows" || in.Exe == "" {
		return nil
	}
	w := &watcher{target: in.Exe}
	switch in.Method {
	case installmethod.Script:
		u, err := newUpdater()
		if err != nil {
			return nil
		}
		u.Exe = in.Exe
		w.stamp = func() (string, error) {
			r, err := u.Installed()
			return r.Version, err
		}
	case installmethod.Homebrew:
		// The running binary sits in a versioned folder; upgrades repoint <prefix>/bin.
		link, ok := brewLink(in.Exe)
		if !ok {
			return nil
		}
		w.target = link
		w.stamp = func() (string, error) { return filepath.EvalSymlinks(link) }
	case installmethod.GoInstall:
		w.stamp = func() (string, error) {
			fi, err := os.Stat(in.Exe)
			if err != nil {
				return "", err
			}
			return fmt.Sprintf("%d-%d", fi.ModTime().UnixNano(), fi.Size()), nil
		}
	default:
		return nil
	}
	start, err := w.stamp()
	if err != nil {
		return nil
	}
	w.start = start
	return w
}

// brewLink is <prefix>/bin/<name> for a binary inside <prefix>/Cellar or <prefix>/Caskroom.
func brewLink(exe string) (string, bool) {
	parts := strings.Split(exe, string(filepath.Separator))
	i := slices.IndexFunc(parts, func(p string) bool { return p == "Cellar" || p == "Caskroom" })
	if i < 1 {
		return "", false
	}
	prefix := strings.Join(parts[:i], string(filepath.Separator))
	return filepath.Join(prefix+string(filepath.Separator), "bin", filepath.Base(exe)), true
}

// wait blocks until a new binary that runs is in place. It must look the same on two
// ticks, so an install gets to finish: a cask is linked before its quarantine flag is off.
func (w *watcher) wait(ctx context.Context) bool {
	tick := time.NewTicker(restartEvery)
	defer tick.Stop()
	seen, reported := "", ""
	for {
		select {
		case <-ctx.Done():
			return false
		case <-tick.C:
		}
		s, err := w.stamp()
		if err != nil || s == w.start || s != seen {
			seen = s
			continue
		}
		c, cancel := context.WithTimeout(ctx, 30*time.Second)
		err = exec.CommandContext(c, w.target, "--version").Run()
		cancel()
		if err == nil {
			return true
		}
		if s != reported {
			reported = s
			fmt.Fprintf(os.Stderr, "wayfinder-maps: the newly installed %s does not run, not restarting yet: %v\n", w.target, err)
		}
	}
}

// serveUntilUpdated serves until w sees a new binary, then lets the requests in flight
// finish and replaces this process with it: same args, environment and terminal.
func serveUntilUpdated(ln net.Listener, h http.Handler, w *watcher) error {
	srv := &http.Server{Handler: h}
	if w == nil {
		return srv.Serve(ln)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	drained := make(chan error, 1)
	go func() {
		if w.wait(ctx) {
			fmt.Println("wayfinder-maps: a new version is installed, restarting")
			drained <- srv.Shutdown(context.Background())
		}
	}()
	if err := srv.Serve(ln); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	if err := <-drained; err != nil {
		return err
	}
	if err := execve(w.target, os.Args, os.Environ()); err != nil {
		return fmt.Errorf("restart %s: %w; start it again by hand", w.target, err)
	}
	return nil
}

// currentWatcher watches the install this process runs from.
func currentWatcher() *watcher { return newWatcher(installmethod.Current(), runtime.GOOS) }
