# LexSift for browsers

[English](https://github.com/vergil-lai/lexsift/blob/main/src/bindings/wasm/README.md) | [简体中文](https://github.com/vergil-lai/lexsift/blob/main/src/bindings/wasm/README_zh.md) | [Main repository](https://github.com/vergil-lai/lexsift)

LexSift finds keywords, filters whitelisted phrases and masks text locally in the browser. Use the JavaScript API with bundled TypeScript declarations, or download a single WASM file.

## JavaScript and TypeScript

```sh
npm install lexsift
# or
pnpm install lexsift
```

Initialize the module once. Reuse each compiled matcher and call `free()` when you are done.

```js
import init, { Matcher } from 'lexsift'

await init()
const matcher = new Matcher(['bad'], ['badminton'])
try {
  const text = '😀Ｂ a🎯d and badminton'
  const [hit] = matcher.scan(text)
  console.log(hit)                             // { term: 'bad', text: 'Ｂ a🎯d', start: 2, end: 8 }
  console.log(text.slice(hit.start, hit.end))  // Ｂ a🎯d
  console.log(matcher.mask(text))              // 😀* and badminton
} finally {
  matcher.free()
}
```

Both the JavaScript wrapper and standalone WASM report offsets in UTF-16 code units with an exclusive end. The leading `😀` takes two units, so the match starts at `2`. Use `text.slice(hit.start, hit.end)` to recover the original text.

## CDN and static sites

Serve matching versions of `lexsift.js` and `lexsift.wasm` side by side. Replace the import path above with the URL of the JS module. By default, `init()` loads the WASM file relative to the module. If your bundler relocates assets, pass the URL to `init(url)`. With Vite, use `import url from 'lexsift/lexsift.wasm?url'`.

## Standalone WebAssembly

Download `lexsift.wasm` from a [GitHub Release](https://github.com/vergil-lai/lexsift/releases) and serve it beside your page. The binary requires no extra JavaScript files, npm or WASI. Use this example inside `<script type="module">`.

```js
const { instance } = await WebAssembly.instantiateStreaming(fetch('./lexsift.wasm'))
const wasm = instance.exports
function call(request) {
  const bytes = new TextEncoder().encode(JSON.stringify(request))
  const ptr = wasm.input(bytes.length)
  new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes)
  const out = wasm.run()
  const result = JSON.parse(new TextDecoder().decode(
    new Uint8Array(wasm.memory.buffer, out, wasm.output_len())
  ))
  if (result?.error) throw new Error(result.error)
  return result
}
const id = call({ op: 'new', terms: ['微信'], whitelist: ['微信支付'] })
call({ op: 'contains', id, text: '微信支付' }) // false
call({ op: 'mask', id, text: '加微😊信' }) // '加*'
call({ op: 'scan', id, text: '😀微信' }) // [{ term: '微信', text: '微信', start: 2, end: 4 }]
call({ op: 'replaceTerms', id, terms: ['广告'] })
call({ op: 'replaceWhitelist', id, whitelist: [] })
call({ op: 'free', id })
```

Serve the file over HTTP with MIME type `application/wasm` for streaming. For a local
file selected by the user, use `WebAssembly.instantiate(await file.arrayBuffer())`.
The instance owns the input and output buffers. Write exactly the requested number
of UTF-8 bytes, read the result before the next call, and refresh memory views after
each allocation. The matcher ID is local to this instance. Release it with `free`.
A failed request returns an object with an `error` field. The JavaScript wrapper throws an exception.

## Matching rules

The constructor accepts `terms`, an optional `whitelist`, and optional [text processing options](#text-processing-options), in that order. Terms and whitelist entries are literal strings. LexSift does not perform fuzzy matching, pinyin conversion, or stemming.

| Method | Behavior |
| --- | --- |
| `contains(text)` | Returns `true` on the first hit that passes the whitelist and word boundary checks, or `false` otherwise |
| `scan(text)` | Returns all valid hits, including overlaps |
| `mask(text, replacement = '*')` | Replaces each merged range once. An empty replacement deletes it |
| `replaceTerms(terms)` | Rebuilds this matcher's term dictionary |
| `replaceWhitelist(whitelist)` | Rebuilds this matcher's whitelist |

Empty dictionaries are valid. Entries must be strings that remain nonempty after normalization. When several entries normalize to the same string, the first spelling wins. If a replacement fails, the old dictionary remains usable. Other matchers are unaffected.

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

## Text processing options

Pass a JavaScript object as the third argument. Each setting is optional and requires a boolean value.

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

## Build from source

With Rust and Cargo installed, run these commands at the [main repository](https://github.com/vergil-lai/lexsift) root. The browser files are in `target/wasm/`. The last command uses Node.js to test both interfaces.

```sh
rustup target add wasm32-unknown-unknown
sh scripts/build-wasm.sh
node tests/wasm/matcher.mjs
```
