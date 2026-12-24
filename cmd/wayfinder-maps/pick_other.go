//go:build !darwin && !windows && !linux

package main

import "errors"

// No native dialog story on this platform; the button reads as a cancel.
func pickFolder() string { return "" }

func pickSave(dir, name string) (string, error) {
	return "", errors.New("this platform has no save dialog")
}

func dialogToolErr() error { return nil }
