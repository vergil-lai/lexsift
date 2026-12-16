//! Python 绑定。匹配区间使用 Python str 的字符索引。
use crate::core::{engine::Engine, normalize::Options};
use pyo3::{exceptions::PyValueError, prelude::*};

#[pymethods]
impl Options {
    #[new]
    #[pyo3(signature = (*, unicode_nfkc=true, lowercase=true, remove_whitespace=true,
        remove_punctuation=false, remove_symbols=false, remove_emoji=true))]
    fn new(
        unicode_nfkc: bool,
        lowercase: bool,
        remove_whitespace: bool,
        remove_punctuation: bool,
        remove_symbols: bool,
        remove_emoji: bool,
    ) -> Self {
        Self {
            unicode_nfkc,
            lowercase,
            remove_whitespace,
            remove_punctuation,
            remove_symbols,
            remove_emoji,
        }
    }
}

/// A keyword and its original text at the half-open range [start, end).
#[pyclass(frozen, get_all, module = "lexsift")]
struct Hit {
    term: String,
    text: String,
    start: usize,
    end: usize,
}

/// A reusable keyword matcher with an optional phrase whitelist.
#[pyclass(module = "lexsift")]
struct Matcher(Engine);

#[pymethods]
impl Matcher {
    #[new]
    #[pyo3(signature = (terms, whitelist=None, options=None))]
    fn new(
        py: Python<'_>,
        terms: Vec<String>,
        whitelist: Option<Vec<String>>,
        options: Option<PyRef<'_, Options>>,
    ) -> PyResult<Self> {
        let options = options.as_deref().cloned().unwrap_or_default();
        py.detach(|| Engine::new(terms, whitelist.unwrap_or_default(), options))
            .map(Self)
            .map_err(PyValueError::new_err)
    }

    /// Return whether any match survives the whitelist.
    fn contains(&self, py: Python<'_>, text: &str) -> bool {
        py.detach(|| self.0.contains(text))
    }

    /// Return overlapping hits with offsets suitable for slicing text.
    fn scan(&self, py: Python<'_>, text: &str) -> Vec<Hit> {
        py.detach(|| {
            // 起点有序，终点可能回退。累加相邻起点间的字符数，避免重复扫描前缀。
            let (mut byte, mut start) = (0, 0);
            self.0
                .scan(text)
                .into_iter()
                .map(|hit| {
                    start += text[byte..hit.start].chars().count();
                    byte = hit.start;
                    let matched = &text[hit.start..hit.end];
                    Hit {
                        term: self.0.term(hit.term_id).to_owned(),
                        text: matched.to_owned(),
                        start,
                        end: start + matched.chars().count(),
                    }
                })
                .collect()
        })
    }

    /// Replace each group of overlapping or adjacent matches.
    #[pyo3(signature = (text, replacement="*"))]
    fn mask(&self, py: Python<'_>, text: &str, replacement: &str) -> String {
        py.detach(|| self.0.mask(text, replacement))
    }

    /// Replace keywords after successful validation.
    fn replace_terms(&mut self, py: Python<'_>, terms: Vec<String>) -> PyResult<()> {
        py.detach(|| self.0.replace_terms(terms))
            .map_err(PyValueError::new_err)
    }

    /// Replace whitelisted phrases after successful validation.
    fn replace_whitelist(&mut self, py: Python<'_>, whitelist: Vec<String>) -> PyResult<()> {
        py.detach(|| self.0.replace_whitelist(whitelist))
            .map_err(PyValueError::new_err)
    }
}

#[pymodule]
fn lexsift(module: &Bound<'_, PyModule>) -> PyResult<()> {
    module.add_class::<Matcher>()?;
    module.add_class::<Options>()?;
    module.add_class::<Hit>()?;
    module.add("__version__", env!("CARGO_PKG_VERSION"))
}
