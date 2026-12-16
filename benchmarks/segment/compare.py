"""运行两个独立 PHP CLI 进程，在 macOS / Linux 上用 wait4 读取子进程峰值 RSS。"""
import argparse
import json
import os
import statistics
import subprocess
import sys
import tempfile
from pathlib import Path


HERE = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("jieba", type=Path)
parser.add_argument("extension", type=Path)
parser.add_argument("--iterations", type=int, default=2000)
parser.add_argument("--runs", type=int, default=5)
args = parser.parse_args()
if min(args.iterations, args.runs) < 1:
    parser.error("iterations and runs must be positive")
texts = (HERE / "corpus.txt").read_text().splitlines()


def run(backend, iterations):
    cmd = ["php", "-n", "-d", "memory_limit=2G"]
    if backend == "lexsift":
        cmd += ["-d", f"extension={args.extension.resolve()}"]
    cmd += [str(HERE / "worker.php"), backend, str(args.jieba.resolve()), str(iterations)]
    with tempfile.TemporaryFile() as stdout:
        process = subprocess.Popen(cmd, stdout=stdout)
        _, status, usage = os.wait4(process.pid, 0)
        process.returncode = os.waitstatus_to_exitcode(status)
        if process.returncode:
            raise subprocess.CalledProcessError(process.returncode, cmd)
        stdout.seek(0)
        result = json.load(stdout)
    result["peakMiB"] = usage.ru_maxrss / (1024**2 if sys.platform == "darwin" else 1024)
    return result


# 先让上游生成自己的词频缓存，计时样本均使用已有缓存。
run("jieba", 0)
samples = {"jieba": [], "lexsift": []}
tokens = {}
for i in range(args.runs):
    for name in (list(samples) if i % 2 == 0 else list(reversed(samples))):
        result = run(name, args.iterations)
        current = result.pop("tokens")
        if len(current) != len(texts) or current != tokens.setdefault(name, current):
            raise RuntimeError(f"{name}: inconsistent output")
        if result["count"] != sum(map(len, current)) * args.iterations:
            raise RuntimeError(f"{name}: timed token count mismatch")
        result["sentencesPerSecond"] = len(texts) * args.iterations / result["seconds"]
        samples[name].append(result)

differences = [
    dict(text=text, jieba=j, lexsift=l)
    for text, j, l in zip(texts, tokens["jieba"], tokens["lexsift"], strict=True) if j != l
]
median = {
    name: {k: statistics.median(row[k] for row in rows) for k in rows[0]}
    for name, rows in samples.items()
}
print(json.dumps(dict(sentences=len(texts), iterations=args.iterations, differences=differences,
                      median=median, samples=samples, tokens=tokens), ensure_ascii=False, indent=2))
