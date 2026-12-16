<?php

declare(strict_types=1);

// Exercise the real publishing script against a local bare Git repository.
// Only gh's network operations are replaced; Git commits/tags/pushes are real.
$root = dirname(__DIR__, 2);
$repos = ['ffi' => 'vergil-lai/lexsift-ffi', 'ext' => 'vergil-lai/lexsift-php-ext'];
if (isset($argv[1])) {
    $kind = match ($argv[1]) {
        '--ffi' => 'ffi',
        '--ext' => 'ext',
        default => throw new InvalidArgumentException('Expected --ext or --ffi'),
    };
    $repos = [$kind => $repos[$kind]];
}
$temp = sys_get_temp_dir() . '/lexsift-mirror-' . bin2hex(random_bytes(6));
mkdir($temp);
mkdir($temp . '/bin');
$run = static function (string $command, int $expected = 0): void {
    exec($command . ' 2>&1', $output, $status);
    if (($expected === 0 && $status !== 0) || ($expected !== 0 && $status === 0)) {
        throw new RuntimeException("Unexpected status $status: " . implode("\n", $output));
    }
};
file_put_contents($temp . '/bin/gh', <<<'SH'
#!/bin/sh
set -eu
case "$1 $2" in
  'auth setup-git') exit 0 ;;
  'repo view') test "$3" = "$MIRROR_TEST_REPO" && test -d "$MIRROR_TEST_REMOTE" ;;
  'repo create') test "$3" = "$MIRROR_TEST_REPO" && git init --bare -b main "$MIRROR_TEST_REMOTE" ;;
  'repo clone') test "$3" = "$MIRROR_TEST_REPO" && exec git clone "$MIRROR_TEST_REMOTE" "$4" ;;
  'release view') test -f "$MIRROR_TEST_RELEASE" ;;
  'release create') touch "$MIRROR_TEST_RELEASE" ;;
  *) echo 'Unexpected network command' >&2; exit 1 ;;
esac
SH);
chmod($temp . '/bin/gh', 0755);
preg_match('/^version = "([^"]+)"/m', file_get_contents($root . '/Cargo.toml'), $version);
$tag = 'v' . $version[1];
try {
    foreach ($repos as $kind => $repo) {
        $remote = escapeshellarg("$temp/$kind.git");
        $publish = 'PATH=' . escapeshellarg($temp . '/bin:' . getenv('PATH'))
            . " GH_TOKEN=local-test MIRROR_TEST_REPO=$repo MIRROR_TEST_REMOTE=$remote"
            . ' MIRROR_TEST_RELEASE=' . escapeshellarg("$temp/$kind-release")
            . ' sh ' . escapeshellarg($root . '/scripts/publish-mirror.sh') . " $kind " . escapeshellarg($tag);
        $run($publish);
        $run($publish);
        $run("git --git-dir=$remote diff --exit-code main " . escapeshellarg($tag));
        $run("git --git-dir=$remote cat-file -e " . escapeshellarg("$tag:autoload.php"), $kind === 'ffi' ? 0 : 1);
        $run("git --git-dir=$remote cat-file -e " . escapeshellarg("$tag:Cargo.toml"), $kind === 'ext' ? 0 : 1);
        $staged = "$root/target/dist/$kind-mirror/README.md";
        $original = file_get_contents($staged);
        try {
            file_put_contents($staged, $original . "\nChanged artifact\n");
            $run($publish, 1);
        } finally {
            file_put_contents($staged, $original);
        }
        echo "$repo publish and immutable-tag retry passed\n";
    }
} finally {
    $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($temp, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($iterator as $file) {
        $file->isDir() && !$file->isLink() ? rmdir($file->getPathname()) : unlink($file->getPathname());
    }
    rmdir($temp);
}
