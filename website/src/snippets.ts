import type { Config, Language } from './model'

// PHP interpolates dollar signs and uses different escapes for control bytes.
function php(value: string) {
  return '"' + value.replace(/["\\$\x00-\x1f]/g, c =>
    c < ' ' ? '\\x' + c.charCodeAt(0).toString(16).padStart(2, '0') : '\\' + c) + '"'
}

const goFields = {
  unicode_nfkc: 'UnicodeNFKC', lowercase: 'Lowercase', remove_whitespace: 'RemoveWhitespace',
  remove_emoji: 'RemoveEmoji', remove_punctuation: 'RemovePunctuation', remove_symbols: 'RemoveSymbols',
}

export function snippet(language: Language, { terms, whitelist, options, text, replacement }: Config) {
  const entries = Object.entries(options)
  const quote = (s: string) => JSON.stringify(s)
  const list = (values: string[]) => values.map(quote).join(', ')
  switch (language) {
    case 'PHP Extension':
    case 'PHP FFI':
      return `<?php
${language === 'PHP FFI' ? "require 'vendor/autoload.php';\n\n" : ''}$matcher = new LexSift\\Matcher(
    [${terms.map(php).join(', ')}],
    [${whitelist.map(php).join(', ')}],
    [
${entries.map(([key, v]) => `        '${key}' => ${v},`).join('\n')}
    ]
);
$text = ${php(text)};
print_r($matcher->scan($text));
echo $matcher->mask($text, ${php(replacement)});`
    case 'Python':
      return `from lexsift import Matcher, Options

matcher = Matcher(
    [${list(terms)}],
    whitelist=[${list(whitelist)}],
    options=Options(
${entries.map(([key,v]) => `        ${key}=${v ? 'True' : 'False'},`).join('\n')}
    ),
)
text = ${quote(text)}
for hit in matcher.scan(text):
    print(hit.term, hit.text, hit.start, hit.end)
print(matcher.mask(text, ${quote(replacement)}))`
    case 'Go':
      return `package main

import (
    "fmt"
    "github.com/vergil-lai/lexsift"
)

func main() {
    matcher, err := lexsift.NewMatcher(
        []string{${list(terms)}},
        []string{${list(whitelist)}},
        &lexsift.Options{
${entries.map(([key,v]) => `            ${goFields[key as keyof typeof goFields]}: ${v},`).join('\n')}
        },
    )
    if err != nil { panic(err) }
    defer matcher.Close()

    text := ${quote(text)}
    hits, err := matcher.Scan(text)
    if err != nil { panic(err) }
    masked, err := matcher.Mask(text, ${quote(replacement)})
    if err != nil { panic(err) }
    fmt.Println(hits, masked)
}`
    case 'JavaScript':
      return `import init, { Matcher } from 'lexsift'

await init()
const matcher = new Matcher(
  [${list(terms)}],
  [${list(whitelist)}],
  {
${entries.map(([key,v]) => `    ${key}: ${v},`).join('\n')}
  }
)
try {
  const text = ${quote(text)}
  console.log(matcher.scan(text))
  console.log(matcher.mask(text, ${quote(replacement)}))
} finally {
  matcher.free()
}`.replaceAll('<', '\\u003c')
  }
}
