package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

// settings are the viewer preferences kept across restarts. They live in a file
// rather than localStorage, which is per origin and app mode picks a random port.
type settings struct {
	Direction   string `json:"direction"`
	FreezeNodes bool   `json:"freezeNodes"`
	UpdateCheck bool   `json:"updateCheck"`
	// GHAccount is the default gh account for pull and Open from GitHub; empty means the active one.
	GHAccount string `json:"ghAccount"`
	// ZoomButtons zooms with the +/- buttons instead of the wheel.
	ZoomButtons bool `json:"zoomButtons"`
	// AutoRefresh re-pulls an open mirrored map when it changes in its tracker.
	AutoRefresh bool `json:"autoRefresh"`
	// Focus lights the dependency chain of the selected ticket: off, full, direct, up or down.
	Focus string `json:"focus"`
	// FocusCategory lights the tickets of a category clicked in the status bar.
	FocusCategory bool `json:"focusCategory"`
	// Style draws the open map as a starmap or a flowchart.
	Style string `json:"style"`
	// Theme draws the flowchart dark or light.
	Theme string `json:"theme"`
	// StableLayout keeps flowchart tickets in their column on live updates.
	StableLayout bool `json:"stableLayout"`
	// FlowDir is the flowchart's direction, apart from the star map's.
	FlowDir string `json:"flowDir"`
	// ExportDir is the folder last chosen in the export menu; empty means ~/Downloads.
	ExportDir string `json:"exportDir"`
	// AzureConfigDir is where az keeps its login, when not the default folder.
	AzureConfigDir string `json:"azureConfigDir"`
	// SplashTracker is the tracker last chosen on the splash.
	SplashTracker string `json:"splashTracker"`
}

// settingsPatch is a partial update: absent fields keep their stored value.
type settingsPatch struct {
	Direction     *string `json:"direction"`
	FreezeNodes   *bool   `json:"freezeNodes"`
	UpdateCheck   *bool   `json:"updateCheck"`
	GHAccount     *string `json:"ghAccount"`
	ZoomButtons   *bool   `json:"zoomButtons"`
	AutoRefresh   *bool   `json:"autoRefresh"`
	Focus         *string `json:"focus"`
	FocusCategory *bool   `json:"focusCategory"`
	Style         *string `json:"style"`
	Theme         *string `json:"theme"`
	StableLayout  *bool   `json:"stableLayout"`
	FlowDir       *string `json:"flowDir"`
	ExportDir     *string `json:"exportDir"`

	AzureConfigDir *string `json:"azureConfigDir"`
	SplashTracker  *string `json:"splashTracker"`
}

// apply merges the patch into s, reporting false for an empty or invalid one.
func (p settingsPatch) apply(s *settings) bool {
	if p.Direction == nil && p.FreezeNodes == nil && p.UpdateCheck == nil && p.GHAccount == nil && p.ZoomButtons == nil && p.AutoRefresh == nil && p.Focus == nil && p.FocusCategory == nil && p.Style == nil && p.Theme == nil && p.StableLayout == nil && p.FlowDir == nil && p.ExportDir == nil && p.AzureConfigDir == nil && p.SplashTracker == nil {
		return false
	}
	if p.Direction != nil {
		if !validDirection(*p.Direction) {
			return false
		}
		s.Direction = *p.Direction
	}
	if p.FreezeNodes != nil {
		s.FreezeNodes = *p.FreezeNodes
	}
	if p.UpdateCheck != nil {
		s.UpdateCheck = *p.UpdateCheck
	}
	if p.ZoomButtons != nil {
		s.ZoomButtons = *p.ZoomButtons
	}
	if p.AutoRefresh != nil {
		s.AutoRefresh = *p.AutoRefresh
	}
	if p.Focus != nil {
		if !validFocus(*p.Focus) {
			return false
		}
		s.Focus = *p.Focus
	}
	if p.FocusCategory != nil {
		s.FocusCategory = *p.FocusCategory
	}
	if p.Style != nil {
		if !validStyle(*p.Style) {
			return false
		}
		s.Style = *p.Style
	}
	if p.Theme != nil {
		if !validTheme(*p.Theme) {
			return false
		}
		s.Theme = *p.Theme
	}
	if p.StableLayout != nil {
		s.StableLayout = *p.StableLayout
	}
	if p.FlowDir != nil {
		if !validFlowDir(*p.FlowDir) {
			return false
		}
		s.FlowDir = *p.FlowDir
	}
	if p.GHAccount != nil {
		a := strings.TrimSpace(*p.GHAccount)
		if !validAccount(a) {
			return false
		}
		s.GHAccount = a
	}
	if p.ExportDir != nil {
		d := strings.TrimSpace(*p.ExportDir)
		if !validFolder(d) || !folderMayExist(d) {
			return false
		}
		s.ExportDir = d
	}
	if p.AzureConfigDir != nil {
		d := strings.TrimSpace(*p.AzureConfigDir)
		if !validAzureDir(d) || !folderMayExist(d) {
			return false
		}
		s.AzureConfigDir = d
	}
	if p.SplashTracker != nil {
		if !validTracker(*p.SplashTracker) {
			return false
		}
		s.SplashTracker = *p.SplashTracker
	}
	return true
}

// validFolder reports whether d is empty, absolute or under the home folder.
func validFolder(d string) bool {
	return d == "" || d == "~" || strings.HasPrefix(filepath.ToSlash(d), "~/") || filepath.IsAbs(d)
}

// validAzureDir also refuses a network share, from which az would run code.
func validAzureDir(d string) bool {
	return validFolder(d) && !strings.HasPrefix(d, `\\`) && !strings.HasPrefix(d, "//")
}

// folderMayExist is false for a folder that is not there; macOS can deny the look, which passes.
func folderMayExist(d string) bool {
	if d == "" {
		return true
	}
	info, err := os.Stat(expandHome(d))
	if err != nil {
		return !os.IsNotExist(err)
	}
	return info.IsDir()
}

var accountRe = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9-]{0,38}$`)

// validAccount reports whether a is empty (the active gh account) or a GitHub login.
func validAccount(a string) bool { return a == "" || accountRe.MatchString(a) }

// validTracker reports whether t is a tracker the splash can open maps from.
func validTracker(t string) bool { return t == mirror.GitHub || t == mirror.AzureDevOps }

const defaultDirection = "E"

// validFlowDir reports whether d is a direction the flowchart can take.
func validFlowDir(d string) bool { return d == "E" || d == "S" || d == "W" || d == "N" }

const defaultFocus = "full"

const defaultStyle = "starmap"

// validStyle reports whether s is a map style the viewer knows.
func validStyle(s string) bool { return s == "starmap" || s == "flowchart" }

const defaultTheme = "dark"

// validTheme reports whether t is a theme the viewer knows.
func validTheme(t string) bool { return t == "dark" || t == "light" }

// validFocus reports whether f is a focus mode the viewer knows.
func validFocus(f string) bool {
	switch f {
	case "off", "full", "direct", "up", "down":
		return true
	}
	return false
}

// validDirection reports whether d is a compass point or "none" (radial layout).
func validDirection(d string) bool {
	switch d {
	case "N", "NE", "E", "SE", "S", "SW", "W", "NW", "none":
		return true
	}
	return false
}

func settingsFile() (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, "wayfinder-maps", "settings.json"), nil
}

// loadSettings reads the file, falling back to defaults for a missing,
// unreadable or invalid one.
func loadSettings() settings {
	s := settings{Direction: defaultDirection, UpdateCheck: true, AutoRefresh: true, Focus: defaultFocus, FocusCategory: true, Style: defaultStyle, Theme: defaultTheme, FlowDir: defaultDirection, SplashTracker: mirror.GitHub}
	f, err := settingsFile()
	if err != nil {
		return s
	}
	b, err := os.ReadFile(f)
	if err != nil {
		return s
	}
	got := s
	if json.Unmarshal(b, &got) == nil && validDirection(got.Direction) {
		s.Direction = got.Direction
		s.FreezeNodes = got.FreezeNodes
		s.UpdateCheck = got.UpdateCheck
		s.ZoomButtons = got.ZoomButtons
		s.AutoRefresh = got.AutoRefresh
		s.FocusCategory = got.FocusCategory
		s.StableLayout = got.StableLayout
		if validFocus(got.Focus) {
			s.Focus = got.Focus
		}
		if validStyle(got.Style) {
			s.Style = got.Style
		}
		if validTheme(got.Theme) {
			s.Theme = got.Theme
		}
		if validFlowDir(got.FlowDir) {
			s.FlowDir = got.FlowDir
		}
		if validAccount(got.GHAccount) {
			s.GHAccount = got.GHAccount
		}
		if validFolder(got.ExportDir) {
			s.ExportDir = got.ExportDir
		}
		if validAzureDir(got.AzureConfigDir) {
			s.AzureConfigDir = got.AzureConfigDir
		}
		if validTracker(got.SplashTracker) {
			s.SplashTracker = got.SplashTracker
		}
	}
	return s
}

func saveSettings(s settings) error {
	f, err := settingsFile()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(f), 0o755); err != nil {
		return err
	}
	b, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(f, b, 0o644)
}
