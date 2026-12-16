# LexSift Python 版

[English](README.md) | [简体中文](README_zh.md) | [主仓库](https://github.com/vergil-lai/lexsift)

LexSift 通过 Rust 原生扩展查找关键词、检测敏感词并对文本脱敏，支持 Unicode 归一化、重叠匹配和短语白名单。

## 安装

```sh
pip install lexsift
```

预编译 wheel 支持启用 GIL 的 CPython 3.10 及以上版本，覆盖 macOS、Linux glibc 和 Linux musl 的 x86-64、ARM64 架构。使用 wheel 无需安装 Rust 或额外部署 LexSift 动态库。

## 查找与脱敏

```python
from lexsift import Matcher, Options

matcher = Matcher(["微信"], whitelist=["微信支付"], options=Options(remove_punctuation=True))
text = "微信支付，加微-😊信"

assert matcher.contains(text)
for hit in matcher.scan(text):
    print(hit.term, text[hit.start:hit.end])  # 微信 微-😊信
assert matcher.mask(text, "***") == "微信支付，加***"
```

- `Matcher(terms, whitelist=None, options=None)` 接受字符串序列，编译后可以反复使用。Rust 在匹配和编译词库时会释放 GIL。
- 归一化后，只有单个白名单短语完整覆盖命中范围时，才会排除该次命中。示例中的 `微信支付` 豁免了第一处 `微信`。由于设置了 `remove_punctuation=True`，匹配时还会忽略连字符，因此 `微-😊信` 仍会命中。
- `Options()` 默认启用 `unicode_nfkc`、`lowercase`、`remove_whitespace` 和 `remove_emoji`。可设置 `remove_punctuation` 和 `remove_symbols` 来忽略标点和符号。
- `scan(text)` 返回所有命中，包括重叠项。每个 `Hit` 包含词库原词 `term`、原文片段 `text` 和 Python 字符串索引 `start`、`end`，结束位置不包含在内。
- `mask(text, replacement="*")` 合并相邻或重叠的命中区间后再替换。传入空字符串可删除命中内容。
- `replace_terms(terms)` 和 `replace_whitelist(whitelist)` 分别更新词库和白名单。传入 `[]` 可清空对应词库。如果词条归一化后为空，会抛出 `ValueError` 并保留原词库。若多个线程共用同一匹配器，请等读取结束后再更新。

## 中文词边界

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

## 敏感词库参考

LexSift 不附带敏感词库。请自行提供要匹配的词条，也可以参考以下第三方词库。

| 词库 | 说明 | 许可证 |
| --- | --- | --- |
| [kirklin/go-swd](https://github.com/kirklin/go-swd/tree/main/dict) | 按 28 个标签分类的中文敏感词库 | Apache-2.0 |
| [konsheng/Sensitive-lexicon](https://github.com/konsheng/Sensitive-lexicon) | 涵盖多种类别的中文敏感词合集 | MIT |
| [fwwdn/sensitive-stop-words](https://github.com/fwwdn/sensitive-stop-words) | 中文敏感词、垃圾信息关键词和网址黑名单 | Apache-2.0 |

## 从主仓库构建

安装 Rust 和 Python 后，在[主仓库](https://github.com/vergil-lai/lexsift)根目录运行 `python -m pip install ./src/bindings/python`。安装后运行 `python -m unittest discover -s tests/python` 验证扩展。
