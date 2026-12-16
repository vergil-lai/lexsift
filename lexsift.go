// Package lexsift matches and masks keywords in UTF-8 text using the Rust engine.
package lexsift

import binding "github.com/vergil-lai/lexsift/src/bindings/go"

type (
	Matcher = binding.Matcher
	Options = binding.Options
	Hit     = binding.Hit
)

// ErrClosed indicates that the matcher has been closed or is uninitialized.
var ErrClosed = binding.ErrClosed

// DefaultOptions returns the default normalization settings.
func DefaultOptions() Options { return binding.DefaultOptions() }

// NewMatcher compiles the dictionaries. A nil options pointer selects DefaultOptions.
func NewMatcher(terms, whitelist []string, options *Options) (*Matcher, error) {
	return binding.NewMatcher(terms, whitelist, options)
}
