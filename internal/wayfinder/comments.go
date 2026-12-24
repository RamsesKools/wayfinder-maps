package wayfinder

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// Comment is one comment on a ticket or the map, as pull saves it in comments/<n>/<k>.md.
type Comment struct {
	Author    string `json:"author"`
	CreatedAt string `json:"created_at"`
	HTMLURL   string `json:"html_url"`
	Body      string `json:"body"`
}

// MapCommentsFile names the map's comments in comments/, beside the tickets' <n>.
const MapCommentsFile = "map"

// WriteComments saves cs, oldest first, as comments/<name>/<k>.md under dir.
func WriteComments(dir, name string, cs []Comment) error {
	if len(cs) == 0 {
		return nil
	}
	sub := filepath.Join(dir, "comments", name)
	if err := os.MkdirAll(sub, 0o755); err != nil {
		return err
	}
	for i, c := range cs {
		text := fmt.Sprintf("---\nauthor: %s\ncreated_at: %s\nhtml_url: %s\n---\n\n%s\n", c.Author, c.CreatedAt, c.HTMLURL, c.Body)
		if err := os.WriteFile(filepath.Join(sub, fmt.Sprintf("%04d.md", i+1)), []byte(text), 0o644); err != nil {
			return err
		}
	}
	return nil
}

// loadComments reads what WriteComments saved; none when it saved none.
func loadComments(dir, name string) ([]Comment, error) {
	sub := filepath.Join(dir, "comments", name)
	entries, err := os.ReadDir(sub)
	if errors.Is(err, fs.ErrNotExist) {
		return loadJSONComments(dir, name)
	}
	if err != nil {
		return nil, err
	}
	var cs []Comment
	for _, ent := range entries {
		if ent.IsDir() || filepath.Ext(ent.Name()) != ".md" {
			continue
		}
		b, err := os.ReadFile(filepath.Join(sub, ent.Name()))
		if err != nil {
			return nil, err
		}
		c, ok := parseComment(string(b))
		if !ok {
			return nil, fmt.Errorf("comments/%s/%s: no front matter", name, ent.Name())
		}
		cs = append(cs, c)
	}
	return cs, nil
}

// parseComment keeps front matter values and the body verbatim, unlike parseFrontmatter.
func parseComment(src string) (Comment, bool) {
	var c Comment
	line, rest, _ := strings.Cut(src, "\n")
	if strings.TrimRight(line, "\r") != "---" {
		return c, false
	}
	for more := true; more; {
		line, rest, more = strings.Cut(rest, "\n")
		line = strings.TrimRight(line, "\r")
		if line == "---" {
			if after, ok := strings.CutPrefix(rest, "\r\n"); ok {
				rest = after
			} else {
				rest = strings.TrimPrefix(rest, "\n")
			}
			c.Body = strings.TrimSuffix(rest, "\n")
			return c, true
		}
		key, val, _ := strings.Cut(line, ":")
		val = strings.TrimSpace(val)
		switch key {
		case "author":
			c.Author = val
		case "created_at":
			c.CreatedAt = val
		case "html_url":
			c.HTMLURL = val
		}
	}
	return c, false
}

// loadJSONComments reads comments/<name>.json, which mirrors pulled before v0.52 hold.
func loadJSONComments(dir, name string) ([]Comment, error) {
	file := name + ".json"
	b, err := os.ReadFile(filepath.Join(dir, "comments", file))
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var cs []Comment
	if err := json.Unmarshal(b, &cs); err != nil {
		return nil, fmt.Errorf("comments/%s: %w", file, err)
	}
	return cs, nil
}
