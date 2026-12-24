package mirror_test

import (
	"os"
	"path/filepath"
	"strconv"
	"testing"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

func writeMirror(t *testing.T, dir, repo string, num int) {
	t.Helper()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	src := `{"repo":"` + repo + `","map":` + strconv.Itoa(num) + `}`
	if err := os.WriteFile(filepath.Join(dir, ".source.json"), []byte(src), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "map.md"), []byte("# M\n"), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestMirrorDirLivesUnderTheUserCacheDir(t *testing.T) {
	root := t.TempDir()

	got := mirror.MirrorDir(root, mirror.GitHub, "Acme/Widgets", "Live Map!", 2)

	if want := filepath.Join(root, "wayfinder-maps", "github", "Acme-Widgets", "live-map"); got != want {
		t.Errorf("MirrorDir = %q, want %q", got, want)
	}
}

func TestMirrorDirFallsBackToTheIssueNumberForAnUnsluggableTitle(t *testing.T) {
	got := mirror.MirrorDir(t.TempDir(), mirror.GitHub, "acme/widgets", "???", 7)

	if filepath.Base(got) != "map-7" {
		t.Errorf("MirrorDir = %q", got)
	}
}

func TestMirrorDirKeepsTwoMapsWithOneTitleApart(t *testing.T) {
	root := t.TempDir()
	first := mirror.MirrorDir(root, mirror.GitHub, "acme/widgets", "Same", 2)
	writeMirror(t, first, "acme/widgets", 2)

	if again := mirror.MirrorDir(root, mirror.GitHub, "acme/widgets", "Same", 2); again != first {
		t.Errorf("same map moved: %q vs %q", again, first)
	}
	other := mirror.MirrorDir(root, mirror.GitHub, "acme/widgets", "Same", 9)
	if other == first || filepath.Base(other) != "same-9" {
		t.Errorf("a different map with the same title got %q (first %q)", other, first)
	}
}

func TestRemoveMirrorDeletesTheMirrorAndItsEmptyRepoDir(t *testing.T) {
	root := t.TempDir()
	dir := mirror.MirrorDir(root, mirror.GitHub, "acme/widgets", "Live Map", 2)
	writeMirror(t, dir, "acme/widgets", 2)

	if !mirror.IsMirror(root, dir) {
		t.Fatal("IsMirror = false for a cached mirror")
	}
	if err := mirror.RemoveMirror(root, dir); err != nil {
		t.Fatal(err)
	}

	if _, err := os.Stat(dir); !os.IsNotExist(err) {
		t.Errorf("mirror still there: %v", err)
	}
	if _, err := os.Stat(filepath.Dir(dir)); !os.IsNotExist(err) {
		t.Errorf("empty repo dir still there: %v", err)
	}
}

func TestRemoveMirrorKeepsSiblingMaps(t *testing.T) {
	root := t.TempDir()
	a, b := mirror.MirrorDir(root, mirror.GitHub, "acme/widgets", "A", 1), mirror.MirrorDir(root, mirror.GitHub, "acme/widgets", "B", 2)
	writeMirror(t, a, "acme/widgets", 1)
	writeMirror(t, b, "acme/widgets", 2)

	if err := mirror.RemoveMirror(root, a); err != nil {
		t.Fatal(err)
	}

	if _, err := os.Stat(b); err != nil {
		t.Errorf("sibling gone: %v", err)
	}
}

func TestRemoveMirrorRefusesAnythingThatIsNotACachedMirror(t *testing.T) {
	root := t.TempDir()
	outside := t.TempDir()
	writeMirror(t, outside, "acme/widgets", 1) // has .source.json, but not in the cache
	noSource := filepath.Join(root, "wayfinder-maps", "github", "acme-widgets", "x")
	if err := os.MkdirAll(noSource, 0o755); err != nil {
		t.Fatal(err)
	}
	cacheTop := filepath.Join(root, "wayfinder-maps", "github")
	repoDir := filepath.Join(cacheTop, "acme-widgets")

	for _, p := range []string{outside, noSource, cacheTop, repoDir, root, "", filepath.Join(repoDir, "x", "..", "..", "..", "..")} {
		if mirror.IsMirror(root, p) {
			t.Errorf("IsMirror(%q) = true", p)
		}
		if err := mirror.RemoveMirror(root, p); err == nil {
			t.Errorf("RemoveMirror(%q) succeeded", p)
		}
	}
	if _, err := os.Stat(outside); err != nil {
		t.Errorf("outside dir touched: %v", err)
	}
}

func TestFindMirrorLocatesAMirrorByMapNumberEvenAfterTheTitleChanged(t *testing.T) {
	root := t.TempDir()
	old := mirror.MirrorDir(root, mirror.GitHub, "acme/widgets", "Old title", 2)
	writeMirror(t, old, "acme/widgets", 2)
	writeMirror(t, mirror.MirrorDir(root, mirror.GitHub, "acme/widgets", "Other", 3), "acme/widgets", 3)

	if got, ok := mirror.FindMirror(root, mirror.GitHub, "acme/widgets", 2); !ok || got != old {
		t.Errorf("FindMirror = %q, %v; want %q", got, ok, old)
	}
	if _, ok := mirror.FindMirror(root, mirror.GitHub, "acme/widgets", 9); ok {
		t.Error("map 9 was never pulled")
	}
	if _, ok := mirror.FindMirror(root, mirror.GitHub, "acme/gadgets", 2); ok {
		t.Error("map 2 of another repo was never pulled")
	}
}

func TestMirrorsOfTwoBackendsStayApart(t *testing.T) {
	root := t.TempDir()
	dir := mirror.MirrorDir(root, "fake", "acme/widgets", "Live Map", 2)
	writeMirror(t, dir, "acme/widgets", 2) // no backend field, so GitHub's

	if mirror.IsMirror(root, dir) {
		t.Error("a GitHub mirror passed as another backend's")
	}
	if _, ok := mirror.FindMirror(root, "fake", "acme/widgets", 2); ok {
		t.Error("found a mirror of another backend")
	}
}
