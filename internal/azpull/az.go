package azpull

import (
	"bytes"
	"context"
	"errors"
	"os"
	"os/exec"
	"regexp"
	"runtime"
	"strings"
	"time"
)

const timeout = 2 * time.Minute

// Runner runs `az <args>` with env added to the environment and returns stdout.
type Runner func(env []string, args ...string) ([]byte, error)

// ErrNotInstalled is what running a missing az gives.
var ErrNotInstalled = exec.ErrNotFound

// AZ is the Runner that executes the real az.
func AZ(env []string, args ...string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	cmd := exec.CommandContext(ctx, executable(), args...)
	// az is a script; its child can hold the pipes after the kill.
	cmd.WaitDelay = time.Second
	// Without this, az installs a missing extension by itself.
	cmd.Env = append(append(os.Environ(), "AZURE_EXTENSION_USE_DYNAMIC_INSTALL=no"), env...)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	out, err := cmd.Output()
	if err != nil {
		return nil, Classify(err, stderr.String())
	}
	return out, nil
}

// executable is "az", or where Homebrew put it for an app started outside a
// shell, whose PATH lacks that folder.
func executable() string {
	if _, err := exec.LookPath("az"); err != nil && runtime.GOOS == "darwin" {
		for _, path := range []string{"/opt/homebrew/bin/az", "/usr/local/bin/az"} {
			if _, err := os.Stat(path); err == nil {
				return path
			}
		}
	}
	return "az"
}

type kind int

const (
	kindOther kind = iota
	kindMissing
	kindNoExtension
	kindNoAuth
	kindRefused
	kindNoItem
	kindNotFound
)

type azError struct {
	kind   kind
	detail string
}

func (e *azError) Error() string { return "az: " + e.detail }

// The order matters: the first match wins.
var failures = []struct {
	kind kind
	re   *regexp.Regexp
}{
	{kindNoExtension, regexp.MustCompile(`is misspelled or not recognized|requires the extension azure-devops`)},
	{kindNoAuth, regexp.MustCompile(`az login|az devops login|AADSTS`)},
	{kindRefused, regexp.MustCompile(`TF400813|has not been materialized|requires user authentication|status code: 40[13]`)},
	{kindNoItem, regexp.MustCompile(`TF401232`)},
	{kindNotFound, regexp.MustCompile(`TF200016|resource cannot be found|status code: 404`)},
}

// Classify turns a failed az run into an error the backend can explain.
func Classify(runErr error, stderr string) error {
	e := &azError{detail: strings.TrimPrefix(strings.TrimSpace(stderr), "ERROR: ")}
	if errors.Is(runErr, ErrNotInstalled) {
		e.kind = kindMissing
		return e
	}
	if e.detail == "" {
		e.detail = runErr.Error()
	}
	for _, f := range failures {
		if f.re.MatchString(e.detail) {
			e.kind = f.kind
			break
		}
	}
	return e
}
