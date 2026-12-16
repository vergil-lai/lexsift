//! LexSift 的共享匹配引擎和各运行环境的绑定入口。

mod bindings;
#[cfg(any(
    feature = "php",
    feature = "ffi",
    feature = "python",
    feature = "wasm",
    test
))]
mod core;
