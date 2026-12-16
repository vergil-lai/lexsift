//! jieba-php 默认中文精确模式的单行分词实验，不加载 HMM。
use crate::core::engine::compile_patterns;
use aho_corasick::AhoCorasick;
use ext_php_rs::prelude::*;
use regex::Regex;
use std::collections::HashMap;
use std::fs::File;
use std::io::{BufRead, BufReader};

#[php_class]
#[php(name = "LexSift\\Experimental\\Segmenter")]
pub struct Segmenter {
    matcher: AhoCorasick,
    scores: Vec<f64>,
    minimum: f64,
    blocks: Regex,
}

impl Segmenter {
    fn load(path: &str) -> Result<Self, String> {
        let file = File::open(path).map_err(|err| err.to_string())?;
        let mut frequencies = HashMap::new();
        for (index, line) in BufReader::new(file).lines().enumerate() {
            let line = line.map_err(|err| err.to_string())?;
            let mut fields = line.split_whitespace();
            let Some(word) = fields.next() else { continue };
            let frequency = fields
                .next()
                .and_then(|value| value.parse::<u64>().ok())
                .filter(|&value| value > 0)
                .ok_or_else(|| format!("invalid frequency on line {}", index + 1))?;
            frequencies.insert(word.to_owned(), frequency);
        }
        if frequencies.is_empty() {
            return Err("empty frequency dictionary".into());
        }
        let total: f64 = frequencies.values().map(|&n| n as f64).sum();
        let (words, scores): (Vec<_>, Vec<_>) = frequencies
            .into_iter()
            .map(|(word, n)| (word, (n as f64 / total).ln()))
            .unzip();
        Ok(Self {
            matcher: compile_patterns(&words)?,
            minimum: scores.iter().copied().fold(f64::INFINITY, f64::min),
            scores,
            // 与上游默认单行 cut() 同步：组 1 走 DAG，组 2 原样保留。
            blocks: Regex::new(r"([一-龥a-zA-Z0-9+#&=._-]+)|([～！（）『「」』、：；，？。]+)")
                .unwrap(),
        })
    }

    fn cut_block(&self, block: &str, output: &mut Vec<String>) {
        let mut candidates = vec![Vec::new(); block.len()];
        for hit in self.matcher.find_overlapping_iter(block) {
            candidates[hit.start()].push((hit.end(), self.scores[hit.pattern().as_usize()]));
        }
        let mut best = vec![0.0; block.len() + 1];
        let mut next = vec![0; block.len()];
        for (start, ch) in block.char_indices().rev() {
            if candidates[start].is_empty() {
                candidates[start].push((start + ch.len_utf8(), self.minimum));
            }
            best[start] = f64::NEG_INFINITY;
            for &(end, weight) in &candidates[start] {
                let score = weight + best[end];
                // PHP 8 稳定排序，同分时保留 DAG 中先枚举的较短候选。
                if score > best[start] || (score == best[start] && end < next[start]) {
                    best[start] = score;
                    next[start] = end;
                }
            }
        }
        let mut start = 0;
        let mut ascii_start = None;
        while start < block.len() {
            let word = &block[start..next[start]];
            if word
                .bytes()
                .any(|b| b.is_ascii_alphabetic() || matches!(b, b'+' | b'#'))
            {
                ascii_start.get_or_insert(start);
            } else {
                if let Some(from) = ascii_start.take() {
                    output.push(block[from..start].to_owned());
                }
                output.push(word.to_owned());
            }
            start = next[start];
        }
        if let Some(from) = ascii_start {
            output.push(block[from..].to_owned());
        }
    }
}

#[php_impl]
impl Segmenter {
    pub fn __construct(dictionary: &str) -> PhpResult<Self> {
        Self::load(dictionary).map_err(Into::into)
    }

    pub fn cut(&self, text: &str) -> Vec<String> {
        let mut words = Vec::new();
        for captures in self.blocks.captures_iter(text) {
            if let Some(block) = captures.get(1) {
                self.cut_block(block.as_str(), &mut words);
            } else {
                words.push(captures[0].to_owned());
            }
        }
        words
    }
}
