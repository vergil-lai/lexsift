# LexSift 官网

在 `website/` 下使用 Node.js 22.12+ 和 npm。

```sh
npm ci
npm run dev
```

Vite 启动和构建时从 `src/page.ts` 生成英文 `index.html` 与中文 `zh.html`。根路径根据浏览器语言或用户的手动选择跳转，中文路径可直接访问。Playground 在 Web Worker 内运行 npm 锁定的 LexSift WASM，升级时同步检查五种接入示例。

## 验证

```sh
npm run build
npx playwright install chromium
npm test
```

测试使用 4173 端口预览构建产物。已安装 Chromium 时，可通过 `CHROMIUM_PATH` 指定可执行文件。

## Cloudflare Pages

- 项目根目录为 `website`，构建命令为 `npm run build`，输出目录为 `dist`。建议使用 Node.js 24。
- 在 Pages 项目的自定义域名中绑定 `lexsift.vergil.page`。保留 Pages 默认的无扩展名 HTML 路由，让 `/zh` 返回 `zh.html`。
- 发布后检查两种语言的 canonical、`/robots.txt`、`/sitemap.xml` 和 `/llms.txt`，确认 WASM 资源能加载。站点无需后端、第三方脚本或统计服务。

## 本地数据

词库、白名单、替换字符和预处理选项使用当前标签页的 `sessionStorage`。点击预设会用该预设覆盖配置，重置会清除保存的配置。待检测文本不写入存储。手动语言和主题偏好使用 `localStorage`。
