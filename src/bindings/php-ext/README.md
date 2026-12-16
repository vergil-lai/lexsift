# LexSift for PHP

[English](README.md) | [简体中文](README_zh.md) | [Main repository](https://github.com/vergil-lai/lexsift)

LexSift is a native PHP extension for finding and masking keywords. It compiles your dictionary once and reports matches in the original text, even when words contain extra spaces or emoji.

## Install

```sh
pie install vergil-lai/lexsift
php --ri lexsift
```

Use PHP 8.1 or later on Linux or macOS. Building requires matching PHP headers, `phpize`, `php-config`, Rust with Cargo and 2024 edition support, a C compiler, Clang/libclang, make and autoconf. Applications can require `"ext-lexsift": "*"` in Composer. For precompiled libraries, see [LexSift FFI](https://github.com/vergil-lai/lexsift-ffi).

## Match and mask

```php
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

## Experimental Chinese segmentation

The default extension checks word boundaries during matching. To return a list of words for a line of text, build the PHP extension from the [main repository](https://github.com/vergil-lai/lexsift) with the `segment-prototype` feature.

```sh
cargo build --release --locked --features segment-prototype --target-dir target/segment-prototype
```

Load `target/segment-prototype/release/liblexsift.so` on Linux or `liblexsift.dylib` in the same directory on macOS. Use a jieba-format UTF-8 dictionary with a word and a positive integer frequency per line, separated by whitespace.

```php
$segmenter = new LexSift\Experimental\Segmenter('/path/to/dict.txt');
echo implode(' / ', $segmenter->cut('南京市长江大桥')); // 南京市 / 长江大桥
```

Results depend on the dictionary. This prototype works on the original text without matcher normalization, whitelists or HMM. See the [segmentation benchmark](https://github.com/vergil-lai/lexsift/blob/main/benchmarks/segment/README.md) for the dictionary used in this example.

## Docker and source builds

CI maintains the [extension distribution](https://github.com/vergil-lai/lexsift-php-ext). In an official PHP image, install Rust/Cargo and Clang/libclang first. Replace `<tag>` with a published `vX.Y.Z` tag from the extension distribution.

```dockerfile
COPY --from=ghcr.io/mlocati/php-extension-installer:2 /usr/bin/install-php-extensions /usr/local/bin/
RUN install-php-extensions "vergil-lai/lexsift-php-ext@<tag>"
```

To build from the [main repository](https://github.com/vergil-lai/lexsift), run the commands below at its root in a path without spaces. See the [Dockerfile](https://github.com/vergil-lai/lexsift/blob/main/docker/Dockerfile) for a multi-stage build.

```sh
docker build -f docker/Dockerfile -t lexsift-php .
docker run --rm lexsift-php php --ri lexsift
```

```sh
sh scripts/build.sh
php -n -d extension="$PWD/target/php-build/modules/lexsift.so" --ri lexsift
```

To select another PHP development toolchain, set both variables.

```sh
PHP_CONFIG=/path/to/php-config PHPIZE=/path/to/phpize sh scripts/build.sh
```

The extension is built at `target/php-build/modules/lexsift.so`. To enable it persistently, run `make -C target/php-build install`, add `extension=lexsift.so` to the target PHP configuration, and restart the relevant service.

[Benchmarks](https://github.com/vergil-lai/lexsift/blob/main/benchmarks/README.md) · [Issue tracker](https://github.com/vergil-lai/lexsift/issues)
