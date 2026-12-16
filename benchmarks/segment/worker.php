<?php
declare(strict_types=1);

use Fukuball\Jieba\Jieba;
use LexSift\Experimental\Segmenter;

[, $backend, $root, $iterations] = $argv;
$texts = file(__DIR__ . '/corpus.txt', FILE_IGNORE_NEW_LINES);
$start = hrtime(true);
if ($backend === 'jieba') {
    require $root . '/src/vendor/multi-array/MultiArray.php';
    require $root . '/src/vendor/multi-array/Factory/MultiArrayFactory.php';
    require $root . '/src/class/Jieba.php';
    Jieba::init(['dict' => 'normal']);
    $cut = static fn(string $text): array => Jieba::cut($text, false, ['HMM' => false]);
} else {
    $segmenter = new Segmenter($root . '/src/dict/dict.txt');
    $cut = $segmenter->cut(...);
}
$initMs = (hrtime(true) - $start) / 1e6;
$tokens = array_map($cut, $texts); // 同一轮预热也用于逐句校验。
$start = hrtime(true);
$count = 0;
for ($i = 0; $i < (int) $iterations; ++$i) {
    foreach ($texts as $text) {
        $count += count($cut($text));
    }
}
$seconds = (hrtime(true) - $start) / 1e9;
echo json_encode(compact('tokens', 'initMs', 'seconds', 'count'), JSON_THROW_ON_ERROR);
