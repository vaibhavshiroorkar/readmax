//! Opening books and remembering where the reader is in them.

pub mod commands;
#[cfg(desktop)]
pub mod drop;
pub(crate) mod hash;
pub mod incoming;
pub(crate) mod models;

/// Formats Readmax opens, by file extension: EPUB, PDF, CBZ comics, Kindle
/// books without DRM (MOBI, AZW, AZW3) and FictionBook (FB2, zipped FBZ).
pub const BOOK_FORMATS: &[&str] = &["epub", "pdf", "cbz", "mobi", "azw", "azw3", "fb2", "fbz"];
/// The formats as people name them, for messages. The page keeps the same
/// text in src/library/formats.ts.
pub const FORMAT_NAMES: &str = "EPUB, PDF, CBZ, MOBI, AZW3 and FB2";

use std::sync::Mutex;
use tauri::{App, Manager};

/// Opens (or creates) the book database in the app data folder.
pub fn setup(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    let dir = app.path().app_data_dir()?;
    std::fs::create_dir_all(&dir)?;
    let store = crate::store::Store::open(&dir.join("readmax.db"))?;
    app.manage(Mutex::new(store));
    Ok(())
}
