package lexsift_test

import (
	"errors"
	"fmt"
	"reflect"
	"strings"
	"sync"
	"testing"

	"github.com/vergil-lai/lexsift"
)

func TestMatcher(t *testing.T) {
	m, err := lexsift.NewMatcher([]string{"微信", "信", "AB", "ab", "色情"}, []string{"微信支付"}, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	for text, want := range map[string]bool{
		"微信支付": false, "Ａ B": true, "": false, "观察颜色情况": false, "色情图片": true,
	} {
		if got, err := m.Contains(text); err != nil || got != want {
			t.Errorf("Contains(%q) = %v, %v", text, got, err)
		}
	}
	text := "😀微😊信ab"
	hits, err := m.Scan(text)
	want := []lexsift.Hit{
		{Term: "微信", Text: "微😊信", Start: 4, End: 14},
		{Term: "信", Text: "信", Start: 11, End: 14},
		{Term: "AB", Text: "ab", Start: 14, End: 16},
	}
	if err != nil || !reflect.DeepEqual(hits, want) {
		t.Fatalf("Scan = %#v, %v", hits, err)
	}
	for replacement, expected := range map[string]string{"*": "😀*", "": "😀", "x\x00y": "😀x\x00y"} {
		if got, err := m.Mask(text, replacement); err != nil || got != expected {
			t.Fatalf("Mask = %q, %v", got, err)
		}
	}
	for _, replace := range []func([]string) error{m.ReplaceTerms, m.ReplaceWhitelist} {
		if replace([]string{" "}) == nil {
			t.Fatal("accepted empty normalized entry")
		}
	}
	if got, err := m.Mask("微信支付微信", "*"); err != nil || got != "微信支付*" {
		t.Fatalf("failed replacement changed state: %q, %v", got, err)
	}
	if err := m.ReplaceWhitelist(nil); err != nil {
		t.Fatal(err)
	}
	if ok, err := m.Contains("微信支付"); err != nil || !ok {
		t.Fatalf("clearing whitelist: %v, %v", ok, err)
	}
	if err := m.ReplaceTerms([]string{"a\x00b"}); err != nil {
		t.Fatal(err)
	}
	if got, err := m.Mask("a\x00b", ""); err != nil || got != "" {
		t.Fatalf("NUL mask = %q, %v", got, err)
	}
	m.Close()
	if !reflect.DeepEqual(hits, want) {
		t.Fatal("hits must survive replacement and Close")
	}
	if _, err := m.Contains(text); !errors.Is(err, lexsift.ErrClosed) {
		t.Fatalf("use after Close: %v", err)
	}
}

func TestOptionsAndErrors(t *testing.T) {
	if _, err := lexsift.NewMatcher([]string{"\xff"}, nil, nil); err == nil {
		t.Fatal("accepted invalid UTF-8 dictionary")
	}
	opts := lexsift.DefaultOptions()
	opts.Lowercase = false
	opts.RemovePunctuation = true
	m, err := lexsift.NewMatcher(nil, nil, &opts)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	if hits, err := m.Scan(""); err != nil || len(hits) != 0 {
		t.Fatalf("empty scan: %v, %v", hits, err)
	}
	terms := make([]string, 10000)
	for i := range terms {
		terms[i] = fmt.Sprintf("A%04d", i)
	}
	if err := m.ReplaceTerms(terms); err != nil {
		t.Fatal(err)
	}
	if got, err := m.Mask("a9999 Ａ-9999", "*"); err != nil || got != "a9999 *" {
		t.Fatalf("options: %q, %v", got, err)
	}
	if _, err := m.Scan("\xff"); err == nil || !strings.Contains(err.Error(), "UTF-8") {
		t.Fatalf("invalid UTF-8 scan: %v", err)
	}
	if _, err := m.Mask("", "\xff"); err == nil {
		t.Fatal("accepted invalid replacement")
	}
}

func TestConcurrentClose(t *testing.T) {
	m, err := lexsift.NewMatcher([]string{"word"}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := 0; j < 100; j++ {
				if _, err := m.Scan("word"); err != nil && !errors.Is(err, lexsift.ErrClosed) {
					t.Error(err)
				}
			}
			m.Close()
		}()
	}
	wg.Wait()
}

func TestIndependentMatchers(t *testing.T) {
	first, err := lexsift.NewMatcher([]string{"a"}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer first.Close()
	second, err := lexsift.NewMatcher([]string{"B"}, nil, &lexsift.Options{})
	if err != nil {
		t.Fatal(err)
	}
	defer second.Close()
	if err := second.ReplaceTerms([]string{"\xff"}); err == nil {
		t.Fatal("accepted invalid UTF-8 during replacement")
	}
	first.Close()
	if got, err := second.Mask("aｂbB", "*"); err != nil || got != "aｂb*" {
		t.Fatalf("independent matcher = %q, %v", got, err)
	}
}
