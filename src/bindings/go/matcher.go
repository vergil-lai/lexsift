// Package lexsift matches and masks keywords in UTF-8 text using the Rust engine.
package lexsift

import (
	"errors"
	"sync"
)

// ErrClosed indicates that the matcher has been closed or is uninitialized.
var ErrClosed = errors.New("lexsift: matcher is closed")

// Options controls normalization of both dictionaries and input text.
type Options struct {
	UnicodeNFKC       bool `json:"unicode_nfkc"`
	Lowercase         bool `json:"lowercase"`
	RemoveWhitespace  bool `json:"remove_whitespace"`
	RemovePunctuation bool `json:"remove_punctuation"`
	RemoveSymbols     bool `json:"remove_symbols"`
	RemoveEmoji       bool `json:"remove_emoji"`
}

// DefaultOptions returns the normalization settings shared by the bindings.
func DefaultOptions() Options {
	return Options{UnicodeNFKC: true, Lowercase: true, RemoveWhitespace: true, RemoveEmoji: true}
}

// Hit identifies a dictionary term and its original text at byte range [Start, End).
type Hit struct {
	Term, Text string
	Start, End int
}

// Matcher serializes concurrent calls. Call Close to release its native memory.
type Matcher struct {
	state *engine
}

type engine struct {
	mu sync.Mutex
	*backend
}

// NewMatcher compiles the dictionaries. A nil options pointer selects DefaultOptions.
func NewMatcher(terms, whitelist []string, options *Options) (*Matcher, error) {
	if options == nil {
		defaults := DefaultOptions()
		options = &defaults
	}
	b, err := newBackend(terms, whitelist, *options)
	if err != nil {
		return nil, err
	}
	return &Matcher{state: &engine{backend: b}}, nil
}

func (m *Matcher) lock() (*engine, error) {
	if m == nil || m.state == nil {
		return nil, ErrClosed
	}
	e := m.state
	e.mu.Lock()
	if e.backend == nil {
		e.mu.Unlock()
		return nil, ErrClosed
	}
	return e, nil
}

// Close releases the engine. It is safe to call multiple times.
func (m *Matcher) Close() {
	if e, err := m.lock(); err == nil {
		defer e.mu.Unlock()
		e.close()
		e.backend = nil
	}
}

// Contains reports whether text contains any non-whitelisted match.
func (m *Matcher) Contains(text string) (bool, error) {
	e, err := m.lock()
	if err != nil {
		return false, err
	}
	defer e.mu.Unlock()
	return e.contains(text)
}

// Scan returns all hits, including overlapping ones.
func (m *Matcher) Scan(text string) ([]Hit, error) {
	e, err := m.lock()
	if err != nil {
		return nil, err
	}
	defer e.mu.Unlock()
	return e.scan(text)
}

// Mask replaces each merged match range with replacement.
func (m *Matcher) Mask(text, replacement string) (string, error) {
	e, err := m.lock()
	if err != nil {
		return "", err
	}
	defer e.mu.Unlock()
	return e.mask(text, replacement)
}

// ReplaceTerms replaces the keyword dictionary on success.
func (m *Matcher) ReplaceTerms(terms []string) error {
	e, err := m.lock()
	if err != nil {
		return err
	}
	defer e.mu.Unlock()
	return e.replaceTerms(terms)
}

// ReplaceWhitelist replaces the whitelist on success.
func (m *Matcher) ReplaceWhitelist(whitelist []string) error {
	e, err := m.lock()
	if err != nil {
		return err
	}
	defer e.mu.Unlock()
	return e.replaceWhitelist(whitelist)
}
