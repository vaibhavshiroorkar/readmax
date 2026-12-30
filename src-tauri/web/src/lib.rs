//! Readmax's library in a browser. `library` answers the page's commands and
//! knows no browser; `browser` is what the worker calls (src/web/worker.ts).

pub mod library;

#[cfg(target_arch = "wasm32")]
mod browser;
#[cfg(target_arch = "wasm32")]
mod reader;
