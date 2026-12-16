import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const bytes = await readFile(new URL('../../target/wasm/lexsift.wasm', import.meta.url))
const { module, instance } = await WebAssembly.instantiate(bytes)
assert.deepEqual(WebAssembly.Module.imports(module), [])

// Only the downloaded binary and built-in browser APIs are required.
const wasm = instance.exports
function raw(json) {
  const input = new TextEncoder().encode(json)
  const ptr = wasm.input(input.length)
  new Uint8Array(wasm.memory.buffer, ptr, input.length).set(input)
  const output = wasm.run()
  return JSON.parse(new TextDecoder().decode(
    new Uint8Array(wasm.memory.buffer, output, wasm.output_len())
  ))
}
const id = raw('{"op":"new","terms":["微信"]}')
assert.equal(typeof id, 'number')
assert.equal(raw(JSON.stringify({ op: 'contains', id, text: '微😊信' })), true)
assert.ok(raw('{').error)
assert.equal(raw(JSON.stringify({ op: 'free', id })), null)
assert.ok(raw(JSON.stringify({ op: 'contains', id, text: '微信' })).error)

const { default: init, Matcher } = await import('../../target/wasm/lexsift.js')
assert.throws(() => new Matcher([]), /init/)
await init(bytes)
const chinese = new Matcher(['做爱'])
assert.equal(chinese.contains('我给孩子做爱心早餐'), false)
assert.deepEqual(chinese.scan('😀做爱心早餐，做爱'), [
  { term: '做爱', text: '做爱', start: 8, end: 10 },
])
assert.equal(chinese.mask('做爱心早餐，做 爱'), '做爱心早餐，*')
chinese.free()
assert.throws(() => new Matcher(['']))
assert.throws(() => new Matcher([], [], { lowercase: 1 }))
assert.throws(() => new Matcher([], [], { unknown: false }))
const matcher = new Matcher(['微信', '信', 'ab'], ['微信支付'])
const other = new Matcher(['A'], [], { lowercase: false })
assert.equal(other.contains('a'), false)
assert.equal(matcher.contains('微信支付'), false)
assert.equal(matcher.contains('Ａ B'), true)
const text = '你好😀微😊信'
assert.deepEqual(matcher.scan(text), [
  { term: '微信', text: '微😊信', start: 4, end: 8 },
  { term: '信', text: '信', start: 7, end: 8 },
])
assert.equal(matcher.mask(text), '你好😀*')
assert.equal(matcher.mask('ab微 信', ''), '')
assert.throws(() => matcher.replaceTerms([' ']))
assert.throws(() => matcher.replaceWhitelist(['']))
assert.equal(matcher.contains('微信支付'), false)
matcher.replaceWhitelist([])
assert.equal(matcher.contains('微信支付'), true)
matcher.replaceTerms(['x'])
assert.equal(matcher.contains('微信'), false)
assert.equal(matcher.contains('a'.repeat(250000) + 'x'), true)
matcher.free()
assert.throws(() => matcher.contains('x'))
assert.equal(other.contains('A'), true)
other.free()
console.log('Standalone WASM and JS Matcher tests passed')
