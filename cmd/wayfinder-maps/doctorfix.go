package main

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/marks"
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
	// askStyle returns "" when there is no usable answer.
	askStyle := func() string {
		answer, ok := ask("Map style for new maps: labels or no-labels?", marks.Labels)
		switch {
		case !ok:
			return ""
		case answer == "":
			return marks.Labels
		case answer == marks.Labels || answer == marks.NoLabels:
			return answer
		}
		fmt.Fprintf(stderr, "wayfinder-maps doctor: unknown map style %q, nothing written\n", answer)
		return ""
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
	if leavesRepo(path, repo.root) {
		fmt.Fprintf(stdout, "%s links outside the repo, leaving it alone.\n", repo.file)
		return changed
	}
	raw, err := os.ReadFile(path)
	if err != nil && !os.IsNotExist(err) {
		fmt.Fprintf(stderr, "wayfinder-maps doctor: %v\n", err)
		return changed
	}
	old := strings.ReplaceAll(string(raw), "\r\n", "\n")
	current := findBlock(old)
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
		style := (workRepo{text: current}).style()
		// A block without a style gets asked for one.
		missing := style == "" && backend != markdownMaps
		if block(backend, name, style) == current && !missing || !yes("Update the wayfinder block in "+repo.file+"? List lines move below it; other edits inside it are lost.") {
			return changed
		}
		if missing {
			if style = askStyle(); style == "" {
				return changed
			}
		}
		want := block(backend, name, style)
		if list := listLines(current); list != "" {
			want += "\n\n" + list
		}
		next = strings.Replace(old, current, want, 1)
	} else {
		backend, name := guessBackend(repo.root)
		switch {
		case c.src != nil:
			if c.src.Backend != backend {
				name = ""
			}
			backend, name = c.src.Backend, c.src.Repo
		case c.dir != "" && !c.mirrored:
			backend, name = markdownMaps, ""
		}
		if !yes("Write the wayfinder block to " + repo.file + "?") {
			return changed
		}
		question := "Backend: github, azure-devops or markdown?"
		if name != "" {
			question += " (" + name + ")"
		}
		answer, ok := ask(question, backend)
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
		style := repo.style()
		if style == "" && backend != markdownMaps {
			if style = askStyle(); style == "" {
				return changed
			}
		}
		next = strings.TrimRight(old, "\n")
		if next != "" {
			next += "\n\n"
		}
		next += block(backend, name, style) + "\n"
	}
	if strings.Contains(string(raw), "\r\n") {
		next = strings.ReplaceAll(next, "\n", "\r\n")
	}
	if err := os.WriteFile(path, []byte(next), 0o644); err != nil {
		fmt.Fprintf(stderr, "wayfinder-maps doctor: %v\n", err)
		return changed
	}
	fmt.Fprintf(stdout, "Wrote %s\n", tilde(path, d.Home))
	return true
}

// leavesRepo reports a symlink that dangles or points out of root.
func leavesRepo(path, root string) bool {
	info, err := os.Lstat(path)
	if err != nil || info.Mode()&os.ModeSymlink == 0 {
		return false
	}
	target, err := filepath.EvalSymlinks(path)
	if err != nil {
		return true
	}
	rel, err := filepath.Rel(resolve(root), target)
	return err != nil || !filepath.IsLocal(rel)
}

var listRE = regexp.MustCompile(`^\s*([-*+]|\d+[.)])\s`)

// listLines are the list items someone added inside a block, such as the maps.
func listLines(block string) string {
	var out []string
	for _, line := range strings.Split(block, "\n") {
		if listRE.MatchString(line) {
			out = append(out, line)
		}
	}
	return strings.Join(out, "\n")
}
