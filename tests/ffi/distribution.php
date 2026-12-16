<?php

declare(strict_types=1);

$root = dirname(__DIR__, 2);
$only = $argv[1] ?? null;
if (!in_array($only, [null, '--ext', '--ffi'], true)) {
    throw new InvalidArgumentException('Expected --ext or --ffi');
}
$command = escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg($root . '/scripts/package.php');
passthru($only === null ? $command : "$command $only", $status);
if ($status !== 0) {
    throw new RuntimeException('Packaging failed');
}
$zip = new ZipArchive();

function checkMirror(ZipArchive $zip, string $mirror): void
{
    for ($i = 0; $i < $zip->numFiles; ++$i) {
        $name = $zip->getNameIndex($i);
        if ($zip->getFromIndex($i) !== file_get_contents("$mirror/$name")) {
            throw new RuntimeException("Mirror differs from archive: $mirror/$name");
        }
    }
    foreach (['README.md', 'README_zh.md'] as $readme) {
        $content = $zip->getFromName($readme);
        if ($content === false || !str_contains($content, '[English](README.md)')
            || !str_contains($content, '[简体中文](README_zh.md)')
            || !str_contains($content, '(https://github.com/vergil-lai/lexsift)')) {
            throw new RuntimeException("Missing bilingual documentation or upstream link: $mirror/$readme");
        }
    }
}

if ($only !== '--ext') {
    if ($zip->open($root . '/target/dist/lexsift-ffi.zip') !== true) {
        throw new RuntimeException('FFI archive is missing');
    }
    $hasBinary = false;
    for ($i = 0; $i < $zip->numFiles; ++$i) {
        $name = $zip->getNameIndex($i);
        if (!str_starts_with($name, 'lib/') && !str_starts_with($name, 'src/')
            && !in_array($name, ['composer.json', 'LICENSE', 'README.md', 'README_zh.md', 'autoload.php', 'lexsift.h'], true)) {
            throw new RuntimeException('Unexpected FFI distribution file: ' . $name);
        }
        $hasBinary = $hasBinary || str_ends_with($name, '.so') || str_ends_with($name, '.dylib');
    }
    if (!$hasBinary || $zip->locateName('autoload.php') === false) {
        throw new RuntimeException('Missing FFI runtime files');
    }
    checkMirror($zip, "$root/target/dist/ffi-mirror");
    $metadata = json_decode($zip->getFromName('composer.json'), true, flags: JSON_THROW_ON_ERROR);
    if ($metadata['name'] !== 'vergil-lai/lexsift-ffi' || $metadata['type'] !== 'library'
        || $metadata['autoload']['files'] !== ['autoload.php'] || isset($metadata['replace']['ext-lexsift'])) {
        throw new RuntimeException('Incorrect FFI package metadata');
    }
    $zip->close();
}
if ($only !== '--ffi') {
    preg_match('/^version = "([^"]+)"/m', file_get_contents($root . '/Cargo.toml'), $match);
    $zip->open($root . '/target/dist/php_lexsift-' . $match[1] . '-src.zip');
    checkMirror($zip, "$root/target/dist/ext-mirror");
    if ($zip->getFromName('composer.json') !== file_get_contents($root . '/src/bindings/php-ext/composer.json')) {
        throw new RuntimeException('Source archive must provide the PHP extension manifest at the package root');
    }
    for ($i = 0; $i < $zip->numFiles; ++$i) {
        $name = $zip->getNameIndex($i);
        if (str_starts_with($name, 'src/bindings/php-ffi/') || str_starts_with($name, 'src/bindings/wasm/')) {
            throw new RuntimeException("Unexpected binding in extension archive: $name");
        }
    }
    foreach (['src/lib.rs', 'src/core/mod.rs', 'src/core/engine.rs', 'src/core/normalize.rs', 'src/bindings/mod.rs',
        'src/core/han.rs', 'src/core/han.bin',
        'src/bindings/php-ext/mod.rs', 'stubs/lexsift.stub.php', '.cargo/config.toml', 'Cargo.toml',
        'Cargo.lock', 'config.m4', 'Makefile.frag', 'package.xml', 'README.md', 'README_zh.md'] as $file) {
        if ($zip->locateName($file) === false) {
            throw new RuntimeException('Missing extension source: ' . $file);
        }
    }
}
echo "Distribution contents passed\n";
