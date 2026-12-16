//go:build cgo && (linux || darwin) && (amd64 || arm64)

package lexsift

/*
#include <stddef.h>
#include "lib/lexsift.h"
*/
import "C"

import (
	"errors"
	"runtime"
	"unsafe"
)

func (o Options) bits() C.uint {
	var bits C.uint
	for i, enabled := range [...]bool{o.UnicodeNFKC, o.Lowercase, o.RemoveWhitespace, o.RemovePunctuation, o.RemoveSymbols, o.RemoveEmoji} {
		if enabled {
			bits |= 1 << i
		}
	}
	return bits
}

type backend struct {
	ptr *C.LexsiftEngine
}

func input(s string) C.LexsiftSlice {
	if len(s) == 0 {
		return C.LexsiftSlice{}
	}
	return C.LexsiftSlice{ptr: (*C.char)(unsafe.Pointer(unsafe.StringData(s))), len: C.size_t(len(s))}
}

func dictionary(words []string, pins *runtime.Pinner) *C.LexsiftSlice {
	// Go 1.21 cannot pin string literals. Pack the dictionary into a single
	// pinned allocation for the call. Matching still reads input strings directly.
	size := 0
	for _, word := range words {
		size += len(word)
	}
	data := make([]byte, size)
	if size > 0 {
		pins.Pin(&data[0])
	}
	items := make([]C.LexsiftSlice, len(words))
	for i, word := range words {
		if len(word) > 0 {
			n := copy(data, word)
			items[i] = C.LexsiftSlice{ptr: (*C.char)(unsafe.Pointer(&data[0])), len: C.size_t(n)}
			data = data[n:]
		}
	}
	return unsafe.SliceData(items)
}

func copyString(ptr *C.char, n C.size_t) string {
	return string(unsafe.Slice((*byte)(unsafe.Pointer(ptr)), n))
}

func check(result C.LexsiftError) error {
	if result.code == 0 {
		return nil
	}
	defer C.lexsift_buffer_free(result.message)
	return errors.New("lexsift: " + copyString(result.message.ptr, result.message.len))
}

func newBackend(terms, whitelist []string, options Options) (*backend, error) {
	if C.lexsift_abi_version() != 1 {
		return nil, errors.New("lexsift: unsupported ABI version")
	}
	var pins runtime.Pinner
	defer pins.Unpin()
	var ptr *C.LexsiftEngine
	err := check(C.lexsift_new(dictionary(terms, &pins), C.size_t(len(terms)),
		dictionary(whitelist, &pins), C.size_t(len(whitelist)), options.bits(), &ptr))
	if err != nil {
		return nil, err
	}
	return &backend{ptr: ptr}, nil
}

func (e *backend) close() { C.lexsift_free(e.ptr) }

func (e *backend) contains(text string) (bool, error) {
	var found C.uchar
	err := check(C.lexsift_contains(e.ptr, input(text), &found))
	return found != 0, err
}

func (e *backend) scan(text string) ([]Hit, error) {
	var matches C.LexsiftMatches
	if err := check(C.lexsift_scan(e.ptr, input(text), &matches)); err != nil {
		return nil, err
	}
	defer C.lexsift_matches_free(matches)
	hits := make([]Hit, matches.len)
	for i, match := range unsafe.Slice(matches.ptr, matches.len) {
		start, end := int(match.start), int(match.end)
		hits[i] = Hit{Term: copyString(match.term.ptr, match.term.len), Text: text[start:end], Start: start, End: end}
	}
	return hits, nil
}

func (e *backend) mask(text, replacement string) (string, error) {
	var out C.LexsiftBuffer
	if err := check(C.lexsift_mask(e.ptr, input(text), input(replacement), &out)); err != nil {
		return "", err
	}
	defer C.lexsift_buffer_free(out)
	return copyString(out.ptr, out.len), nil
}

func (e *backend) replaceTerms(terms []string) error {
	var pins runtime.Pinner
	defer pins.Unpin()
	return check(C.lexsift_replace_terms(e.ptr, dictionary(terms, &pins), C.size_t(len(terms))))
}

func (e *backend) replaceWhitelist(whitelist []string) error {
	var pins runtime.Pinner
	defer pins.Unpin()
	return check(C.lexsift_replace_whitelist(e.ptr, dictionary(whitelist, &pins), C.size_t(len(whitelist))))
}
