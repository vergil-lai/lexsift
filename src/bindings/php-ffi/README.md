# LexSift FFI

[English](README.md) | [简体中文](README_zh.md) | [Main repository](https://github.com/vergil-lai/lexsift)

LexSift FFI brings Rust keyword matching, phrase whitelists and text masking to PHP through precompiled shared libraries. CI generates this package from the [main repository](https://github.com/vergil-lai/lexsift), where you can find the full documentation and report issues.

## Install

```sh
composer require vergil-lai/lexsift-ffi
```

Use 64-bit PHP 8.1 or later with `ext-ffi`. The FFI backend needs permission to call `FFI::cdef()`. CLI supports this in `preload` mode. For FPM, enable FFI in the relevant PHP or pool configuration (`ffi.enable=true`).

Both backends expose `LexSift\Matcher`. If `extension_loaded('lexsift')` returns `true`, PHP uses the installed extension, including its version of the matching engine. Otherwise, Composer loads the FFI implementation.

## Match and mask

```php
require 'vendor/autoload.php';

$matcher = new LexSift\Matcher(['微信'], ['微信支付']);
$matcher->contains('微信支付');   // false
$matcher->mask('加微😊信');       // 加*
$hit = $matcher->scan('加微 信')[0];
echo $hit['text'];               // 微 信
```

## Matching rules

The constructor takes a term list, an optional whitelist and optional [text processing options](#text-processing-options). Entries are literal strings. LexSift does not perform fuzzy matching, pinyin conversion or stemming.

| Method | Behavior |
| --- | --- |
| `contains(text)` | Returns `true` on the first hit that passes the whitelist and word boundary checks, or `false` otherwise |
| `scan(text)` | Returns all valid hits, including overlaps |
| `mask(text, replacement = '*')` | Replaces each merged range once. An empty replacement deletes it |
| `replaceTerms(terms)` | Rebuilds this matcher's term dictionary |
| `replaceWhitelist(whitelist)` | Rebuilds this matcher's whitelist |

Empty dictionaries are valid. Entries must be strings that remain nonempty after normalization. When several entries normalize to the same string, the first spelling wins. If a replacement fails, the old dictionary remains usable. Other matchers are unaffected.

### Original text and offsets

Each hit includes the original dictionary entry `term`, the matched text `text` and a half-open range `[start, end)` in UTF-8 bytes. Use `substr($text, $hit['start'], $hit['end'] - $hit['start'])` to recover the original match.

Hits are sorted by start position, then longest first, then dictionary order. LexSift returns each term once per original range. Ranges cover complete grapheme clusters. Skipped characters inside a match remain in its slice, while skipped characters at the edges stay outside.

### Chinese word boundaries

LexSift uses a built-in table of 16,000 Chinese word frequencies to check word boundaries. No extra dictionary is required.

For a match consisting of two adjacent, unchanged common Chinese characters, LexSift compares possible word boundaries using up to four consecutive Chinese characters on each side. It skips the match only when the local segmentation strongly favors placing the two characters in different words. The same check applies to `contains`, `scan` and `mask`.

| Keyword | Skipped text | Word boundaries | Matching text | `mask(text)` result |
| --- | --- | --- | --- | --- |
| `做爱` | 做爱心早餐 | 做 / 爱心 / 早餐 | 他们在做爱 | `他们在*` |
| `性交` | 一次性交付 | 一次性 / 交付 | 发生性交 | `发生*` |
| `毒品` | 消毒品牌 | 消毒 / 品牌 | 走私毒品 | `走私*` |
| `色情` | 观察颜色情况 | 观察 / 颜色 / 情况 | 色情图片 | `*图片` |

With the default settings, `色情` still matches in `色 情图片`. Text processing options govern matches with inserted spaces or emoji.

Local context can still lead to false positives and missed matches. For example, LexSift currently matches `性交` in `一次性交清学费` (pay tuition in full).

### Sensitive word dictionaries

LexSift does not include a sensitive word dictionary. Supply your own terms or consult these third-party dictionaries.

| Dictionary | Description | License |
| --- | --- | --- |
| [kirklin/go-swd](https://github.com/kirklin/go-swd/tree/main/dict) | Chinese sensitive words organized under 28 labels | Apache-2.0 |
| [konsheng/Sensitive-lexicon](https://github.com/konsheng/Sensitive-lexicon) | Collection of Chinese sensitive words across multiple categories | MIT |
| [fwwdn/sensitive-stop-words](https://github.com/fwwdn/sensitive-stop-words) | Chinese sensitive words, spam keywords and URL blacklists | Apache-2.0 |

### Whitelists and masking

A single whitelist phrase must contain the entire match in normalized text. Partial overlaps and the union of multiple whitelist matches do not count. For example, `badminton` exempts `bad` inside that word. If NFKC expands `ﬁ` to `fi`, whitelisting `f` still allows a hit on `i`.

After whitelist filtering, `mask()` merges overlapping or adjacent ranges in the original text. It replaces each merged range once and preserves everything outside those ranges.

### Input errors

PHP ignores array keys and reads values in iteration order. Invalid UTF-8, empty normalized entries and unknown option keys raise `ValueError`. Type errors raise `TypeError`.

## Text processing options

Pass a PHP associative array as the third argument. Each setting is optional and requires a boolean value.

| Option | Default | Behavior |
| ------ | ------- | -------- |
| `unicode_nfkc` | `true` | Applies Unicode NFKC, including full-width conversion, expansion, and composition |
| `lowercase` | `true` | Lowercases Unicode characters code point by code point |
| `remove_whitespace` | `true` | Removes Unicode whitespace |
| `remove_punctuation` | `false` | Removes characters in Unicode punctuation categories |
| `remove_symbols` | `false` | Removes characters in Unicode symbol categories |
| `remove_emoji` | `true` | Removes whole emoji-containing extended grapheme clusters from the original text |

Dictionaries, whitelist entries, and input text always use the same processing rules. Normalization leaves the original input and the returned dictionary spelling intact.

Lowercasing uses Rust's `char::to_lowercase()`, which may expand one character into several. It does not perform Unicode case folding, locale-specific conversion, contextual mappings such as Greek final sigma, or diacritic removal.

LexSift removes an entire grapheme cluster if it contains Extended_Pictographic, Emoji_Presentation, Emoji_Modifier, Regional_Indicator, VS16, or a keycap enclosing mark. This covers ZWJ sequences, skin tones, flags, and keycaps. Plain digits, `#`, and `*` are retained. `©`, `©︎`, and `©️` are all removed. This is not limited to RGI emoji. Set `remove_emoji: false` when these symbols must be retained.

## Supported platforms

The package includes precompiled libraries for Linux x86_64/ARM64 (glibc and musl) and macOS x86_64/ARM64. No compilation is required on the target system.
Linux glibc environments require glibc >=2.36; macOS requires macOS >=11.
The `.so`/`.dylib` files are ordinary C ABI libraries, not PHP extensions, and do not need to match a PHP minor version or NTS/ZTS mode.
Unsupported platforms, missing binaries, or disabled FFI produce an exception. Matcher objects cannot be cloned or serialized.

## Testing from source

Run these commands at the main repository root without `ext-lexsift` loaded. Rebuild the shared library after changing the Rust code or the built-in frequency table. Install the Composer dependencies in `tests/php` before running Pest.

```sh
sh scripts/build-ffi.sh
cargo test --locked --no-default-features --features ffi
sh scripts/test-ffi.sh
php tests/ffi/distribution.php
php -d ffi.enable=true tests/ffi/composer-install.php
```
