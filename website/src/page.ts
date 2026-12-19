import {
  Activity, ArrowRight, ArrowUpRight, Check, ChevronDown, CodeXml, Copy, Globe,
  LockKeyhole, Moon, RotateCcw, ScanText, SlidersHorizontal, SquareTerminal, Sun,
  type IconNode,
} from 'lucide'
import { defaults, languages, scenarios } from './model.ts'

const repo = 'https://github.com/vergil-lai/lexsift'
export function metadata(zh: boolean) {
  const title = zh ? 'LexSift 关键词匹配与敏感词过滤工具 | WASM 在线体验'
    : 'LexSift | Keyword Matching and Text Masking in Rust & WASM'
  const description = zh
    ? 'LexSift 是用 Rust 编写的关键词匹配与文本脱敏库。在线体验中文词界识别、Unicode 规范化和白名单过滤。词库和文本仅在浏览器本地处理，支持生成 PHP、Python、Go 和 JavaScript 接入代码。'
    : 'LexSift is a Rust library for keyword matching and text masking. Test Chinese word boundaries, Unicode and whitelists locally with WebAssembly.'
  const url = 'https://lexsift.vergil.page/' + (zh ? 'zh' : '')
  const schema = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'SoftwareSourceCode',
    name: 'LexSift', url, description, inLanguage: zh ? 'zh-CN' : 'en',
    codeRepository: repo, programmingLanguage: 'Rust', license: repo + '/blob/main/LICENSE',
  })
  return { title, description, url, schema }
}

function icon(nodes: IconNode) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${nodes.map(([tag, attributes]) =>
    `<${tag} ${Object.entries(attributes).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('')}</svg>`
}

const github = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5a12 12 0 0 0-3.8 23.39c.6.11.82-.26.82-.58v-2.24c-3.34.72-4.04-1.42-4.04-1.42-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49.99.1-.78.42-1.3.76-1.6-2.66-.3-5.46-1.34-5.46-5.94 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.33 3.3 1.23a11.5 11.5 0 0 1 6 0c2.3-1.56 3.31-1.23 3.31-1.23.66 1.66.25 2.88.12 3.18a4.61 4.61 0 0 1 1.24 3.22c0 4.61-2.8 5.63-5.48 5.93.43.37.81 1.1.81 2.22v3.3c0 .32.22.7.83.58A12 12 0 0 0 12 .5Z"/></svg>`

export function body(zh: boolean) {
  const t = (en: string, cn: string) => zh ? cn : en
  const playground = t('Playground', '在线体验')
  // Keep sessionStorage preset IDs independent of button order.
  const [noise, boundaries, ...others] = scenarios(zh).map((s, i) =>
    `<button data-preset="${i}">${s.name}</button>`)
  const integration = t('Integration', '接入示例')
  const faq = t('FAQ', '常见问题')
  const optionLabels: Record<keyof typeof defaults, string> = {
    unicode_nfkc: t('Unicode NFKC', 'Unicode NFKC 规范化'),
    lowercase: t('Ignore case', '忽略大小写'),
    remove_whitespace: t('Ignore whitespace', '忽略空白字符'),
    remove_emoji: t('Ignore emoji', '忽略 Emoji'),
    remove_punctuation: t('Ignore punctuation', '忽略标点符号'),
    remove_symbols: t('Ignore symbols', '忽略特殊符号'),
  }
  const questions = [
    [t('What is LexSift?', 'LexSift 是什么？'),
      t('LexSift is a Rust library for finding keywords and masking sensitive text. Supply your own keywords and optional whitelist. PHP, Python, Go and JavaScript share the same matching engine.',
        'LexSift 是用 Rust 编写的关键词匹配和文本脱敏库。你可以自备关键词，按需设置白名单。PHP、Python、Go 和 JavaScript 共用同一个匹配引擎。')],
    [t('Does the playground upload my text?', '在线体验会上传我的数据吗？'),
      t('No. WebAssembly compiles both lists and scans text locally. Keywords, whitelist, replacement and preprocessing settings stay in this tab’s sessionStorage across reloads. Reset clears those settings. The playground never stores your input text.',
        '不会。浏览器通过 WebAssembly 在本地编译词库、匹配和脱敏。关键词、白名单、替换字符和预处理选项保存在当前标签页的 sessionStorage 中，刷新后自动恢复，点击重置即可清除。待检测文本不会写入存储。')],
    [t('How does LexSift avoid false positives in Chinese?', 'LexSift 如何减少中文误判？'),
      t('For two adjacent, unchanged Chinese characters, LexSift checks nearby word boundaries against a built-in table of 16,000 word frequencies. It finds 毒品 in 走私毒品 but skips the boundary between 消毒 and 品牌 in 消毒品牌. Context can still cause missed or unwanted matches.',
        '对于相邻且未经改写的两个常用汉字，LexSift 会用内置的 16,000 条中文词频判断附近的词界。例如，“走私毒品”会命中“毒品”，而“消毒品牌”会按“消毒”和“品牌”分开。局部上下文仍可能导致误判或漏判。')],
    [t('How do whitelists and overlapping matches work?', '白名单和重叠关键词如何处理？'),
      t('A single normalized whitelist phrase must cover the entire match. For example, whitelisting “badminton” exempts “bad” in that word. scan() lists all remaining hits, including overlaps. mask() replaces each group of overlapping or adjacent hits once.',
        '规范化后，一条白名单短语必须完整覆盖命中范围。例如，将“微信支付”加入白名单，仍可匹配单独出现的“微信”。scan() 返回所有有效命中，包括重叠项。mask() 会合并相邻或重叠的范围，每组只替换一次。')],
  ]
  const copy = `<button class="copy" aria-label="${t('Copy', '复制')}" title="${t('Copy', '复制')}">${icon(Copy)}${icon(Check)}</button>`
  const brand = `<a class="brand" href="#overview"><img width="36" height="36" src="/fox.svg" alt="">LexSift</a>`
  return `<header id="overview">
    <div class="wrap bar">
      ${brand}
      <nav>
        <a href="#overview">${t('Overview', '首页')}</a>
        <a href="#playground">${playground}</a>
        <a href="#integration">${integration}</a>
        <a href="#faq">${faq}</a>
      </nav>
      <div class="tools">
        <a id="language" href="${zh ? '/' : '/zh'}" hreflang="${zh ? 'en' : 'zh'}">${icon(Globe)}${t('中文', 'English')}</a>
        <button id="theme" aria-label="${t('Toggle dark mode', '切换深色模式')}">${icon(Moon)}${icon(Sun)}</button>
        <a href="${repo}" aria-label="GitHub">${github}</a>
      </div>
    </div>
  </header>
  <main>
    <section class="hero">
      <div class="wrap">
        <h1>LexSift<span aria-hidden="true"></span></h1>
        <p>${t('High-performance keyword matching and text masking. LexSift detects Chinese word boundaries to reduce false positives across words.', '高性能关键词匹配与文本脱敏引擎，<span>支持中文词边界识别，减少跨词误判。</span>')}</p>
        <p>${t('Built in Rust with support for PHP, Python, Go and WebAssembly.', '基于 Rust 构建，支持 <span>PHP、Python、Go 和 WebAssembly。</span>')}</p>
        <div class="actions">
          <a class="primary" href="#playground">${t('Try Playground', '在线体验')} ${icon(ArrowRight)}</a>
          <a href="${repo}">${github} GitHub ${icon(ArrowUpRight)}</a>
        </div>
        <div class="privacy">${icon(LockKeyhole)}${t('100% Client-side. No data leaves your browser.', '所有匹配均在浏览器本地完成，无需上传文本或词库。')}</div>
      </div>
    </section>
    <section class="wrap" id="playground">
      <div class="heading">
        <h2>${icon(SquareTerminal)}${playground}</h2>
        <span id="status" role="status">${t('Loading WASM…', '加载 WASM…')}</span>
      </div>
      <div class="presets">
        <span>${t('Presets', '预设场景')}</span>
        ${boundaries}${noise}${others.join('')}
        <button id="reset">${icon(RotateCcw)}${t('Reset', '重置')}</button>
      </div>
      <p id="storage-warning" role="alert" hidden>${t('Browser storage unavailable. Changes may be lost on reload.', '浏览器存储不可用，刷新后可能丢失配置。')}</p>
      <div class="workspace">
        <section class="panel settings">
          <h3>${icon(SlidersHorizontal)}${t('Configuration', '匹配配置')}</h3>
          <div class="lists">
            <label>${t('Keywords', '关键词列表')}<textarea id="terms" placeholder="${t('One per line', '每行一个词')}" spellcheck="false"></textarea></label>
            <label>${t('Whitelist', '白名单')}<textarea id="whitelist" placeholder="${t('One per line', '每行一个词')}" spellcheck="false"></textarea></label>
          </div>
          <div class="hint">${t('One entry per line in each list.', '关键词和白名单均为每行一个词。')}</div>
          <label class="replace">${t('Replacement', '替换字符')}<input id="replacement" type="text" spellcheck="false"></label>
          <h4>${t('Text preprocessing', '文本预处理')}</h4>
          <div class="options">
            ${Object.entries(optionLabels).map(([key,label]) => `<label><input type="checkbox" role="switch" id="${key}">${label}</label>`).join('')}
          </div>
        </section>
        <section class="panel editor">
          <h3><label for="text">${icon(ScanText)}${t('Input text', '待检测文本')}</label><span id="length"></span></h3>
          <textarea id="text" spellcheck="false" placeholder="${t('Enter text to scan…', '输入待检测文本…')}"></textarea>
          <div class="tabs" id="views">
            ${[t('Matches','匹配结果'), t('Masked','脱敏结果'), t('Details','详细结果'), 'JSON'].map((label,i) => `<button data-view="${i}">${label}${i === 0 ? '<b id="count"></b>' : ''}</button>`).join('')}
            ${copy}
          </div>
          <div id="result" tabindex="0"></div>
          <div id="notice" role="alert"></div>
        </section>
      </div>
      <section class="panel performance">
        <h3>${icon(Activity)}${t('Performance', '性能数据')}<small id="sample"></small></h3>
        <dl>${[t('Keywords','词库数量'),t('Compilation','词库编译耗时'),t('Text length','文本长度'),t('Scan time','匹配耗时'),t('Hits','命中数量')].map(label => `<div><dt>${label}</dt><dd>—</dd></div>`).join('')}</dl>
      </section>
    </section>
    <section class="wrap" id="integration">
      <h2>${icon(CodeXml)}${integration}</h2>
      <p>${t('Use your current playground inputs and settings in your project.', '代码会同步使用上方的词库、白名单、待检测文本和预处理选项。')}</p>
      <div class="panel">
        <div class="tabs" id="languages">${languages.map(lang=>`<button data-lang="${lang}">${lang}</button>`).join('')}</div>
        <div class="command"><code id="install"></code>${copy}</div>
        <div class="snippet"><pre><code id="code"></code></pre>${copy}</div>
      </div>
    </section>
    <section class="wrap" id="faq">
      <h2>${faq}</h2>
      ${questions.map(([q,a])=>`<details><summary>${q}${icon(ChevronDown)}</summary><p>${a}</p></details>`).join('')}
    </section>
  </main>
  <footer><div class="wrap">${brand}<a href="${repo}/blob/main/LICENSE">MIT License</a><a href="${repo}/tree/main/src/bindings">${t('Documentation','接入文档')} ${icon(ArrowUpRight)}</a></div></footer>`
}
