package main

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestExportEndpoint(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("XDG_CONFIG_HOME", filepath.Join(home, ".config"))
	downloads := filepath.Join(home, "Downloads")
	if err := os.Mkdir(downloads, 0o755); err != nil {
		t.Fatal(err)
	}
	var startedIn string
	cancel := false
	var broken error
	old := saveDialog
	saveDialog = func(dir, name string) (string, error) {
		startedIn = dir
		if cancel || broken != nil {
			return "", broken
		}
		return filepath.Join(dir, name), nil
	}
	t.Cleanup(func() { saveDialog = old })

	h := newServer("")
	post := func(query string, header bool) (int, string) {
		req := httptest.NewRequest(http.MethodPost, "/api/export?"+query, strings.NewReader("bytes"))
		if header {
			req.Header.Set("X-Wayfinder", "1")
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code, strings.TrimSpace(rec.Body.String())
	}

	if c, _ := post("name=a.png", false); c != http.StatusBadRequest {
		t.Errorf("no header = %d", c)
	}
	if c, _ := post("name=a.sh", true); c != http.StatusBadRequest {
		t.Errorf("not an image name = %d", c)
	}
	if c, _ := post("name=a.png&dir=/no/such/folder", true); c != http.StatusBadRequest {
		t.Errorf("missing folder = %d", c)
	}
	if c, _ := post("name=a.png&dir=.", true); c != http.StatusBadRequest {
		t.Errorf("relative folder = %d", c)
	}
	if c, b := post("name=../a.png", true); c != http.StatusOK || startedIn != downloads {
		t.Errorf("default folder: %d %s, dialog in %s", c, b, startedIn)
	}
	if got, err := os.ReadFile(filepath.Join(downloads, "a.png")); err != nil || string(got) != "bytes" {
		t.Errorf("saved file: %q %v", got, err)
	}

	s := loadSettings()
	s.ExportDir = "~"
	if err := saveSettings(s); err != nil {
		t.Fatal(err)
	}
	if post("name=b.jpg", true); startedIn != home {
		t.Errorf("setting folder: dialog in %s", startedIn)
	}
	if post("name=b.jpg&dir=~/Downloads", true); startedIn != downloads {
		t.Errorf("chosen folder: dialog in %s", startedIn)
	}
	cancel = true
	if c, b := post("name=c.png", true); c != http.StatusOK || b != `{"path":""}` {
		t.Errorf("cancel: %d %s", c, b)
	}
	broken = errors.New("no display")
	if c, b := post("name=c.png", true); c != http.StatusInternalServerError || !strings.Contains(b, "no display") {
		t.Errorf("broken dialog: %d %s", c, b)
	}
}
