package azpull

import (
	stdhtml "html"
	"regexp"
	"strconv"
	"strings"

	"github.com/JohannesKaufmann/html-to-markdown/v2/converter"
	"github.com/JohannesKaufmann/html-to-markdown/v2/plugin/base"
	"github.com/JohannesKaufmann/html-to-markdown/v2/plugin/commonmark"
	"github.com/JohannesKaufmann/html-to-markdown/v2/plugin/table"
)

var converterHTML = converter.NewConverter(converter.WithPlugins(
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
	return toMarkdown(it.Fields.Description, it.Formats["System.Description"])
}

// toMarkdown converts text of the given format; anything but "markdown" is HTML.
func toMarkdown(s, format string) (string, error) {
	if !strings.EqualFold(format, "markdown") {
		var err error
		if s, err = converterHTML.ConvertString(rawAnchor.ReplaceAllString(s, "&lt;$1&gt;")); err != nil {
			return "", err
		}
		s = boldHeading.ReplaceAllString(strings.ReplaceAll(s, "\u00a0", " "), "$1$2")
	}
	s = escapedAnchor.ReplaceAllString(s, "<$1>")
	return strings.TrimSpace(strings.ReplaceAll(s, "\r\n", "\n")), nil
}

var (
	// A mention in HTML is a link whose text is the person's name.
	mentionLink = regexp.MustCompile(`(?s)<a\b[^>]*data-vss-mention="version:[0-9.]+,([0-9a-fA-F-]{36})"[^>]*>(.*?)</a>`)
	// A mention in Markdown is only the person's id.
	mentionID = regexp.MustCompile(`@<([0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12})>`)
	htmlTag   = regexp.MustCompile(`<[^>]*>`)
	// Unescaping all of a text would also turn the "&copy=2" of a URL into "©=2".
	entity = regexp.MustCompile(`&(?:#[0-9]+|#[xX][0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);`)
)

// mentioned is the name in the text of a mention link.
func mentioned(inner string) string {
	text := stdhtml.UnescapeString(htmlTag.ReplaceAllString(inner, ""))
	if who := name(strings.TrimPrefix(strings.TrimSpace(text), "@")); who != "" {
		return who
	}
	return "someone"
}

// commentMarkdown is a comment's text as Markdown, with mentions as names.
// rendered is the HTML Azure DevOps shows for it.
func commentMarkdown(text, format, rendered string) (string, error) {
	if !strings.EqualFold(format, "markdown") {
		return toMarkdown(mentionLink.ReplaceAllStringFunc(text, func(a string) string {
			return "@" + stdhtml.EscapeString(mentioned(mentionLink.FindStringSubmatch(a)[2]))
		}), format)
	}
	names := map[string]string{}
	for _, m := range mentionLink.FindAllStringSubmatch(rendered, -1) {
		names[strings.ToLower(m[1])] = mentioned(m[2])
	}
	// Azure DevOps stores comment Markdown with HTML entities, also inside code.
	s, err := toMarkdown(entity.ReplaceAllStringFunc(text, stdhtml.UnescapeString), format)
	return mentionID.ReplaceAllStringFunc(s, func(m string) string {
		if who := names[strings.ToLower(m[2:len(m)-1])]; who != "" {
			return "@" + who
		}
		return "@someone"
	}), err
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
