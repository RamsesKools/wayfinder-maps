package main

import (
	"io"
	"os"
	"path/filepath"

	"github.com/RamsesKools/wayfinder-maps/internal/azpull"
	"github.com/RamsesKools/wayfinder-maps/internal/ghpull"
	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

// The backends a mirror's .source.json can name are listed here, and only here.

// azRunner is the seam for tests.
var azRunner azpull.Runner = azpull.AZ

// newPuller is the seam for the gh runner and the environment.
func newPuller(gh ghpull.Runner, stdout, stderr io.Writer) *mirror.Puller {
	github := ghpull.Config{GH: gh, Getenv: os.Getenv, DefaultAccount: loadSettings().GHAccount, Stderr: stderr}
	azure := azpull.Config{AZ: azRunner, Getenv: os.Getenv, Setting: azureSetting, Stderr: stderr}
	if dir, err := os.UserConfigDir(); err == nil {
		azure.TrustFile = filepath.Join(dir, "wayfinder-maps", "azure-folders.json")
	}
	connect := func(src mirror.Source, account string) (mirror.Backend, error) {
		switch src.Backend {
		case "", mirror.GitHub:
			return github.Connect(src, account)
		case mirror.AzureDevOps:
			return azure.Connect(src, account)
		}
		return nil, mirror.UserError("this map was pulled from %q, which this version cannot read. Run: wayfinder-maps update", src.Backend)
	}
	return &mirror.Puller{Connect: connect, Stdout: stdout}
}

// browserURL is the web link of the map or a ticket of src; "" if unknown.
func browserURL(src mirror.Source, num int) string {
	switch src.Backend {
	case mirror.GitHub:
		return ghpull.IssueURL(src.Repo, num)
	case mirror.AzureDevOps:
		return azpull.ItemURL(src.Repo, num)
	}
	return ""
}
