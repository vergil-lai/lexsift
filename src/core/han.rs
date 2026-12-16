//! 用相邻常用词的切分代价，判断两个连续汉字是否分属不同的词。

use super::normalize::Span;

// scripts/build-han-table.sh 生成四组定长记录。每个汉字用一个大端 u16 表示。
const TABLE: &[u8] = include_bytes!("han.bin");
const CONTEXT: usize = 4;
const WINDOW: usize = 2 + 2 * CONTEXT;
// 代价为 -8 ln(p)。未收录的单字和用户词分别按词频 1 和 100 估计。
const UNKNOWN_CHAR: u16 = 143;
const UNKNOWN_TERM: u16 = 106;
// 两种切分代价接近时保留命中，避免仅凭「爱好」排除「做爱好吗」。
const MARGIN: u16 = 16;

fn cost(word: &[u8]) -> Option<u16> {
    let length = word.len() / 2;
    let offset =
        |i: usize| u32::from_le_bytes(TABLE[i * 4..i * 4 + 4].try_into().unwrap()) as usize;
    let data = &TABLE[20..];
    let records = &data[offset(length - 1)..offset(length)];
    let width = word.len() + 1;
    let (mut low, mut high) = (0, records.len() / width);
    while low < high {
        let mid = (low + high) / 2;
        let record = &records[mid * width..];
        match record[..word.len()].cmp(word) {
            std::cmp::Ordering::Less => low = mid + 1,
            std::cmp::Ordering::Greater => high = mid,
            std::cmp::Ordering::Equal => return Some(record[word.len()].into()),
        }
    }
    None
}

fn han(ch: char) -> bool {
    ('一'..='龥').contains(&ch)
}

pub(super) fn is_pair(text: &str) -> bool {
    text.len() == 6 && text.chars().all(han)
}

/// 只检查原文连续且未经变换的双字命中，空格、标点、表情均截断上下文。
pub(super) fn split_hit(text: &str, span: Span, matched: &str) -> bool {
    if !is_pair(matched) || &text[span.start..span.end] != matched {
        return false;
    }
    let left = text[..span.start]
        .chars()
        .rev()
        .take(CONTEXT)
        .take_while(|&c| han(c))
        .count();
    let right = text[span.end..]
        .chars()
        .take(CONTEXT)
        .take_while(|&c| han(c))
        .count();
    if left + right == 0 {
        return false;
    }
    // 原文偏移仍按 UTF-8 计算。局部窗口只转换一次，所有候选词共享这块栈内存。
    let context = &text[span.start - 3 * left..span.end + 3 * right];
    let mut window = [[0; 2]; WINDOW];
    for (slot, ch) in window.iter_mut().zip(context.encode_utf16()) {
        *slot = ch.to_be_bytes();
    }
    let n = left + 2 + right;
    // 与 Jieba 的 DAG 评分等价，使用量化的负对数将最大概率改写为最小代价。
    // 倒序枚举每个起点的出边，直接复用已求出的后缀最优值，不分配边表。
    let mut best = [u16::MAX; WINDOW + 1];
    best[n] = 0;
    let mut keep = best;
    for start in (0..n).rev() {
        for end in start + 1..=(start + 4).min(n) {
            let weight = match cost(window[start..end].as_flattened()) {
                Some(value) => value,
                None if end == start + 1 => UNKNOWN_CHAR,
                None if start == left && end == left + 2 => UNKNOWN_TERM,
                None => continue,
            };
            best[start] = best[start].min(best[end] + weight);
            // keep 禁止相邻词在命中内部开始或结束，包含整个命中的长词仍可用。
            let splits = end - start > 1 && (end == left + 1 || start == left + 1);
            if !splits {
                keep[start] = keep[start].min(keep[end] + weight);
            }
        }
    }
    keep[0] >= best[0] + MARGIN
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn looks_up_big_endian_han_keys() {
        // “爱心” U+7231 U+5FC3，原词频为 646。
        assert_eq!(cost(&[0x72, 0x31, 0x5f, 0xc3]), Some(92));
    }
}
