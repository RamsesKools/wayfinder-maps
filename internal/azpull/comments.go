package azpull

import (
	"fmt"
	"strconv"
	"sync"

	"github.com/RamsesKools/wayfinder-maps/internal/wayfinder"
)

const commentsVersion = "7.1-preview"

type comment struct {
	Text     string `json:"text"`
	Format   string `json:"format"`
	Rendered string `json:"renderedText"`
	Created  string `json:"createdDate"`
	By       struct {
		DisplayName string `json:"displayName"`
	} `json:"createdBy"`
}

// comments reads every page of an item's comments, oldest first. Nothing is
// read when Azure DevOps counts none.
func (b *backend) comments(it workItem) ([]wayfinder.Comment, error) {
	if it.Fields.Comments == 0 {
		return nil, nil
	}
	if !validProject(it.Fields.Project) {
		return nil, fmt.Errorf("work item #%d is in a project with an unusable name: %q", it.ID, it.Fields.Project)
	}
	args := []string{"--route-parameters", "project=" + it.Fields.Project, "workItemId=" + strconv.Itoa(it.ID),
		"--query-parameters", "order=asc", "$expand=renderedText"}
	var out []wayfinder.Comment
	for token := ""; ; {
		var page struct {
			Comments []comment `json:"comments"`
			Token    string    `json:"continuationToken"`
		}
		query := args
		if token != "" {
			query = append(args[:len(args):len(args)], "continuationToken="+token)
		}
		if err := b.call(&page, "comments", commentsVersion, query...); err != nil {
			return nil, err
		}
		for _, c := range page.Comments {
			body, err := commentMarkdown(c.Text, c.Format, c.Rendered)
			if err != nil {
				return nil, err
			}
			author := name(c.By.DisplayName)
			if author == "" {
				author = "someone"
			}
			out = append(out, wayfinder.Comment{Author: author, CreatedAt: c.Created, HTMLURL: ticketURL(b.org, it.ID), Body: body})
		}
		if token = page.Token; token == "" {
			return out, nil
		}
	}
}

// threads reads the comments of the items side by side; both results match items.
func (b *backend) threads(items []*workItem) ([][]wayfinder.Comment, []error) {
	out, errs := make([][]wayfinder.Comment, len(items)), make([]error, len(items))
	var wg sync.WaitGroup
	for i, it := range items {
		if it != nil {
			wg.Go(func() { out[i], errs[i] = b.comments(*it) })
		}
	}
	wg.Wait()
	return out, errs
}
