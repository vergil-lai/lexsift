# LexSift PHP 扩展

[English](README.md) | [简体中文](README_zh.md) | [主仓库](https://github.com/vergil-lai/lexsift)

LexSift 是用于关键词检索和文本脱敏的 PHP 原生扩展。词库编译后可反复使用。即使匹配时忽略了空格或表情符号，也能准确返回命中的原文片段。

## 安装

```sh
pie install vergil-lai/lexsift
php --ri lexsift
```

支持 Linux 和 macOS 上的 PHP 8.1 及以上版本。编译需要配套的 PHP 头文件、`phpize`、`php-config`、支持 2024 edition 的 Rust 和 Cargo，以及 C 编译器、Clang/libclang、make 和 autoconf。应用可在 Composer 中声明依赖 `"ext-lexsift": "*"`。需要预编译库时可使用 [LexSift FFI](https://github.com/vergil-lai/lexsift-ffi)。

## 匹配与脱敏

```php
$matcher = new LexSift\Matcher(['微信'], ['微信支付']);
$matcher->contains('微信支付');   // false
$matcher->mask('加微😊信');       // 加*
$hit = $matcher->scan('加微 信')[0];
echo $hit['text'];               // 微 信
```

## 匹配规则

构造函数依次接收词库、可选的白名单和[文本处理选项](#文本处理选项)。词条按字面匹配，不进行模糊匹配、拼音转换或词干提取。

| 方法 | 行为 |
| --- | --- |
| `contains(text)` | 找到首个通过白名单和词边界检查的命中时返回 `true`，否则返回 `false` |
| `scan(text)` | 返回所有有效命中，包括相互重叠的命中 |
| `mask(text, replacement = '*')` | 每个合并后的范围替换一次，传入空字符串可删除该范围 |
| `replaceTerms(terms)` | 替换并重新编译当前实例的整个词库 |
| `replaceWhitelist(whitelist)` | 替换并重新编译当前实例的整个白名单 |

词库和白名单可以为空。每个条目都必须是字符串，且归一化后不能为空。多个条目归一化后相同时，保留首次出现的原词。替换失败时，原来的词库和白名单仍然可用，其他实例也不受影响。

### 原文与偏移量

每个命中包含词库原词 `term`、原文片段 `text` 和左闭右开的 UTF-8 字节范围 `[start, end)`。用 `substr($text, $hit['start'], $hit['end'] - $hit['start'])` 可以取回命中的原文。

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

### 输入错误

PHP 按数组遍历顺序读取值，忽略数组键。非法 UTF-8、归一化后为空的条目和未知选项键会引发 `ValueError`，类型错误会引发 `TypeError`。

## 文本处理选项

在第三个参数中传入 PHP 关联数组。每个选项都可以省略，显式设置时必须使用布尔值。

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

## 实验性中文分词

默认扩展会在匹配时检查词边界。如果需要把单行文本切分成词并返回数组，请在[主仓库](https://github.com/vergil-lai/lexsift)根目录启用 `segment-prototype` 构建 PHP 扩展。

```sh
cargo build --release --locked --features segment-prototype --target-dir target/segment-prototype
```

Linux 下加载 `target/segment-prototype/release/liblexsift.so`，macOS 下加载同目录的 `liblexsift.dylib`。另需提供 jieba 格式的 UTF-8 词典，每行一个词和一个正整数词频，中间用空白分隔。

```php
$segmenter = new LexSift\Experimental\Segmenter('/path/to/dict.txt');
echo implode(' / ', $segmenter->cut('南京市长江大桥')); // 南京市 / 长江大桥
```

分词结果取决于词典。这个原型直接处理原文，不使用匹配器的归一化选项、白名单或 HMM。示例使用的词典见[分词基准测试](https://github.com/vergil-lai/lexsift/blob/main/benchmarks/segment/README.md)。

## Docker 与源码构建

[扩展发布仓库](https://github.com/vergil-lai/lexsift-php-ext) 由主仓库的 CI 自动维护。使用官方 PHP 镜像时，先安装 Rust/Cargo 和 Clang/libclang，再通过扩展发布仓库的版本标签安装。将 `<tag>` 换成实际的 `vX.Y.Z` 标签。

```dockerfile
COPY --from=ghcr.io/mlocati/php-extension-installer:2 /usr/bin/install-php-extensions /usr/local/bin/
RUN install-php-extensions "vergil-lai/lexsift-php-ext@<tag>"
```

如果从[主仓库](https://github.com/vergil-lai/lexsift)构建，请在路径不含空格的仓库根目录运行以下命令。可参考 [Dockerfile](https://github.com/vergil-lai/lexsift/blob/main/docker/Dockerfile) 了解依赖安装和多阶段构建。

```sh
docker build -f docker/Dockerfile -t lexsift-php .
docker run --rm lexsift-php php --ri lexsift
```

```sh
sh scripts/build.sh
php -n -d extension="$PWD/target/php-build/modules/lexsift.so" --ri lexsift
```

如需使用另一套 PHP 开发工具，请同时指定这两个环境变量。

```sh
PHP_CONFIG=/path/to/php-config PHPIZE=/path/to/phpize sh scripts/build.sh
```

构建产物位于 `target/php-build/modules/lexsift.so`。如需持久启用，可执行 `make -C target/php-build install`，在目标 PHP 的配置中添加 `extension=lexsift.so`，并重启对应服务。

[性能对比](https://github.com/vergil-lai/lexsift/blob/main/benchmarks/README_zh.md) · [问题反馈](https://github.com/vergil-lai/lexsift/issues)
