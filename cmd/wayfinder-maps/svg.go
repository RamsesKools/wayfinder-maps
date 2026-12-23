package main

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"path"
	"strings"

	"github.com/dop251/goja"
	"github.com/evanw/esbuild/pkg/api"
)

//go:embed svghost.js
var svgHost string

type svgOptions struct {
	Style     string `json:"style"`
	Theme     string `json:"theme"`
	Compass   string `json:"compass"`
	StatusBar bool   `json:"statusBar"`
}

// renderSVG runs the viewer's own layout and painters on g in an embedded JS
// engine, so the SVG cannot drift from what the viewer shows.
func renderSVG(g graphDoc, o svgOptions) (string, error) {
	bundle, err := bundleSVG()
	if err != nil {
		return "", err
	}
	graph, err := json.Marshal(g)
	if err != nil {
		return "", err
	}
	opts, err := json.Marshal(o)
	if err != nil {
		return "", err
	}

	vm := goja.New()
	for _, src := range []string{svgHost, bundle} {
		if _, err := vm.RunString(src); err != nil {
			return "", fmt.Errorf("svg renderer: %w", err)
		}
	}
	render, ok := goja.AssertFunction(vm.Get("wayfinderSVG").ToObject(vm).Get("renderJSON"))
	if !ok {
		return "", fmt.Errorf("svg renderer: renderJSON is not a function")
	}
	v, err := render(goja.Undefined(), vm.ToValue(string(graph)), vm.ToValue(string(opts)))
	if err != nil {
		return "", fmt.Errorf("svg renderer: %w", err)
	}
	return v.String(), nil
}

// bundleSVG turns the embedded viewer modules into one script, as goja has no ES modules.
func bundleSVG() (string, error) {
	web, err := embeddedWeb()
	if err != nil {
		return "", err
	}
	const ns = "web"
	result := api.Build(api.BuildOptions{
		EntryPoints: []string{"js/svgexport.js"},
		Bundle:      true,
		Format:      api.FormatIIFE,
		GlobalName:  "wayfinderSVG",
		Target:      api.ES2017,
		LogLevel:    api.LogLevelSilent,
		Plugins: []api.Plugin{{Name: "embedded-web", Setup: func(b api.PluginBuild) {
			b.OnResolve(api.OnResolveOptions{Filter: ".*"}, func(a api.OnResolveArgs) (api.OnResolveResult, error) {
				p := a.Path
				if strings.HasPrefix(p, ".") {
					p = path.Join(path.Dir(a.Importer), p)
				}
				return api.OnResolveResult{Path: p, Namespace: ns}, nil
			})
			b.OnLoad(api.OnLoadOptions{Filter: ".*", Namespace: ns}, func(a api.OnLoadArgs) (api.OnLoadResult, error) {
				src, err := fs.ReadFile(web, a.Path)
				contents := string(src)
				return api.OnLoadResult{Contents: &contents, Loader: api.LoaderJS}, err
			})
		}}},
	})
	if len(result.Errors) > 0 {
		return "", fmt.Errorf("svg renderer: %s", result.Errors[0].Text)
	}
	return string(result.OutputFiles[0].Contents), nil
}
