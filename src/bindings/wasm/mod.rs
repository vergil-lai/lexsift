//! 独立 WASM 接口。每个实例持有自己的匹配器和一块可复用的 UTF-8 JSON 缓冲区。

use crate::core::engine::Engine;
use crate::core::normalize::Options;
use serde::Deserialize;
use serde_json::{Value, json};
use std::cell::RefCell;
use std::collections::HashMap;

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
enum Request {
    New {
        terms: Vec<String>,
        #[serde(default)]
        whitelist: Vec<String>,
        #[serde(default)]
        options: Options,
    },
    Contains {
        id: u32,
        text: String,
    },
    Scan {
        id: u32,
        text: String,
    },
    Mask {
        id: u32,
        text: String,
        replacement: Option<String>,
    },
    ReplaceTerms {
        id: u32,
        terms: Vec<String>,
    },
    ReplaceWhitelist {
        id: u32,
        whitelist: Vec<String>,
    },
    Free {
        id: u32,
    },
}

#[derive(Default)]
struct State {
    buffer: Vec<u8>,
    engines: HashMap<u32, Engine>,
    next_id: u32,
}

impl State {
    fn engine(&mut self, id: u32) -> Result<&mut Engine, String> {
        self.engines
            .get_mut(&id)
            .ok_or_else(|| "invalid matcher id".into())
    }

    fn execute(&mut self) -> Result<Value, String> {
        let request = serde_json::from_slice(&self.buffer).map_err(|e| e.to_string())?;
        match request {
            Request::New {
                terms,
                whitelist,
                options,
            } => {
                let engine = Engine::new(terms, whitelist, options)?;
                self.next_id = self.next_id.checked_add(1).ok_or("matcher id exhausted")?;
                self.engines.insert(self.next_id, engine);
                return Ok(json!(self.next_id));
            }
            Request::Contains { id, text } => return Ok(json!(self.engine(id)?.contains(&text))),
            Request::Scan { id, text } => return Ok(scan(self.engine(id)?, &text)),
            Request::Mask {
                id,
                text,
                replacement,
            } => {
                return Ok(Value::String(
                    self.engine(id)?
                        .mask(&text, replacement.as_deref().unwrap_or("*")),
                ));
            }
            Request::ReplaceTerms { id, terms } => self.engine(id)?.replace_terms(terms)?,
            Request::ReplaceWhitelist { id, whitelist } => {
                self.engine(id)?.replace_whitelist(whitelist)?
            }
            Request::Free { id } => {
                self.engines.remove(&id).ok_or("invalid matcher id")?;
            }
        }
        Ok(Value::Null)
    }
}

fn scan(engine: &Engine, text: &str) -> Value {
    let hits = engine.scan(text);
    if hits.is_empty() {
        return Value::Array(Vec::new());
    }
    // 命中可重叠，结束位置不保证递增。一次遍历将原文字节边界映射到 JS 字符串索引。
    let mut offsets = vec![0; text.len() + 1];
    let mut units = 0;
    for (i, ch) in text.char_indices() {
        offsets[i] = units;
        units += ch.len_utf16();
    }
    offsets[text.len()] = units;
    Value::Array(
        hits.into_iter()
            .map(|hit| {
                json!({
                    "term": engine.term(hit.term_id),
                    "text": &text[hit.start..hit.end],
                    "start": offsets[hit.start],
                    "end": offsets[hit.end],
                })
            })
            .collect(),
    )
}

thread_local! {
    static STATE: RefCell<State> = RefCell::default();
}

#[unsafe(no_mangle)]
pub extern "C" fn input(len: usize) -> *mut u8 {
    STATE.with_borrow_mut(|state| {
        state.buffer.resize(len, 0);
        state.buffer.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn run() -> *const u8 {
    STATE.with_borrow_mut(|state| {
        let response = state
            .execute()
            .unwrap_or_else(|error| json!({ "error": error }));
        state.buffer.clear();
        serde_json::to_writer(&mut state.buffer, &response).expect("JSON value into Vec");
        state.buffer.as_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn output_len() -> usize {
    STATE.with_borrow(|state| state.buffer.len())
}
