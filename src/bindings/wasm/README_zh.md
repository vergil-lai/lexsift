# LexSift 浏览器版

[English](https://github.com/vergil-lai/lexsift/blob/main/src/bindings/wasm/README.md) | [简体中文](https://github.com/vergil-lai/lexsift/blob/main/src/bindings/wasm/README_zh.md) | [主仓库](https://github.com/vergil-lai/lexsift)

LexSift 在浏览器本地完成关键词匹配、白名单过滤和文本脱敏。可以通过 npm 使用带类型声明的 JavaScript API，也可以只下载一个 WASM 文件。

## JavaScript 和 TypeScript

```sh
npm install lexsift
# 或
pnpm install lexsift
```

每个模块只需初始化一次。词库编译后可反复使用，结束时调用 `free()` 释放匹配器。

```js
import init, { Matcher } from 'lexsift'

await init()
const matcher = new Matcher(['bad'], ['badminton'])
try {
  const text = '😀Ｂ a🎯d and badminton'
  const [hit] = matcher.scan(text)
  console.log(hit)                             // { term: 'bad', text: 'Ｂ a🎯d', start: 2, end: 8 }
  console.log(text.slice(hit.start, hit.end))  // Ｂ a🎯d
  console.log(matcher.mask(text))              // 😀* and badminton
} finally {
  matcher.free()
}
```

JavaScript 封装和独立 WASM 接口都使用 UTF-16 码元偏移，范围左闭右开。示例开头的 `😀` 占两个码元，所以命中从 `2` 开始。用 `text.slice(hit.start, hit.end)` 即可取回原文片段。

## CDN 和静态站点

将同一版本的 `lexsift.js` 和 `lexsift.wasm` 放在同一目录，把示例中的导入路径替换为 JS 文件的 URL。默认情况下，`init()` 会从模块所在目录加载 WASM 文件。构建工具改变文件位置时，使用 `init(url)` 指定地址。Vite 中可通过 `import url from 'lexsift/lexsift.wasm?url'` 获取地址。

## 只使用 WASM 文件

从 [GitHub Release](https://github.com/vergil-lai/lexsift/releases) 下载 `lexsift.wasm`，放到页面所在目录。无需额外的 JS 文件、npm 或 WASI。以下代码可直接放入 `<script type="module">`。

```js
const { instance } = await WebAssembly.instantiateStreaming(fetch('./lexsift.wasm'))
const wasm = instance.exports
function call(request) {
  const bytes = new TextEncoder().encode(JSON.stringify(request))
  const ptr = wasm.input(bytes.length)
  new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes)
  const out = wasm.run()
  const result = JSON.parse(new TextDecoder().decode(
    new Uint8Array(wasm.memory.buffer, out, wasm.output_len())
  ))
  if (result?.error) throw new Error(result.error)
  return result
}
const id = call({ op: 'new', terms: ['微信'], whitelist: ['微信支付'] })
call({ op: 'contains', id, text: '微信支付' }) // false
call({ op: 'mask', id, text: '加微😊信' }) // '加*'
call({ op: 'scan', id, text: '😀微信' }) // [{ term: '微信', text: '微信', start: 2, end: 4 }]
call({ op: 'replaceTerms', id, terms: ['广告'] })
call({ op: 'replaceWhitelist', id, whitelist: [] })
call({ op: 'free', id })
```

流式加载时，服务器需将文件类型设置为 `application/wasm`。若用户选择了本地文件，可用 `WebAssembly.instantiate(await file.arrayBuffer())` 加载。输入和输出缓冲区由 WASM 实例管理。按声明的字节数写入 UTF-8 数据，在下次调用前读取结果。内存可能增长，每次分配后都应重新获取内存视图。匹配器 ID 仅在创建它的实例中有效。请求失败时，独立接口返回含 `error` 字段的对象，JavaScript 封装则抛出异常。

## 匹配规则

创建匹配器时依次传入词库 `terms`、可选的白名单 `whitelist` 和可选的[文本处理选项](#文本处理选项) `options`。词库和白名单中的条目均按字面匹配。LexSift 不提供模糊匹配、拼音转换或词干提取。

| 方法 | 行为 |
| --- | --- |
| `contains(text)` | 找到首个通过白名单和词边界检查的命中时返回 `true`，否则返回 `false` |
| `scan(text)` | 返回所有有效命中，包括相互重叠的命中 |
| `mask(text, replacement = '*')` | 每个合并后的范围替换一次，传入空字符串可删除该范围 |
| `replaceTerms(terms)` | 替换并重新编译当前实例的整个词库 |
| `replaceWhitelist(whitelist)` | 替换并重新编译当前实例的整个白名单 |

词库和白名单可以为空。每个条目都必须是字符串，且归一化后不能为空。多个条目归一化后相同时，保留首次出现的原词。替换失败时，原来的词库和白名单仍然可用，其他实例也不受影响。

结果按起点升序排列。起点相同时，较长的范围排在前面。范围完全相同时，按词库顺序排列。同一个词映射到同一段原文时只返回一次。命中范围覆盖完整的字素簇。匹配时跳过的字符如果位于命中内部，会保留在返回的原文片段中，位于两端的则不计入范围。

### 中文词边界

LexSift 内置的 16,000 条中文词频记录用于判断词边界，无需另装词典。

当命中片段是原文中连续且未经变换的两个常用汉字时，匹配器会取左右各最多四个连续汉字做局部分词。只有当这两个字明显更可能分属不同的词时，才会跳过该次命中。`contains`、`scan` 和 `mask` 都遵循这条规则。

| 关键词 | 跳过的文本 | 词边界 | 命中的文本 | `mask(text)` 结果 |
| --- | --- | --- | --- | --- |
| `做爱` | 做爱心早餐 | 做 / 爱心 / 早餐 | 他们在做爱 | `他们在*` |
| `性交` | 一次性交付 | 一次性 / 交付 | 发生性交 | `发生*` |
| `毒品` | 消毒品牌 | 消毒 / 品牌 | 走私毒品 | `走私*` |
| `色情` | 观察颜色情况 | 观察 / 颜色 / 情况 | 色情图片 | `*图片` |

默认设置下，`色 情图片` 中的 `色情` 仍会命中。插入空格或表情的写法按文本处理选项匹配。

词边界判断依赖局部上下文，仍可能误判或漏检。例如，“一次性交清学费”目前仍会命中 `性交`。

### 敏感词库参考

LexSift 不附带敏感词库。请自行提供要匹配的词条，也可以参考以下第三方词库。

| 词库 | 说明 | 许可证 |
| --- | --- | --- |
| [kirklin/go-swd](https://github.com/kirklin/go-swd/tree/main/dict) | 按 28 个标签分类的中文敏感词库 | Apache-2.0 |
| [konsheng/Sensitive-lexicon](https://github.com/konsheng/Sensitive-lexicon) | 涵盖多种类别的中文敏感词合集 | MIT |
| [fwwdn/sensitive-stop-words](https://github.com/fwwdn/sensitive-stop-words) | 中文敏感词、垃圾信息关键词和网址黑名单 | Apache-2.0 |

### 白名单与脱敏

只有当归一化后的命中范围被**某一个**白名单短语完整包含时，该命中才会被排除。部分重叠或多个白名单范围拼接起来覆盖整个命中，都不会生效。例如，白名单中的 `badminton` 可以豁免其中的 `bad`。如果 NFKC 把 `ﬁ` 展开为 `fi`，将 `f` 加入白名单后，`i` 仍然会命中。

白名单过滤完成后，`mask()` 合并原文中重叠或相邻的命中范围。每个合并范围只替换一次，范围外的原文保持不变。

## 文本处理选项

第三个参数使用 JavaScript 对象。每个选项都可以省略，显式设置时必须使用布尔值。

| 选项                 | 默认值  | 行为                                                       |
| -------------------- | ------- | ---------------------------------------------------------- |
| `unicode_nfkc`       | `true`  | 统一字符形式（Unicode NFKC），包括全角转换、字符展开与组合 |
| `lowercase`          | `true`  | Unicode 逐码点小写转换                                     |
| `remove_whitespace`  | `true`  | 移除 Unicode 空白                                          |
| `remove_punctuation` | `false` | 移除 Unicode 标点类别字符                                  |
| `remove_symbols`     | `false` | 移除 Unicode 符号类别字符                                  |
| `remove_emoji`       | `true`  | 按原始 extended grapheme cluster 整簇移除 emoji            |

词库、白名单和正文使用相同的处理规则。归一化只用于匹配，返回的词库原词和命中的原文片段保留原始写法。

小写转换使用 Rust 的 `char::to_lowercase()`，单个字符可能展开为多个字符。它不执行 Unicode 大小写折叠、特定语言的转换或依赖上下文的映射（如希腊字母 sigma 的词尾形式），也不删除变音符。

当原文字素簇包含 Extended_Pictographic、Emoji_Presentation、Emoji_Modifier、Regional_Indicator、VS16 或组合键帽标记时，LexSift 会移除整个字素簇。该规则涵盖 ZWJ 序列、肤色修饰符、旗帜和键帽，也会移除部分 RGI 表情符号以外的字符。普通数字、`#` 和 `*` 会保留，`©`、`©︎` 和 `©️` 都会被移除。如需保留这些符号，可将 `remove_emoji` 设为 `false`。

## 从源码构建

安装 Rust 和 Cargo 后，在[主仓库](https://github.com/vergil-lai/lexsift)根目录执行以下命令。构建产物在 `target/wasm/`，最后一条命令使用 Node.js 验证两种接口。

```sh
rustup target add wasm32-unknown-unknown
sh scripts/build-wasm.sh
node tests/wasm/matcher.mjs
```
