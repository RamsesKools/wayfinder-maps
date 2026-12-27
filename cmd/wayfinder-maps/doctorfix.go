package main

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// fix asks before each fix and reports whether anything was written.
func (d doctorDeps) fix(c checkup, found *report, stdout, stderr io.Writer) bool {
	in := bufio.NewReader(d.Stdin)
	// install-skill reads its own answers from the same buffer.
	d.Stdin = in
	ask := func(question, def string) (string, bool) {
		fmt.Fprintf(stdout, "%s [%s] ", question, def)
		line, err := in.ReadString('\n')
		if err != nil && line == "" {
			fmt.Fprintln(stdout)
			return "", false
		}
		return strings.ToLower(strings.TrimSpace(line)), true
	}
	yes := func(question string) bool {
		a, ok := ask(question, "Y/n")
		return ok && (a == "" || a == "y" || a == "yes")
	}
	fmt.Fprintln(stdout)

	changed := false
	install := func(args ...string) {
		if installSkill(args, d.installDeps, stdout, stderr) == 0 {
			changed = true
		}
	}
	if found.noSkills {
		install()
	}
	for _, dir := range found.outdated {
		if yes("Update the skills in " + tilde(dir, d.Home) + "?") {
			install("--dir", dir)
		}
	}

	repo, ok := d.workRepo(c)
	if !ok {
		return changed
	}
	path := filepath.Join(repo.root, repo.file)
	old, err := os.ReadFile(path)
	if err != nil && !os.IsNotExist(err) {
		fmt.Fprintf(stderr, "wayfinder-maps doctor: %v\n", err)
		return changed
	}
	current := blockRE.FindString(string(old))
	// A hand-written section, or a block in the other file, is the user's.
	if current == "" && repo.hasSection() {
		return changed
	}

	var next string
	if current != "" {
		// The block's own backend and repo stay: only its wording is the CLI's.
		backend := (workRepo{text: current}).declared()
		if backend == "" {
			backend = markdownMaps
		}
		name := ""
		if m := blockOnRE.FindStringSubmatch(current); m != nil && backend != markdownMaps {
			name = m[1]
		}
		want := block(backend, name)
		if want == current || !yes("Update the wayfinder block in "+repo.file+"?") {
			return changed
		}
		next = strings.Replace(string(old), current, want, 1)
	} else {
		backend, name := guessBackend(repo.root)
		switch {
		case c.src != nil:
			if c.src.Backend != backend {
				name = ""
			}
			backend, name = c.src.Backend, c.src.Repo
		case c.dir != "":
			backend, name = markdownMaps, ""
		}
		if !yes("Write the wayfinder block to " + repo.file + "?") {
			return changed
		}
		answer, ok := ask("Backend: github, azure-devops or markdown?", backend)
		if !ok {
			return changed
		}
		if answer != "" && answer != backend {
			if adapters[answer] == "" {
				fmt.Fprintf(stderr, "wayfinder-maps doctor: unknown backend %q, nothing written\n", answer)
				return changed
			}
			backend, name = answer, ""
		}
		next = strings.TrimRight(string(old), "\n")
		if next != "" {
			next += "\n\n"
		}
		next += block(backend, name) + "\n"
	}
	if err := os.WriteFile(path, []byte(next), 0o644); err != nil {
		fmt.Fprintf(stderr, "wayfinder-maps doctor: %v\n", err)
		return changed
	}
	fmt.Fprintf(stdout, "Wrote %s\n", path)
	return true
}
