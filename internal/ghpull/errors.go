package ghpull

import (
	"errors"
	"fmt"
	"os/exec"
	"regexp"
	"strconv"
	"strings"

	"github.com/RamsesKools/wayfinder-maps/internal/mirror"
)

// Kind classifies why a gh call failed.
type Kind int

const (
	KindOther     Kind = iota
	KindMissing        // gh is not installed or not on PATH
	KindNoAuth         // gh has no credentials at all
	KindForbidden      // bad credentials, no access or not found
	KindRateLimit      // primary or secondary rate limit
)

// GHError is a failed gh call. Runners return it so Explain can put the
// failure in terms the user can act on.
type GHError struct {
	Kind     Kind
	Status   int    // HTTP status, when gh reported one
	Endpoint string // what was read: an API path, "owner/repo" or "owner/repo#N"
	Detail   string // gh's own message, trimmed
}

func (e *GHError) Error() string {
	if e.Detail == "" {
		return "gh " + e.Endpoint + " failed"
	}
	return "gh " + e.Endpoint + ": " + e.Detail
}

var (
	httpStatusRE = regexp.MustCompile(`\(HTTP (\d{3})\)`)
	// GraphQL answers HTTP 200, so only the message tells these apart.
	rateLimitRE = regexp.MustCompile(`(?i)rate limit`)
	noAccessRE  = regexp.MustCompile(`Could not resolve to an? |Resource not accessible|SAML enforcement|not been granted the required scopes`)
)

// classify builds a GHError from a failed gh run.
func classify(args []string, runErr error, stderr string) *GHError {
	e := &GHError{Endpoint: endpointOf(args), Detail: strings.TrimSpace(stderr)}
	var exit *exec.ExitError
	switch {
	case errors.Is(runErr, exec.ErrNotFound):
		e.Kind, e.Detail = KindMissing, ""
	case e.Detail == "":
		e.Detail = runErr.Error()
	}
	if m := httpStatusRE.FindStringSubmatch(e.Detail); m != nil {
		e.Status, _ = strconv.Atoi(m[1])
	}
	switch {
	case e.Kind == KindMissing:
	case strings.Contains(e.Detail, "gh auth login") || errors.As(runErr, &exit) && exit.ExitCode() == 4:
		e.Kind = KindNoAuth
	case e.Status == 429 || rateLimitRE.MatchString(e.Detail):
		e.Kind = KindRateLimit
	case e.Status == 401 || e.Status == 403 || e.Status == 404 || noAccessRE.MatchString(e.Detail):
		e.Kind = KindForbidden
	}
	return e
}

// endpointOf picks the API path out of gh arguments.
func endpointOf(args []string) string {
	if len(args) > 0 && args[0] == "api" {
		for i := 1; i < len(args); i++ {
			switch a := args[i]; {
			case a == "-f" || a == "-F" || a == "--jq":
				i++
			case !strings.HasPrefix(a, "-"):
				return a
			}
		}
	}
	return strings.Join(args[:min(len(args), 2)], " ")
}

// Explain turns a gh failure into a message that says what to do next. who
// names the credentials in use, e.g. "gh account 'alice'", or "" for the active
// account.
func Explain(err error, who string) error {
	if who == "" {
		who = "the active gh account"
	}
	var ge *GHError
	if !errors.As(err, &ge) {
		return err
	}
	switch ge.Kind {
	case KindMissing:
		return mirror.UserError("gh is not installed or not on PATH. Install it from https://cli.github.com, then run: gh auth login")
	case KindNoAuth:
		return mirror.UserError("gh is not logged in. Run: gh auth login (or set GH_TOKEN)")
	case KindRateLimit:
		return mirror.UserError("GitHub rate limited %s: %s. Wait and pull again; see the reset time with: gh api rate_limit", who, ge.reason())
	case KindForbidden:
		if ge.Status == 401 {
			return mirror.UserError("GitHub rejected %s (HTTP 401). The login may have expired; check with: gh auth status", who)
		}
		why := ": " + ge.reason()
		if ge.Status != 0 {
			why = fmt.Sprintf(" (HTTP %d)", ge.Status)
		}
		return mirror.UserError("cannot read %s as %s%s. Check the repo name and issue number, and that this account can see the repo; check with: gh auth status", ge.Endpoint, who, why)
	}
	return fmt.Errorf("%v", ge)
}

// reason is gh's message, ready to be followed by a full stop.
func (e *GHError) reason() string {
	return strings.TrimSuffix(strings.TrimPrefix(e.Detail, "gh: "), ".")
}
