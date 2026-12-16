<?php

declare(strict_types=1);

// main 校验已提交的产物，Release 校验从当前标签重新构建的产物。
chdir(dirname(__DIR__));
$mode = $argv[1] ?? '--check';
if (!in_array($mode, ['--write', '--check', '--check-built'], true)) {
    throw new InvalidArgumentException('Usage: ffi-manifest.php --write|--check|--check-built [--go]');
}

function git(array $arguments): string
{
    exec('git ' . implode(' ', array_map('escapeshellarg', $arguments)) . ' 2>&1', $output, $status);
    if ($status !== 0) {
        throw new RuntimeException('FFI provenance Git check failed: ' . implode("\n", $output));
    }
    return trim(implode("\n", $output));
}

$go = in_array('--go', $argv, true);
$ffi = 'src/bindings/php-ffi';
$lib = ($go ? 'src/bindings/go' : $ffi) . '/lib';
$inputs = array_merge(['Cargo.toml', 'Cargo.lock', '.cargo/config.toml', "$ffi/lexsift.h",
    'scripts/build-ffi.sh', 'scripts/ffi-manifest.php', 'docker/Dockerfile.ffi',
    '.github/workflows/ffi.yml', 'tests/ffi/lifecycle.php', 'src/core/han.bin'],
    glob('src/*.rs'), glob('src/core/*.rs'), glob('src/bindings/*.rs'), glob('src/bindings/*/*.rs'));
if ($go) {
    $inputs = array_merge($inputs, ['scripts/build-go.sh', 'docker/Dockerfile.golang']);
    if (!is_file("$lib/lexsift.h") || file_get_contents("$lib/lexsift.h") !== file_get_contents("$ffi/lexsift.h")) {
        throw new RuntimeException('Go header does not match the C ABI');
    }
}
sort($inputs);
$hash = hash_init('sha256');
foreach ($inputs as $input) {
    hash_update($hash, $input . ':' . hash_file('sha256', $input) . "\n");
}
$sourceHash = hash_final($hash);
$binaries = $go ? ['lexsift.h' => hash_file('sha256', "$lib/lexsift.h")] : [];
foreach (['aarch64-apple-darwin', 'x86_64-apple-darwin',
    'aarch64-unknown-linux-gnu', 'x86_64-unknown-linux-gnu',
    'aarch64-unknown-linux-musl', 'x86_64-unknown-linux-musl'] as $target) {
    $suffix = $go ? 'a' : (str_ends_with($target, 'darwin') ? 'dylib' : 'so');
    $file = "$target/liblexsift.$suffix";
    if (!is_file("$lib/$file") || !filesize("$lib/$file")) {
        throw new RuntimeException("Missing FFI binary: $lib/$file; run the FFI binaries workflow first");
    }
    $binaries[$file] = hash_file('sha256', "$lib/$file");
}
ksort($binaries);
$file = "$lib/manifest.json";
if ($mode === '--write') {
    $manifest = ['source_commit' => git(['rev-parse', 'HEAD']), 'source_sha256' => $sourceHash, 'binaries' => $binaries];
    // 相同源码和相同字节的重建不制造新的产物提交。
    $previous = is_file($file) ? json_decode(file_get_contents($file), true, flags: JSON_THROW_ON_ERROR) : null;
    if (($previous['source_sha256'] ?? null) !== $sourceHash || ($previous['binaries'] ?? null) !== $binaries) {
        file_put_contents($file, json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) . "\n");
    }
    echo "FFI binary manifest written\n";
    exit;
}
if (!is_file($file)) {
    throw new RuntimeException('Missing FFI manifest; release a commit containing the FFI binaries workflow output');
}
$manifest = json_decode(file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);
if (($manifest['source_sha256'] ?? null) !== $sourceHash) {
    throw new RuntimeException('FFI binaries are stale for this source; run the FFI binaries workflow on main before tagging');
}
if (($manifest['binaries'] ?? null) !== $binaries) {
    throw new RuntimeException('FFI binary checksums do not match the compiled manifest');
}
$sourceCommit = $manifest['source_commit'] ?? '';
if (!is_string($sourceCommit) || preg_match('/^[a-f0-9]{40}$/', $sourceCommit) !== 1) {
    throw new RuntimeException('Invalid FFI source commit');
}
if ($mode === '--check-built') {
    if ($sourceCommit !== git(['rev-parse', 'HEAD'])) {
        throw new RuntimeException('FFI release build must match the checked-out commit');
    }
    git(['diff', '--exit-code', 'HEAD', '--', ...$inputs]);
    echo "FFI release binaries match the source and checksums\n";
    exit;
}
git(['merge-base', '--is-ancestor', $sourceCommit, 'HEAD']);
git(['ls-files', '--error-unmatch', '--', $file, ...array_map(static fn (string $path): string => "$lib/$path", array_keys($binaries))]);
git(['diff', '--exit-code', 'HEAD', '--', "$lib", ...$inputs]);
echo "FFI committed binaries match the source and checksums\n";
