<p align="center">
  <a href="https://lexsift.vergil.page/zh"><img src=".github/assets/lexsift.png" alt="LexSift 狐狸标志" width="100" height="100"></a>
</p>

<h1 align="center">LexSift</h1>

<p align="center">
  <a href="https://lexsift.vergil.page/zh">官方网站</a> ·
  <a href="README.md">English</a> ·
  <a href="README_zh.md">简体中文</a>
</p>

LexSift 是一个用 Rust 编写的文本匹配库，适用于关键词检索、敏感词检测和文本脱敏。PHP、Python、Go 和浏览器端共用同一个匹配引擎。

用自己的词库和可选的短语白名单创建匹配器，编译一次就能反复使用。词库和白名单可分别更新。扫描会返回所有命中，包括相互重叠的词条，并保留每个命中的原文片段和位置。

## 匹配示例

### Unicode 归一化与白名单

LexSift 默认将文本转为小写，统一全半角，忽略空白和表情符号。词库包含 `bad`、白名单包含 `badminton` 时，`Ｂ a🎯d and badminton` 的脱敏结果是 `* and badminton`。

### 中文词边界

LexSift 内置的 16,000 条中文词频记录用于判断词边界。当匹配到原文中连续且未经变换的两个汉字时，引擎会根据词频做局部分词。例如，检索 `毒品` 时会命中“走私毒品”，跳过“消毒品牌”中分属“消毒”和“品牌”的两个字。仅凭局部上下文仍可能误判或漏检。

要把整句切分成词，可以单独构建 PHP 扩展并提供词典，详见[实验性中文分词](src/bindings/php-ext/README_zh.md#实验性中文分词)。

## 敏感词库参考

LexSift 不附带敏感词库。请自行提供要匹配的词条，也可以参考以下第三方词库。

| 词库 | 说明 | 许可证 |
| --- | --- | --- |
| [kirklin/go-swd](https://github.com/kirklin/go-swd/tree/main/dict) | 按 28 个标签分类的中文敏感词库 | Apache-2.0 |
| [konsheng/Sensitive-lexicon](https://github.com/konsheng/Sensitive-lexicon) | 涵盖多种类别的中文敏感词合集 | MIT |
| [fwwdn/sensitive-stop-words](https://github.com/fwwdn/sensitive-stop-words) | 中文敏感词、垃圾信息关键词和网址黑名单 | Apache-2.0 |

## 选择接入方式

| 安装与使用指南 | 适用场景 |
| --- | --- |
| [PHP 扩展](src/bindings/php-ext/README_zh.md) | 可通过 PIE、Docker 或源码构建安装 PHP 原生扩展。 |
| [PHP FFI](src/bindings/php-ffi/README_zh.md) | 已启用 FFI，希望通过 Composer 使用预编译动态库。 |
| [Python](src/bindings/python/README_zh.md) | 在 CPython 3.10 及以上版本中通过 pip 安装原生扩展。 |
| [Go](src/bindings/go/README_zh.md) | 支持的平台启用 cgo 时使用原生库，其他平台或 `CGO_ENABLED=0` 时使用内嵌 WASM。 |
| [C / C++](https://github.com/vergil-lai/lexsift/releases) | 下载对应平台的 `lexsift-static-<target>.tar.gz`，内含静态库和 C 头文件。 |
| [浏览器 WebAssembly](src/bindings/wasm/README_zh.md) | 在浏览器本地处理文本，可单独使用 WASM 文件，也可通过 npm 接入 JavaScript 或 TypeScript 项目。 |

[版本与下载](https://github.com/vergil-lai/lexsift/releases) · [PHP 性能对比](benchmarks/README_zh.md) · [MIT 许可证](LICENSE)
