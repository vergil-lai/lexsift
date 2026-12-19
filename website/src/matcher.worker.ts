import init, { Matcher } from 'lexsift'
import url from 'lexsift/lexsift.wasm?url'
import type { Config } from './model'

let matcher: Matcher | undefined
let dictionary = ''
let compilation = 0

function scan({ terms, whitelist, options, text, replacement }: Config) {
  const key = JSON.stringify([terms, whitelist, options])
  if (!matcher || key !== dictionary) {
    matcher?.free()
    matcher = undefined
    const start = performance.now()
    matcher = new Matcher(terms, whitelist, options)
    compilation = performance.now() - start
    dictionary = key
  }

  const start = performance.now()
  const hits = matcher.scan(text)
  let runs = 1
  if (text.length <= 1024) {
    while (runs < 200 && performance.now() - start < 8) {
      matcher.scan(text)
      runs++
    }
  }
  const duration = (performance.now() - start) / runs
  return { hits, masked: matcher.mask(text, replacement), duration, runs, compilation }
}

export type Result = ReturnType<typeof scan>

init(url).then(() => {
  self.postMessage({ ready: true })
  self.onmessage = ({ data }: MessageEvent<{ id: number, config: Config }>) => {
    try {
      self.postMessage({ id: data.id, result: scan(data.config) })
    } catch (error) {
      self.postMessage({ id: data.id, error: String(error) })
    }
  }
}).catch(error => self.postMessage({ error: String(error) }))
