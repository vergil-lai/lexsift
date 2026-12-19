import type { Hit } from 'lexsift'
import { defaults, installs, scenarios, type Config, type Language } from './model'
import { body, metadata } from './page'
import { snippet } from './snippets'
import type { Result } from './matcher.worker'

const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!
const field = (id: string) => document.getElementById(id) as HTMLInputElement
const keys = Object.keys(defaults) as (keyof typeof defaults)[]
const lines = (id: string) => field(id).value.split('\n').filter(s => s.trim())
let zh = document.documentElement.lang === 'zh-CN'
const t = (en: string, cn: string) => zh ? cn : en
let view = 0
let language: Language = 'JavaScript'
const defaultPreset = 1 // Chinese word boundaries
let preset = defaultPreset
let result: Result | undefined
let config: Config
let ready = false
let failed = false
let revision = 0
let timer: number

function select(key: string, selected: string) {
  document.querySelectorAll<HTMLElement>(`[data-${key}]`).forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset[key] === selected))
  })
}

function showSnippet() {
  select('lang', language)
  $('#install').textContent = installs[language]
  $('#code').textContent = snippet(language, config)
}

function highlight(container: HTMLElement, text: string, hits: Hit[]) {
  let offset = 0
  for (const hit of hits) {
    if (hit.end <= offset) continue
    if (hit.start > offset) container.append(text.slice(offset, hit.start))
    const mark = document.createElement('mark')
    mark.textContent = text.slice(Math.max(hit.start, offset), hit.end)
    mark.title = hit.term
    container.append(mark)
    offset = hit.end
  }
  container.append(text.slice(offset))
}

function showDetails(container: HTMLElement, hits: Hit[]) {
  const table = document.createElement('table')
  const head = table.createTHead().insertRow()
  for (const name of [t('Keyword','关键词'), t('Matched text','命中文本'), t('Start','起点'), t('End','终点')]) {
    const th = document.createElement('th')
    th.textContent = name
    head.append(th)
  }
  const tbody = table.createTBody()
  for (const hit of hits) {
    const row = tbody.insertRow()
    for (const value of [hit.term, hit.text, hit.start, hit.end]) row.insertCell().textContent = String(value)
  }
  container.append(table, t('UTF-16 offsets, end exclusive.', '位置按 UTF-16 计数，不含终点。'))
}

function showView() {
  select('view', String(view))
  const box = $('#result')
  box.replaceChildren()
  box.scrollTop = 0
  box.classList.toggle('json', view === 3)
  $('#views .copy').toggleAttribute('disabled', !result)
  if (!result) return
  const { hits, masked } = result
  if (view === 0) highlight(box, config.text, hits)
  if (view === 1) box.textContent = masked
  if (view === 2) {
    if (hits.length) showDetails(box, hits)
    else box.textContent = t('No matches', '无匹配')
  }
  if (view === 3) box.textContent = JSON.stringify(hits, null, 2)
}

const ms = (n: number) => n < 0.001 ? '<0.001 ms' : n.toFixed(3) + ' ms'
function display(error = '') {
  const length = Array.from(config.text).length
  $('#length').textContent = length + t(' characters', ' 个字符')
  $('#count').textContent = String(result?.hits.length ?? '–')
  const status = $('#status')
  status.classList.toggle('ready', ready)
  status.textContent = failed ? t('WASM unavailable','WASM 不可用')
    : ready ? t('WASM running locally', 'WASM 本地运行中') : t('Loading WASM…', '加载 WASM…')
  $('#notice').textContent = error ? (failed ? t('Could not load WASM. Reload to retry.', 'WASM 加载失败，请刷新重试。')
    : t('Check your lists. Entries must remain nonempty after preprocessing.', '请检查词库和白名单，预处理后词条不能为空。')) + ' ' + error : ''
  $('#sample').textContent = result ? t(
    `WASM in this browser · Scan average over ${result.runs} run(s)`,
    `当前浏览器 WASM 实测 · 匹配耗时为 ${result.runs} 次平均值`) : ''
  const values = [config.terms.length, result ? ms(result.compilation) : '—', length,
    result ? ms(result.duration) : '—', result?.hits.length ?? '—']
  document.querySelectorAll('dd').forEach((el,i) => el.textContent = String(values[i]))
  showView()
}

const worker = new Worker(new URL('./matcher.worker.ts', import.meta.url), { type: 'module' })
function run() {
  if (ready) worker.postMessage({ id: revision, config })
}
worker.onmessage = ({ data }) => {
  if (data.ready) {
    ready = true
    clearTimeout(timer)
    run()
  } else if (data.id === revision || data.id === undefined) {
    failed = !ready
    result = data.result
    display(data.error)
  }
}
worker.onerror = () => {
  failed = true
  ready = false
  result = undefined
  display('Worker')
}

function update() {
  const options: Config['options'] = { ...defaults }
  for (const key of keys) options[key] = field(key).checked
  config = { options, terms: lines('terms'), whitelist: lines('whitelist'),
    text: field('text').value, replacement: field('replacement').value }
  revision++
  select('preset', String(preset))
  showSnippet()
  clearTimeout(timer)
  timer = window.setTimeout(run, 85)
}

const storageKey = 'lexsift.settings'
function saveSettings() {
  const { options, replacement } = config
  const terms = field('terms').value
  const whitelist = field('whitelist').value
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ terms, whitelist, options, replacement, preset }))
    $('#storage-warning').hidden = true
  } catch {
    $('#storage-warning').hidden = false
  }
}

function restoreSettings() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null')
    if (!saved) return
    if (scenarios(zh)[saved.preset]) return load(saved.preset)
    preset = saved.preset
    field('terms').value = saved.terms
    field('whitelist').value = saved.whitelist
    field('replacement').value = saved.replacement
    for (const key of keys) field(key).checked = saved.options[key]
    update()
  } catch {
    $('#storage-warning').hidden = false
  }
}

function load(index: number) {
  preset = index
  const scenario = scenarios(zh)[index]
  field('terms').value = scenario.terms
  field('whitelist').value = scenario.whitelist
  field('text').value = scenario.text
  field('replacement').value = '*'
  for (const key of keys) field(key).checked = defaults[key]
  view = 0
  update()
}

function prefer(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* Storage may be disabled. */ }
}

function changeLanguage() {
  const terms = field('terms').value
  const whitelist = field('whitelist').value
  zh = location.pathname === '/zh'
  prefer('language', zh ? 'zh' : 'en')
  const meta = metadata(zh)
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  document.title = meta.title
  $('link[rel=canonical]').setAttribute('href', meta.url)
  $('meta[name=description]').setAttribute('content', meta.description)
  for (const key of ['title', 'description', 'url'] as const) {
    $(`meta[property="og:${key}"]`).setAttribute('content', meta[key])
  }
  $('script[type="application/ld+json"]').textContent = meta.schema
  document.body.innerHTML = body(zh)
  field('terms').value = terms
  field('whitelist').value = whitelist
  field('text').value = config.text
  field('replacement').value = config.replacement
  for (const key of keys) field(key).checked = config.options[key]
  update()
  display()
  bindInputs()
}

async function copy(button: HTMLElement) {
  const source = button.closest('.command') ? '#install' : button.closest('.snippet') ? '#code' : '#result'
  try {
    await navigator.clipboard.writeText($(source).innerText)
    button.classList.add('copied')
    setTimeout(() => button.classList.remove('copied'), 1500)
  } catch {
    window.getSelection()?.selectAllChildren($(source))
  }
}

function bindInputs() {
  $('.workspace').addEventListener('input', event => {
    const settingsChanged = event.target !== field('text')
    if (settingsChanged) preset = -1
    update()
    if (settingsChanged) saveSettings()
  })
}

document.addEventListener('click', event => {
  const button = (event.target as Element).closest('button,a')
  if (!(button instanceof HTMLElement)) return
  const data = button.dataset
  if (button.id === 'language' && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
    event.preventDefault()
    history.pushState(null, '', button.getAttribute('href') + location.hash)
    changeLanguage()
  } else if (button.id === 'theme') {
    const root = document.documentElement
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
    prefer('theme', root.dataset.theme)
  } else if (button.id === 'reset') {
    load(defaultPreset)
    try { sessionStorage.removeItem(storageKey) } catch { /* Storage disabled */ }
  } else if (data.preset) {
    load(Number(data.preset))
    saveSettings()
  } else if (data.view) {
    view = Number(data.view)
    showView()
  } else if (data.lang) {
    language = data.lang as Language
    showSnippet()
  } else if (button.classList.contains('copy')) void copy(button)
})
window.addEventListener('popstate', () => {
  if (zh !== (location.pathname === '/zh')) changeLanguage()
})
bindInputs()
load(defaultPreset)
restoreSettings()
display()
