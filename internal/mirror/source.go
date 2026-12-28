package mirror

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// The backends. A .source.json without one means GitHub.
const (
	GitHub      = "github"
	AzureDevOps = "azure-devops"
)

// Source is what a pull records in <out>/.source.json.
type Source struct {
	Backend string `json:"backend,omitempty"`
	// Repo is owner/repo on GitHub, organization/project on Azure DevOps.
	Repo    string `json:"repo"`
	Map     int    `json:"map"`
	Auth    string `json:"auth"`
	Account string `json:"account"`
	// Stamp is the change stamp the mirror was pulled at; empty if it failed.
	Stamp string `json:"stamp,omitempty"`
	// Version is the build that pulled the mirror.
	Version string `json:"version,omitempty"`
	// Where az keeps its login and extensions, when not in the default folders.
	AzureConfigDir    string `json:"azureConfigDir,omitempty"`
	AzureExtensionDir string `json:"azureExtensionDir,omitempty"`
}

// MapInfo is a map found in a tracker: a parent item whose children carry
// wayfinder tags.
type MapInfo struct {
	Number    int    `json:"number"`
	Title     string `json:"title"`
	Closed    bool   `json:"closed"`
	Completed int    `json:"completed"`
	Total     int    `json:"total"`
	Percent   int    `json:"percent"`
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
