<p align="center">
  <a href="https://lexsift.vergil.page/"><img src=".github/assets/lexsift.png" alt="LexSift fox logo" width="100" height="100"></a>
</p>

<h1 align="center">LexSift</h1>

<p align="center">
  <a href="https://lexsift.vergil.page/">Official website</a> ·
  <a href="README.md">English</a> ·
  <a href="README_zh.md">简体中文</a>
</p>

LexSift is a Rust library for finding keywords, detecting sensitive terms and masking text. PHP, Python, Go and browser applications share the same matching engine.

Build a matcher from your own terms and an optional phrase whitelist. Compile the lists once, reuse the matcher across texts and update either list independently. A scan returns all matches, including overlaps, with the original text and offsets.

## How matching works

### Unicode normalization and whitelists

By default, LexSift lowercases text, normalizes character width and ignores whitespace and emoji. With `bad` in your list and `badminton` on the whitelist, masking `Ｂ a🎯d and badminton` gives `* and badminton`.

### Chinese word boundaries

LexSift finds `毒品` (drugs) in `走私毒品` (smuggling drugs) but skips it where `消毒` and `品牌` meet in `消毒品牌` (disinfectant brand). For matches of two adjacent, unchanged Chinese characters, a built-in table of 16,000 Chinese word frequencies helps identify likely word boundaries. This local check can produce false positives or miss valid matches.

To split a sentence into words, see the PHP extension’s [experimental segmenter](src/bindings/php-ext/README.md#experimental-chinese-segmentation). It requires a separate build and dictionary.

## Sensitive word dictionaries

LexSift does not include a sensitive word dictionary. Supply your own terms or consult these third-party dictionaries.

| Dictionary | Description | License |
| --- | --- | --- |
| [kirklin/go-swd](https://github.com/kirklin/go-swd/tree/main/dict) | Chinese sensitive words organized under 28 labels | Apache-2.0 |
| [konsheng/Sensitive-lexicon](https://github.com/konsheng/Sensitive-lexicon) | Collection of Chinese sensitive words across multiple categories | MIT |
| [fwwdn/sensitive-stop-words](https://github.com/fwwdn/sensitive-stop-words) | Chinese sensitive words, spam keywords and URL blacklists | Apache-2.0 |

## Choose a binding

| Installation and API guides | Integration |
| --- | --- |
| [PHP extension](src/bindings/php-ext/README.md) | Install the native extension with PIE, Docker or a source build. |
| [PHP FFI](src/bindings/php-ffi/README.md) | Enable FFI and install precompiled libraries through Composer. |
| [Python](src/bindings/python/README.md) | Install a native extension with pip for CPython 3.10 or later. |
| [Go](src/bindings/go/README.md) | Use the native library with cgo on supported platforms. Other targets and `CGO_ENABLED=0` builds use embedded WebAssembly. |
| [C and C++](https://github.com/vergil-lai/lexsift/releases) | Download `lexsift-static-<target>.tar.gz` for the static library and C header. |
| [Browser WebAssembly](src/bindings/wasm/README.md) | Match text locally with a standalone WASM file or the npm package for JavaScript and TypeScript. |

[Releases and downloads](https://github.com/vergil-lai/lexsift/releases) · [PHP benchmarks](benchmarks/README.md) · [MIT license](LICENSE)
