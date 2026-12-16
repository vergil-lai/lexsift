<?php

declare(strict_types=1);

// 在临时 Git 仓库验证来源校验，不向当前工作区提交任何文件。
$root = dirname(__DIR__, 2);
$temp = sys_get_temp_dir() . '/lexsift-manifest-' . bin2hex(random_bytes(6));
mkdir($temp);
$run = static function (array $command, bool $success = true) use ($temp): string {
    $process = proc_open($command, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $temp);
    fclose($pipes[0]);
    $output = stream_get_contents($pipes[1]) . stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    $status = proc_close($process);
    if (($status === 0) !== $success) {
        throw new RuntimeException("Unexpected status $status: $output");
    }
    return $output;
};
try {
    $ffi = 'src/bindings/php-ffi';
    foreach (['Cargo.toml', 'Cargo.lock', '.cargo/config.toml', "$ffi/lexsift.h",
        'scripts/build-ffi.sh', 'scripts/ffi-manifest.php', 'docker/Dockerfile.ffi',
        'scripts/build-go.sh', 'docker/Dockerfile.golang',
        '.github/workflows/ffi.yml', 'tests/ffi/lifecycle.php', 'tests/ffi/distribution.php', 'scripts/package.php',
        'LICENSE', 'src/core/han.bin', 'src/bindings/php-ext/package.xml', 'src/bindings/php-ext/config.m4',
        'src/bindings/php-ext/Makefile.frag', 'src/bindings/php-ext/README.md', 'src/bindings/php-ext/README_zh.md',
        'src/bindings/php-ext/composer.json', 'src/bindings/php-ext/stubs/lexsift.stub.php',
        "$ffi/autoload.php", "$ffi/composer.json", "$ffi/README.md", "$ffi/README_zh.md",
        ...glob("$root/$ffi/src/*.php"), ...glob("$root/src/*.rs"), ...glob("$root/src/core/*.rs"),
        ...glob("$root/src/bindings/*.rs"), ...glob("$root/src/bindings/*/*.rs")] as $file) {
        $relative = str_starts_with($file, $root . '/') ? substr($file, strlen($root) + 1) : $file;
        @mkdir(dirname($temp . '/' . $relative), 0777, true);
        if (!is_file($root . '/' . $relative)) {
            throw new RuntimeException('Missing manifest implementation: ' . $relative);
        }
        copy($root . '/' . $relative, $temp . '/' . $relative);
    }
    $run(['git', 'init', '-q']);
    $run(['git', 'config', 'user.name', 'Manifest Test']);
    $run(['git', 'config', 'user.email', 'test@example.invalid']);
    $run(['git', 'add', '.']);
    $run(['git', 'commit', '-qm', 'source']);
    // The extension can ship before any FFI libraries exist.
    $distribution = [PHP_BINARY, 'tests/ffi/distribution.php'];
    $run([...$distribution, '--ext']);
    $run([...$distribution, '--ffi'], false);
    $targets = ['aarch64-apple-darwin', 'x86_64-apple-darwin',
        'aarch64-unknown-linux-gnu', 'x86_64-unknown-linux-gnu',
        'aarch64-unknown-linux-musl', 'x86_64-unknown-linux-musl'];
    $go = 'src/bindings/go/lib';
    mkdir("$temp/$go", 0777, true);
    copy("$temp/$ffi/lexsift.h", "$temp/$go/lexsift.h");
    foreach ($targets as $target) {
        mkdir("$temp/$go/$target");
        file_put_contents("$temp/$go/$target/liblexsift.a", 'static-' . $target);
        mkdir("$temp/$ffi/lib/$target", 0777, true);
        $suffix = str_ends_with($target, 'darwin') ? 'dylib' : 'so';
        file_put_contents("$temp/$ffi/lib/$target/liblexsift.$suffix", 'fixture-' . $target);
    }
    $check = [PHP_BINARY, 'scripts/ffi-manifest.php', '--check'];
    $checkBuilt = [PHP_BINARY, 'scripts/ffi-manifest.php', '--check-built'];
    $run([PHP_BINARY, 'scripts/ffi-manifest.php', '--write']);
    $run([PHP_BINARY, 'scripts/ffi-manifest.php', '--write', '--go']);
    $run($checkBuilt);
    $run($check, false); // 本地生成但尚未提交的库不得用于发布。
    $run(['git', 'add', '-f', "$ffi/lib", $go]);
    $run(['git', 'commit', '-qm', 'CI binaries']);
    $run($checkBuilt, false); // Release 只接受本标签构建的清单。
    $run($check);
    $run([...$check, '--go']);
    file_put_contents("$temp/$go/lexsift.h", 'stale');
    $run([...$check, '--go'], false);
    copy("$temp/$ffi/lexsift.h", "$temp/$go/lexsift.h");
    unlink("$temp/$go/aarch64-apple-darwin/liblexsift.a");
    $run([PHP_BINARY, 'scripts/ffi-manifest.php', '--write', '--go'], false);
    $run([PHP_BINARY, 'scripts/package.php', '--release']);
    file_put_contents($temp . '/README.md', "Documentation-only change\n");
    $run(['git', 'add', 'README.md']);
    $run(['git', 'commit', '-qm', 'docs']);
    $run([PHP_BINARY, 'scripts/ffi-manifest.php', '--write']);
    $run($check); // 与原生构建无关的修改不要求重编译。
    $source = $temp . '/src/core/engine.rs';
    $original = file_get_contents($source);
    file_put_contents($source, $original . "\n// Changed native source\n");
    $run($check, false);
    $run([PHP_BINARY, 'scripts/package.php', '--release'], false);
    file_put_contents($source, $original);
    $table = $temp . '/src/core/han.bin';
    file_put_contents($table, 'modified');
    $run($check, false);
    copy($root . '/src/core/han.bin', $table);
    // A broken extension manifest must not block the standalone FFI package.
    unlink("$temp/src/bindings/php-ext/package.xml");
    $run([...$distribution, '--ffi']);
    $run([...$distribution, '--ext'], false);
    $binary = "$temp/$ffi/lib/aarch64-apple-darwin/liblexsift.dylib";
    file_put_contents($binary, 'tampered');
    $run($check, false);
    $run($checkBuilt, false);
    unlink($binary);
    $run([PHP_BINARY, 'scripts/ffi-manifest.php', '--write'], false);
    echo "FFI committed-binary provenance checks passed\n";
} finally {
    $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($temp, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($iterator as $file) {
        $file->isDir() && !$file->isLink() ? rmdir($file->getPathname()) : unlink($file->getPathname());
    }
    rmdir($temp);
}
