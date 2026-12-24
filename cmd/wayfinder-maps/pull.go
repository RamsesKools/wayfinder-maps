package main

import (
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
	"sync"

	"github.com/RamsesKools/wayfinder-maps/internal/azpull"
	"github.com/RamsesKools/wayfinder-maps/internal/ghpull"
	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

var pullMu sync.Mutex

// runPull re-pulls the effort in-process, reusing the account recorded in
// .source.json. progress is called as the pull advances.
var runPull = func(effort string, progress func(mirror.Step)) error {
	pullMu.Lock()
	defer pullMu.Unlock()
	return newPuller(ghpull.GH, io.Discard, io.Discard).Pull(mirror.Options{Out: effort, Refresh: true, Progress: progress})
}

// autoRefresh is runPull, skipped unless the map moved since the mirror was pulled.
// The check shares the lock, so one queued behind a pull finds nothing new.
func autoRefresh(effort string, progress func(mirror.Step)) (bool, error) {
	pullMu.Lock()
	defer pullMu.Unlock()
	return newPuller(ghRunner, io.Discard, io.Discard).PullIfChanged(mirror.Options{Out: effort, Progress: progress})
}

// pullCmd is `wayfinder-maps pull`; it returns the exit code.
func pullCmd(args []string, gh ghpull.Runner, stdout, stderr io.Writer) int {
	var o mirror.Options
	var pos []string
	quiet := false
	for i := 0; i < len(args); i++ {
		a := args[i]
		switch {
		case a == "--refresh":
			o.Refresh = true
		case a == "--quiet" || a == "-q":
			quiet = true
		case a == "--account":
			if i+1 >= len(args) || args[i+1] == "" {
				fmt.Fprintln(stderr, "wayfinder-maps pull: --account needs a gh user name")
				return 2
			}
			i++
			o.Account = args[i]
		case strings.HasPrefix(a, "--account="):
			o.Account = strings.TrimPrefix(a, "--account=")
		case strings.HasPrefix(a, "-") && a != "-":
			fmt.Fprintf(stderr, "wayfinder-maps pull: unknown option %s\n", a)
			return 2
		default:
			pos = append(pos, a)
		}
	}
	if o.Refresh {
		if len(pos) > 0 {
			o.Out = pos[0]
		}
	} else if len(pos) > 0 {
		src, azure, err := azpull.ParseMapRef(pos[0])
		number := "map work item id"
		if !azure {
			number = "map issue number"
			src.Repo, src.Map, err = ghpull.ParseMapRef(pos[0])
		}
		if err != nil {
			fmt.Fprintf(stderr, "wayfinder-maps pull: %v\n", err)
			return 2
		}
		o.Source, pos = src, pos[1:]
		if o.Source.Map == 0 && len(pos) > 0 {
			n, err := strconv.Atoi(pos[0])
			if err != nil || n <= 0 {
				fmt.Fprintf(stderr, "wayfinder-maps pull: %s must be a positive integer, got %q\n", number, pos[0])
				return 2
			}
			o.Source.Map, pos = n, pos[1:]
		}
		if len(pos) > 0 {
			o.Out = pos[0]
		}
	}
	out := stdout
	if !quiet {
		pr := mirror.NewProgress(stdout, mirror.IsTerminal(stdout))
		defer pr.Close()
		o.Progress = func(s mirror.Step) { pr.Update(s.Done, s.Total) }
		if mirror.IsTerminal(stdout) {
			out = pr
		}
	}
	if err := newPuller(gh, out, stderr).Pull(o); err != nil {
		if p, ok := out.(*mirror.Progress); ok {
			p.Close()
		}
		fmt.Fprintf(stderr, "wayfinder-maps pull: %v\n", err)
		var pe *mirror.Error
		if errors.As(err, &pe) {
			return pe.Code
		}
		return 1
	}
	return 0
}
