#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
target=wasm32-unknown-unknown
cargo build --locked --release --target "$target" --no-default-features --features wasm
mkdir -p target/wasm
cp "target/$target/release/lexsift.wasm" src/bindings/go/lexsift.wasm
chmod 644 src/bindings/go/lexsift.wasm
binding=src/bindings/wasm
cp "target/$target/release/lexsift.wasm" "$binding/lexsift.js" "$binding/lexsift.d.ts" "$binding/README.md" "$binding/README_zh.md" LICENSE target/wasm/
version=$(sed -n 's/^version = "\([^"]*\)"/\1/p' Cargo.toml | head -1)
test -n "$version"
sed "s/\"0.0.0\"/\"$version\"/" "$binding/package.json" > target/wasm/package.json
