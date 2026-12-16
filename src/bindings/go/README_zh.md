# LexSift Go 版

[English](README.md) | [简体中文](README_zh.md) | [主仓库](https://github.com/vergil-lai/lexsift)

LexSift 可在 UTF-8 文本中查找关键词并对敏感内容脱敏。Go 1.21 及以上版本可以用同一套 API 调用 Rust 引擎。两种模式都无需安装 Rust 或部署额外的运行时文件。

## 安装

```sh
go get github.com/vergil-lai/lexsift
```

| 编译环境 | 自动选择的后端 |
| --- | --- |
| macOS、Linux 的 amd64 或 arm64，启用 cgo | 由 C 编译器链接对应的 Rust 静态库。Linux 默认使用 glibc，Alpine 等 musl 环境加 `-tags musl`。 |
| `CGO_ENABLED=0` 或没有预编译库的平台 | 通过纯 Go 的 [wazero](https://wazero.io/) 运行内嵌的 `lexsift.wasm`，无需 C 编译器。 |

### 只下载当前构建需要的库

主仓库按平台拆分了六个 Go 子模块。`go get` 和 `go mod tidy` 可能下载所有平台的库，即使关闭 cgo 也可能如此。若想节省首次下载流量，先在项目代码中导入 `github.com/vergil-lai/lexsift`，然后直接选择以下一条命令。Go 会更新项目的 `go.mod` 和 `go.sum`。

```sh
CGO_ENABLED=1 go build -mod=mod ./...             # 当前平台的静态库
CGO_ENABLED=1 go build -mod=mod -tags musl ./...  # Linux musl
CGO_ENABLED=0 go build -mod=mod ./...             # 不下载原生静态库
```

以上下载范围适用于通过 Go 模块代理构建。直接从 Git 获取源码时可能传输整个仓库。应用启动后无需联网。

## 查找与脱敏

```go
package main

import (
    "fmt"
    "log"

    "github.com/vergil-lai/lexsift"
)

func main() {
    m, err := lexsift.NewMatcher([]string{"微信"}, []string{"微信支付"}, nil)
    if err != nil {
        log.Fatal(err)
    }
    defer m.Close()

    text := "微信支付，加微😊信"
    hits, err := m.Scan(text)
    if err != nil {
        log.Print(err)
        return
    }
    for _, hit := range hits {
        fmt.Println(hit.Term, text[hit.Start:hit.End]) // 微信 微😊信
    }
    masked, err := m.Mask(text, "***")
    if err != nil {
        log.Print(err)
        return
    }
    fmt.Println(masked) // 微信支付，加***
}
```

- `NewMatcher(terms, whitelist, nil)` 默认启用 NFKC、转小写、移除空白和移除 emoji。可先用 `opts := lexsift.DefaultOptions()` 取得默认设置，再修改如 `opts.RemovePunctuation = true` 的选项并传入 `&opts`。直接传入 `&lexsift.Options{}` 会关闭全部六项归一化选项。
- 归一化后，只有单个白名单短语完整覆盖命中范围时，才会排除该次命中。示例中的 `微信支付` 豁免了第一处 `微信`，后面的 `微😊信` 仍会命中。
- `Contains(text)` 返回是否命中及错误。`Scan(text)` 返回所有命中，包括重叠项。两种后端都返回词库原词、原文片段和 UTF-8 字节偏移，结束位置不包含在内。
- `Mask(text, replacement)` 合并相邻或重叠的命中区间后再替换。替换字符串为空时删除这些区间。
- `ReplaceTerms` 和 `ReplaceWhitelist` 接受新的字符串切片，传入 `nil` 可清空对应词库。遇到非法 UTF-8 或归一化后为空的词条时，返回错误并保留原词库。
- 同一个匹配器可在多个 goroutine 中复用，各方法会串行执行。用完后调用 `Close` 释放原生内存，再次匹配或更新会返回 `lexsift.ErrClosed`。

## 中文词边界

LexSift 内置的 16,000 条中文词频记录用于判断词边界，无需另装词典。

当命中片段是原文中连续且未经变换的两个常用汉字时，匹配器会取左右各最多四个连续汉字做局部分词。只有当这两个字明显更可能分属不同的词时，才会跳过该次命中。`Contains`、`Scan` 和 `Mask` 都遵循这条规则。

| 关键词 | 跳过的文本 | 词边界 | 命中的文本 | `Mask(text, "*")` 结果 |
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

安装 Rust 和 Go 后，在[主仓库](https://github.com/vergil-lai/lexsift)根目录执行以下命令。修改 Rust 代码后重新构建静态库，使用 `-a` 强制 Go 重新编译并链接。

```sh
sh scripts/build-go.sh
CGO_ENABLED=1 go test -a ./...
rustup target add wasm32-unknown-unknown
sh scripts/build-wasm.sh
CGO_ENABLED=0 go test ./...
```
