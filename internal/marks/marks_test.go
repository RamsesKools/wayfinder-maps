package marks

import "testing"

func TestRead(t *testing.T) {
	task := Marks{Type: "task"}
	afkResearch := Marks{Type: "research", AFK: true}
	for _, tc := range []struct {
		name   string
		labels []string
		body   string
		want   Item
	}{
		{"unmarked", []string{"bug"}, "Just text\n", Item{Body: "Just text\n", Info: None}},
		{"label", []string{"Wayfinder:Research", "wayfinder:afk"}, "Q", Item{Marks: afkResearch, Body: "Q", Info: Label}},
		{"line", nil, "Q\n\nWayfinder: research, afk\n\n", Item{Marks: afkResearch, Body: "Q", Info: Line}},
		{"any case, bold, backticks", nil, "Q\r\n**WAYFINDER:** `Task`", Item{Marks: task, Body: "Q", Info: Line}},
		{"line only", nil, "`Wayfinder: task`", Item{Marks: task, Info: Line}},
		{"agreeing", []string{"wayfinder:task"}, "Q\nWayfinder: task", Item{Marks: task, Body: "Q", Info: Both}},
		{"labels win", []string{"wayfinder:task"}, "Q\nWayfinder: research, afk", Item{Marks: task, Body: "Q", Info: Conflict}},
		{"out of scope from the line", []string{"wayfinder:task"}, "Q\nWayfinder: task, out-of-scope", Item{Marks: Marks{Type: "task", OutOfScope: true}, Body: "Q", Info: Both}},
		{"out of scope label does not beat the line", []string{"wayfinder:out-of-scope"}, "Q\nWayfinder: research, afk", Item{Marks: Marks{Type: "research", AFK: true, OutOfScope: true}, Body: "Q", Info: Line}},
		{"a line with only out of scope says nothing else", []string{"wayfinder:research"}, "Q\nWayfinder: out-of-scope", Item{Marks: Marks{Type: "research", OutOfScope: true}, Body: "Q", Info: Label}},
		{"out of scope alone is unmarked", nil, "Q\nWayfinder: out-of-scope", Item{Marks: Marks{OutOfScope: true}, Body: "Q", Info: None}},
		{"invisible trailing characters", nil, "Q\nWayfinder: task\u200b\n\u00a0\n\ufeff", Item{Marks: task, Body: "Q", Info: Line}},
		{"unknown word is prose", nil, "Q\nWayfinder: task, soon", Item{Body: "Q\nWayfinder: task, soon", Info: None, Broken: true}},
		{"not the last line", nil, "Wayfinder: task\nmore", Item{Body: "Wayfinder: task\nmore", Info: None}},
		{"label-free map", nil, "## Notes\n\nWayfinder: map, no-labels", Item{Marks: Marks{Map: true, NoLabels: true}, Body: "## Notes", Info: Line}},
		{"map label against a label-free line", []string{"wayfinder:map"}, "Wayfinder: map, no-labels", Item{Marks: Marks{Map: true}, Info: Conflict}},
	} {
		if got := Read(tc.labels, tc.body); got != tc.want {
			t.Errorf("%s: Read = %+v, want %+v", tc.name, got, tc.want)
		}
	}
}

func TestStyleAndTicketType(t *testing.T) {
	for _, tc := range []struct {
		body  string
		label []string
		style string
	}{
		{"", nil, ""},
		{"Wayfinder: task", nil, ""},
		{"Wayfinder: map", nil, Labels},
		{"Wayfinder: map, no-labels", nil, NoLabels},
		{"", []string{"wayfinder:map"}, Labels},
	} {
		if got := Read(tc.label, tc.body).Style(); got != tc.style {
			t.Errorf("%q %v: Style = %q, want %q", tc.body, tc.label, got, tc.style)
		}
	}
	if got := (Marks{}).TicketType(); got != "task" {
		t.Errorf("unmarked type = %q", got)
	}
}
