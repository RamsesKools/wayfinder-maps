package main

import (
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

const exportUsage = `usage: wayfinder-maps export --format web [--no-comments] <map-dir> <out-dir>
       wayfinder-maps export --format svg [--style starmap|flowchart] [--theme dark|light]
                             [--compass <point>] [--status-bar] <map-dir> <out.svg>`

const exportFormats = `formats:
  web   a static, interactive site of the map (viewer + graph.json), for any file server
  svg   one still picture of the map`

// staticFlag is injected into the exported index.html; the viewer reads it to
// load graph.json instead of talking to a server.
const staticFlag = `<meta name="wayfinder-static" content="1">`

// staticBoot is serveBootLook for an export, whose settings are in the browser.
const staticBoot = `<script>try{var h=document.documentElement;if(localStorage.getItem("wayfinder.style")==="flowchart")h.dataset.boot="flowchart";if(localStorage.getItem("wayfinder.theme")==="light")h.className="light"}catch(e){}</script>`

type exportArgs struct {
	format, mapDir, out string
	withComments        bool
	svg                 svgOptions
}

var compassPoints = map[string][]string{
	"starmap":   {"N", "NE", "E", "SE", "S", "SW", "W", "NW", "none"},
	"flowchart": {"E", "S", "W", "N"},
}

func parseExportArgs(args []string) (exportArgs, error) {
	a := exportArgs{withComments: true, svg: svgOptions{Style: "starmap", Theme: "dark", Compass: "E"}}
	values := map[string]*string{"--format": &a.format, "--style": &a.svg.Style, "--theme": &a.svg.Theme, "--compass": &a.svg.Compass}
	given := map[string]bool{}
	var pos []string
	for i := 0; i < len(args); i++ {
		arg := args[i]
		name, value, joined := strings.Cut(arg, "=")
		switch dst := values[name]; {
		case dst != nil:
			if !joined {
				if i+1 >= len(args) || strings.HasPrefix(args[i+1], "-") {
					return a, fmt.Errorf("%s needs a value", name)
				}
				i++
				value = args[i]
			}
			*dst = value
			given[name] = true
		case arg == "--no-comments", arg == "--status-bar":
			given[arg] = true
		case strings.HasPrefix(arg, "-"):
			return a, fmt.Errorf("unknown option %s", arg)
		default:
			pos = append(pos, arg)
		}
	}
	a.withComments = !given["--no-comments"]
	a.svg.StatusBar = given["--status-bar"]

	var foreign []string
	switch a.format {
	case "web":
		foreign = []string{"--style", "--theme", "--compass", "--status-bar"}
	case "svg":
		foreign = []string{"--no-comments"}
	case "":
		return a, fmt.Errorf("export needs --format\n%s", exportFormats)
	default:
		return a, fmt.Errorf("unknown format %q\n%s", a.format, exportFormats)
	}
	for _, f := range foreign {
		if given[f] {
			return a, fmt.Errorf("%s does not go with --format %s", f, a.format)
		}
	}

	points, ok := compassPoints[a.svg.Style]
	if !ok {
		return a, fmt.Errorf("unknown style %q: starmap or flowchart", a.svg.Style)
	}
	if a.svg.Theme != "dark" && a.svg.Theme != "light" {
		return a, fmt.Errorf("unknown theme %q: dark or light", a.svg.Theme)
	}
	i := slices.IndexFunc(points, func(p string) bool { return strings.EqualFold(p, a.svg.Compass) })
	if i < 0 {
		return a, fmt.Errorf("the %s cannot point %q: %s", a.svg.Style, a.svg.Compass, strings.Join(points, ", "))
	}
	a.svg.Compass = points[i]

	if len(pos) != 2 {
		return a, fmt.Errorf("export needs a map folder and an output path")
	}
	a.mapDir, a.out = pos[0], pos[1]
	return a, nil
}

// exportCmd writes a map as a static site or as an SVG picture.
func exportCmd(args []string, stdout, stderr io.Writer) int {
	a, err := parseExportArgs(args)
	if err != nil {
		fmt.Fprintf(stderr, "wayfinder-maps: %v\n%s\n", err, exportUsage)
		return 2
	}
	var n int
	if a.format == "svg" {
		n, err = exportSVG(a.mapDir, a.out, a.svg)
	} else {
		n, err = exportSite(a.mapDir, a.out, a.withComments)
	}
	if err != nil {
		fmt.Fprintf(stderr, "wayfinder-maps: %v\n", err)
		return 2
	}
	fmt.Fprintf(stdout, "exported %d tickets to %s\n", n, a.out)
	return 0
}

// loadForExport loads a map and refuses an output path inside it.
func loadForExport(mapDir, out string) (graphDoc, error) {
	e, err := wayfinder.Load(mapDir)
	if err != nil {
		return graphDoc{}, err
	}
	if inside(e.Dir, out) {
		return graphDoc{}, fmt.Errorf("%s is inside the map %s", out, e.Dir)
	}
	return buildGraph(e), nil
}

func exportSVG(mapDir, out string, o svgOptions) (int, error) {
	g, err := loadForExport(mapDir, out)
	if err != nil {
		return 0, err
	}
	svg, err := renderSVG(g, o)
	if err != nil {
		return 0, err
	}
	if err := os.MkdirAll(filepath.Dir(out), 0o755); err != nil {
		return 0, err
	}
	return len(g.Nodes), os.WriteFile(out, []byte(svg), 0o644)
}

// exportSite returns the number of tickets exported. Without withComments the
// comment bodies are left out, but their counts stay.
func exportSite(mapDir, outDir string, withComments bool) (int, error) {
	g, err := loadForExport(mapDir, outDir)
	if err != nil {
		return 0, err
	}
	if !withComments {
		for i := range g.Nodes {
			g.Nodes[i].Comments = nil
		}
		if g.Issue != nil {
			g.Issue.Comments = nil
		}
	}

	web, err := embeddedWeb()
	if err != nil {
		return 0, err
	}
	err = fs.WalkDir(web, ".", func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		dst := filepath.Join(outDir, filepath.FromSlash(p))
		if d.IsDir() {
			return os.MkdirAll(dst, 0o755)
		}
		b, err := fs.ReadFile(web, p)
		if err != nil {
			return err
		}
		if p == "index.html" {
			if b, err = flagStatic(b); err != nil {
				return err
			}
		}
		return os.WriteFile(dst, b, 0o644)
	})
	if err != nil {
		return 0, err
	}

	b, err := json.Marshal(g)
	if err != nil {
		return 0, err
	}
	return len(g.Nodes), os.WriteFile(filepath.Join(outDir, "graph.json"), b, 0o644)
}

func flagStatic(html []byte) ([]byte, error) {
	const head = "<head>"
	if strings.Count(string(html), head) != 1 {
		return nil, fmt.Errorf("index.html has no single %s to flag as static", head)
	}
	return []byte(strings.Replace(string(html), head, head+"\n"+staticFlag+"\n"+staticBoot, 1)), nil
}

// inside reports whether path is dir itself or lies below it.
func inside(dir, path string) bool {
	d, err1 := filepath.Abs(dir)
	p, err2 := filepath.Abs(path)
	if err1 != nil || err2 != nil {
		return false
	}
	r, err := filepath.Rel(d, p)
	return err == nil && r != ".." && !strings.HasPrefix(r, ".."+string(filepath.Separator))
}
