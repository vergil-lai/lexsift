#!/bin/sh
# Usage: sh scripts/build-han-table.sh /path/to/jieba-rs-0.12.1/src/data/dict.txt
set -eu
root=$(dirname "$0")/..
dict=${1:?Expected the path to jieba-rs 0.12.1 src/data/dict.txt}
if command -v sha256sum >/dev/null; then
  digest=$(sha256sum < "$dict")
else
  digest=$(shasum -a 256 < "$dict")
fi
if [ "${digest%% *}" != "139519822fe8ab9e10d9d07e68ea0451045380aedaf54ecc51e2a28c6b42a13f" ]; then
  echo "Expected the unmodified jieba-rs 0.12.1 dictionary" >&2
  exit 1
fi

mkdir -p "$root/target"
rustc --edition=2024 -O "$root/tools/build-han-table.rs" -o "$root/target/build-han-table"
"$root/target/build-han-table" "$dict" "$root/src/core/han.bin"
