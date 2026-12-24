//go:build windows

package main

import (
	"os"
	"os/exec"
	"strings"
)

// pickFolder opens the Windows folder dialog via PowerShell, which is part of
// the OS. -Sta because FolderBrowserDialog requires a single-threaded
// apartment; empty output means the user cancelled.
func pickFolder() string {
	const script = `Add-Type -AssemblyName System.Windows.Forms;` +
		`$d = New-Object System.Windows.Forms.FolderBrowserDialog;` +
		`$d.Description = 'Open a project folder';` +
		`if ($d.ShowDialog() -eq 'OK') { Write-Output $d.SelectedPath }`
	out, err := exec.Command("powershell", "-NoProfile", "-NonInteractive", "-Sta", "-Command", script).Output()
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(out))
}

// pickSave opens the Windows save dialog in dir and returns the chosen path, or "" if cancelled.
func pickSave(dir, name string) string {
	const script = `Add-Type -AssemblyName System.Windows.Forms;` +
		`$d = New-Object System.Windows.Forms.SaveFileDialog;` +
		`$d.Title = 'Export image';` +
		`$d.InitialDirectory = $env:WF_DIR;` +
		`$d.FileName = $env:WF_NAME;` +
		`$d.Filter = 'Image|*' + [IO.Path]::GetExtension($env:WF_NAME);` +
		`if ($d.ShowDialog() -eq 'OK') { Write-Output $d.FileName }`
	cmd := exec.Command("powershell", "-NoProfile", "-NonInteractive", "-Sta", "-Command", script)
	cmd.Env = append(os.Environ(), "WF_DIR="+dir, "WF_NAME="+name)
	out, err := cmd.Output()
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(out))
}

// PowerShell is part of Windows; a folder dialog is always available.
func dialogToolErr() error { return nil }
