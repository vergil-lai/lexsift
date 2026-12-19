import { readFileSync, writeFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { body, metadata } from './src/page.ts'

// Render both entry points before Vite processes their assets.
for (const zh of [false, true]) {
  const { title, description, url, schema } = metadata(zh)
  writeFileSync(zh ? 'zh.html' : 'index.html', `<!doctype html>
<html lang="${zh ? 'zh-CN' : 'en'}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${url}">
  <link rel="alternate" hreflang="en" href="${metadata(false).url}">
  <link rel="alternate" hreflang="zh" href="${metadata(true).url}">
  <link rel="alternate" hreflang="x-default" href="${metadata(false).url}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="https://lexsift.vergil.page/social.png">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/fox.svg">
  <script type="application/ld+json">${schema}</script>
  <script>
    let language = navigator.language
    try {
      document.documentElement.dataset.theme = localStorage.getItem('theme') || 'light'
      language = localStorage.getItem('language') || language
    } catch {}
    if (location.pathname === '/' && language.startsWith('zh')) {
      location.replace('/zh' + location.search + location.hash)
    }
  </script>
  <link rel="stylesheet" href="/src/style.css">
  <script type="module" src="/src/main.ts"></script>
</head>
<body>${body(zh)}</body>
</html>`)
}

export default defineConfig({
  appType: 'mpa',
  build: { rolldownOptions: { input: ['index.html', 'zh.html'] } },
  plugins: [{
    name: 'bundled-licenses',
    apply: 'build',
    generateBundle() {
      const source = ['lexsift', 'lucide', '@fontsource-variable/inter']
        .map(name => name + '\n' + readFileSync(`node_modules/${name}/LICENSE`, 'utf8')).join('\n\n')
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source })
    },
  }],
})
