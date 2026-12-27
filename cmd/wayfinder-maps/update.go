package main

import (
	"context"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/RamsesKools/wayfinder-maps/internal/installmethod"
	"github.com/RamsesKools/wayfinder-maps/internal/selfupdate"
	"github.com/RamsesKools/wayfinder-maps/internal/updatecheck"
	"github.com/RamsesKools/wayfinder-maps/internal/version"
)

// updateChecker is a seam for tests; production builds it for the running binary.
var updateChecker = func() *updatecheck.Checker {
	return updatecheck.New(version.Get(), installmethod.Current().Method)
}

// notifier prints the outdated notice after a command, off the command's critical path.
type notifier struct {
	getenv   func(string) string
	tty      bool
	settings settings
	checker  *updatecheck.Checker
	out      io.Writer
	// settingsFile is named in the notice as the place to switch it off.
	settingsFile string
}

// start looks up the latest release in the background and returns a func that
// waits for it and prints the notice. It does nothing when notices are off.
func (n notifier) start() (wait func()) {
	if !n.settings.UpdateCheck || !updatecheck.ShouldNotify(n.getenv, n.tty) {
		return func() {}
	}
	done := make(chan string, 1)
	go func() {
		r, err := n.checker.Check(context.Background())
		if err != nil {
			done <- ""
			return
		}
		done <- r.Notice(n.settingsFile)
	}()
	return func() {
		if s := <-done; s != "" {
			fmt.Fprint(n.out, s)
		}
	}
}

// startUpdateNotice wires the notifier to the real environment and stderr.
func startUpdateNotice() (wait func()) {
	fi, err := os.Stderr.Stat()
	tty := err == nil && fi.Mode()&os.ModeCharDevice != 0
	f, _ := settingsFile()
	if home, err := os.UserHomeDir(); err == nil && home != "" && strings.HasPrefix(f, home+string(filepath.Separator)) {
		f = "~" + f[len(home):]
	}
	return notifier{getenv: os.Getenv, tty: tty, settings: loadSettings(), checker: updateChecker(), out: os.Stderr, settingsFile: f}.start()
}

// updateInfo is the viewer's view of the check. Enabled is the automatic check: while it
// is off, only a check asked for by hand reports more than the current version.
type updateInfo struct {
	Enabled  bool   `json:"enabled"`
	Current  string `json:"current"`
	Latest   string `json:"latest,omitempty"`
	Outdated bool   `json:"outdated,omitempty"`
	Hint     string `json:"hint,omitempty"`
	// CanUpdate means the viewer can install Latest itself.
	CanUpdate bool `json:"canUpdate,omitempty"`
	// Restart is the version installed on disk that this process is not running yet.
	Restart string `json:"restart,omitempty"`
	// Auto means this server restarts into Restart by itself.
	Auto  bool   `json:"auto,omitempty"`
	Error string `json:"error,omitempty"`
}

// addInstallState fills CanUpdate and Restart. Only install.sh installs can update themselves.
func addInstallState(info *updateInfo, m installmethod.Method) {
	if m != installmethod.Script {
		return
	}
	u, err := newUpdater()
	if err != nil {
		return
	}
	rcpt, err := u.Installed()
	if err != nil {
		return
	}
	onDisk := "v" + info.Current
	if rcpt.Version != "" && rcpt.Version != onDisk {
		onDisk, info.Restart, info.Auto = rcpt.Version, rcpt.Version, restartsItself
	}
	if info.Latest == "" {
		return
	}
	info.CanUpdate = info.Outdated && selfupdate.Newer(info.Latest, onDisk)
	if info.Restart != "" && !info.CanUpdate {
		info.Hint = ""
	}
}

var updateMu sync.Mutex

// currentUpdateInfo answers from the shared cache; it only reaches GitHub when that is stale.
func currentUpdateInfo() updateInfo {
	c := updateChecker()
	info := updateInfo{Current: c.Current}
	if !loadSettings().UpdateCheck || c.Method == installmethod.Dev {
		addInstallState(&info, c.Method)
		return info
	}
	info.Enabled = true
	updateMu.Lock()
	defer updateMu.Unlock()
	if r, err := c.Check(context.Background()); err == nil {
		info.Latest, info.Outdated, info.Hint = r.Latest, r.Outdated, r.Hint
	}
	addInstallState(&info, c.Method)
	return info
}

// checkUpdateNow asks the release server on request, even with the automatic check off.
func checkUpdateNow(ctx context.Context) updateInfo {
	c := updateChecker()
	info := updateInfo{Enabled: loadSettings().UpdateCheck, Current: c.Current}
	updateMu.Lock()
	defer updateMu.Unlock()
	if r, err := c.Refresh(ctx); err != nil {
		info.Error = err.Error()
	} else {
		info.Latest, info.Outdated, info.Hint = r.Latest, r.Outdated, r.Hint
	}
	addInstallState(&info, c.Method)
	return info
}

// installMu allows one install at a time, however many tabs ask.
var installMu sync.Mutex

// installUpdate installs the latest release over this install, and only when that is an
// upgrade. This process stays on the old version until it restarts.
func installUpdate(ctx context.Context) updateInfo {
	installMu.Lock()
	defer installMu.Unlock()
	info := checkUpdateNow(ctx)
	if !info.CanUpdate {
		return info
	}
	u, err := newUpdater()
	if err == nil {
		_, err = u.Update(ctx, info.Latest, false)
	}
	if err != nil {
		info.Error = err.Error()
		return info
	}
	next := "restart to use it"
	if restartsItself {
		next = "restarting shortly"
	}
	fmt.Fprintf(os.Stderr, "wayfinder-maps: installed %s from the viewer; %s\n", info.Latest, next)
	info.CanUpdate, info.Hint, info.Restart, info.Auto = false, "", info.Latest, restartsItself
	return info
}
