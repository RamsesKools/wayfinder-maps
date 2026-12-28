// Package marks reads the wayfinder info of a tracker item, from its labels
// (tags) and from a `Wayfinder:` line ending its description.
package marks

import (
	"strings"
	"unicode"
)

// The map styles.
const (
	Labels   = "labels"
	NoLabels = "no-labels"
)

// Where an item's info comes from.
const (
	Label    = "label"
	Line     = "line"
	Both     = "both"
	Conflict = "conflict"
	None     = "none"
)

// Marks is what labels or a line say.
type Marks struct {
	// Type is a ticket type, "" for none.
	Type                  string
	AFK, HITL, OutOfScope bool
	Map, NoLabels         bool
}

// TicketType is the type a ticket has: a task when unmarked.
func (m Marks) TicketType() string {
	if m.Type == "" {
		return "task"
	}
	return m.Type
}

// Item is what an item says, labels and line merged.
type Item struct {
	Marks
	// Body is the description without its Wayfinder line.
	Body string
	Info string
	// Broken reports a last line that starts like a Wayfinder line but is prose.
	Broken bool
}

// Untyped reports marks that name no type, so TicketType guesses one.
func (i Item) Untyped() bool { return i.Info != None && i.Type == "" }

// Style is the map style a map item declares, "" when it is unmarked.
func (i Item) Style() string {
	switch {
	case !i.Map:
		return ""
	case i.NoLabels:
		return NoLabels
	}
	return Labels
}

const prefix = "wayfinder:"

func (m *Marks) add(word string) bool {
	switch word {
	case "research", "prototype", "grilling", "task", "implement":
		if m.Type == "" {
			m.Type = word
		}
	case "afk":
		m.AFK = true
	case "hitl":
		m.HITL = true
	case "out-of-scope":
		m.OutOfScope = true
	case "map":
		m.Map = true
	case NoLabels:
		m.NoLabels = true
	default:
		return false
	}
	return true
}

var bare = strings.NewReplacer("**", "", "__", "", "`", "")

// splitLine reads the last non-empty line of body; rest is body without it.
func blank(r rune) bool { return unicode.IsSpace(r) || r == '\u200b' || r == '\ufeff' }

func splitLine(body string) (m Marks, rest string, ok, broken bool) {
	text := strings.TrimRightFunc(body, blank)
	at := strings.LastIndexByte(text, '\n') + 1
	line := strings.TrimSpace(bare.Replace(text[at:]))
	if len(line) < len(prefix) || !strings.EqualFold(line[:len(prefix)], prefix) {
		return Marks{}, body, false, false
	}
	for _, word := range strings.Split(line[len(prefix):], ",") {
		if word = strings.ToLower(strings.TrimSpace(word)); word == "" {
			continue
		}
		if !m.add(word) {
			return Marks{}, body, false, true
		}
	}
	if m == (Marks{}) {
		return Marks{}, body, false, true
	}
	return m, strings.TrimRightFunc(text[:at], blank), true, false
}

// fromLabels reads the wayfinder:* labels; others are ignored.
func fromLabels(names []string) (m Marks) {
	for _, name := range names {
		if word, ok := strings.CutPrefix(strings.ToLower(strings.TrimSpace(name)), prefix); ok && word != NoLabels {
			m.add(word)
		}
	}
	return m
}

// Read merges an item's labels and description. Any wayfinder label wins over
// the line, except that out-of-scope counts from either.
func Read(labels []string, body string) Item {
	label := fromLabels(labels)
	line, rest, ok, broken := splitLine(body)
	out := label.OutOfScope || line.OutOfScope
	label.OutOfScope, line.OutOfScope = false, false
	// A line that only rules the item out says nothing to compare.
	ok = ok && line != (Marks{})
	item := Item{Marks: label, Body: rest, Broken: broken}
	switch {
	case label == (Marks{}) && !ok:
		item.Info = None
	case label == (Marks{}):
		item.Marks, item.Info = line, Line
	case !ok:
		item.Info = Label
	case same(label, line):
		item.Info = Both
	default:
		item.Info = Conflict
	}
	item.OutOfScope = out
	return item
}

func same(a, b Marks) bool {
	a.Type, b.Type = a.TicketType(), b.TicketType()
	return a == b
}
