package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/selfupdate"
	"github.com/RamsesKools/wayfinder-maps/internal/skillinstall"
)

var coreSkills = []string{"wayfinder-maps", "grill-me", "research", "prototype", "domain-modeling"}

// hasSkills reports whether dir holds every core skill, installed or copied by hand.
func hasSkills(dir string) bool {
	for _, name := range coreSkills {
		if !isFile(filepath.Join(dir, name, "SKILL.md")) && !isFile(filepath.Join(dir, skillinstall.Prefix+name, "SKILL.md")) {
			return false
		}
	}
	return true
}

func isFile(p string) bool {
	info, err := os.Stat(p)
	return err == nil && !info.IsDir()
}

func (d *doctorDeps) checkSkills(r *report, c checkup) {
	found := false
	for _, t := range defaultTargets(d.Home) {
		if !hasSkills(t.Dir) {
			continue
		}
		found = true
		where := "skills in " + tilde(t.Dir, d.Home)
		switch version, outdated, edited := d.skillsState(t.Dir); {
		case (outdated || edited) && selfupdate.Newer(version, d.Version):
			r.problem(false, where+" are newer than this wayfinder-maps", updateAdvice())
		case edited:
			r.problem(false, where+" have local edits", "Run: wayfinder-maps install-skill --force to replace them")
		case outdated:
			r.outdated = append(r.outdated, t.Dir)
			r.problem(false, where+" are outdated", "Run: wayfinder-maps install-skill")
		default:
			r.ok(where)
		}
	}
	if name, version, ok := d.plugin(c); ok {
		found = true
		r.ok("skills from the Claude Code plugin")
		if d.Version != "dev" && version != "" && selfupdate.Newer(d.Version, "v"+strings.TrimPrefix(version, "v")) {
			r.problem(false, "the Claude Code plugin is "+version+", older than wayfinder-maps "+d.Version, "Run: claude plugin update "+name)
		}
	}
	if !found {
		r.noSkills = true
		r.problem(true, "skills are missing", "Run: wayfinder-maps install-skill")
	}
}

// skillsState compares a managed dir with this binary's skills; a dir without
// a lock says nothing about what it should hold.
func (d *doctorDeps) skillsState(dir string) (version string, outdated, edited bool) {
	lock, err := skillinstall.ReadLock(dir)
	if err != nil || len(lock.Skills) == 0 {
		return
	}
	cat, err := skillinstall.Catalog(d.FS)
	if err != nil {
		return
	}
	core, err := skillinstall.Select(cat, nil, false)
	if err != nil {
		return
	}
	wanted, err := skillinstall.WithInstalled(cat, core, dir)
	if err != nil {
		return
	}
	plan, err := skillinstall.NewPlan(dir, wanted, false)
	if err != nil {
		return
	}
	for _, change := range plan.Changes {
		_, locked := lock.Skills[change.Skill]
		outdated = outdated || change.Action == skillinstall.Update
		edited = edited || locked && change.Action == skillinstall.Conflict
	}
	return lock.Version, outdated, edited
}

func readJSON(path string, v any) bool {
	b, err := os.ReadFile(path)
	return err == nil && json.Unmarshal(b, v) == nil
}

// plugin finds an enabled Claude Code plugin install that applies here and holds the skills.
func (d *doctorDeps) plugin(c checkup) (name, version string, ok bool) {
	cfg := os.Getenv("CLAUDE_CONFIG_DIR")
	if cfg == "" {
		cfg = filepath.Join(d.Home, ".claude")
	}
	var installed struct {
		Plugins map[string][]struct {
			Scope       string `json:"scope"`
			ProjectPath string `json:"projectPath"`
			InstallPath string `json:"installPath"`
			Version     string `json:"version"`
		} `json:"plugins"`
	}
	if !readJSON(filepath.Join(cfg, "plugins", "installed_plugins.json"), &installed) {
		return "", "", false
	}
	root := d.Dir
	if repo, ok := d.workRepo(c); ok {
		root = repo.root
	}
	settings := []string{
		filepath.Join(cfg, "settings.json"),
		filepath.Join(root, ".claude", "settings.json"),
		filepath.Join(root, ".claude", "settings.local.json"),
	}
	enabled := map[string]bool{}
	for _, path := range settings {
		var s struct {
			EnabledPlugins map[string]any `json:"enabledPlugins"`
		}
		if readJSON(path, &s) {
			for k, v := range s.EnabledPlugins {
				enabled[k] = v != false
			}
		}
	}
	for key, installs := range installed.Plugins {
		if on, set := enabled[key]; !strings.HasPrefix(key, "wayfinder-maps@") || set && !on {
			continue
		}
		for _, i := range installs {
			here := i.ProjectPath == ""
			if !here {
				rel, err := filepath.Rel(resolve(i.ProjectPath), resolve(root))
				here = err == nil && !strings.HasPrefix(rel, "..")
			}
			if here && hasSkills(filepath.Join(i.InstallPath, "skills")) {
				return key, i.Version, true
			}
		}
	}
	return "", "", false
}
