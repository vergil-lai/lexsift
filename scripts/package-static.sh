#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
dest=target/static
mkdir -p "$dest"
# The PHP FFI declaration omits preprocessor directives. Supply them for C/C++.
{
  echo '#ifndef LEXSIFT_H'
  echo '#define LEXSIFT_H'
  echo '#include <stddef.h>'
  echo '#ifdef __cplusplus'
  echo 'extern "C" {'
  echo '#endif'
  cat src/bindings/php-ffi/lexsift.h
  echo '#ifdef __cplusplus'
  echo '}'
  echo '#endif'
  echo '#endif'
} > "$dest/lexsift.h"
for arch in aarch64 x86_64; do
  for platform in apple-darwin unknown-linux-gnu unknown-linux-musl; do
    target="$arch-$platform"
    lib="src/bindings/go/lib/$target"
    test -s "$lib/liblexsift.a"
    tar --format=ustar -czf "$dest/lexsift-static-$target.tar.gz" LICENSE \
      -C "$PWD/$dest" lexsift.h -C "$PWD/$lib" liblexsift.a
  done
done
