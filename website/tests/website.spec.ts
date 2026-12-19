import { expect, test } from '@playwright/test'

test('both locales are indexable without JS', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false })
  for (const path of ['/', '/zh']) {
    expect((await page.goto(path))?.status()).toBe(200)
    await expect(page.locator('h1')).toHaveText('LexSift')
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://lexsift.vergil.page' + path)
    await expect(page.locator('link[hreflang]')).toHaveCount(3)
    await expect(page.locator('#faq details')).toHaveCount(4)
    const schema = await page.locator('script[type="application/ld+json"]').textContent()
    expect(JSON.parse(schema!).url).toBe('https://lexsift.vergil.page' + path)
  }
})

test('Chinese browser, manual preference and mobile layout', async ({ browser }) => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 390, height: 844 } })
  await page.goto('/#playground')
  await expect(page).toHaveURL(/\/zh#playground$/)
  await expect(page.locator('.hero p')).toHaveText([
    '高性能关键词匹配与文本脱敏引擎，支持中文词边界识别，减少跨词误判。',
    '基于 Rust 构建，支持 PHP、Python、Go 和 WebAssembly。',
  ])
  await expect(page.locator('[data-preset]').first()).toHaveText('中文误判识别')
  await expect(page.locator('[data-preset]').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#terms')).toHaveValue('毒品\n色情\n做爱\n性交')
  await expect(page.locator('#text')).toHaveValue([
    '这家消毒品牌通过了检测。', '警方查获了走私毒品。',
    '观察颜色情况。', '过滤色情图片。',
    '我今天给孩子做爱心早餐。', '他们在做爱。',
    '一次性交付。', '双方发生性交。',
  ].join('\n'))
  await expect(page.locator('#result mark')).toHaveText(['毒品', '色情', '做爱', '性交'])
  await page.click('[data-view="1"]')
  await expect(page.locator('#result')).toContainText('我今天给孩子做爱心早餐。\n他们在*。\n一次性交付。\n双方发生*。')
  await page.fill('#text', '保留输入')
  await page.click('#language')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('#text')).toHaveValue('保留输入')
  await page.reload()
  await expect(page).toHaveURL(/\/#playground$/)
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})

test('real WASM scans all presets locally, including overlaps and merged masking', async ({ page }) => {
  const wasm = page.waitForResponse(response => response.url().endsWith('.wasm'))
  await page.goto('/')
  expect((await wasm).ok()).toBeTruthy()
  await expect(page.locator('[data-preset]').first()).toHaveText('Chinese word boundaries')
  await expect(page.locator('[data-preset]').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#count')).toHaveText('4')
  const requests: string[] = []
  page.on('request', request => requests.push(request.url()))
  for (const [index, value] of ['s p a m', '毒品', 'oﬃce', 'bad', 'WebAssembly'].entries()) {
    await page.click(`[data-preset="${index}"]`)
    await expect(page.locator('#result mark', { hasText: value })).toHaveCount(1)
    await expect(page.locator('#count')).toHaveText(String([3, 4, 3, 1, 4][index]))
  }
  await page.click('[data-view="2"]')
  await expect(page.locator('tbody tr')).toHaveCount(4)
  await page.click('[data-view="3"]')
  const hits = JSON.parse(await page.innerText('#result'))
  expect(hits[0]).toEqual({ term: 'webassembly', text: 'WebAssembly', start: 0, end: 11 })
  await page.click('[data-view="1"]')
  await expect(page.locator('#result')).toHaveText('* runs in a * browser.')
  await page.fill('#replacement', '')
  await expect(page.locator('#result')).toHaveText('runs in a browser.')
  await page.fill('#terms', '😀')
  await expect(page.locator('#notice')).not.toBeEmpty()
  await page.fill('#terms', 'browser')
  await expect(page.locator('#notice')).toBeEmpty()
  expect(requests).toEqual([])
})

test('a saved preset loads the latest dictionary after a refresh', async ({ page }) => {
  await page.goto('/zh')
  await page.click('[data-preset="1"]')
  await page.evaluate(() => {
    const settings = JSON.parse(sessionStorage.getItem('lexsift.settings')!)
    settings.terms = '毒品\n色情'
    sessionStorage.setItem('lexsift.settings', JSON.stringify(settings))
  })
  await page.reload()
  await expect(page.locator('#terms')).toHaveValue('毒品\n色情\n做爱\n性交')
  await expect(page.locator('#count')).toHaveText('4')
})

test('session keeps both lists, options and replacement, never the scanned text', async ({ page }) => {
  await page.goto('/zh')
  const switches = page.getByRole('switch')
  for (let i = 0; i < 6; i++) {
    expect(await switches.nth(i).isChecked()).toBe(i < 4)
    await switches.nth(i).click()
  }
  await page.fill('#terms', 'Test\n示例')
  await page.fill('#whitelist', 'Testify')
  await page.fill('#replacement', '###')
  await page.fill('#text', 'Private entry Test')
  await expect(page.locator('#count')).toHaveText('1')
  expect(await page.evaluate(() => JSON.stringify([sessionStorage,localStorage]))).not.toContain('Private entry')
  await page.reload()
  await expect(page.locator('#terms')).toHaveValue('Test\n示例')
  await expect(page.locator('#whitelist')).toHaveValue('Testify')
  await expect(page.locator('#replacement')).toHaveValue('###')
  await expect(page.locator('#text')).not.toHaveValue('Private entry Test')
  for (let i = 0; i < 6; i++) expect(await switches.nth(i).isChecked()).toBe(i >= 4)
  await page.fill('#terms', '')
  await page.reload()
  await expect(page.locator('#terms')).toHaveValue('')
  await page.click('#reset')
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
  await expect(page.locator('[data-preset][aria-pressed=true]')).toHaveText('中文误判识别')
  await expect(page.locator('#count')).toHaveText('4')
})

test('all five snippets use current values without interpreting HTML', async ({ page }) => {
  await page.goto('/')
  await page.fill('#terms', 'needle')
  await page.fill('#whitelist', 'needlework')
  await page.fill('#replacement', '$tag')
  await page.fill('#text', 'needle <b>text</b>')
  await page.click('#remove_punctuation')
  for (const lang of ['PHP Extension', 'PHP FFI', 'Go', 'Python', 'JavaScript']) {
    await page.click(`[data-lang="${lang}"]`)
    const code = await page.innerText('#code')
    expect(code).toContain('needlework')
    expect(code).toContain('$tag')
    expect(code).toMatch(/remove_?punctuation.*true/i)
    expect(code.includes('vendor/autoload.php')).toBe(lang === 'PHP FFI')
    await expect(page.locator('#code b, #result b')).toHaveCount(0)
  }
})
