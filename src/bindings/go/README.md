# LexSift for Go

[English](README.md) | [简体中文](README_zh.md) | [Main repository](https://github.com/vergil-lai/lexsift)

LexSift finds keywords and masks sensitive text in UTF-8 strings. Go 1.21 and later use the same API for both backends. Neither requires a Rust toolchain or separate runtime files.

## Install

```sh
go get github.com/vergil-lai/lexsift
```

| Build environment | Selected backend |
| --- | --- |
| macOS or Linux on amd64 or arm64 with cgo enabled | A C compiler links the platform's Rust archive. Linux defaults to glibc. Add `-tags musl` for Alpine and other musl systems. |
| `CGO_ENABLED=0` or a target without a native archive | The pure Go [wazero](https://wazero.io/) runtime runs the embedded `lexsift.wasm` without a C compiler. |

### Download only the libraries needed for the build

The repository contains six platform-specific Go modules. Both `go get` and `go mod tidy` can download all six, even with cgo disabled. To minimize the initial download, import `github.com/vergil-lai/lexsift` in your application first and run one of these commands directly. Go updates your project's `go.mod` and `go.sum`.

```sh
CGO_ENABLED=1 go build -mod=mod ./...             # current platform only
CGO_ENABLED=1 go build -mod=mod -tags musl ./...  # Linux musl
CGO_ENABLED=0 go build -mod=mod ./...             # no native archives
```

These download limits apply when using a Go module proxy. Direct Git access may transfer the entire repository. The application runs offline.

## Match and mask

```go
package main

import (
    "fmt"
    "log"

    "github.com/vergil-lai/lexsift"
)

func main() {
    m, err := lexsift.NewMatcher([]string{"微信"}, []string{"微信支付"}, nil)
    if err != nil {
        log.Fatal(err)
    }
    defer m.Close()

    text := "微信支付，加微😊信"
    hits, err := m.Scan(text)
    if err != nil {
        log.Print(err)
        return
    }
    for _, hit := range hits {
        fmt.Println(hit.Term, text[hit.Start:hit.End]) // 微信 微😊信
    }
    masked, err := m.Mask(text, "***")
    if err != nil {
        log.Print(err)
        return
    }
    fmt.Println(masked) // 微信支付，加***
}
```

- `NewMatcher(terms, whitelist, nil)` enables NFKC, lowercasing, whitespace removal and emoji removal. To customize normalization, start with `opts := lexsift.DefaultOptions()`, set fields such as `opts.RemovePunctuation = true`, and pass `&opts`. A zero-valued `Options` disables all six normalization flags.
- A whitelist phrase excludes a hit only if it covers the entire hit after normalization. In the example, `微信支付` protects the first occurrence of `微信`, while `微😊信` still matches.
- `Contains(text)` returns a boolean and an error. `Scan(text)` includes overlapping hits. Both backends report the dictionary term, original text and UTF-8 byte offsets with an exclusive end.
- `Mask(text, replacement)` merges adjacent and overlapping matches. Use an empty replacement to delete them.
- `ReplaceTerms` and `ReplaceWhitelist` accept a new string slice. Pass `nil` to clear a dictionary. Invalid UTF-8 or entries that normalize to empty return an error and leave the dictionary intact.
- Reuse the matcher across calls. Methods on one matcher run serially, including `Close`. Call `Close` to free native memory. Subsequent matching or updates return `lexsift.ErrClosed`.

## Chinese word boundaries

LexSift uses a built-in table of 16,000 Chinese word frequencies to check word boundaries. No extra dictionary is required.

For a match consisting of two adjacent, unchanged common Chinese characters, LexSift compares possible word boundaries using up to four consecutive Chinese characters on each side. It skips the match only when the local segmentation strongly favors placing the two characters in different words. The same check applies to `Contains`, `Scan` and `Mask`.

| Keyword | Skipped text | Word boundaries | Matching text | `Mask(text, "*")` result |
| --- | --- | --- | --- | --- |
| `做爱` | 做爱心早餐 | 做 / 爱心 / 早餐 | 他们在做爱 | `他们在*` |
| `性交` | 一次性交付 | 一次性 / 交付 | 发生性交 | `发生*` |
| `毒品` | 消毒品牌 | 消毒 / 品牌 | 走私毒品 | `走私*` |
| `色情` | 观察颜色情况 | 观察 / 颜色 / 情况 | 色情图片 | `*图片` |

With the default settings, `色情` still matches in `色 情图片`. Text processing options govern matches with inserted spaces or emoji.

Local context can still lead to false positives and missed matches. For example, LexSift currently matches `性交` in `一次性交清学费` (pay tuition in full).

## Sensitive word dictionaries

LexSift does not include a sensitive word dictionary. Supply your own terms or consult these third-party dictionaries.

| Dictionary | Description | License |
| --- | --- | --- |
| [kirklin/go-swd](https://github.com/kirklin/go-swd/tree/main/dict) | Chinese sensitive words organized under 28 labels | Apache-2.0 |
| [konsheng/Sensitive-lexicon](https://github.com/konsheng/Sensitive-lexicon) | Collection of Chinese sensitive words across multiple categories | MIT |
| [fwwdn/sensitive-stop-words](https://github.com/fwwdn/sensitive-stop-words) | Chinese sensitive words, spam keywords and URL blacklists | Apache-2.0 |

## Build from source

Run these commands from the [main repository](https://github.com/vergil-lai/lexsift) with Rust and Go installed. After changing Rust code, rebuild the archive and use `-a` to force Go to rebuild and relink.

```sh
sh scripts/build-go.sh
CGO_ENABLED=1 go test -a ./...
rustup target add wasm32-unknown-unknown
sh scripts/build-wasm.sh
CGO_ENABLED=0 go test ./...
```
