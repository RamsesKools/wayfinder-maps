package wayfinder

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
)

// Comment is a GitHub comment on a ticket, as pull saves it in comments/<n>.json.
type Comment struct {
	Author    string `json:"author"`
	CreatedAt string `json:"created_at"`
	HTMLURL   string `json:"html_url"`
	Body      string `json:"body"`
}

// MapCommentsFile names the map issue's comments in comments/, beside the tickets' <n>.
const MapCommentsFile = "map"

// loadComments reads the comments pull saved as comments/<file>.json; none when it saved none.
func loadComments(dir, file string) ([]Comment, error) {
	name := file + ".json"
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
