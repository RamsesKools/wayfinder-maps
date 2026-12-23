package main

import (
	"bytes"
	"encoding/json"
	"encoding/xml"
	"io"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"
)

func TestExportSVGWritesEveryLook(t *testing.T) {
	for _, style := range []string{"starmap", "flowchart"} {
		for _, theme := range []string{"dark", "light"} {
			t.Run(style+" "+theme, func(t *testing.T) {
				dir := t.TempDir()
				plain, bar := filepath.Join(dir, "new", "plain.svg"), filepath.Join(dir, "bar.svg")
				args := []string{"--format", "svg", "--style", style, "--theme", theme}
				if code, stderr := runExport(t, append(args, demoDir, plain)...); code != 0 {
					t.Fatalf("exit %d: %s", code, stderr)
				}
				if code, stderr := runExport(t, append(args, "--status-bar", demoDir, bar)...); code != 0 {
					t.Fatalf("exit %d: %s", code, stderr)
				}
				a, b := string(mustRead(t, plain)), string(mustRead(t, bar))
				for _, svg := range []string{a, b} {
					checkSVG(t, svg)
					for _, want := range []string{">GOAL", "Release automation"} {
						if !strings.Contains(svg, want) {
							t.Errorf("no %q in the picture", want)
						}
					}
				}
				if strings.Contains(a, "6/15 resolved") || !strings.Contains(b, "6/15 resolved") {
					t.Error("only --status-bar draws the counts")
				}
			})
		}
	}
}

func checkSVG(t *testing.T, svg string) {
	t.Helper()
	d := xml.NewDecoder(strings.NewReader(svg))
	for {
		if _, err := d.Token(); err == io.EOF {
			break
		} else if err != nil {
			t.Fatalf("not XML: %v", err)
		}
	}
	for _, bad := range []string{"NaN", "undefined", "Infinity", "rgba("} {
		if strings.Contains(svg, bad) {
			t.Errorf("the picture holds %q", bad)
		}
	}
}

// The embedded engine must lay out and paint like a browser does; Node stands in
// for the browser, as it runs V8.
func TestSVGMatchesNode(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		if os.Getenv("CI") != "" {
			t.Fatal("node is not on the PATH")
		}
		t.Skip("node is not on the PATH")
	}
	var big graphDoc
	if err := json.Unmarshal(mustRead(t, "webtests/testdata/docs-site-search.json"), &big); err != nil {
		t.Fatal(err)
	}
	status := map[int]string{}
	for _, n := range big.Nodes {
		status[n.Num] = n.Status
	}
	for _, n := range big.Nodes {
		for _, b := range n.Blockers {
			big.Edges = append(big.Edges, edgeDoc{From: b, To: n.Num, Satisfied: status[b] == "resolved"})
		}
	}

	number := regexp.MustCompile(`-?\d+(\.\d+)?`)
	for name, g := range map[string]graphDoc{"implement-demo": buildGraph(loadImplementDemo(t)), "docs-site-search": big} {
		for _, style := range []string{"starmap", "flowchart"} {
			o := svgOptions{Style: style, Theme: "dark", Compass: "E", StatusBar: true}
			got, err := renderSVG(g, o)
			if err != nil {
				t.Fatal(err)
			}
			in, err := json.Marshal(map[string]any{"graph": g, "opts": o})
			if err != nil {
				t.Fatal(err)
			}
			cmd := exec.Command(node, "webtests/svgnode.mjs")
			cmd.Stdin = bytes.NewReader(in)
			out, err := cmd.Output()
			if err != nil {
				t.Fatalf("node: %v", err)
			}
			want := string(out)
			if number.ReplaceAllString(got, "#") != number.ReplaceAllString(want, "#") {
				t.Errorf("%s %s: the pictures differ in more than numbers", name, style)
				continue
			}
			a, b := number.FindAllString(got, -1), number.FindAllString(want, -1)
			for i := range a {
				x, _ := strconv.ParseFloat(a[i], 64)
				y, _ := strconv.ParseFloat(b[i], 64)
				if math.Abs(x-y) > 0.1 {
					t.Errorf("%s %s: number %d is %s, node has %s", name, style, i, a[i], b[i])
					break
				}
			}
		}
	}
}
