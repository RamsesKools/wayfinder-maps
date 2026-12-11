package wayfinder

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
)

// Comment is a GitHub comment on a ticket, as pull saves it in comments/<n>.json.
type Comment struct {
	Author    string `json:"author"`
	CreatedAt string `json:"created_at"`
	HTMLURL   string `json:"html_url"`
	Body      string `json:"body"`
}

// loadComments reads the comments pull saved for ticket num; none when it saved none.
func loadComments(dir string, num int) ([]Comment, error) {
	name := strconv.Itoa(num) + ".json"
	b, err := os.ReadFile(filepath.Join(dir, "comments", name))
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var cs []Comment
	if err := json.Unmarshal(b, &cs); err != nil {
		return nil, fmt.Errorf("comments/%s: %w", name, err)
	}
	return cs, nil
}
