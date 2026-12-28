package wayfinder

import (
	"strings"
	"testing"
)

func marked(style string, tickets ...*Ticket) *Effort {
	for i, t := range tickets {
		t.Num, t.Title, t.Type, t.Path = i+1, "T", TypeTask, "t.md"
		t.Status = StatusOpen
	}
	return &Effort{Map: &Map{Path: "map.md", Destination: "d", Style: style}, Tickets: tickets}
}

// found lists the diagnostics as "level file: msg".
func found(e *Effort, hints bool) (out []string) {
	for _, d := range Lint(e, Options{Hints: hints}) {
		out = append(out, d.Level.String()+" "+d.File+": "+d.Msg)
	}
	return out
}

func wantDiags(t *testing.T, got []string, want ...string) {
	t.Helper()
	if len(got) != len(want) {
		t.Fatalf("diagnostics = %q, want %d", got, len(want))
	}
	for _, w := range want {
		level, part, _ := strings.Cut(w, " ")
		ok := false
		for _, g := range got {
			ok = ok || strings.HasPrefix(g, level+" ") && strings.Contains(g, part)
		}
		if !ok {
			t.Errorf("no %q in %q", w, got)
		}
	}
}

func TestLintOfAMarkedMap(t *testing.T) {
	wantDiags(t, found(marked("labels", &Ticket{Info: "label"}, &Ticket{Info: "both"}), false))
	wantDiags(t, found(marked("no-labels", &Ticket{Info: "line"}), false))
	wantDiags(t, found(marked("labels", &Ticket{Info: "line"}, &Ticket{Info: "conflict"}, &Ticket{Info: "none"}), false),
		"warn has no wayfinder label", "warn disagree", "warn unmarked")
	wantDiags(t, found(marked("no-labels", &Ticket{Info: "label"}, &Ticket{Info: "both"}, &Ticket{Info: "conflict"}), false),
		"warn label-free", "warn label-free", "warn put the right words")
	wantDiags(t, found(marked("labels", &Ticket{Info: "both"}), true), "hint repeats")
}

func TestLintOfAnUnmarkedMapIsOneHint(t *testing.T) {
	e := marked("", &Ticket{Info: "none"}, &Ticket{Info: "conflict"}, &Ticket{Info: "line"})

	wantDiags(t, found(e, false), "hint not marked")
	wantDiags(t, found(e, true), "hint not marked", "hint unmarked", "hint disagree")
}

func TestLintWarnsOnAMarkWithoutAType(t *testing.T) {
	wantDiags(t, found(marked("labels", &Ticket{Info: "label", Untyped: true}), false), "warn no type")
	wantDiags(t, found(marked("no-labels", &Ticket{Info: "line", Untyped: true}), false), "warn no type")
	wantDiags(t, found(marked("", &Ticket{Info: "line", Untyped: true}), true), "hint not marked", "hint no type")
}

func TestLintHintsABrokenLine(t *testing.T) {
	e := marked("labels", &Ticket{Info: "label", BrokenLine: true})
	e.Map.BrokenLine = true

	wantDiags(t, found(e, false), "hint unknown word", "hint unknown word")
}

func TestLintWarnsOnAMapsOwnDisagreement(t *testing.T) {
	e := marked("labels", &Ticket{Info: "label"})
	e.Map.Info = "conflict"

	wantDiags(t, found(e, false), "warn disagree")
}

func TestLintSaysNothingAboutMarksWithoutInfo(t *testing.T) {
	wantDiags(t, found(marked("", &Ticket{}), true))
}
