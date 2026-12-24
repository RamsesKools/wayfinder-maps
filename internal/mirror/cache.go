package mirror

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// cacheDir is where mirrors made from the viewer live, one dir per backend.
func cacheDir(cacheRoot string) string {
	return filepath.Join(cacheRoot, "wayfinder-maps")
}

func repoDir(cacheRoot, backend, repo string) string {
	return filepath.Join(cacheDir(cacheRoot), backend, strings.ReplaceAll(repo, "/", "-"))
}

// MirrorDir is where a map is mirrored: <cache>/wayfinder-maps/<backend>/<owner>-<repo>/<slug>.
// A slug already taken by a different map of the repo gets "-<number>" appended.
func MirrorDir(cacheRoot, backend, repo, title string, num int) string {
	slug := Slugify(title)
	if slug == "" {
		slug = "map-" + strconv.Itoa(num)
	}
	dir := filepath.Join(repoDir(cacheRoot, backend, repo), slug)
	if src, ok := ReadSource(dir); ok && src.Map != num {
		dir += "-" + strconv.Itoa(num)
	}
	return dir
}

// FindMirror locates the cached mirror of a repo's map by number, so a renamed
// map is still found under its old slug.
func FindMirror(cacheRoot, backend, repo string, num int) (string, bool) {
	parent := repoDir(cacheRoot, backend, repo)
	entries, _ := os.ReadDir(parent)
	for _, e := range entries {
		dir := filepath.Join(parent, e.Name())
		if src, ok := ReadSource(dir); ok && src.Backend == backend && src.Map == num && strings.EqualFold(src.Repo, repo) {
			return dir, true
		}
	}
	return "", false
}

// IsMirror reports whether path is exactly <cache>/<backend>/<owner>-<repo>/<slug>
// holding that backend's .source.json, so cleanup can never reach anything else.
func IsMirror(cacheRoot, path string) bool {
	if path == "" {
		return false
	}
	rel, err := filepath.Rel(cacheDir(cacheRoot), filepath.Clean(path))
	parts := strings.Split(rel, string(filepath.Separator))
	if err != nil || len(parts) != 3 || parts[0] == ".." {
		return false
	}
	if fi, err := os.Lstat(path); err != nil || !fi.IsDir() {
		return false
	}
	src, ok := ReadSource(path)
	return ok && src.Backend == parts[0]
}

// RemoveMirror deletes a cached mirror, and its repo dir once that is empty.
func RemoveMirror(cacheRoot, path string) error {
	if !IsMirror(cacheRoot, path) {
		return fmt.Errorf("%s is not a cached map", path)
	}
	path = filepath.Clean(path)
	if err := os.RemoveAll(path); err != nil {
		return err
	}
	os.Remove(filepath.Dir(path)) // fails, harmlessly, while sibling maps remain
	return nil
}
