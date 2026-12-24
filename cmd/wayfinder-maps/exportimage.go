package main

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

var saveDialog = pickSave

// exportFolder is the folder the save dialog starts in: dir, else the export
// folder setting, else ~/Downloads. ok is false for a chosen
// folder that is relative or not there.
func exportFolder(dir string) (path string, ok bool) {
	home, _ := os.UserHomeDir()
	if dir == "" {
		dir = loadSettings().ExportDir
	}
	chosen := dir != ""
	if !validExportDir(dir) {
		return "", false
	}
	if !chosen {
		dir = "~/Downloads"
	}
	if dir == "~" || strings.HasPrefix(filepath.ToSlash(dir), "~/") {
		dir = filepath.Join(home, dir[1:])
	}
	if info, err := os.Stat(dir); err == nil && info.IsDir() {
		return dir, true
	} else if chosen || os.IsNotExist(err) {
		return home, !chosen
	}
	// macOS may deny the stat of ~/Downloads; the dialog can still open there.
	return dir, true
}

// saveImage writes the posted image where the user says in a save dialog, for the
// native window, which ignores download links. It returns {path:""} when cancelled.
func saveImage(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost || r.Header.Get("X-Wayfinder") == "" {
		http.Error(w, "POST with X-Wayfinder required", http.StatusBadRequest)
		return
	}
	name := filepath.Base(r.URL.Query().Get("name"))
	if ext := filepath.Ext(name); ext != ".png" && ext != ".jpg" {
		http.Error(w, "a .png or .jpg name is required", http.StatusBadRequest)
		return
	}
	dir, ok := exportFolder(strings.TrimSpace(r.URL.Query().Get("dir")))
	if !ok {
		http.Error(w, "no such export folder, use a full path or one starting with ~/", http.StatusBadRequest)
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 256<<20))
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	path := saveDialog(dir, name)
	if path != "" {
		if err := os.WriteFile(path, data, 0o644); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]string{"path": path})
}
