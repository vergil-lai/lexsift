# Lexsift 中文分词实验（关闭 HMM）

默认构建保持原有 API。启用 `segment-prototype` 后，PHP 可以通过 `new LexSift\Experimental\Segmenter($dictPath)` 加载 jieba 格式的词频文件，再调用 `cut($text)`。这是用于对照的单行中文精确分词原型。

## 2026-11-23 实测

30 条单行文本逐词、逐顺序比较，30 条一致，每遍 286 个 token。其中「南京市长江大桥」切为「南京市 / 长江大桥」，「研究生命起源」切为「研究 / 生命 / 起源」。这些数据衡量与指定版本的一致性。语料没有人工标注，无法据此推算中文分词准确率。

| 五次独立进程的中位数 | jieba-php | Lexsift 原型 |
|---|---:|---:|
| 实例初始化 | 266.1 ms | 926.0 ms |
| 热态吞吐 | 54,078 句/s | 395,950 句/s |
| 60,000 句热态耗时 | 1.110 s | 0.152 s |
| 进程峰值 RSS | 341.89 MiB | 150.28 MiB |

原型在这组短句上热态吞吐约为 7.32 倍，进程峰值 RSS 低约 56%。jieba-php 复用了上游预编译 Trie 和已生成的词频缓存，原型每次从文本重新构建自动机，初始化多用约 660 ms。这组数字覆盖两侧的 PHP 调用和 token 数组返回，也包含语言实现、缓存、词性数据处理等差异。

| 轮次 | jieba 初始化 ms | Lexsift 初始化 ms | jieba 句/s | Lexsift 句/s | jieba 峰值 MiB | Lexsift 峰值 MiB |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 266.1 | 1086.7 | 54078 | 393617 | 341.95 | 149.89 |
| 2 | 268.1 | 915.6 | 54707 | 395950 | 341.81 | 152.03 |
| 3 | 265.0 | 929.0 | 54516 | 397826 | 341.73 | 150.31 |
| 4 | 263.6 | 926.0 | 53532 | 394968 | 341.89 | 149.86 |
| 5 | 315.9 | 924.7 | 51878 | 398591 | 342.02 | 150.28 |

## 方法与边界

- 环境为 macOS 27.2.1 arm64、PHP CLI 8.5.12 NTS、Rust 1.96.1 release，Lexsift 基线为 `2e038c0`。两个后端分别在 `php -n` 新进程内运行，五轮交替先后顺序。扩展仅在原型进程加载。
- 两侧均用上游默认 `src/dict/dict.txt`，SHA-256 为 `0504f2fc6ea143d246ee3aeda4bd8a5e977e366f3d0fb30dcaab1e72dcc6d59b`。jieba-php 固定为 `052abb73f5f94267efd455ce5384b1c8bdd09ae2`，调用 `Jieba::cut($text, false, ['HMM' => false])`。
- 初始化计时从 PHP 已启动、语料已读取后开始，包含 jieba 类文件加载和词典初始化，或原型构造。先用独立进程生成 jieba 词频缓存。每个计时进程预热整批一次，再对同一批文本循环 2,000 次。这个设置允许复用 jieba 的 DAG 缓存，测量重复输入。RSS 来自操作系统 `wait4`，覆盖初始化和分词的整个进程寿命。
- 语料包含歧义地名、繁简中文、业务短句、中英混排、标点和生僻字。原型复用 Lexsift 的 AC 编译配置，直接枚举原始 UTF-8 上的重叠候选，不启用敏感词匹配的归一化或白名单。路径按词频打分，无候选时按单字回退。分块和英文拼接参照上游默认中文模式。
- 本轮仅验证单行输入，采用上游默认字符范围和标点集合。例如「𠮷野家🙂新品上市！」两侧都输出「野 / 家 / 新品 / 上市 / ！」。本轮没有测量多行文本、长文负载或生产请求分布。

## 复现

从 Lexsift 根目录运行。需要 Rust、Python 3.10+ 和含 mbstring 的 PHP CLI，以及与该 CLI 匹配的扩展构建环境。下面的扩展路径适用于 macOS，Linux 使用 `liblexsift.so`。

```sh
git clone https://github.com/fukuball/jieba-php.git /tmp/jieba-php-lexsift
git -C /tmp/jieba-php-lexsift checkout 052abb73f5f94267efd455ce5384b1c8bdd09ae2
cargo build --release --locked --features segment-prototype --target-dir target/segment-prototype
python3 benchmarks/segment/compare.py /tmp/jieba-php-lexsift target/segment-prototype/release/liblexsift.dylib
```

脚本输出 JSON，包含双方逐句 token、所有差异、每轮测量值和中位数。上游词库位于独立 checkout，首次运行时上游会在那里生成缓存。
