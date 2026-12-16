//go:build !cgo || (!linux && !darwin) || (!amd64 && !arm64)

package lexsift

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"sync"
	"unicode/utf8"

	"github.com/tetratelabs/wazero"
	"github.com/tetratelabs/wazero/api"
)

//go:embed lexsift.wasm
var wasm []byte

// Compile once, but keep each matcher's memory and request buffer isolated.
var compile = sync.OnceValues(func() (func() (api.Module, error), error) {
	ctx := context.Background()
	r := wazero.NewRuntime(ctx)
	code, err := r.CompileModule(ctx, wasm)
	if err != nil {
		r.Close(ctx)
		return nil, err
	}
	return func() (api.Module, error) {
		return r.InstantiateModule(ctx, code, wazero.NewModuleConfig().WithName(""))
	}, nil
})

type backend struct {
	module api.Module
	id     uint32
}

func newBackend(terms, whitelist []string, options Options) (*backend, error) {
	instantiate, err := compile()
	if err != nil {
		return nil, err
	}
	module, err := instantiate()
	if err != nil {
		return nil, err
	}
	b := &backend{module: module}
	if err := b.call("new", map[string]any{"terms": terms, "whitelist": whitelist, "options": options}, &b.id); err != nil {
		b.close()
		return nil, err
	}
	return b, nil
}

func (b *backend) close() { b.module.Close(context.Background()) }

func (b *backend) call(op string, args map[string]any, result any) error {
	// encoding/json silently replaces malformed UTF-8. Match the C ABI's rejection instead.
	for key, value := range args {
		switch v := value.(type) {
		case string:
			if !utf8.ValidString(v) {
				return errors.New("lexsift: invalid UTF-8 in " + key)
			}
		case []string:
			if v == nil {
				args[key] = []string{}
			}
			for _, word := range v {
				if !utf8.ValidString(word) {
					return errors.New("lexsift: invalid UTF-8 in " + key)
				}
			}
		}
	}
	args["op"] = op
	if op != "new" {
		args["id"] = b.id
	}
	data, err := json.Marshal(args)
	if err != nil {
		return err
	}
	if uint64(len(data)) > 1<<32-1 {
		return errors.New("lexsift: request exceeds WASM address space")
	}
	ctx := context.Background()
	ptr, err := b.module.ExportedFunction("input").Call(ctx, uint64(len(data)))
	if err != nil {
		return err
	}
	if !b.module.Memory().Write(uint32(ptr[0]), data) {
		return errors.New("lexsift: invalid WASM input buffer")
	}
	ptr, err = b.module.ExportedFunction("run").Call(ctx)
	if err != nil {
		return err
	}
	size, err := b.module.ExportedFunction("output_len").Call(ctx)
	if err != nil {
		return err
	}
	output, ok := b.module.Memory().Read(uint32(ptr[0]), uint32(size[0]))
	if !ok || len(output) == 0 {
		return errors.New("lexsift: invalid WASM output buffer")
	}
	if output[0] == '{' {
		var failure struct{ Error string }
		if err := json.Unmarshal(output, &failure); err != nil {
			return err
		}
		return errors.New("lexsift: " + failure.Error)
	}
	if result == nil {
		return nil
	}
	return json.Unmarshal(output, result)
}

func (b *backend) contains(text string) (bool, error) {
	var found bool
	err := b.call("contains", map[string]any{"text": text}, &found)
	return found, err
}

func (b *backend) scan(text string) ([]Hit, error) {
	var hits []Hit
	err := b.call("scan", map[string]any{"text": text}, &hits)
	if err != nil || len(hits) == 0 {
		return hits, err
	}
	// The browser ABI uses UTF-16 code units. Go slices strings by byte offset.
	offsets := make([]int, 0, len(text)+1)
	for i, r := range text {
		offsets = append(offsets, i)
		if r > 0xffff {
			offsets = append(offsets, i)
		}
	}
	offsets = append(offsets, len(text))
	for i, h := range hits {
		hits[i].Start = offsets[h.Start]
		hits[i].End = offsets[h.End]
	}
	return hits, nil
}

func (b *backend) mask(text, replacement string) (string, error) {
	var masked string
	err := b.call("mask", map[string]any{"text": text, "replacement": replacement}, &masked)
	return masked, err
}

func (b *backend) replaceTerms(terms []string) error {
	return b.call("replaceTerms", map[string]any{"terms": terms}, nil)
}

func (b *backend) replaceWhitelist(whitelist []string) error {
	return b.call("replaceWhitelist", map[string]any{"whitelist": whitelist}, nil)
}
