package azpull

import (
	"regexp"
	"strconv"
	"strings"

	"github.com/JohannesKaufmann/html-to-markdown/v2/converter"
	"github.com/JohannesKaufmann/html-to-markdown/v2/plugin/base"
	"github.com/JohannesKaufmann/html-to-markdown/v2/plugin/commonmark"
	"github.com/JohannesKaufmann/html-to-markdown/v2/plugin/table"
)

var html = converter.NewConverter(converter.WithPlugins(
	base.NewBasePlugin(), commonmark.NewCommonmarkPlugin(),
	table.NewTablePlugin(table.WithNewlineBehavior(table.NewlineBehaviorPreserve), table.WithHeaderPromotion(true)),
))

var (
	// An unescaped fog anchor would be parsed as a tag and lost.
	rawAnchor = regexp.MustCompile(`<(clears-with:\s*\d+)>`)
	// Azure DevOps drops a saved anchor unless it is written with entities.
	escapedAnchor = regexp.MustCompile(`(?:&lt;|\\<)(clears-with:\s*\d+)(?:&gt;|\\?>)`)
	// The map parser does not see "## **Destination**" as that section.
	boldHeading = regexp.MustCompile(`(?m)^(#{1,6} )\*\*([^*\n]+)\*\*[ \t]*$`)
)

// markdown is the description of an item, which is stored as Markdown or HTML.
func markdown(it workItem) (string, error) {
	s := it.Fields.Description
	if !strings.EqualFold(it.Formats["System.Description"], "markdown") {
		var err error
		if s, err = html.ConvertString(rawAnchor.ReplaceAllString(s, "&lt;$1&gt;")); err != nil {
			return "", err
		}
		s = boldHeading.ReplaceAllString(strings.ReplaceAll(s, "\u00a0", " "), "$1$2")
	}
	s = escapedAnchor.ReplaceAllString(s, "<$1>")
	return strings.TrimSpace(strings.ReplaceAll(s, "\r\n", "\n")), nil
}

// canonicalLinks rewrites every browser link to one of ids into ticketURL's form.
func canonicalLinks(body, org string, ids []int) string {
	o := regexp.QuoteMeta(org)
	link := regexp.MustCompile(`(?i)https://(?:(?:[^\s/@]+@)?dev\.azure\.com/` + o + `|` + o + `\.visualstudio\.com)/` +
		`[^\s<>"\]]*?(?:_workitems/edit/(\d+)/?|[?&]workitem=(\d+))(?:[?#&][^\s<>"()\]]*)?`)
	tickets := map[int]bool{}
	for _, id := range ids {
		tickets[id] = true
	}
	return link.ReplaceAllStringFunc(body, func(s string) string {
		m := link.FindStringSubmatch(s)
		if id, err := strconv.Atoi(m[1] + m[2]); err == nil && tickets[id] {
			return ticketURL(org, id)
		}
		return s
	})
}
