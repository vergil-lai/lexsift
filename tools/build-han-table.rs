//! 从 jieba-rs 0.12.1 词典生成中文词频表。入口为 scripts/build-han-table.sh。
use std::{cmp::Reverse, collections::HashMap, env, error::Error, fs};

fn main() -> Result<(), Box<dyn Error>> {
    let mut args = env::args_os().skip(1);
    let source = fs::read_to_string(args.next().ok_or("Missing dictionary path")?)?;
    let output = args.next().ok_or("Missing output path")?;
    let mut counts = HashMap::new();
    let mut total = 0_u64;
    for line in source.lines() {
        let mut fields = line.split_whitespace();
        let word = fields.next().ok_or("Missing word")?;
        let count = fields.next().ok_or("Missing frequency")?.parse::<u64>()?;
        // 概率的分母包含原词典中所有词条的频次。
        total += count;
        if word.chars().count() <= 4 && word.chars().all(|ch| ('一'..='龥').contains(&ch)) {
            counts.insert(word, count);
        }
    }

    // 同频词按字典序取舍，截断后各长度组内仍需按字典序排列，供二分查找。
    let mut words: Vec<_> = counts.into_iter().collect();
    words.sort_unstable_by_key(|&(word, count)| (Reverse(count), word));
    words.truncate(16_000);
    words.sort_unstable();

    // 表头为五个小端 u32 偏移量，相对于记录区起点。
    // 词表只含基本区汉字，每字用一个大端 u16，按字节比较时保持字典序。
    let mut table = vec![0; 20];
    for length in 1..=4 {
        for &(word, count) in &words {
            if word.chars().count() == length {
                for ch in word.encode_utf16() {
                    table.extend_from_slice(&ch.to_be_bytes());
                }
                let cost = 8.0 * (total as f64 / count as f64).ln();
                table.push(cost.round_ties_even() as u8);
            }
        }
        let end = (table.len() - 20) as u32;
        table[length * 4..length * 4 + 4].copy_from_slice(&end.to_le_bytes());
    }
    fs::write(output, table)?;
    Ok(())
}
