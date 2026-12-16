#[cfg(feature = "php")]
#[path = "php-ext/mod.rs"]
mod php_ext;

#[cfg(feature = "ffi")]
#[path = "php-ffi/mod.rs"]
mod php_ffi;

#[cfg(feature = "python")]
mod python;

#[cfg(feature = "wasm")]
mod wasm;
