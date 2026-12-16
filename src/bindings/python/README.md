# LexSift for Python

[English](https://github.com/vergil-lai/lexsift/blob/main/src/bindings/python/README.md) | [简体中文](https://github.com/vergil-lai/lexsift/blob/main/src/bindings/python/README_zh.md) | [Main repository](https://github.com/vergil-lai/lexsift)

LexSift finds keywords and masks sensitive text with a native Rust extension. The matcher supports Unicode normalization, overlapping matches and phrase whitelists.

## Install

```sh
pip install lexsift
```

The prebuilt wheels target CPython 3.10+ with the GIL on macOS and Linux (glibc and musl), for x86-64 and ARM64. They require no Rust toolchain or external LexSift library.

## Match and mask

```python
from lexsift import Matcher, Options

matcher = Matcher(["微信"], whitelist=["微信支付"], options=Options(remove_punctuation=True))
text = "微信支付，加微-😊信"

assert matcher.contains(text)
for hit in matcher.scan(text):
    print(hit.term, text[hit.start:hit.end])  # 微信 微-😊信
assert matcher.mask(text, "***") == "微信支付，加***"
```

- `Matcher(terms, whitelist=None, options=None)` compiles sequences of strings. Reuse it across texts. Rust performs matching and dictionary compilation with the GIL released.
- A whitelist phrase excludes a hit only if it covers the entire hit after normalization. In the example, `微信支付` protects the first occurrence of `微信`, while `微-😊信` still matches because `remove_punctuation=True` also ignores the hyphen.
- `Options()` enables `unicode_nfkc`, `lowercase`, `remove_whitespace` and `remove_emoji` by default. Set `remove_punctuation` or `remove_symbols` to ignore punctuation or symbols.
- `scan(text)` returns overlapping hits. Each `Hit` has a dictionary `term`, the original `text` and Python string indices `start` and `end` (exclusive).
- `mask(text, replacement="*")` merges adjacent and overlapping ranges. Pass an empty replacement to delete them.
- `replace_terms(terms)` and `replace_whitelist(whitelist)` update a dictionary. Use `[]` to clear it. Entries that normalize to an empty string raise `ValueError` and leave the previous dictionary intact. Complete any active reads before updating the same matcher.

## Chinese word boundaries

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

## Sensitive word dictionaries

LexSift does not include a sensitive word dictionary. Supply your own terms or consult these third-party dictionaries.

| Dictionary | Description | License |
| --- | --- | --- |
| [kirklin/go-swd](https://github.com/kirklin/go-swd/tree/main/dict) | Chinese sensitive words organized under 28 labels | Apache-2.0 |
| [konsheng/Sensitive-lexicon](https://github.com/konsheng/Sensitive-lexicon) | Collection of Chinese sensitive words across multiple categories | MIT |
| [fwwdn/sensitive-stop-words](https://github.com/fwwdn/sensitive-stop-words) | Chinese sensitive words, spam keywords and URL blacklists | Apache-2.0 |

## Build from source

With Rust and Python installed, run `python -m pip install ./src/bindings/python` from the [main repository](https://github.com/vergil-lai/lexsift). Run `python -m unittest discover -s tests/python` to test the installed extension.
