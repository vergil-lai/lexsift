const encoder = new TextEncoder()
const decoder = new TextDecoder()
let wasm
let loading

async function load(source) {
  const bytes = source instanceof ArrayBuffer || ArrayBuffer.isView(source)
    ? source
    : await (await fetch(source)).arrayBuffer()
  const { instance } = await WebAssembly.instantiate(bytes)
  wasm = instance.exports
}

export default function init(source = new URL('./lexsift.wasm', import.meta.url)) {
  loading ??= load(source).catch(error => {
    loading = undefined
    throw error
  })
  return loading
}

function call(request) {
  if (!wasm) throw new Error('Call await init() before creating a Matcher')
  const bytes = encoder.encode(JSON.stringify(request))
  const ptr = wasm.input(bytes.length)
  new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes)
  // run() can grow memory and detach the input view.
  const output = wasm.run()
  const result = JSON.parse(decoder.decode(
    new Uint8Array(wasm.memory.buffer, output, wasm.output_len())
  ))
  if (result?.error) throw new Error(result.error)
  return result
}

export class Matcher {
  #id

  constructor(terms, whitelist = [], options = {}) {
    this.#id = call({ op: 'new', terms, whitelist, options })
  }

  contains(text) {
    return call({ op: 'contains', id: this.#id, text })
  }

  scan(text) {
    return call({ op: 'scan', id: this.#id, text })
  }

  mask(text, replacement = '*') {
    return call({ op: 'mask', id: this.#id, text, replacement })
  }

  replaceTerms(terms) {
    call({ op: 'replaceTerms', id: this.#id, terms })
  }

  replaceWhitelist(whitelist) {
    call({ op: 'replaceWhitelist', id: this.#id, whitelist })
  }

  free() {
    call({ op: 'free', id: this.#id })
  }
}
