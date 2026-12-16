<?php

declare(strict_types=1);

// Build each archive and its Packagist mirror from the same file list.
$root = dirname(__DIR__);
chdir($root);
preg_match('/^version = "([^"]+)"/m', file_get_contents('Cargo.toml'), $match);
$version = $match[1];

function files(array $entries): array
{
    $files = [];
    foreach ($entries as $entry) {
        if (is_dir($entry)) {
            $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($entry, FilesystemIterator::SKIP_DOTS));
            foreach ($iterator as $file) {
                $name = str_replace('\\', '/', $file->getPathname());
                if ($file->isFile() && !str_contains($name, '/vendor/') && !str_contains($name, '/.phpunit')) {
                    $files[] = $name;
                }
            }
        } else {
            $files[] = $entry;
        }
    }
    sort($files);
    return $files;
}

function archive(string $path, array $files): void
{
    $zip = new ZipArchive();
    if ($zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
        throw new RuntimeException("Cannot create $path");
    }
    foreach ($files as $name => $file) {
        if (!$zip->addFile($file, $name)) {
            throw new RuntimeException("Cannot archive $file");
        }
    }
    if (!$zip->close()) {
        throw new RuntimeException("Cannot finish $path");
    }
    echo "$path\n";
}

function stage(string $mirror, array $files): void
{
    if (is_dir($mirror)) {
        $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($mirror, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
        foreach ($iterator as $file) {
            $file->isDir() ? rmdir($file->getPathname()) : unlink($file->getPathname());
        }
    }
    foreach ($files as $name => $file) {
        @mkdir(dirname("$mirror/$name"), 0777, true);
        if (!copy($file, "$mirror/$name")) {
            throw new RuntimeException("Cannot stage $file");
        }
    }
}

function bindingFiles(string $binding, array $entries): array
{
    $result = ['LICENSE' => 'LICENSE'];
    foreach (files(array_map(static fn (string $name): string => "$binding/$name", $entries)) as $file) {
        $result[substr($file, strlen($binding) + 1)] = $file;
    }
    return $result;
}

if (!in_array('--ffi', $argv, true)) {
    $ext = 'src/bindings/php-ext';
    if (!str_contains(file_get_contents("$ext/package.xml"), "<release>$version</release>")) {
        throw new RuntimeException('Synchronize Cargo.toml and package.xml before release');
    }
    $source = bindingFiles($ext, ['composer.json', 'config.m4', 'Makefile.frag', 'package.xml', 'README.md', 'README_zh.md', 'stubs']);
    foreach (files(['Cargo.toml', 'Cargo.lock', '.cargo/config.toml', 'src/lib.rs', 'src/core', 'src/bindings/mod.rs', ...glob("$ext/*.rs")]) as $file) {
        $source[$file] = $file;
    }
    stage('target/dist/ext-mirror', $source);
    if (in_array('--stage-ext', $argv, true)) {
        exit;
    }
    archive("target/dist/php_lexsift-$version-src.zip", $source);
    if (in_array('--ext', $argv, true)) {
        exit;
    }
}

$ffi = 'src/bindings/php-ffi';
if (glob("$ffi/lib/*/liblexsift.*") === []) {
    throw new RuntimeException('Build the FFI libraries before packaging');
}
if (in_array('--release', $argv, true)) {
    passthru(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(__DIR__ . '/ffi-manifest.php') . ' --check', $status);
    if ($status !== 0) {
        throw new RuntimeException('Release requires committed, up-to-date CI binaries');
    }
}
$runtime = bindingFiles($ffi, ['autoload.php', 'composer.json', 'lexsift.h', 'README.md', 'README_zh.md', 'src', 'lib']);
stage('target/dist/ffi-mirror', $runtime);
archive('target/dist/lexsift-ffi.zip', $runtime);
