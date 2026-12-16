export default function init(source?: string | URL | BufferSource): Promise<void>

export interface Options {
  unicode_nfkc?: boolean
  lowercase?: boolean
  remove_whitespace?: boolean
  remove_punctuation?: boolean
  remove_symbols?: boolean
  remove_emoji?: boolean
}

export interface Hit {
  term: string
  text: string
  /** Inclusive UTF-16 offset in the original string. */
  start: number
  /** Exclusive UTF-16 offset in the original string. */
  end: number
}

export class Matcher {
  constructor(terms: string[], whitelist?: string[], options?: Options)
  contains(text: string): boolean
  scan(text: string): Hit[]
  mask(text: string, replacement?: string): string
  replaceTerms(terms: string[]): void
  replaceWhitelist(whitelist: string[]): void
  free(): void
}
