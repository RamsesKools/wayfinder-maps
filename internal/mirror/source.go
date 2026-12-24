package mirror

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// GitHub names the GitHub backend, which a .source.json without a backend means.
const GitHub = "github"

// Source is what a pull records in <out>/.source.json.
type Source struct {
	Backend string `json:"backend,omitempty"`
	Repo    string `json:"repo"`
	Map     int    `json:"map"`
	Auth    string `json:"auth"`
	Account string `json:"account"`
	// Stamp is the change stamp the mirror was pulled at; empty if it failed.
	Stamp string `json:"stamp,omitempty"`
}

// ReadSource reports whether dir is a mirror, and where from.
func ReadSource(dir string) (Source, bool) {
	var src Source
	if dir == "" {
		return src, false
	}
	b, err := os.ReadFile(filepath.Join(dir, ".source.json"))
	if err != nil || json.Unmarshal(b, &src) != nil || src.Repo == "" || src.Map == 0 {
		return src, false
	}
	if src.Backend == "" {
		src.Backend = GitHub
	}
	return src, true
}
