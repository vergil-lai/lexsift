# PHP benchmarks

[English](README.md) | [简体中文](README_zh.md) | [LexSift](../README.md)

With 10,000 terms, scanning 10,000 Chinese characters without a match took **0.73 ms** with either the PHP extension or FFI and **18.12 ms** with pure PHP. This local comparison used the 0.2.0 native implementations. It did not measure WebAssembly.

Measured on the same Apple M1 Pro machine running macOS arm64, PHP 8.5.12, ICU 78.3, and Rust 1.96.1. The LexSift extension and FFI libraries were rebuilt from the **0.2.0** implementation used for that measurement; LexSift PHP used a clean local checkout at `1a40074`. Each backend ran in a separate `php -n` process, with CLI OPcache and JIT disabled and a 512 MB memory limit. All three used the same 10,000-term dictionary and default processing options. No whitelist was used unless stated otherwise.

Each scenario has five warmups. Queries use the median of seven sample means. Construction uses the median of five samples. Query samples target approximately 20 ms with 10–2,000 iterations; construction uses one iteration per sample. Query times exclude construction. Construction includes object creation and destruction, but excludes initial autoloading and FFI library loading. Backends run serially in the order extension → FFI → PHP → PHP → FFI → extension. The table averages each backend's two process medians. Units are **milliseconds per operation**. Lower is better. Both speedup columns divide pure PHP time by the respective native backend's time.

| Scenario | LexSift extension | LexSift FFI | LexSift PHP | Extension speedup | FFI speedup |
| -------- | ----------------: | ----------: | ----------: | ----------------: | ----------: |
| Construct a 10,000-term instance | 28.1199 | 23.3864 | 140.7251 | 5.0× | 6.0× |
| `scan()`: 100 Chinese characters, no match | 0.0094 | 0.0104 | 0.2737 | 29.2× | 26.4× |
| `scan()`: 10,000 Chinese characters, no match | 0.7273 | 0.7319 | 18.1214 | 24.9× | 24.8× |
| `scan()`: 10,000 ASCII characters, no match | 0.4345 | 0.4314 | 2.7742 | 6.4× | 6.4× |
| `scan()`: 1,000 matches | 0.6395 | 0.7830 | 15.9759 | 25.0× | 20.4× |
| `contains()`: head match in short Chinese text | 0.0068 | 0.0077 | 0.1300 | 19.1× | 16.9× |
| `contains()`: head match in long Chinese text | 0.0246 | 0.0262 | 11.8955 | 484.3× | 453.6× |
| `contains()`: middle match in long Chinese text | 0.3735 | 0.3738 | 14.4475 | 38.7× | 38.6× |
| `contains()`: tail match in long Chinese text | 0.7287 | 0.7208 | 17.0517 | 23.4× | 23.7× |
| `contains()`: long Chinese text, no match | 0.7226 | 0.7270 | 17.0481 | 23.6× | 23.4× |
| `contains()`: long ASCII text, no match | 0.3924 | 0.3884 | 2.4507 | 6.2× | 6.3× |
| `contains()`: whitelist present, valid head match | 0.7204 | 0.7270 | 18.1714 | 25.2× | 25.0× |
| `contains()`: whitelist exempts the only match | 0.7347 | 0.7347 | 18.3596 | 25.0× | 25.0× |
| `contains()`: exempt match followed by a valid tail match | 0.7193 | 0.7381 | 18.3544 | 25.5× | 24.9× |
| `mask()`: 1,000 separated matches | 0.6323 | 0.6250 | 17.9642 | 28.4× | 28.7× |

The dictionary contains `敏感词00000` through `敏感词09999`, with the final entry used as the matching term. Chinese padding uses `文`. ASCII padding uses `x`. Short text has 100 padding characters and long text has 10,000, with the matching term inserted at the head, middle, or tail. Dense `scan()` input repeats the term 1,000 times (8,000 code points, 14,000 bytes). The `mask()` scenario adds `文` after each term. The whitelist is `敏感词09999safe`, covering valid matches, complete exemptions, and an exemption followed by another match.

FFI and the extension share the Rust engine and have similar full-text scan times in this test. Returning 1,000 matches through `scan()` was about 22% slower through FFI, including the cost of converting native hits into PHP arrays. FFI constructed instances faster in this run. The extension boundary normalizes dictionaries for validation before the engine normalizes them again during compilation, while FFI leaves that validation to engine compilation. The relationship between the two entry points is not a fixed ratio across operations.

**The approximately 484× extension speedup and 454× FFI speedup apply only to a head match in long Chinese text.** Without a whitelist, the Rust engine can process text as a stream and stop early. The current pure PHP implementation's non-ASCII path collects the full input and performs Unicode composition before matching. All three normalize the full input when a whitelist is present. In the full-text processing scenarios above, FFI was approximately 6–29× faster than pure PHP.

All 42 output comparisons covering performance inputs, Unicode, NUL bytes, whitelists, overlaps, and dictionary replacement agreed across both runs of all three backends. All return byte offsets and replace each merged range once. The largest difference between the two process medians was 3.4% for the extension, 3.7% for FFI, and 6.5% for PHP. Differences near 1% should not be treated as stable advantages. These are local, warmed-up tests on fixed synthetic inputs. They do not cover production corpora, cold starts, memory use, concurrent throughput, or JIT-enabled execution, and do not establish equivalence for every Unicode input.

To reproduce, use [benchmarks/compare.php](compare.php). Build the extension and FFI library from the current sources, then supply the pure PHP project's Composer autoloader.

Run these commands from the main repository root.

```sh
sh scripts/build.sh
sh scripts/build-ffi.sh
php -n benchmarks/compare.php --php-autoload=/path/to/lexsift-php/vendor/autoload.php
```

The script checks backend identity and output equality, then saves the six runs' raw samples, source hashes, and aggregate results under `target/benchmarks/compare/`. These generated files do not need to be committed.

## Benchmark the extension

```sh
cargo fmt --all -- --check
cargo clippy --no-default-features --all-targets -- -D warnings
cargo test --no-default-features --locked
cargo clippy --features php --lib -- -D warnings
sh scripts/build.sh
COMPOSER=$(php -r 'echo PHP_VERSION_ID < 80200 ? "composer-php81.json" : (PHP_VERSION_ID >= 80500 ? "composer-php85.json" : "composer.json");') \
  composer install --working-dir=tests/php
sh scripts/test-php.sh
php -n -d extension="$PWD/target/php-build/modules/lexsift.so" benchmarks/run.php
sh scripts/test-pie.sh
```

Benchmarks cover 100, 1,000, and 10,000 terms across short and long inputs with no matches, head and tail matches, or dense overlaps. They measure construction, `contains()`, `scan()`, and `mask()` separately. Add `--iterations=100` to adjust iterations. Results are emitted as JSON. `contains()` still validates its input. Without a whitelist, it can process text as a stream and stop at the first valid hit. With a whitelist, it normalizes the whole input and locates whitelist ranges first.
