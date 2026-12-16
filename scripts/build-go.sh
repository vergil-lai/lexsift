#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
target=${1:-$(rustc -vV | sed -n 's/^host: //p')}
case "$target" in
  aarch64-apple-darwin|x86_64-apple-darwin) export MACOSX_DEPLOYMENT_TARGET=11.0 ;;
  aarch64-unknown-linux-gnu|x86_64-unknown-linux-gnu|aarch64-unknown-linux-musl|x86_64-unknown-linux-musl) ;;
  *) echo "Unsupported Go target: $target" >&2; exit 1 ;;
esac
cargo rustc --lib --locked --release --no-default-features --features ffi \
  --crate-type staticlib --target "$target" --target-dir target/go
dest="src/bindings/go/lib/$target"
mkdir -p "$dest"
cp "target/go/$target/release/liblexsift.a" "$dest/"
cp src/bindings/php-ffi/lexsift.h src/bindings/go/lib/
